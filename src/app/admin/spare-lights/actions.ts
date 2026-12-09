"use server";

// Spare lights at societies — the back office's actions (2026-12-08). Thin
// shells around src/lib/spare-lights-core.ts, which the portal shares.

import { revalidatePath } from "next/cache";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { resolveAdmin } from "@/lib/admin-permissions";
import { isOperations } from "@/lib/admin-teams";
import { s3, S3_BUCKET } from "@/lib/s3";
import { buildDocumentKey } from "@/lib/document-keys";
import {
  cancelSpareExchange,
  closeSpareExchange,
  correctSpareCounts,
  reassignSpareExchange,
  recordSpareSwap,
  setSpareOpening,
  takeSpareExchange,
} from "@/lib/spare-lights-core";
import { fileStoredDocumentForSociety } from "@/app/admin/documents/actions";

type Result = { error?: string };
type Actor = NonNullable<Awaited<ReturnType<typeof resolveAdmin>>>;

/** Field staff and operations carry out exchanges. */
function mayDoExchange(a: Actor) {
  return isOperations(a.team) || a.permissions.includes("manage_survey");
}
/** Setting or correcting what a society holds, and cancelling, is operations' act. */
function isOpsLead(a: Actor) {
  return isOperations(a.team) || (a.permissions.includes("manage_pipeline") && a.permissions.includes("manage_survey"));
}

async function actor(need: "exchange" | "ops", what: string): Promise<{ actor: Actor } | { error: string }> {
  const a = await resolveAdmin();
  if (!a) return { error: "Your session is no longer valid. Sign in again." };
  const ok = need === "ops" ? isOpsLead(a) : mayDoExchange(a);
  if (!ok) {
    logger.warn("spares.refused", { actorId: a.id, what, need });
    return { error: need === "ops" ? "Only operations can do this." : "Only field staff and operations can do this." };
  }
  return { actor: a };
}

function day(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function refresh(societyId?: string, exchangeId?: string) {
  revalidatePath("/admin/spare-lights");
  revalidatePath("/admin/tasks");
  revalidatePath("/admin/notifications");
  if (exchangeId) revalidatePath(`/admin/spare-lights/${exchangeId}`);
  if (societyId) revalidatePath(`/admin/societies/${societyId}/spares`);
}

async function societyOf(exchangeId: string) {
  return (await db.spareExchange.findUnique({ where: { id: exchangeId }, select: { societyId: true } }))?.societyId;
}

export async function setOpeningBalance(input: { societyId: string; count: number; date: string; note: string }): Promise<Result> {
  const r = await actor("ops", "opening");
  if ("error" in r) return r;
  const at = day(input.date);
  if (!at || at > new Date()) return { error: "Choose the date the spares were handed over (not in the future)." };
  const res = await setSpareOpening({ societyId: input.societyId, count: input.count, occurredAt: at, note: input.note, actorId: r.actor.id });
  if (!res.error) refresh(input.societyId);
  return res;
}

export async function correctCounts(input: { societyId: string; working: number; faulty: number; reason: string }): Promise<Result> {
  const r = await actor("ops", "correct");
  if ("error" in r) return r;
  const res = await correctSpareCounts({ societyId: input.societyId, newWorking: input.working, newFaulty: input.faulty, reason: input.reason, actorId: r.actor.id });
  if (!res.error) refresh(input.societyId);
  return { error: res.error };
}

export async function recordSwapForSociety(input: { societyId: string; count: number; date: string; area: string; replacedBy: string; note: string }): Promise<Result> {
  const r = await actor("exchange", "swap");
  if ("error" in r) return r;
  const at = day(input.date);
  if (!at || at > new Date()) return { error: "Choose the date the lights were replaced (not in the future)." };
  const res = await recordSpareSwap({ ...input, occurredAt: at, by: { adminId: r.actor.id } });
  if ("error" in res) return { error: res.error };
  refresh(input.societyId, res.exchangeId);
  return {};
}

export async function takeExchange(input: { exchangeId: string; visitOn: string }): Promise<Result> {
  const r = await actor("exchange", "take");
  if ("error" in r) return r;
  const at = day(input.visitOn);
  if (!at) return { error: "Choose the visit date." };
  const res = await takeSpareExchange({ exchangeId: input.exchangeId, actorId: r.actor.id, visitOn: at });
  if (!res.error) refresh(await societyOf(input.exchangeId), input.exchangeId);
  return res;
}

export async function handOverExchange(input: { exchangeId: string; toId: string; visitOn: string }): Promise<Result> {
  const r = await actor("exchange", "hand_over");
  if ("error" in r) return r;
  const e = await db.spareExchange.findUnique({ where: { id: input.exchangeId }, select: { takenById: true } });
  if (!e) return { error: "That exchange no longer exists." };
  if (e.takenById !== r.actor.id && !isOpsLead(r.actor)) return { error: "Only the person holding the exchange, or operations, can hand it over." };
  const to = await db.adminUser.findUnique({ where: { id: input.toId }, select: { isActive: true, deletedAt: true, permissions: true, team: true } });
  if (!to || !to.isActive || to.deletedAt || !(to.permissions.includes("manage_survey") || to.team === "operations")) return { error: "Choose someone in the field team or operations." };
  const at = day(input.visitOn);
  if (!at) return { error: "Choose the visit date." };
  const res = await reassignSpareExchange({ exchangeId: input.exchangeId, toId: input.toId, visitOn: at });
  if (!res.error) {
    logger.info("spares.exchange_handed_over", { exchangeId: input.exchangeId, actorId: r.actor.id, toId: input.toId });
    refresh(await societyOf(input.exchangeId), input.exchangeId);
  }
  return res;
}

export async function cancelExchange(input: { exchangeId: string; reason: string }): Promise<Result> {
  const r = await actor("ops", "cancel");
  if ("error" in r) return r;
  const res = await cancelSpareExchange({ exchangeId: input.exchangeId, actorId: r.actor.id, reason: input.reason });
  if (!res.error) refresh(await societyOf(input.exchangeId), input.exchangeId);
  return res;
}

/** A presigned PUT for the signed gate pass, filed under the society's Documents/…/GatePasses/. */
export async function getSignedGatePassUploadUrl(input: { exchangeId: string; fileName: string; contentType: string; visitedOn: string }): Promise<{ uploadUrl: string; key: string } | { error: string }> {
  const r = await actor("exchange", "presign");
  if ("error" in r) return r;
  if (!/^(image\/|application\/pdf)/.test(input.contentType)) return { error: "Upload a photo or a PDF scan." };
  const at = day(input.visitedOn);
  if (!at) return { error: "Choose the visit date first." };
  const e = await db.spareExchange.findUnique({ where: { id: input.exchangeId }, include: { society: { select: { name: true } } } });
  if (!e || (e.status !== "open" && e.status !== "taken")) return { error: "This exchange is already closed." };
  const extension = (input.fileName.split(".").pop() ?? "pdf").replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "pdf";
  const date = input.visitedOn;
  const key = buildDocumentKey({
    society: e.society.name,
    month: date.slice(0, 7),
    docType: "gatePass",
    dateLabel: date,
    // A random tail so a second upload never overwrites the first in the bucket.
    identifier: `${e.number.replace(/\//g, "-")}-${randomBytes(3).toString("hex")}`,
    extension,
  });
  const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, ContentType: input.contentType }), { expiresIn: 300 });
  logger.info("spares.gate_pass_presigned", { actorId: r.actor.id, exchangeId: e.id, key });
  return { uploadUrl, key };
}

export async function closeExchange(input: {
  exchangeId: string;
  given: number;
  collected: number;
  shortReason: string;
  shortNote: string;
  visitedOn: string;
  signedKey: string;
  signedFileName: string;
}): Promise<{ error?: string; reopenedId?: string }> {
  const r = await actor("exchange", "close");
  if ("error" in r) return r;
  const at = day(input.visitedOn);
  if (!at || at > new Date()) return { error: "Choose the visit date (not in the future)." };
  const res = await closeSpareExchange({
    ...input,
    visitedOn: at,
    actorId: r.actor.id,
    file: (f) => fileStoredDocumentForSociety({ ...f, docType: "gatePass", actorId: r.actor.id, reviewedBy: r.actor.id }),
  });
  if (!res.error) refresh(await societyOf(input.exchangeId), input.exchangeId);
  return res;
}
