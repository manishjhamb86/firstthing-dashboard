"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { CopyObjectCommand } from "@aws-sdk/client-s3";
import { db } from "@/lib/db";
import { resolveAdmin } from "@/lib/admin-permissions";
import { documentType } from "@/lib/document-catalog";
import { buildDocumentKey, type DocType } from "@/lib/document-keys";
import { REVIEWED_DOC_TYPES, namingDateLabel, needsReview } from "@/lib/document-naming";
import { DOCUMENT_TYPES } from "@/lib/document-catalog";
import { logChange } from "@/lib/change-log";
import { logger } from "@/lib/logger";
import { s3, S3_BUCKET } from "@/lib/s3";
import { readDocumentForReview } from "@/lib/document-review-read";

type Result = { error?: string; message?: string };

const isoDay = (v: string | undefined | null) =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? new Date(`${v}T00:00:00Z`) : null;

async function actorFor(docType: string) {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." } as const;
  const spec = documentType(docType);
  const permission = spec?.permission ?? "manage_pipeline";
  if (!actor.permissions.includes(permission)) {
    logger.warn("document_review.refused", { actorId: actor.id, docType, reason: "permission" });
    return { error: `Reviewing this document needs the ${permission.replace("_", " ")} permission.` } as const;
  }
  return { actor } as const;
}

/**
 * The document after this one in the review list's default order (filed
 * oldest first, still to review, not marked for re-upload), wrapping round to
 * the start (2026-12-11, user-caught: saving went back to the first one).
 */
async function nextInQueue(after: { id: string; uploadedAt: Date }): Promise<string | null> {
  const where = { voidedAt: null, reviewedAt: null, reuploadRequestedAt: null, docType: { in: [...REVIEWED_DOC_TYPES] }, id: { not: after.id } };
  const later = await db.storedDocument.findFirst({
    where: { ...where, OR: [{ uploadedAt: { gt: after.uploadedAt } }, { uploadedAt: after.uploadedAt, id: { gt: after.id } }] },
    orderBy: [{ uploadedAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  if (later) return later.id;
  const first = await db.storedDocument.findFirst({ where, orderBy: [{ uploadedAt: "asc" }, { id: "asc" }], select: { id: true } });
  return first?.id ?? null;
}

/**
 * Confirm (or correct) the society and dates a filed document belongs to,
 * and show it to that society (2026-12-09, user-asked). A changed society or
 * month MOVES the document: it is filed in that slot, renamed by the naming
 * rule and copied to its new place in storage. Every change goes to the
 * change log with the old value.
 */
export async function reviewDocument(input: {
  documentId: string;
  societyId: string;
  /** A corrected document type (2026-12-10, user-caught: a savings report
   *  filed as a gate pass). Re-files it in that type's slot. */
  docType?: string;
  period?: string;
  issuedAt?: string;
  documentDate?: string;
  preparedOn?: string;
  signedOn?: string;
  note?: string;
}): Promise<Result & { href?: string }> {
  const doc = await db.storedDocument.findUnique({
    where: { id: input.documentId },
    include: { society: { select: { name: true } } },
  });
  if (!doc || doc.voidedAt) return { error: "That document is not on record." };
  const r = await actorFor(doc.docType);
  if ("error" in r) return { error: r.error };
  const actor = r.actor;
  if (!needsReview(doc.docType)) return { error: "This kind of document is not reviewed here." };
  const docType = input.docType ?? doc.docType;
  if (!needsReview(docType)) return { error: "Choose one of the listed document types." };
  if (docType !== doc.docType) {
    const r2 = await actorFor(docType);
    if ("error" in r2) return { error: r2.error };
  }
  const typeChanged = docType !== doc.docType;

  const society = await db.society.findUnique({ where: { id: input.societyId }, select: { id: true, name: true } });
  if (!society) return { error: "Choose the society this document belongs to." };

  const preparedOn = docType === "agreement" ? isoDay(input.preparedOn) : null;
  const signedOn = docType === "agreement" ? isoDay(input.signedOn) : null;
  const documentDate = isoDay(input.documentDate);
  let issuedAt: Date | null = docType === "gatePass" ? doc.issuedAt : null;
  let period = input.period ?? doc.period;

  if (docType === "gatePass") {
    if (!input.issuedAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.issuedAt)) return { error: "Enter the date and time printed on the pass." };
    issuedAt = new Date(`${input.issuedAt}:00Z`);
    period = input.issuedAt.slice(0, 7);
  } else if (docType === "agreement") {
    if (input.signedOn && !signedOn) return { error: "The signed-on date is not a valid date." };
    if (input.preparedOn && !preparedOn) return { error: "The prepared-on date is not a valid date." };
    if (preparedOn && signedOn && signedOn < preparedOn) return { error: "An agreement cannot be signed before it was prepared." };
    const d = signedOn ?? preparedOn;
    if (d) period = d.toISOString().slice(0, 7);
  }
  if (!/^\d{4}-\d{2}$/.test(period)) return { error: "Choose the month this document belongs to." };
  const future = Date.now() + 5.5 * 3600_000 + 60_000;
  for (const d of [issuedAt, preparedOn, signedOn, documentDate]) {
    if (d && d.getTime() > future) return { error: "A document cannot be dated in the future." };
  }

  const slotChanged =
    typeChanged ||
    society.id !== doc.societyId ||
    (docType === "gatePass" ? issuedAt?.getTime() !== doc.issuedAt?.getTime() : period !== doc.period);

  let version = doc.version;
  if (slotChanged) {
    const latest = await db.storedDocument.findFirst({
      where: issuedAt && docType === "gatePass" ? { societyId: society.id, docType, issuedAt } : { societyId: society.id, docType, period, issuedAt: null },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    version = (latest?.version ?? 0) + 1;
  }

  // The name and place follow the record.
  const extension = (doc.s3Key.split(".").pop() ?? "bin").toLowerCase();
  const dateLabel = namingDateLabel({ docType, period, issuedAt, documentDate, preparedOn, signedOn });
  let newKey = "";
  for (let v = version; v < version + 20; v++) {
    const k = buildDocumentKey({ society: society.name, month: period, docType: docType as DocType, dateLabel, identifier: `v${v}`, extension });
    const taken = k !== doc.s3Key && (await db.storedDocument.findFirst({ where: { s3Key: k, id: { not: doc.id } }, select: { id: true } }));
    if (!taken) {
      newKey = k;
      if (slotChanged) version = v;
      break;
    }
    // Same slot and the conventional name is somehow taken: keep the file
    // where it is rather than change its version.
    if (!slotChanged) {
      newKey = doc.s3Key;
      break;
    }
  }
  if (!newKey) return { error: "Could not find a free name for this document — try again." };
  const newName = newKey.split("/").pop()!;

  if (newKey !== doc.s3Key) {
    try {
      await s3.send(
        new CopyObjectCommand({
          Bucket: S3_BUCKET,
          Key: newKey,
          CopySource: `${S3_BUCKET}/${encodeURIComponent(doc.s3Key).replace(/%2F/g, "/")}`,
          MetadataDirective: "COPY",
        }),
      );
    } catch (err) {
      logger.warn("document_review.copy_failed", { documentId: doc.id, error: String(err).slice(0, 200) });
      return { error: "The file could not be moved in storage — nothing was changed. Try again." };
    }
  }

  const note = input.note?.trim() || null;
  await db.$transaction(async (tx) => {
    await tx.storedDocument.update({
      where: { id: doc.id },
      data: {
        societyId: society.id,
        period,
        docType,
        issuedAt: docType === "gatePass" ? issuedAt : null,
        version,
        s3Key: newKey,
        fileName: newName,
        originalFileName: doc.originalFileName ?? doc.fileName,
        documentDate: docType === "gatePass" ? issuedAt : documentDate,
        preparedOn,
        signedOn,
        reviewedAt: new Date(),
        reviewedById: actor.id,
        reviewNote: note,
        reuploadRequestedAt: null,
        reuploadRequestedById: null,
        reuploadReason: null,
      },
    });
    // An agreement's executed scan points at the same file.
    if (newKey !== doc.s3Key) {
      await tx.agreement.updateMany({ where: { executedS3Key: doc.s3Key }, data: { executedS3Key: newKey, executedFileName: newName } });
    }
    const typeLabel = (t: string) => DOCUMENT_TYPES.find((x) => x.id === t)?.label ?? t;
    const changes: [string, unknown, unknown][] = [
      ["docType", typeLabel(doc.docType), typeLabel(docType)],
      ["society", doc.society.name, society.name],
      ["period", doc.period, period],
      ["fileName", doc.fileName, newName],
    ];
    for (const [field, oldValue, newValue] of changes) {
      if (oldValue !== newValue) {
        await logChange(tx, { entity: "stored_document", entityId: doc.id, kind: "document_review", field, oldValue, newValue, reason: note, actorId: actor.id });
      }
    }
    await logChange(tx, { entity: "stored_document", entityId: doc.id, kind: "document_reviewed", newValue: { societyId: society.id, period }, reason: note, actorId: actor.id });
  });

  logger.info("document_review.reviewed", {
    actorId: actor.id,
    documentId: doc.id,
    moved: society.id !== doc.societyId,
    fromSocietyId: doc.societyId,
    toSocietyId: society.id,
    period,
  });
  revalidatePath("/admin/documents/review");
  revalidatePath(`/admin/societies/${doc.societyId}`);
  revalidatePath(`/admin/societies/${society.id}`);
  const next = await nextInQueue(doc);
  return {
    message: typeChanged
      ? `Re-filed as ${DOCUMENT_TYPES.find((x) => x.id === docType)?.label ?? docType}${society.id !== doc.societyId ? ` under ${society.name}` : ""} and shown on their portal.`
      : society.id !== doc.societyId ? `Moved to ${society.name} and shown on their portal.` : `Reviewed — shown on ${society.name}'s portal.`,
    href: next ? `/admin/documents/review/${next}` : "/admin/documents/review",
  };
}

/** Take a reviewed document off the society's portal again. */
export async function unreviewDocument(documentId: string, reason: string): Promise<Result> {
  const doc = await db.storedDocument.findUnique({ where: { id: documentId }, select: { id: true, docType: true, reviewedAt: true, societyId: true } });
  if (!doc) return { error: "That document is not on record." };
  const r = await actorFor(doc.docType);
  if ("error" in r) return { error: r.error };
  if (!reason.trim()) return { error: "Say why it is being taken off the portal." };
  await db.$transaction(async (tx) => {
    await tx.storedDocument.update({ where: { id: doc.id }, data: { reviewedAt: null, reviewedById: null } });
    await logChange(tx, { entity: "stored_document", entityId: doc.id, kind: "document_unreviewed", oldValue: doc.reviewedAt?.toISOString(), reason, actorId: r.actor.id });
  });
  logger.info("document_review.unreviewed", { actorId: r.actor.id, documentId: doc.id });
  revalidatePath(`/admin/documents/review/${doc.id}`);
  revalidatePath("/admin/documents/review");
  return { message: "Taken off the society's portal until it is reviewed again." };
}

/** Read it with AI now rather than waiting for its turn. */
export async function readDocumentNow(documentId: string): Promise<Result> {
  const doc = await db.storedDocument.findUnique({ where: { id: documentId }, select: { id: true, docType: true } });
  if (!doc) return { error: "That document is not on record." };
  const r = await actorFor(doc.docType);
  if ("error" in r) return { error: r.error };
  after(async () => {
    await readDocumentForReview(doc.id);
  });
  logger.info("document_review.read_requested", { actorId: r.actor.id, documentId: doc.id });
  return { message: "Reading it now — this page shows the result in a minute." };
}

/**
 * Mark a filed document for re-upload: the copy on file is the wrong one
 * (2026-12-11, user-asked). It leaves the review queue and the society's
 * portal; the reason says what a correct copy must be. Moves on to the next.
 */
export async function markForReupload(documentId: string, reason: string): Promise<Result & { href?: string }> {
  const doc = await db.storedDocument.findUnique({ where: { id: documentId }, select: { id: true, docType: true, uploadedAt: true, reviewedAt: true, societyId: true, voidedAt: true } });
  if (!doc || doc.voidedAt) return { error: "That document is not on record." };
  const r = await actorFor(doc.docType);
  if ("error" in r) return { error: r.error };
  if (!reason.trim()) return { error: "Say what is wrong with this copy, so the right one can be uploaded." };
  await db.$transaction(async (tx) => {
    await tx.storedDocument.update({
      where: { id: doc.id },
      data: { reuploadRequestedAt: new Date(), reuploadRequestedById: r.actor.id, reuploadReason: reason.trim(), reviewedAt: null, reviewedById: null },
    });
    await logChange(tx, { entity: "stored_document", entityId: doc.id, kind: "document_reupload_requested", oldValue: doc.reviewedAt?.toISOString() ?? null, reason: reason.trim(), actorId: r.actor.id });
  });
  logger.info("document_review.reupload_requested", { actorId: r.actor.id, documentId: doc.id, wasReviewed: !!doc.reviewedAt });
  revalidatePath("/admin/documents/review");
  revalidatePath(`/admin/societies/${doc.societyId}`);
  const next = await nextInQueue(doc);
  return {
    message: doc.reviewedAt ? "Marked for re-upload and taken off the society's portal." : "Marked for re-upload.",
    href: next ? `/admin/documents/review/${next}` : "/admin/documents/review",
  };
}

/** Clear the re-upload marker: the copy on file is fine after all. */
export async function clearReupload(documentId: string): Promise<Result> {
  const doc = await db.storedDocument.findUnique({ where: { id: documentId }, select: { id: true, docType: true, reuploadReason: true } });
  if (!doc) return { error: "That document is not on record." };
  const r = await actorFor(doc.docType);
  if ("error" in r) return { error: r.error };
  await db.$transaction(async (tx) => {
    await tx.storedDocument.update({ where: { id: doc.id }, data: { reuploadRequestedAt: null, reuploadRequestedById: null, reuploadReason: null } });
    await logChange(tx, { entity: "stored_document", entityId: doc.id, kind: "document_reupload_cleared", oldValue: doc.reuploadReason, actorId: r.actor.id });
  });
  logger.info("document_review.reupload_cleared", { actorId: r.actor.id, documentId: doc.id });
  revalidatePath(`/admin/documents/review/${doc.id}`);
  revalidatePath("/admin/documents/review");
  return { message: "Back in the review list." };
}
