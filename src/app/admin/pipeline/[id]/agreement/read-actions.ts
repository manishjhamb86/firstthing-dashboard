"use server";

import { GetObjectCommand } from "@aws-sdk/client-s3";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { resolveAdmin } from "@/lib/admin-permissions";
import { isSuperAdmin } from "@/lib/super-admin";
import { s3, S3_BUCKET } from "@/lib/s3";
import { extractAgreement } from "@/lib/agreement-extract";
import { readWithOneRetry } from "@/lib/gemini-models";
import { correctAcceptedOfferTerms } from "../offer/actions";
import { setLateFeeTerms } from "./actions";

/**
 * Read the signed agreement with AI and hold what was read for a person to
 * confirm (2026-12-04, user-asked: "read and put in a temp field, show the
 * data and ask to confirm; once confirmed save permanently"). Correcting an
 * accepted offer's terms is the main admin account's act, so reading for it
 * is too.
 */
export async function readAgreementTerms(pipelineId: string): Promise<{ error?: string; ok?: true }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!isSuperAdmin(actor.email)) {
    logger.warn("agreement.read_refused", { actorId: actor.id, pipelineId, reason: "not_super_admin" });
    return { error: "Reading the agreement into its terms is restricted to the main admin account." };
  }
  const agreement = await db.agreement.findUnique({ where: { pipelineId }, select: { id: true, executedS3Key: true } });
  if (!agreement?.executedS3Key) return { error: "Upload the signed agreement first — there is nothing to read." };
  // A scanned agreement can take minutes to read — longer than the proxy in
  // front of the app waits for a request — so the read runs after the
  // response, and the page shows "Reading…" until it lands.
  await db.agreement.update({
    where: { id: agreement.id },
    data: { termsExtraction: { status: "reading", startedAt: new Date().toISOString() }, termsExtractedAt: null, termsExtractedById: actor.id },
  });
  const key = agreement.executedS3Key;
  after(async () => {
    try {
      const obj = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }));
      const bytes = await obj.Body!.transformToByteArray();
      const mimeType = key.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg";
      const read = await readWithOneRetry(() => extractAgreement({ base64: Buffer.from(bytes).toString("base64"), mimeType }));
      await db.agreement.update({ where: { id: agreement.id }, data: { termsExtraction: read as never, termsExtractedAt: new Date() } });
      logger.info("agreement.terms_read", { actorId: actor.id, pipelineId, areas: read.areas.length, questions: read.clarifications.length });
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      logger.error("agreement.read_failed", { actorId: actor.id, pipelineId, error: raw });
      const error = /quota|rate|429|exhausted/i.test(raw)
        ? "The document reader is busy or out of its daily allowance — try again in a minute, or correct the terms by hand."
        : "The agreement could not be read. Try again, or correct the terms by hand.";
      await db.agreement.update({ where: { id: agreement.id }, data: { termsExtraction: { status: "failed", error } } });
    }
  });
  revalidatePath(`/admin/pipeline/${pipelineId}/agreement`);
  return { ok: true };
}

/** Throw the reading away without saving anything. */
export async function discardAgreementReading(pipelineId: string): Promise<{ error?: string; ok?: true }> {
  const actor = await resolveAdmin();
  if (!actor || !isSuperAdmin(actor.email)) return { error: "Restricted to the main admin account." };
  await db.agreement.updateMany({ where: { pipelineId }, data: { termsExtraction: Prisma.DbNull, termsExtractedAt: null, termsExtractedById: null } });
  logger.info("agreement.terms_reading_discarded", { actorId: actor.id, pipelineId });
  revalidatePath(`/admin/pipeline/${pipelineId}/agreement`);
  return { ok: true };
}

export type ConfirmedTerms = {
  circuits: { circuitId: string; agreedLightCount: number; agreedSavingsPct: number; preInstallKwhPerMonth: number | null }[];
  unitElectricityRate: number;
  pricingModel: "revenue_share" | "lump_sum";
  firsthingSharePct: number | null;
  lumpSumMonthlyFee: number | null;
  tolerancePct: number;
  termMonths: number;
  spareStockCount: number;
  lateFeePct: number | null;
  lateFeeAfterMonths: number;
};

/**
 * Save the confirmed terms permanently: into the accepted offer (and the
 * contract's terms in force) through the same correction the agreement page
 * offers by hand, and the contract's late fee. Then the reading is cleared.
 */
export async function confirmAgreementTerms(pipelineId: string, terms: ConfirmedTerms): Promise<{ error?: string; ok?: true }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!isSuperAdmin(actor.email)) {
    logger.warn("agreement.confirm_refused", { actorId: actor.id, pipelineId, reason: "not_super_admin" });
    return { error: "Confirming the agreement's terms is restricted to the main admin account." };
  }
  const agreement = await db.agreement.findUnique({ where: { pipelineId }, select: { termsExtractedAt: true, executedFileName: true, offer: { select: { id: true, status: true } } } });
  if (!agreement?.termsExtractedAt) return { error: "There is no reading to confirm — read the agreement first." };
  if (!agreement.offer || agreement.offer.status !== "accepted") return { error: "There is no accepted offer to record the terms in." };
  const reason = `Read from the signed agreement (${agreement.executedFileName ?? "executed copy"}) and confirmed by ${actor.email}`;
  const offer = await correctAcceptedOfferTerms(pipelineId, agreement.offer.id, {
    circuits: terms.circuits,
    unitElectricityRate: terms.unitElectricityRate,
    pricingModel: terms.pricingModel,
    firsthingSharePct: terms.firsthingSharePct,
    lumpSumMonthlyFee: terms.lumpSumMonthlyFee,
    tolerancePct: terms.tolerancePct,
    termMonths: terms.termMonths,
    spareStockCount: terms.spareStockCount,
    reason,
  });
  if (offer.error) return { error: offer.error };
  const contract = await db.contract.findUnique({ where: { pipelineId }, select: { lateFeePct: true, lateFeeAfterMonths: true } });
  if (contract && (contract.lateFeePct !== terms.lateFeePct || contract.lateFeeAfterMonths !== terms.lateFeeAfterMonths)) {
    const lf = await setLateFeeTerms(pipelineId, { pct: terms.lateFeePct, afterMonths: terms.lateFeeAfterMonths, reason });
    if (lf.error) return { error: `The offer's terms were saved, but the late fee was not: ${lf.error}` };
  }
  await db.agreement.updateMany({ where: { pipelineId }, data: { termsExtraction: Prisma.DbNull, termsExtractedAt: null, termsExtractedById: null } });
  logger.info("agreement.terms_confirmed", { actorId: actor.id, pipelineId });
  revalidatePath(`/admin/pipeline/${pipelineId}/agreement`);
  return { ok: true };
}
