"use server";

import { syncAgreementKwhPerLight } from "@/lib/agreement-kwh";
import { refuseFullInstallationCount } from "@/lib/light-population";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { formatDateTime } from "@/lib/format-date";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { resolveAdmin } from "@/lib/admin-permissions";
import { s3, S3_BUCKET } from "@/lib/s3";
import { buildDocumentKey, type DocType } from "@/lib/document-keys";
import { isConventionallyNamed } from "@/lib/document-naming";
import { buildRawReadingKey } from "@/lib/ingest-keys";
import { documentType, validateDocumentUpload } from "@/lib/document-catalog";
import { extractDocument, EXTRACTABLE_TYPES } from "@/lib/document-extract";
import { gatePassMismatch, readGatePassWithRetry } from "@/lib/gate-pass-extract";
import { proposeSociety } from "@/lib/invoice-intake";
import { extensionOf } from "@/lib/file-signature";
import { logger } from "@/lib/logger";
import { findDuplicateCircuit } from "@/lib/circuit-duplicate";
import { recordKycDocument } from "@/app/admin/pipeline/[id]/kyc/actions";
import { initialCircuitName, nameDealAfterFirstCircuit } from "@/lib/circuit-name";
import type { KycDocumentType } from "@prisma/client";

type Presigned = { uploadUrl: string; key: string };

/**
 * Validate, then presign — in that order, and both on the server.
 *
 * The client runs the same check for a fast message, but a client check is a
 * courtesy: this is the one that decides. The browser sends only the first
 * few KB of the file, which is all the evidence needed to know what it
 * really is, so the bytes still go straight to S3 rather than through this
 * process (the presigned-PUT pattern this codebase has used since 2026-08-05).
 *
 * Refuses by returning, never by throwing: a thrown Server Action reaches the
 * browser as an opaque digest in a production build, so the operator would be
 * told nothing at all.
 */
export async function presignDocument(input: {
  docTypeId: string;
  contextId: string;
  period: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  /** First 4 KB, base64. The only part of an upload that cannot be mistyped. */
  headBase64: string;
  /** SHA-256 of the whole file, computed in the browser — see below. */
  clientSha256?: string;
  /** "YYYY-MM-DDTHH:mm" — the date and time on a gate pass (types with `issuedAt`). */
  issuedAt?: string;
}): Promise<Presigned | { error: string }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };

  const spec = documentType(input.docTypeId);
  if (!spec) return { error: "Choose a document type first." };
  if (!spec.uploadHere) {
    return { error: `A ${spec.label.toLowerCase()} is filed on ${spec.handledAt}.` };
  }
  // Permission comes from the TYPE, server-side — a client choosing a type it
  // has no permission for is simply refused rather than trusted.
  if (!actor.permissions.includes(spec.permission)) {
    logger.warn("document.upload_refused", { actorId: actor.id, docTypeId: spec.id, reason: "permission" });
    return { error: `Uploading a ${spec.label.toLowerCase()} needs the ${spec.permission.replace("_", " ")} permission.` };
  }
  // A gate pass is filed by its own date and time; its month follows from it.
  let issued: Date | null = null;
  let period = input.period;
  if (spec.issuedAt) {
    const r = parseIssuedAt(input.issuedAt);
    if ("error" in r) return r;
    issued = r.at;
    period = r.period;
  }
  if (spec.needsPeriod && !/^\d{4}-\d{2}$/.test(period)) {
    // INV-04 — always an explicit selection, never inferred from the file.
    return { error: "Choose the period this document belongs to (YYYY-MM)." };
  }

  const verdict = validateDocumentUpload({
    docTypeId: spec.id,
    fileName: input.fileName,
    byteSize: input.byteSize,
    head: Buffer.from(input.headBase64, "base64"),
  });
  if (!verdict.ok) {
    logger.warn("document.rejected", {
      actorId: actor.id,
      docTypeId: spec.id,
      fileName: input.fileName,
      reason: verdict.reason,
    });
    return { error: verdict.reason };
  }

  if (spec.context === "circuit") {
    const circuit = await db.circuit.findFirst({
      where: { id: input.contextId, voidedAt: null },
      include: { society: { select: { name: true } } },
    });
    if (!circuit) return { error: "Choose the circuit this export belongs to." };
    // Raw vendor files live under the private Ingest/ prefix, never in the
    // public Documents/ tree — the separation MS-07 established deliberately.
    const key = buildRawReadingKey({
      society: circuit.society.name,
      period: input.period,
      circuitId: circuit.id,
      fileName: input.fileName,
      uploadedAt: new Date(),
    });
    return await presign(key, input.contentType, actor.id, spec.id);
  }

  if (spec.context === "society") {
    const society = await db.society.findUnique({ where: { id: input.contextId }, select: { name: true } });
    if (!society) return { error: "Choose the society this document belongs to." };
    // Refuse an identical re-upload HERE rather than after it lands: this
    // app's credentials cannot delete an S3 object, so a file accepted and
    // then discarded would sit in the bucket forever with nothing pointing
    // at it. The browser's hash is enough for this check — it only decides
    // whether to accept an upload, and the authoritative hash is taken from
    // the stored object afterwards.
    if (input.clientSha256) {
      const same = await db.storedDocument.findFirst({
        where: {
          societyId: input.contextId,
          docType: spec.id,
          // A gate pass's identical file is a duplicate whatever time it is
          // filed under; a month-filed type compares within its own month.
          ...(issued ? {} : { period }),
          contentSha256: input.clientSha256,
          voidedAt: null,
        },
        select: { version: true, issuedAt: true },
      });
      if (same) {
        return {
          error: same.issuedAt
            ? `That is the same file as the ${spec.label.toLowerCase()} already filed for ${formatDateTime(same.issuedAt)} — nothing to file.`
            : `That is the same file as version ${same.version} already on record — nothing to file. Upload it only if it has actually changed.`,
        };
      }
    }
    // Every version gets its own object. Reusing one key would overwrite the
    // previous version's bytes, which is the one thing versioning exists to
    // prevent — the row would say v1 and v2 while the bucket held only v2.
    const next = await nextVersion(input.contextId, spec.id, period, issued);
    const key = buildDocumentKey({
      society: society.name,
      month: period,
      docType: spec.id as DocType,
      dateLabel: issued ? input.issuedAt!.replace("T", "_").replace(":", "") : spec.id === "agreement" ? await agreementSignedOn(input.contextId, period) : period,
      identifier: `v${next}`,
      extension: extensionOf(input.fileName) || "bin",
    });
    return await presign(key, input.contentType, actor.id, spec.id);
  }

  const pipeline = await db.pipeline.findUnique({
    where: { id: input.contextId },
    include: { society: { select: { name: true } } },
  });
  if (!pipeline) return { error: "Choose the deal this document belongs to." };
  const key = buildDocumentKey({
    society: pipeline.society.name,
    month: input.period,
    docType: spec.id as DocType,
    dateLabel: input.period,
    extension: extensionOf(input.fileName) || "bin",
  });
  return await presign(key, input.contentType, actor.id, spec.id);
}

/**
 * The date an agreement file is named by: the signing date of the society's
 * agreement signed in that month, else the month itself when none is on
 * record (2026-12-04, the agreement naming convention).
 */
async function agreementSignedOn(societyId: string, period: string): Promise<string> {
  const from = new Date(`${period}-01T00:00:00Z`);
  const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
  const a = await db.agreement.findFirst({
    where: { pipeline: { societyId }, signedAt: { gte: from, lt: to } },
    orderBy: { signedAt: "desc" },
    select: { signedAt: true },
  });
  return a?.signedAt ? a.signedAt.toISOString().slice(0, 10) : period;
}

async function presign(key: string, contentType: string, actorId: string, docTypeId: string): Promise<Presigned> {
  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 300 },
  );
  logger.info("document.presigned", { actorId, docTypeId, key });
  return { uploadUrl, key };
}

/**
 * "YYYY-MM-DDTHH:mm" (a datetime-local value) → the instant stored, read as
 * UTC like every person-typed time here, plus the month it files under.
 */
function parseIssuedAt(raw: string | undefined): { at: Date; period: string } | { error: string } {
  if (!raw || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return { error: "Enter the date and time printed on the pass." };
  const at = new Date(`${raw}:00Z`);
  if (Number.isNaN(at.getTime())) return { error: "That date and time is not valid." };
  // India's wall clock, in the same UTC-read form as the typed value.
  if (at.getTime() > Date.now() + 5.5 * 3600_000 + 60_000) return { error: "A gate pass cannot be dated in the future." };
  return { at, period: raw.slice(0, 7) };
}

async function nextVersion(societyId: string, docType: string, period: string, issuedAt: Date | null = null): Promise<number> {
  // Counts VOIDED versions too: a withdrawn v2 must not let a later upload
  // become v2 again, or the history would read as if it had been rewritten.
  // A gate pass's slot is its own date and time; every other type's, its month.
  const latest = await db.storedDocument.findFirst({
    where: issuedAt ? { societyId, docType, issuedAt } : { societyId, docType, period, issuedAt: null },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  return (latest?.version ?? 0) + 1;
}

/** The hash of what actually landed, not of what the browser said it sent. */
async function sha256OfStoredObject(key: string): Promise<string> {
  const obj = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }));
  const bytes = await obj.Body!.transformToByteArray();
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * File a document against a society, with ADR-005's versioning
 * (`finalizeDocument`'s own `spec.context === "society"` branch, factored
 * out so a second write path — the live agreement's executed-scan upload —
 * can share it instead of silently bypassing it, which is what left every
 * society's agreement invisible on the portal Documents page: the executed
 * scan landed only on `Agreement.executedS3Key`, never as a `StoredDocument`
 * row, so the resident-facing page (which reads only `StoredDocument`) had
 * nothing to show. Two paths writing the same kind of row must not drift.
 */
export async function fileStoredDocumentForSociety(input: {
  societyId: string;
  docType: string;
  s3Key: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  period: string;
  actorId: string;
  /** Set for a type filed by its date and time (a gate pass). */
  issuedAt?: Date | null;
  /** Filed by a flow that already fixes its society and date from a record
   *  (a spare-light exchange's signed gate pass) — no review needed. */
  reviewedBy?: string | null;
}): Promise<{ error?: string; message?: string; documentId?: string; version?: number }> {
  const contentSha256 = await sha256OfStoredObject(input.s3Key);
  const issuedAt = input.issuedAt ?? null;

  const identical = await db.storedDocument.findFirst({
    where: {
      societyId: input.societyId,
      docType: input.docType,
      ...(issuedAt ? {} : { period: input.period }),
      contentSha256,
      voidedAt: null,
    },
    select: { version: true, issuedAt: true },
  });
  if (identical) {
    return {
      error: identical.issuedAt
        ? `That is the same file as the one already filed for ${formatDateTime(identical.issuedAt)} — nothing was filed.`
        : `That is the same file as version ${identical.version} already on record — nothing was filed.`,
    };
  }

  const version = await nextVersion(input.societyId, input.docType, input.period, issuedAt);
  const filed = await db.storedDocument.create({
    data: {
      docType: input.docType,
      societyId: input.societyId,
      period: input.period,
      issuedAt,
      version,
      contentSha256,
      s3Key: input.s3Key,
      // Shown under the naming rule (2026-12-04 for agreements, every filed
      // type 2026-12-09): the key's own last part, which follows it. The
      // uploader's name is kept beside it.
      fileName: isConventionallyNamed(input.docType) ? input.s3Key.split("/").pop() || input.fileName : input.fileName,
      originalFileName: input.fileName,
      documentDate: issuedAt,
      ...(input.reviewedBy ? { reviewedAt: new Date(), reviewedById: input.reviewedBy, reviewNote: "Filed from its own record" } : {}),
      contentType: input.contentType,
      byteSize: input.byteSize,
      uploadedById: input.actorId,
    },
  });
  logger.info("document.filed", {
    actorId: input.actorId,
    docTypeId: input.docType,
    societyId: input.societyId,
    version,
    documentId: filed.id,
  });
  return {
    documentId: filed.id,
    version,
    message:
      version === 1
        ? issuedAt
          ? `filed against the society for ${formatDateTime(issuedAt)}.`
          : "filed against the society."
        : `filed as version ${version}. Version ${version - 1} is kept as it was.`,
  };
}

const GATE_PASS_MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

export type GatePassCheck = {
  /** Null when nothing on the form could be matched to a real society. */
  societyId: string | null;
  /** The society's own name as written on the form — shown even when unmatched. */
  societyNameOnDocument: string;
  /** YYYY-MM-DD, or "" when the date could not be read. */
  date: string;
  /** True when EITHER the society or the date disagrees with what was chosen. */
  mismatch: boolean;
};

/**
 * Read the society name and date off an already-uploaded gate pass, and say
 * whether either disagrees with what the operator already chose (2026-10-14,
 * user-asked). Never writes anything — the form shows both readings and lets
 * the operator pick or simply retype the society/period fields it already
 * has, then file as normal. A zip (several scans in one file) or a Word
 * original has no single page to read, so this is skipped for those — the
 * upload proceeds exactly as it did before this existed.
 */
export async function extractGatePassFields(input: {
  s3Key: string;
  fileName: string;
  chosenSocietyId: string;
  chosenPeriod: string;
}): Promise<{ error?: string; check?: GatePassCheck }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!actor.permissions.includes("manage_pipeline")) {
    return { error: "Filing a gate pass needs the manage pipeline permission." };
  }
  const ext = extensionOf(input.fileName);
  const mimeType = ext ? GATE_PASS_MIME[ext] : undefined;
  if (!mimeType) return { error: "skip" }; // a .zip or .docx — nothing single-page to read.

  let bytes: Uint8Array;
  try {
    const obj = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: input.s3Key }));
    bytes = await obj.Body!.transformToByteArray();
  } catch {
    return { error: "The uploaded file could not be read back from storage." };
  }

  let extraction;
  try {
    extraction = await readGatePassWithRetry(bytes, mimeType);
  } catch (err) {
    logger.warn("gatepass.extraction_failed", { actorId: actor.id, s3Key: input.s3Key, message: String(err).slice(0, 300) });
    return { error: "Could not read the gate pass automatically — check the society and date by hand." };
  }

  const societies = await db.society.findMany({ select: { id: true, name: true } });
  const matched = proposeSociety(extraction.societyNameOnDocument.value, societies);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(extraction.date.value) ? extraction.date.value : "";
  const mismatch = gatePassMismatch({
    matchedSocietyId: matched?.id ?? null,
    readDate: date,
    chosenSocietyId: input.chosenSocietyId,
    chosenPeriod: input.chosenPeriod,
  });

  logger.info("gatepass.read", { actorId: actor.id, s3Key: input.s3Key, mismatch });
  return {
    check: {
      societyId: matched?.id ?? null,
      societyNameOnDocument: extraction.societyNameOnDocument.value,
      date,
      mismatch,
    },
  };
}

/**
 * Once the bytes are in S3, hand the file to the operation its type owns —
 * the same actions the dedicated screens call, not a second implementation.
 * Two paths writing the same rows drift, and the drift shows up as a record
 * that depends on which screen somebody used.
 */
export async function finalizeDocument(input: {
  docTypeId: string;
  contextId: string;
  s3Key: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  period?: string;
  issuedAt?: string;
}): Promise<{ error?: string; message?: string; href?: string }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  const spec = documentType(input.docTypeId);
  if (!spec || !spec.uploadHere) return { error: "That document type is not filed from here." };

  if (spec.context === "society") {
    let issued: Date | null = null;
    let period = input.period ?? "";
    if (spec.issuedAt) {
      const r = parseIssuedAt(input.issuedAt);
      if ("error" in r) return r;
      issued = r.at;
      period = r.period;
    }
    const filed = await fileStoredDocumentForSociety({
      societyId: input.contextId,
      docType: spec.id,
      s3Key: input.s3Key,
      fileName: input.fileName,
      contentType: input.contentType,
      byteSize: input.byteSize,
      period,
      issuedAt: issued,
      actorId: actor.id,
    });
    if (filed.error) return { error: filed.error };
    return {
      message: `${spec.label} ${filed.message}`,
      href: `/admin/societies/${input.contextId}`,
    };
  }

  const kycType: KycDocumentType =
    spec.id === "kycGstCertificate" ? "gst_certificate" : "electricity_bill";
  // KYC is a society fact (kyc-society.ts): the file is uploaded against the
  // SOCIETY and lands on its most recent deal's row, which every deal reads.
  const holder = await db.pipeline.findFirst({
    where: { societyId: input.contextId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!holder) return { error: "This society has no deal yet — log a lead first, then file its KYC documents." };
  const result = await recordKycDocument(holder.id, {
    type: kycType,
    s3Key: input.s3Key,
    fileName: input.fileName,
    receiptChannel: "in_person",
  });
  if (result && "error" in result && result.error) return { error: result.error };
  logger.info("document.filed", { actorId: actor.id, docTypeId: spec.id, societyId: input.contextId, pipelineId: holder.id });
  return {
    message: "Filed against the society — one document covers every deal — awaiting verification.",
    href: `/admin/pipeline/${holder.id}/kyc`,
  };
}


/**
 * Withdraw a version that should not have been filed.
 *
 * Soft, always. The bytes cannot be removed from S3 by this app's own
 * credentials, so a hard delete would tell the operator the file was gone
 * while it sat in the bucket — and a version that was filed and withdrawn is
 * itself a fact worth keeping. The version NUMBER is never reused either:
 * a later upload becomes the next number up, so the history reads as what
 * happened rather than as though it had been rewritten.
 */
export async function voidDocumentVersion(input: {
  documentId: string;
  reason: string;
}): Promise<{ error?: string; done?: true }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!actor.permissions.includes("manage_pipeline")) {
    return { error: "Withdrawing a document needs the manage pipeline permission." };
  }
  const reason = input.reason.trim();
  if (!reason) return { error: "Say why this version is being withdrawn." };

  const doc = await db.storedDocument.findUnique({ where: { id: input.documentId } });
  if (!doc) return { error: "That document is no longer on record." };
  if (doc.voidedAt) return { error: "That version has already been withdrawn." };

  await db.storedDocument.update({
    where: { id: doc.id },
    data: { voidedAt: new Date(), voidedById: actor.id, voidReason: reason },
  });
  logger.info("document.version_withdrawn", {
    actorId: actor.id,
    documentId: doc.id,
    docType: doc.docType,
    version: doc.version,
  });
  revalidatePath("/admin/documents");
  revalidatePath(`/admin/societies/${doc.societyId}`);
  return { done: true };
}

/**
 * Read a filed document with the model, and keep the proposal.
 *
 * Nothing is written to a circuit here — this only fills in
 * DocumentExtraction.proposed, which a person then reviews. The model's own
 * questions come back with it, unanswered.
 */
export async function readStoredDocument(documentId: string): Promise<{ error?: string; ok?: true }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!actor.permissions.includes("manage_pipeline")) {
    return { error: "Reading a document needs the manage pipeline permission." };
  }
  const doc = await db.storedDocument.findUnique({ where: { id: documentId } });
  if (!doc) return { error: "That document is no longer on record." };
  if (doc.voidedAt) return { error: "That version has been withdrawn." };
  if (!EXTRACTABLE_TYPES.has(doc.docType)) return { error: "There are no figures to read out of that document type." };
  // A .docx is a ZIP of XML, not a page the model can look at. It is accepted
  // for the record — sometimes it is the only copy — but reading figures out
  // of it needs the PDF or a scan.
  if (/word|officedocument/.test(doc.contentType) || doc.fileName.toLowerCase().endsWith(".docx")) {
    return {
      error:
        "This is the Word original, which is kept but cannot be read for figures. File the PDF or a scan of the same document and read that.",
    };
  }

  try {
    const obj = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: doc.s3Key }));
    const bytes = await obj.Body!.transformToByteArray();
    const proposed = await extractDocument({
      base64: Buffer.from(bytes).toString("base64"),
      mimeType: doc.contentType || "application/pdf",
    });
    await db.documentExtraction.upsert({
      where: { documentId: doc.id },
      create: { documentId: doc.id, status: "proposed", proposed, extractedAt: new Date() },
      update: { status: "proposed", proposed, modelError: null, extractedAt: new Date() },
    });
    // The span the document states, kept beside the filing month — a demo's
    // phases can be months apart and one phase can straddle a month end, so
    // the slot it is filed under was never going to describe it.
    const asDate = (v: string) => {
      const d = new Date(`${v}T00:00:00.000Z`);
      return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) ? d : null;
    };
    const from = asDate(proposed.periodStart);
    const to = asDate(proposed.periodEnd);
    if (from || to) {
      await db.storedDocument.update({ where: { id: doc.id }, data: { coversFrom: from, coversTo: to } });
    }
    logger.info("document.read", {
      actorId: actor.id,
      documentId: doc.id,
      fixtures: proposed.fixtures.length,
      readings: proposed.dailyReadings.length,
      questions: proposed.clarifications.length,
    });
    revalidatePath(`/admin/documents/${doc.id}`);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.documentExtraction.upsert({
      where: { documentId: doc.id },
      create: { documentId: doc.id, status: "failed", modelError: message },
      update: { status: "failed", modelError: message },
    });
    logger.warn("document.read_failed", { actorId: actor.id, documentId: doc.id, error: message });
    return { error: `Could not read that document: ${message}` };
  }
}

export type ConfirmedFixture = {
  label: string;
  count: number;
  watts: number;
  hoursPerDay: number;
  /** False means it shares the circuit but was not part of the retrofit. */
  retrofitted: boolean;
  /**
   * The catalogued device this fixture IS, chosen by the operator from the
   * list. Only when this is absent does a new device get proposed — a report
   * saying "Tube lights" was creating a second entry beside the catalog's
   * "Tube light 20W" (user-reported 2026-08-26), and two device types for one
   * fixture are two answers to what a circuit should be drawing.
   */
  deviceTypeId?: string;
};

/**
 * Build the circuit the report describes.
 *
 * This is the backfill path for a society commissioned before this system
 * existed: there is no survey to have selected the circuit (FEAT-007), so the
 * report is the record it comes from instead. What is NOT invented here: no
 * baseline, no benchmark, no meter dates. Those come from the readings, which
 * go through CON-45's review like any other — a figure printed in a report is
 * evidence of what happened, not evidence this system can recompute.
 *
 * A fixture the catalog does not have is PROPOSED rather than created
 * outright, so its wattage lands in operations' queue exactly as one typed by
 * a surveyor would.
 */
export async function createCircuitFromDocument(input: {
  documentId: string;
  lightType: string;
  /** Where on site — the operator's words, not the file's name. */
  location?: string;
  /** Who to ask for at the society, when a deal has to be created for it. */
  contactName?: string;
  representedLightCount: number;
  fixtures: ConfirmedFixture[];
  /** The operator's answers to the model's questions, kept with the record. */
  answers: Record<string, string>;
}): Promise<{
  error?: string;
  circuitId?: string;
  proposedTypes?: string[];
  /** The circuit this report duplicates — so the refusal can link to it. */
  existingCircuitId?: string;
}> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!actor.permissions.includes("manage_survey")) {
    return { error: "Creating a circuit is a field-survey action." };
  }

  const doc = await db.storedDocument.findUnique({
    where: { id: input.documentId },
    include: { society: { select: { name: true } } },
  });
  if (!doc || doc.voidedAt) return { error: "That document is no longer on record." };

  const lightType = input.lightType.trim();
  if (!lightType) return { error: "Say which light type this circuit represents." };
  const usable = input.fixtures.filter((f) => f.count > 0 && f.watts > 0 && f.hoursPerDay > 0);
  if (usable.length === 0) return { error: "Record at least one fixture line — the inventory is what everything downstream compares against." };
  const metered = usable.filter((f) => f.retrofitted).reduce((n, f) => n + f.count, 0);
  if (metered === 0) return { error: "At least one fixture has to be the one being retrofitted." };
  // The full installation, not counting this circuit's own (demo) lights (2026-09-27).
  const fullRefusal = refuseFullInstallationCount(input.representedLightCount);
  if (fullRefusal) return { error: fullRefusal };

  // A second report of a circuit the society already has (2026-08-26). Checked
  // here, on the server, before anything is written — the client cannot see
  // the other circuits and must not be trusted about them either.
  const existing = await db.circuit.findMany({
    where: { societyId: doc.societyId, serviceLine: "lighting", voidedAt: null },
    select: {
      id: true,
      lightType: true,
      meteredLightCount: true,
      location: true,
      eligibilityChecklist: true,
    },
  });
  const dup = findDuplicateCircuit(
    { lightType, meteredLightCount: metered, period: doc.period },
    existing.map((c) => ({
      id: c.id,
      lightType: c.lightType,
      meteredLightCount: c.meteredLightCount,
      location: c.location,
      sourcePeriod: (c.eligibilityChecklist as { period?: string } | null)?.period ?? null,
    })),
  );
  if (dup) {
    logger.warn("document.circuit_duplicate_refused", {
      actorId: actor.id,
      documentId: doc.id,
      societyId: doc.societyId,
      existingCircuitId: dup.duplicate.id,
      lightType,
      metered,
    });
    return { error: dup.reason, existingCircuitId: dup.duplicate.id };
  }

  // Match the catalog by name; propose what is missing rather than inventing
  // a catalog entry nobody approved.
  const proposedTypes: string[] = [];
  const lineTypeIds: string[] = [];
  for (const f of usable) {
    const name = f.label.trim();
    let type = f.deviceTypeId
      ? await db.deviceType.findFirst({
          where: { id: f.deviceTypeId, role: "original", deletedAt: null, status: { in: ["approved", "proposed"] } },
        })
      : await db.deviceType.findFirst({
          where: { name: { equals: name, mode: "insensitive" }, role: "original", deletedAt: null },
        });
    if (!type) {
      type = await db.deviceType.create({
        data: {
          name,
          role: "original",
          defaultWattage: f.watts,
          status: "proposed",
          inCatalog: false,
          proposedById: actor.id,
          proposedNote: `Read from ${doc.fileName}`,
        },
      });
      proposedTypes.push(name);
    }
    lineTypeIds.push(type.id);
  }

  const circuit = await db.$transaction(async (tx) => {
    const primary = usable.find((f) => f.retrofitted)!;

    // A circuit belongs to a survey, and a survey to a deal (CON-24). These
    // societies have neither — the deal happened before the system existed —
    // and leaving the circuit unattached is what left the survey link
    // pointing nowhere. So the deal and its survey are created, marked as
    // backfilled, rather than the circuit floating free (the user's call,
    // 2026-08-26).
    //
    // What is NOT invented: no commercial terms. A Pipeline holds a contact,
    // a date and an owner — operational facts — and the owner is honestly the
    // person doing the backfill. An Offer, by contrast, carries the revenue
    // share and the rate a bill is computed from, so it is not created here;
    // that comes from the agreement, which states them.
    // FEAT-039-AC-1 — engaging a society on a service line is what a deal
    // IS, so the row that records it is created alongside the deal. The lead
    // path has done this since the same gap was found there; the backfill
    // paths did not, so a society with two commissioned circuits still read
    // "Lighting · Not enrolled" (user-reported 2026-08-26).
    await tx.engagement.upsert({
      where: { societyId_serviceLine: { societyId: doc.societyId, serviceLine: "lighting" } },
      update: {},
      create: { societyId: doc.societyId, serviceLine: "lighting" },
    });

    // Backfill targets a pre-system society, which has one lighting deal;
    // if parts exist (CON-24 as amended), the OLDEST deal is the original
    // installation the paper describes — and the pick is deterministic.
    let pipeline = await tx.pipeline.findFirst({
      where: { societyId: doc.societyId, serviceLine: "lighting" },
      orderBy: { createdAt: "asc" },
    });
    if (!pipeline) {
      pipeline = await tx.pipeline.create({
        data: {
          societyId: doc.societyId,
          serviceLine: "lighting",
          // Already signed and running — that is what a backfill means.
          stage: "agreed",
          contactName: input.contactName?.trim() || doc.society.name,
          // The document's own period, which the operator chose (INV-04) —
          // NOT a meeting anyone attended. Said so in the notes rather than
          // presented as history.
          meetingDate: new Date(`${doc.period}-01T00:00:00.000Z`),
          salesOwnerId: actor.id,
          loggedById: actor.id,
          notes: `Backfilled from ${doc.fileName}. This deal predates the system: the date above is the document's period, not a meeting, and no commercial terms are recorded here — those come from the agreement.`,
        },
      });
    }
    const survey =
      (await tx.siteSurvey.findUnique({ where: { pipelineId: pipeline.id } })) ??
      (await tx.siteSurvey.create({ data: { pipelineId: pipeline.id } }));
    const created = await tx.circuit.create({
      data: {
        societyId: doc.societyId,
        siteSurveyId: survey.id,
        serviceLine: "lighting",
        lightType,
        name: await initialCircuitName(tx, survey.id, input.location, lightType),
        // The area the operator gave, not the filename. A file name in the
        // location field reads as a place and is not one (user-reported
        // 2026-08-26); the document's own provenance is on every device line.
        location: input.location?.trim() || null,
        meteredLightCount: metered,
        representedLightCount: input.representedLightCount,
        // The circuit's headline wattage is the retrofitted fixture's — the
        // one the saving is attributable to.
        wattage: primary.watts,
        // CON-10 metadata, taken from the fixture being retrofitted rather
        // than left blank when the document plainly states it.
        workingHours: primary.hoursPerDay,
        // CON-16's checklist decides whether to RUN a demo. This circuit's
        // demo happened years ago — re-litigating its eligibility would be
        // asking whether to do something already done, and it would send the
        // operator to a survey page that does not exist for a circuit no
        // survey produced. Recorded as not assessed, and why.
        eligibilityChecklist: {
          source: doc.fileName,
          // The month the source document was filed under, so a later report
          // of the same circuit can say the two describe the same period.
          period: doc.period,
          note: "Commissioned before this system existed — eligibility was never assessed, and is not re-assessed for a circuit already in service.",
        },
        state: "eligible",
        createdById: actor.id,
      },
    });
    await tx.circuitDevice.createMany({
      data: usable.map((f, i) => ({
        circuitId: created.id,
        deviceTypeId: lineTypeIds[i],
        count: f.count,
        wattage: f.watts,
        hoursPerDay: f.hoursPerDay,
        excludedFromCalculation: !f.retrofitted,
        // Reconstructed from paper, not captured on site — INV-02 means the
        // difference has to be visible rather than assumed.
        historical: true,
        historicalNote: `Read from ${doc.fileName}`,
        recordedById: actor.id,
      })),
    });
    await nameDealAfterFirstCircuit(tx, survey.id);
    await tx.documentExtraction.update({
      where: { documentId: doc.id },
      data: {
        status: "confirmed",
        confirmed: { lightType, representedLightCount: input.representedLightCount, fixtures: usable, answers: input.answers },
        confirmedAt: new Date(),
        confirmedById: actor.id,
      },
    });
    return created;
  });

  logger.info("document.circuit_created", {
    actorId: actor.id,
    documentId: doc.id,
    circuitId: circuit.id,
    metered,
    excluded: usable.filter((f) => !f.retrofitted).length,
    proposedTypes,
  });
  revalidatePath(`/admin/societies/${doc.societyId}/circuits`);
  revalidatePath(`/admin/documents/${doc.id}`);
  return { circuitId: circuit.id, proposedTypes };
}

export type AgreementTerms = {
  /** The SOCIETY's share of the saving. Offer.revenueSharePct means this. */
  societySharePct: number;
  tolerancePct: number;
  unitElectricityRate: number;
  termMonths: number;
  contractedLightCount: number;
  /** The saving the fee is a share of, as the agreement states it. */
  benchmarkPct: number;
  /**
   * YYYY-MM-DD — when the agreement was SIGNED. Not when the term starts:
   * installation can take weeks after signing (the user's correction,
   * 2026-08-26).
   */
  executedOn: string;
  /**
   * YYYY-MM-DD — when installation completed AND the society approved it,
   * which is when the term actually begins. The contract runs from this, and
   * the system's live path agrees: CON-22 starts billing from the completion
   * certificate the society signs, never from the agreement.
   *
   * OPTIONAL, because it comes from the operator's own records rather than
   * the document (the user's call, 2026-08-26) and may not be to hand. Left
   * out, the agreement is recorded and no contract is created — a contract
   * with no start date is not a contract anyone can bill against, and
   * inventing one to fill the column would be worse than its absence.
   */
  termStart?: string;
  contactName?: string;
};

/**
 * Backfill a contract from the agreement that created it.
 *
 * These societies were signed years before this system existed, so the deal,
 * the offer, the agreement and the contract are all created here from what
 * the document actually states — which is the whole point: the alternative
 * was defaulting the commercial terms, and a defaulted revenue share is
 * invented money in the record a bill is computed against (INV-02).
 *
 * `revenueSharePct` is the SOCIETY's share — 58 in CON-11's worked example.
 * Hyde Park's agreement states FirsThing's ("35% of the energy savings"), so
 * the two are separate fields all the way from extraction to this call, and
 * the caller passes the society's. This project has shipped that inversion
 * twice; a bare percentage is never accepted anywhere in the chain.
 */
export async function createContractFromAgreement(input: {
  documentId: string;
  terms: AgreementTerms;
}): Promise<{ error?: string; contractId?: string }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!actor.permissions.includes("manage_pipeline")) {
    return { error: "Recording a contract is a sales action (Manage pipeline)." };
  }

  const doc = await db.storedDocument.findUnique({
    where: { id: input.documentId },
    include: { society: { select: { id: true, name: true } } },
  });
  if (!doc || doc.voidedAt) return { error: "That document is no longer on record." };
  if (doc.docType !== "agreement") return { error: "Only an executed agreement produces a contract." };

  const t = input.terms;
  const bad = (m: string) => ({ error: m });
  if (!(t.societySharePct > 0 && t.societySharePct < 100)) {
    return bad("The society's share must be between 0 and 100 — and it is the SOCIETY's share, not FirsThing's.");
  }
  if (!(t.tolerancePct > 0 && t.tolerancePct <= 50)) return bad("Tolerance must be between 0 and 50%.");
  if (!(t.unitElectricityRate > 0)) return bad("Give the electricity rate the agreement uses, in ₹/kWh.");
  if (!Number.isInteger(t.termMonths) || t.termMonths <= 0) return bad("Term must be a whole number of months.");
  if (!Number.isInteger(t.contractedLightCount) || t.contractedLightCount <= 0) {
    return bad("Give the number of lights the agreement contracts for.");
  }
  if (!(t.benchmarkPct > 0 && t.benchmarkPct < 100)) return bad("The agreed saving must be between 0 and 100%.");
  const executedOn = new Date(`${t.executedOn}T00:00:00.000Z`);
  if (Number.isNaN(executedOn.getTime())) return bad("Give the date the agreement was signed, as YYYY-MM-DD.");
  let termStart: Date | null = null;
  if (t.termStart) {
    termStart = new Date(`${t.termStart}T00:00:00.000Z`);
    if (Number.isNaN(termStart.getTime())) return bad("Give the date the term started as YYYY-MM-DD.");
    if (termStart.getTime() < executedOn.getTime()) {
      // The term cannot begin before the agreement that creates it.
      return bad("The term cannot start before the agreement was signed — installation follows signing, not the other way round.");
    }
  }

  const existing = await db.contract.findFirst({
    where: { societyId: doc.societyId, serviceLine: "lighting" },
    select: { id: true },
  });
  if (existing) {
    return bad(`${doc.society.name} already has a lighting contract on the system — amend that one rather than creating a second.`);
  }

  const termEnd = termStart ? new Date(termStart) : null;
  if (termEnd) termEnd.setUTCMonth(termEnd.getUTCMonth() + t.termMonths);

  // One entry describing the contracted scope. Per-circuit benchmarks fill in
  // as circuits are backfilled from their own reports; what is recorded here
  // is what the agreement itself says, and nothing more.
  const circuitTerms = [
    {
      scope: "As contracted",
      lightCount: t.contractedLightCount,
      benchmarkSavingsPct: t.benchmarkPct,
      source: doc.fileName,
    },
  ];

  const contract = await db.$transaction(async (tx) => {
    // Same rule as the circuit backfill: the deal and the engagement are the
    // same fact recorded twice, so neither path may create one without the other.
    await tx.engagement.upsert({
      where: { societyId_serviceLine: { societyId: doc.societyId, serviceLine: "lighting" } },
      update: {},
      create: { societyId: doc.societyId, serviceLine: "lighting" },
    });

    // Same deterministic pick as the circuit backfill above.
    let pipeline = await tx.pipeline.findFirst({
      where: { societyId: doc.societyId, serviceLine: "lighting" },
      orderBy: { createdAt: "asc" },
    });
    if (!pipeline) {
      pipeline = await tx.pipeline.create({
        data: {
          societyId: doc.societyId,
          serviceLine: "lighting",
          // Billing only once the term has actually started.
          stage: termStart ? "active_billing" : "agreed",
          contactName: t.contactName?.trim() || doc.society.name,
          meetingDate: executedOn,
          salesOwnerId: actor.id,
          loggedById: actor.id,
          notes: `Backfilled from ${doc.fileName}. This deal predates the system; every commercial figure below is read from that document, not defaulted.`,
        },
      });
    } else if (termStart) {
      await tx.pipeline.update({ where: { id: pipeline.id }, data: { stage: "active_billing" } });
    }

    const offer = await tx.offer.create({
      data: {
        pipelineId: pipeline.id,
        version: 1,
        status: "accepted",
        // The saving is the one the agreement fixes, not one this system
        // measured — CON-20's own distinction.
        benchmarkSource: "negotiated_fixed",
        circuitTerms,
        tolerancePct: t.tolerancePct,
        revenueSharePct: t.societySharePct,
        unitElectricityRate: t.unitElectricityRate,
        termMonths: t.termMonths,
        issuedAt: executedOn,
        issuedById: actor.id,
        respondedAt: executedOn,
      },
    });

    await syncAgreementKwhPerLight(tx, pipeline.id);

    const agreement = await tx.agreement.create({
      data: {
        pipelineId: pipeline.id,
        offerId: offer.id,
        preparedAt: executedOn,
        preparedById: actor.id,
        // Printed, notarised and signed are left null: this system did not
        // witness them, and stamping dates on acts nobody recorded would be
        // inventing history. The executed copy itself is what we have.
        // The signature date, which is NOT the term start.
        signedAt: executedOn,
        executedS3Key: doc.s3Key,
        executedFileName: doc.fileName,
        uploadedAt: doc.uploadedAt,
        uploadedById: doc.uploadedById,
      },
    });

    // Confirming the document is about its TERMS having been read and
    // accepted, which has happened by this point either way. It used to sit
    // after the early return below, so an agreement recorded with the term
    // start skipped — the normal case — stayed "Needs review" forever with
    // nothing left to review.
    await tx.documentExtraction.updateMany({
      where: { documentId: doc.id },
      data: { status: "confirmed", confirmed: t, confirmedAt: new Date(), confirmedById: actor.id },
    });

    if (!termStart || !termEnd) {
      // The agreement is on record with its terms; the contract waits for the
      // date it runs from. Nothing here is lost — startContractTerm picks it
      // up from the same offer.
      return null;
    }

    const created = await tx.contract.create({
      data: {
        pipelineId: pipeline.id,
        societyId: doc.societyId,
        serviceLine: "lighting",
        agreementId: agreement.id,
        status: "active",
        termStart,
        termEnd,
        activatedAt: termStart,
        activatedById: actor.id,
      },
    });

    await tx.contractTermVersion.create({
      data: {
        contractId: created.id,
        version: 1,
        effectiveFrom: termStart,
        benchmarkSource: "negotiated_fixed",
        tolerancePct: t.tolerancePct,
        revenueSharePct: t.societySharePct,
        unitElectricityRate: t.unitElectricityRate,
        circuitBenchmarks: circuitTerms,
        recordedById: actor.id,
      },
    });

    return created;
  });

  logger.info("document.agreement_backfilled", {
    actorId: actor.id,
    documentId: doc.id,
    contractId: contract?.id ?? null,
    societySharePct: t.societySharePct,
    termMonths: t.termMonths,
  });
  revalidatePath(`/admin/societies/${doc.societyId}`);
  revalidatePath(`/admin/documents/${doc.id}`);
  return { contractId: contract?.id };
}

/**
 * The term start, recorded later.
 *
 * Skipping it at backfill is normal: it is the day installation finished and
 * the society approved, which lives in the operator's own records rather than
 * in the agreement. This creates the contract the agreement was always going
 * to produce, from the offer already stored — no term is retyped, so the
 * figures cannot drift between the two steps.
 */
export async function startContractTerm(input: {
  documentId: string;
  termStart: string;
}): Promise<{ error?: string; contractId?: string }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!actor.permissions.includes("manage_pipeline")) {
    return { error: "Starting a contract term is a sales action (Manage pipeline)." };
  }
  const doc = await db.storedDocument.findUnique({ where: { id: input.documentId } });
  if (!doc || doc.voidedAt) return { error: "That document is no longer on record." };

  const agreement = await db.agreement.findFirst({
    where: { pipeline: { societyId: doc.societyId, serviceLine: "lighting" } },
    include: { offer: true, contract: { select: { id: true } }, pipeline: { select: { id: true } } },
  });
  if (!agreement) return { error: "Record the agreement's terms first." };
  if (agreement.contract) return { error: "This agreement's term has already started." };

  const termStart = new Date(`${input.termStart}T00:00:00.000Z`);
  if (Number.isNaN(termStart.getTime())) return { error: "Give the date the term started as YYYY-MM-DD." };
  if (agreement.signedAt && termStart.getTime() < agreement.signedAt.getTime()) {
    return { error: "The term cannot start before the agreement was signed." };
  }
  const termEnd = new Date(termStart);
  termEnd.setUTCMonth(termEnd.getUTCMonth() + agreement.offer.termMonths);

  const contract = await db.$transaction(async (tx) => {
    const created = await tx.contract.create({
      data: {
        pipelineId: agreement.pipelineId,
        societyId: doc.societyId,
        serviceLine: "lighting",
        agreementId: agreement.id,
        status: "active",
        termStart,
        termEnd,
        activatedAt: termStart,
        activatedById: actor.id,
      },
    });
    await tx.contractTermVersion.create({
      data: {
        contractId: created.id,
        version: 1,
        effectiveFrom: termStart,
        benchmarkSource: agreement.offer.benchmarkSource,
        tolerancePct: agreement.offer.tolerancePct,
        // Taken from the stored offer, never retyped — the figures cannot
        // drift between recording the agreement and starting its term.
        revenueSharePct: agreement.offer.revenueSharePct,
        unitElectricityRate: agreement.offer.unitElectricityRate,
        circuitBenchmarks: agreement.offer.circuitTerms ?? [],
        recordedById: actor.id,
      },
    });
    await tx.pipeline.update({ where: { id: agreement.pipelineId }, data: { stage: "active_billing" } });
    return created;
  });

  logger.info("document.contract_term_started", {
    actorId: actor.id,
    documentId: doc.id,
    contractId: contract.id,
    termStart: input.termStart,
  });
  revalidatePath(`/admin/societies/${doc.societyId}`);
  revalidatePath(`/admin/documents/${doc.id}`);
  return { contractId: contract.id };
}
