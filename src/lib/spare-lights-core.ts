import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { sendPush } from "@/lib/push";
import { s3, S3_BUCKET } from "@/lib/s3";
import { formatDate } from "@/lib/format-date";
import { agreedSpares, societySpareBalance } from "@/lib/spare-lights-loader";
import {
  SHORT_REASONS,
  financialYear,
  gatePassNumber,
  isShortReason,
  nextGatePassSeq,
  priorityForLevel,
  refuseCorrection,
  refuseOpening,
  refuseSwapReport,
  refuseVisit,
  spareLevel,
  visitEvents,
} from "@/lib/spare-lights";

// The writes for spare lights at societies (2026-12-08), shared by the
// society's portal and the back office so both are held to the same rules.
// Every change is a ledger row written in the same transaction as whatever
// else it moves; nothing here edits a total.

type Tx = Prisma.TransactionClient;
type By = { adminId: string } | { profileId: string };

function byFields(by: By) {
  return "adminId" in by ? { recordedByAdminId: by.adminId } : { recordedByProfileId: by.profileId };
}

/** A new exchange for a society, numbered in this financial year's series. */
async function createExchange(tx: Tx, societyId: string, plannedGive: number, plannedCollect: number) {
  const fy = financialYear(new Date());
  const used = await tx.spareExchange.findMany({ where: { number: { startsWith: `GP/${fy}/` } }, select: { number: true } });
  const number = gatePassNumber(fy, nextGatePassSeq(fy, used.map((u) => u.number)));
  return tx.spareExchange.create({ data: { number, societyId, plannedGive, plannedCollect } });
}

function taskDescription(e: { number: string; plannedGive: number; plannedCollect: number }) {
  return `Bring ${e.plannedGive} working spare light${e.plannedGive === 1 ? "" : "s"}, collect ${e.plannedCollect} faulty. Gate pass ${e.number}. The task closes when the signed gate pass is uploaded.`;
}

/** Retries once on a duplicate gate pass number or a second live exchange created at the same moment. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return fn();
    throw err;
  }
}

/**
 * The society replaced `count` faulty lights with its spares. Working falls
 * and faulty rises by the count; the society's live exchange (if one has not
 * been visited yet) grows by the same count, otherwise a new one opens for
 * anyone in the team to take.
 */
type SwapOk = { exchangeId: string; number: string; created: boolean; working: number; faulty: number };

export async function recordSpareSwap(input: {
  societyId: string;
  count: number;
  occurredAt: Date;
  area: string;
  replacedBy: string;
  note: string;
  by: By;
}): Promise<{ error: string } | SwapOk> {
  const result: { error: string } | SwapOk = await withRetry(() =>
    db.$transaction(async (tx): Promise<{ error: string } | SwapOk> => {
      const bal = await societySpareBalance(input.societyId, tx);
      const refusal = refuseSwapReport({ count: input.count, working: bal.working });
      if (refusal) return { error: refusal };
      const live = await tx.spareExchange.findFirst({ where: { societyId: input.societyId, status: { in: ["open", "taken"] } } });
      const exchange = live
        ? await tx.spareExchange.update({
            where: { id: live.id },
            data: { plannedGive: live.plannedGive + input.count, plannedCollect: live.plannedCollect + input.count },
          })
        : await createExchange(tx, input.societyId, input.count, input.count);
      await tx.spareLightEvent.create({
        data: {
          societyId: input.societyId,
          kind: "society_swap",
          workingDelta: -input.count,
          faultyDelta: input.count,
          occurredAt: input.occurredAt,
          area: input.area.trim() || null,
          replacedBy: input.replacedBy.trim() || null,
          note: input.note.trim() || null,
          exchangeId: exchange.id,
          ...byFields(input.by),
        },
      });
      const working = bal.working - input.count;
      const faulty = bal.faulty + input.count;
      if (exchange.taskId) {
        const level = spareLevel(working, await agreedSpares(input.societyId, tx));
        await tx.scheduledEvent.update({ where: { id: exchange.taskId }, data: { description: taskDescription(exchange), priority: priorityForLevel(level) } });
      }
      return { exchangeId: exchange.id, number: exchange.number, created: !live, working, faulty };
    }),
  );
  if ("error" in result) return result;
  logger.info("spares.swap_recorded", { societyId: input.societyId, count: input.count, exchangeId: result.exchangeId, created: result.created, ...("adminId" in input.by ? { adminId: input.by.adminId } : { profileId: input.by.profileId }) });
  await notifyTeamOfSwap(input.societyId, input.count, result.working, result.exchangeId);
  return result;
}

/** Everyone who can take an exchange: field staff and operations. Best effort. */
async function notifyTeamOfSwap(societyId: string, count: number, working: number, exchangeId: string) {
  try {
    const [society, team] = await Promise.all([
      db.society.findUnique({ where: { id: societyId }, select: { name: true } }),
      db.adminUser.findMany({
        where: { isActive: true, deletedAt: null, OR: [{ permissions: { has: "manage_survey" } }, { team: "operations" }] },
        select: { id: true },
      }),
    ]);
    if (!society) return;
    await sendPush(
      team.map((a) => a.id),
      {
        title: `${society.name} replaced ${count} light${count === 1 ? "" : "s"}`,
        body: `${working} working spare${working === 1 ? "" : "s"} left. Take the exchange to bring fresh ones and collect the faulty ones.`,
        url: `/admin/spare-lights/${exchangeId}`,
        tag: `spares-${exchangeId}`,
      },
    );
  } catch (err) {
    logger.warn("push.notify_failed", { what: "spares", error: String(err) });
  }
}

/** Someone takes an open exchange: it becomes their task, due on the visit day. */
export async function takeSpareExchange(input: { exchangeId: string; actorId: string; visitOn: Date }): Promise<{ error?: string }> {
  return db.$transaction(async (tx) => {
    const e = await tx.spareExchange.findUnique({ where: { id: input.exchangeId }, include: { society: { select: { name: true } } } });
    if (!e) return { error: "That exchange no longer exists." };
    if (e.status !== "open") return { error: e.status === "taken" ? "Someone has already taken this exchange." : "This exchange is already closed." };
    const bal = await societySpareBalance(e.societyId, tx);
    const level = spareLevel(bal.working, await agreedSpares(e.societyId, tx));
    const task = await tx.scheduledEvent.create({
      data: {
        kind: "task",
        title: `Spare light exchange · ${e.society.name}`,
        description: taskDescription(e),
        priority: priorityForLevel(level),
        startAt: input.visitOn,
        allDay: true,
        assigneeId: input.actorId,
        createdById: input.actorId,
        societyId: e.societyId,
      },
    });
    // Compare-and-set: two people pressing "Take it" at once — only one wins.
    const claimed = await tx.spareExchange.updateMany({
      where: { id: e.id, status: "open" },
      data: { status: "taken", takenById: input.actorId, takenAt: new Date(), visitOn: input.visitOn, taskId: task.id },
    });
    if (claimed.count !== 1) throw new Error("exchange_taken_concurrently");
    logger.info("spares.exchange_taken", { exchangeId: e.id, actorId: input.actorId, visitOn: input.visitOn.toISOString() });
    return {};
  }).catch((err) => {
    if (String(err).includes("exchange_taken_concurrently")) return { error: "Someone has just taken this exchange." };
    throw err;
  });
}

/** Hand a taken exchange to someone else, or move its visit day. */
export async function reassignSpareExchange(input: { exchangeId: string; toId: string; visitOn: Date }): Promise<{ error?: string }> {
  const e = await db.spareExchange.findUnique({ where: { id: input.exchangeId } });
  if (!e || e.status !== "taken" || !e.taskId) return { error: "Only a taken exchange can be handed over or moved." };
  await db.$transaction([
    db.spareExchange.update({ where: { id: e.id }, data: { takenById: input.toId, visitOn: input.visitOn } }),
    db.scheduledEvent.update({ where: { id: e.taskId }, data: { assigneeId: input.toId, startAt: input.visitOn } }),
  ]);
  return {};
}

/**
 * Record the visit and close it with the signed gate pass. The signed copy is
 * filed first as the society's gate pass document (so a refused file leaves
 * nothing half-closed); then the ledger rows, the exchange and its task move
 * together. A shortfall the society still holds opens the next exchange.
 */
export async function closeSpareExchange(input: {
  exchangeId: string;
  actorId: string;
  given: number;
  collected: number;
  shortReason: string;
  shortNote: string;
  visitedOn: Date;
  signedKey: string;
  signedFileName: string;
  file: (args: { societyId: string; s3Key: string; fileName: string; contentType: string; byteSize: number; period: string; issuedAt: Date }) => Promise<{ error?: string; documentId?: string }>;
}): Promise<{ error?: string; reopenedId?: string }> {
  const e = await db.spareExchange.findUnique({ where: { id: input.exchangeId }, include: { society: { select: { name: true } } } });
  if (!e) return { error: "That exchange no longer exists." };
  if (e.status !== "open" && e.status !== "taken") return { error: "This exchange is already closed." };
  if (!input.signedKey.startsWith("Documents/") || !input.signedKey.includes("/GatePasses/")) return { error: "Upload the signed gate pass." };
  const bal = await societySpareBalance(e.societyId);
  const v = {
    given: input.given,
    collected: input.collected,
    shortReason: input.shortReason,
    shortNote: input.shortNote,
    faultyBefore: bal.faulty,
    signedCopy: !!input.signedKey,
  };
  const refusal = refuseVisit(v);
  if (refusal) return { error: refusal };

  let head;
  try {
    head = await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: input.signedKey }));
  } catch {
    return { error: "The signed copy did not reach storage — upload it again." };
  }
  const filed = await input.file({
    societyId: e.societyId,
    s3Key: input.signedKey,
    fileName: input.signedFileName,
    contentType: head.ContentType ?? "application/octet-stream",
    byteSize: Number(head.ContentLength ?? 0),
    period: input.visitedOn.toISOString().slice(0, 7),
    issuedAt: input.visitedOn,
  });
  if (filed.error) return { error: filed.error };

  const plan = visitEvents(v);
  const reasonLabel = isShortReason(input.shortReason) ? SHORT_REASONS[input.shortReason].label : null;
  const reopened = await db.$transaction(async (tx) => {
    const now = new Date();
    const claimed = await tx.spareExchange.updateMany({
      where: { id: e.id, status: { in: ["open", "taken"] } },
      data: {
        status: "done",
        given: input.given,
        collected: input.collected,
        shortReason: input.collected < bal.faulty ? input.shortReason : null,
        shortNote: input.shortNote.trim() || null,
        visitedAt: input.visitedOn,
        signedKey: input.signedKey,
        signedFileName: input.signedFileName,
        storedDocumentId: filed.documentId ?? null,
        closedAt: now,
        closedById: input.actorId,
        takenById: e.takenById ?? input.actorId,
      },
    });
    if (claimed.count !== 1) throw new Error("exchange_closed_concurrently");
    await tx.spareLightEvent.create({
      data: {
        societyId: e.societyId,
        kind: "visit",
        ...plan.visit,
        occurredAt: input.visitedOn,
        note: input.shortNote.trim() || null,
        reason: plan.writeOff ? null : reasonLabel,
        recordedByAdminId: input.actorId,
        exchangeId: e.id,
      },
    });
    if (plan.writeOff) {
      await tx.spareLightEvent.create({
        data: {
          societyId: e.societyId,
          kind: "correction",
          ...plan.writeOff,
          occurredAt: input.visitedOn,
          reason: reasonLabel,
          note: input.shortNote.trim() || null,
          recordedByAdminId: input.actorId,
          exchangeId: e.id,
        },
      });
    }
    if (e.taskId) {
      await tx.scheduledEvent.update({
        where: { id: e.taskId },
        data: { status: "done", completedAt: now, completedById: input.actorId, completionNote: `Gate pass ${e.number} signed and filed.`, proofKey: input.signedKey, proofFileName: input.signedFileName, proofUploadedAt: now, proofUploadedById: input.actorId },
      });
    }
    if (plan.faultyAfter > 0) {
      const next = await createExchange(tx, e.societyId, 0, plan.faultyAfter);
      return next.id;
    }
    return null;
  });
  logger.info("spares.exchange_closed", { exchangeId: e.id, actorId: input.actorId, given: input.given, collected: input.collected, writeOff: plan.writeOff?.faultyDelta ?? 0, reopenedId: reopened });
  return reopened ? { reopenedId: reopened } : {};
}

export async function cancelSpareExchange(input: { exchangeId: string; actorId: string; reason: string }): Promise<{ error?: string }> {
  if (!input.reason.trim()) return { error: "Say why the exchange is cancelled." };
  const e = await db.spareExchange.findUnique({ where: { id: input.exchangeId } });
  if (!e || (e.status !== "open" && e.status !== "taken")) return { error: "Only an open exchange can be cancelled." };
  await db.$transaction(async (tx) => {
    await tx.spareExchange.update({ where: { id: e.id }, data: { status: "cancelled", cancelledAt: new Date(), cancelledById: input.actorId, cancelReason: input.reason.trim() } });
    if (e.taskId) await tx.scheduledEvent.update({ where: { id: e.taskId }, data: { status: "cancelled", cancelledAt: new Date(), cancelledReason: `Exchange ${e.number} cancelled: ${input.reason.trim()}` } });
  });
  logger.info("spares.exchange_cancelled", { exchangeId: e.id, actorId: input.actorId });
  return {};
}

export async function setSpareOpening(input: { societyId: string; count: number; occurredAt: Date; note: string; actorId: string }): Promise<{ error?: string }> {
  const bal = await societySpareBalance(input.societyId);
  const refusal = refuseOpening({ count: input.count, hasEvents: bal.hasEvents });
  if (refusal) return { error: refusal };
  await db.spareLightEvent.create({
    data: { societyId: input.societyId, kind: "opening", workingDelta: input.count, faultyDelta: 0, occurredAt: input.occurredAt, note: input.note.trim() || null, recordedByAdminId: input.actorId },
  });
  logger.info("spares.opening_set", { societyId: input.societyId, count: input.count, actorId: input.actorId });
  return {};
}

export async function correctSpareCounts(input: { societyId: string; newWorking: number; newFaulty: number; reason: string; actorId: string }): Promise<{ error?: string; exchangeId?: string }> {
  return db.$transaction(async (tx) => {
    const bal = await societySpareBalance(input.societyId, tx);
    const refusal = refuseCorrection({ working: bal.working, faulty: bal.faulty, newWorking: input.newWorking, newFaulty: input.newFaulty, reason: input.reason });
    if (refusal) return { error: refusal };
    await tx.spareLightEvent.create({
      data: {
        societyId: input.societyId,
        kind: "correction",
        workingDelta: input.newWorking - bal.working,
        faultyDelta: input.newFaulty - bal.faulty,
        occurredAt: new Date(),
        reason: input.reason.trim(),
        recordedByAdminId: input.actorId,
      },
    });
    // A correction that leaves faulty lights at the society with nothing open to
    // collect them opens an exchange, so they are not forgotten.
    let exchangeId: string | undefined;
    if (input.newFaulty > 0) {
      const live = await tx.spareExchange.findFirst({ where: { societyId: input.societyId, status: { in: ["open", "taken"] } } });
      if (!live) exchangeId = (await createExchange(tx, input.societyId, input.newFaulty, input.newFaulty)).id;
    }
    logger.info("spares.corrected", { societyId: input.societyId, from: bal, to: { working: input.newWorking, faulty: input.newFaulty }, actorId: input.actorId });
    return { exchangeId };
  });
}

export function describeVisitDue(visitOn: Date | null): string {
  return visitOn ? formatDate(visitOn) : "not set";
}
