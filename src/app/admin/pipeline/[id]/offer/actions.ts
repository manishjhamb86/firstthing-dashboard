"use server";

import { syncAgreementKwhPerLight } from "@/lib/agreement-kwh";
import { revalidatePath } from "next/cache";
import type { BenchmarkSource } from "@prisma/client";
import { db } from "@/lib/db";
import { generateDemoReportInternal } from "../report/actions";
import { requireAdminPermission } from "@/lib/admin-permissions";
import { logger } from "@/lib/logger";
import { rederiveInvoiceMonthsAfterRescale } from "@/lib/invoice-rederive";
import {
  ALLOWED_TOLERANCE_PCT,
  BENCHMARK_MAX_PCT,
  BENCHMARK_MIN_PCT,
  OFFER_BLOCKER_MESSAGE,
  termPricedLights,
  type OfferCircuitTerm,
  type PricingModel,
} from "@/lib/offer";
import {
  defaultPreInstallBasis,
  deriveWorksheet,
  refuseWorksheet,
  WORKSHEET_BLOCKER_MESSAGE,
  type PreInstallBasis,
  type WorksheetCircuitInput,
} from "@/lib/offer-worksheet";
import { offerBaseRows, worksheetInputsFromTerms } from "@/lib/offer-base";
import { applyOfferPopulation } from "@/lib/offer-population";
import { resolveAdmin } from "@/lib/admin-permissions";
import { isOperations } from "@/lib/admin-teams";
import { refuseOrderedDate } from "@/lib/step-dates";
import { isSuperAdmin } from "@/lib/super-admin";
import { logChange } from "@/lib/change-log";
import { resyncCircuitFigures } from "@/lib/circuit-figures";

// FEAT-027-AC-4 / FEAT-028-AC-4 — offer work is PER-01/PER-07's. Both hold
// manage_pipeline; the PER-01 proxy (both permissions) would wrongly exclude
// a pure PER-07 sales account, which FEAT-027 explicitly names as an actor.
async function requireOfferActor() {
  return requireAdminPermission("manage_pipeline");
}

export type OfferCircuitInput = {
  circuitId: string;
  /** Lights to install as per the agreement — the population the fee is priced on. Omitted = the circuit's current represented count. */
  agreedLightCount?: number;
  /** The benchmark the offer carries — the demo's figure unless negotiated. */
  agreedBenchmarkSavingsPct: number;
  /** Where the pre-install consumption comes from. Omitted = the higher of demo and theoretical. */
  preInstallBasis?: PreInstallBasis;
  /** The theoretical basis's inputs — omitted = the circuit's own load figures. */
  wattagePerLight?: number | null;
  hoursPerDay?: number | null;
  /** The custom basis: kWh/day for the agreed lights, typed. */
  preInstallKwhPerDay?: number | null;
};

/**
 * The worksheet's inputs (2026-09-15). Everything else on the offer — the
 * pre-install consumption, the projected saving in kWh and rupees, the
 * society's share — is DERIVED from these on the server through
 * offer-worksheet.ts; the browser's preview is never trusted.
 */
export type OfferTermInput = {
  benchmarkSource: BenchmarkSource;
  tolerancePct: number;
  pricingModel: PricingModel;
  circuits: OfferCircuitInput[];
  unitElectricityRate: number;
  /** ₹/month payable to FirsThing. */
  monthlyFee: number;
  termMonths: number;
  spareStockCount: number;
  exclusions: string;
  amcTerms: string;
};

type Built =
  | { error: string; reason: string; data?: undefined }
  | {
      error?: undefined;
      reason?: undefined;
      data: {
        benchmarkSource: BenchmarkSource;
        circuitTerms: OfferCircuitTerm[];
        tolerancePct: number;
        pricingModel: PricingModel;
        revenueSharePct: number | null;
        lumpSumMonthlyFee: number | null;
        unitElectricityRate: number;
        termMonths: number;
        spareStockCount: number;
        exclusions: string[];
        amcTerms: { summary: string } | undefined;
        projectedMonthlyFee: number;
        projectedSavedKwhPerMonth: number;
        projectedSavedValue: number;
        demoReportId: string | null;
      };
    };

/**
 * Turn the worksheet's inputs into the record an offer stores, from the
 * pipeline's own base rows. One function for generate, edit and counter, so
 * the three cannot derive the same figures differently.
 */
async function buildOfferRecord(pipelineId: string, input: OfferTermInput): Promise<Built> {
  const base = await offerBaseRows(pipelineId);
  if (input.benchmarkSource === "measured" && !base.demoReportId) {
    return { error: OFFER_BLOCKER_MESSAGE["no-demo-report"], reason: "no-demo-report" };
  }
  if (!ALLOWED_TOLERANCE_PCT.includes(input.tolerancePct)) {
    return { error: OFFER_BLOCKER_MESSAGE["invalid-tolerance"], reason: "invalid-tolerance" };
  }
  if (!Number.isInteger(input.termMonths) || input.termMonths <= 0) {
    return { error: OFFER_BLOCKER_MESSAGE["invalid-term"], reason: "invalid-term" };
  }

  const byId = new Map(input.circuits.map((c) => [c.circuitId, c]));
  const rows: WorksheetCircuitInput[] = base.rows.map((r) => {
    const c = byId.get(r.circuitId);
    const partial = {
      circuitId: r.circuitId,
      lightType: r.lightType,
      location: r.location,
      meteredLightCount: r.meteredLightCount,
      preInstallBaseline: r.preInstallBaseline,
      demoBenchmarkSavingsPct: r.demoBenchmarkSavingsPct,
      benchmarkOverridePct: r.benchmarkOverridePct,
      agreedLightCount: c?.agreedLightCount ?? r.representedLightCount,
      demoLightCount: r.demoLightCount,
      agreedBenchmarkSavingsPct: c?.agreedBenchmarkSavingsPct ?? r.demoBenchmarkSavingsPct ?? NaN,
      wattagePerLight: c?.wattagePerLight ?? r.wattagePerLight,
      hoursPerDay: c?.hoursPerDay ?? r.hoursPerDay,
      preInstallKwhPerDayOverride: c?.preInstallKwhPerDay ?? null,
    };
    return { ...partial, preInstallBasis: c?.preInstallBasis ?? defaultPreInstallBasis(partial) };
  });
  const ws = deriveWorksheet({ circuits: rows, unitElectricityRate: input.unitElectricityRate, monthlyFee: input.monthlyFee });
  const blocker = refuseWorksheet(ws, { benchmarkMinPct: BENCHMARK_MIN_PCT, benchmarkMaxPct: BENCHMARK_MAX_PCT });
  if (blocker) return { error: WORKSHEET_BLOCKER_MESSAGE[blocker], reason: blocker };

  // The per-circuit table is snapshotted onto the offer (CON-11): it must keep
  // saying what it was priced on even if a circuit is later rescaled (INV-07).
  const circuitTerms: OfferCircuitTerm[] = ws.circuits.map((c) => ({
    circuitId: c.circuitId,
    lightType: c.lightType,
    location: c.location,
    meteredLightCount: c.meteredLightCount,
    representedLightCount: c.agreedLightCount,
    demoLightCount: c.demoLightCount ?? 0,
    benchmarkSavingsPct: c.agreedBenchmarkSavingsPct,
    demoBenchmarkSavingsPct: c.demoBenchmarkSavingsPct,
    preInstallBaseline: c.preInstallBaseline ?? 0,
    preInstallKwhPerDay: c.preInstallKwhPerDay,
    preInstallBasis: c.preInstallBasis,
    wattagePerLight: c.wattagePerLight ?? null,
    hoursPerDay: c.hoursPerDay ?? null,
    projectedSavedKwhPerDay: c.savedKwhPerDay,
  }));
  const lump = input.pricingModel === "lump_sum";
  return {
    data: {
      benchmarkSource: input.benchmarkSource,
      circuitTerms,
      tolerancePct: input.tolerancePct,
      pricingModel: input.pricingModel,
      // The SOCIETY's share, derived from the fee — the split is a consequence
      // of the figures, never an input, and it is stored unrounded so billing
      // reproduces the agreed fee exactly.
      revenueSharePct: lump ? null : ws.totals.societySharePct,
      lumpSumMonthlyFee: lump ? ws.totals.monthlyFee : null,
      unitElectricityRate: ws.totals.unitElectricityRate,
      termMonths: input.termMonths,
      spareStockCount: Number.isInteger(input.spareStockCount) && input.spareStockCount >= 0 ? input.spareStockCount : 0,
      exclusions: splitList(input.exclusions),
      amcTerms: input.amcTerms.trim() ? { summary: input.amcTerms.trim() } : undefined,
      projectedMonthlyFee: ws.totals.monthlyFee,
      projectedSavedKwhPerMonth: ws.totals.savedKwhPerMonth,
      projectedSavedValue: ws.totals.savedValuePerMonth,
      demoReportId: base.demoReportId,
    },
  };
}

export async function generateOffer(pipelineId: string, input: OfferTermInput) {
  const session = await requireOfferActor();

  const pipeline = await db.pipeline.findUnique({
    where: { id: pipelineId },
    include: { offers: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!pipeline) return { error: "Deal not found." };

  const built = await buildOfferRecord(pipelineId, input);
  if (!built.data) {
    logger.warn("offer.generation_refused", { actorId: session.user.id, pipelineId, reason: built.reason });
    return { error: built.error };
  }

  const offer = await db.offer.create({
    data: { pipelineId, version: (pipeline.offers[0]?.version ?? 0) + 1, status: "draft", ...built.data },
  });

  logger.info("offer.generated", {
    actorId: session.user.id,
    pipelineId,
    version: offer.version,
    benchmarkSource: input.benchmarkSource,
    monthlyFee: built.data.projectedMonthlyFee,
    societySharePct: built.data.revenueSharePct,
  });
  revalidatePath(`/admin/pipeline/${pipelineId}/offer`);
  return {};
}

/**
 * Edit a DRAFT in place (user-asked 2026-09-15: "keep the offer editable").
 *
 * A draft is a working document nobody outside has seen, so it is edited
 * where it stands — the same rule as a draft inspection. The moment it is
 * issued it becomes what the society was shown, and from then on a change is
 * a counter, which is a new version (FEAT-028-AC-5).
 */
export async function updateOffer(pipelineId: string, offerId: string, input: OfferTermInput) {
  const session = await requireOfferActor();
  const offer = await db.offer.findUnique({ where: { id: offerId } });
  if (!offer || offer.pipelineId !== pipelineId) return { error: "Offer not found." };
  if (offer.status !== "draft") {
    logger.warn("offer.edit_refused", { actorId: session.user.id, pipelineId, offerId, status: offer.status });
    return { error: "Only a draft can be edited. This offer has been issued — record a counter as a new version instead." };
  }
  const built = await buildOfferRecord(pipelineId, input);
  if (!built.data) {
    logger.warn("offer.edit_refused", { actorId: session.user.id, pipelineId, offerId, reason: built.reason });
    return { error: built.error };
  }
  await db.offer.update({ where: { id: offerId }, data: built.data });
  logger.info("offer.draft_updated", {
    actorId: session.user.id,
    pipelineId,
    offerId,
    monthlyFee: built.data.projectedMonthlyFee,
    societySharePct: built.data.revenueSharePct,
  });
  revalidatePath(`/admin/pipeline/${pipelineId}/offer`);
  return {};
}

function splitList(raw: string): string[] {
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

export async function issueOffer(pipelineId: string, offerId: string) {
  const session = await requireOfferActor();
  const offer = await db.offer.findUnique({ where: { id: offerId } });
  if (!offer || offer.pipelineId !== pipelineId) return { error: "Offer not found." };
  if (offer.status !== "draft") return { error: "Only a draft offer can be issued." };

  await db.$transaction([
    db.offer.update({
      where: { id: offerId },
      data: { status: "issued", issuedAt: new Date(), issuedById: session.user.id },
    }),
    db.pipeline.update({ where: { id: pipelineId }, data: { stage: "offered" } }),
  ]);

  logger.info("offer.issued", { actorId: session.user.id, pipelineId, offerId, version: offer.version });
  revalidatePath(`/admin/pipeline/${pipelineId}/offer`);
  revalidatePath("/portal");
  return {};
}

// FEAT-028-AC-1/AC-3 — an outcome recorded by the back office on the
// society's behalf (a decision relayed by phone). The society accepting in
// its own portal is the GATE-04 path and lives in src/app/portal/offer-actions.ts.
export async function recordOfferOutcome(
  pipelineId: string,
  offerId: string,
  outcome: "accepted" | "rejected",
  note: string,
) {
  const session = await requireOfferActor();
  if (outcome === "rejected" && !note.trim()) {
    return { error: "Record why it was rejected — a rejection is usually followed by a counter." };
  }

  const offer = await db.offer.findUnique({ where: { id: offerId } });
  if (!offer || offer.pipelineId !== pipelineId) return { error: "Offer not found." };
  if (offer.status !== "issued") return { error: OFFER_BLOCKER_MESSAGE["already-responded"] };

  await db.$transaction(async (tx) => {
    await tx.offer.update({
      where: { id: offerId },
      data: { status: outcome, respondedAt: new Date(), responseNote: note.trim() || null },
    });
    // Acceptance is when the agreed light count becomes the record's count —
    // otherwise the month would be billed on a population the agreement does
    // not say (offer-population.ts).
    if (outcome === "accepted") {
      await applyOfferPopulation(tx, offer, session.user.id, currentPeriod(), "back_office");
      await syncAgreementKwhPerLight(tx, pipelineId);
    }
  });

  // AC-3 — a rejected offer leaves the pipeline flagged, not silently
  // closed: in practice a rejection is often followed by a counter-proposal.
  logger.info("offer.outcome_recorded", { actorId: session.user.id, pipelineId, offerId, outcome });
  revalidatePath(`/admin/pipeline/${pipelineId}/offer`);
  return {};
}

// FEAT-028-AC-5 — a counter produces a NEW version carrying the requested
// terms; the issued one is never edited, so the negotiation history stays
// exactly as each side saw it.
export async function counterOffer(pipelineId: string, offerId: string, input: OfferTermInput, note: string) {
  const session = await requireOfferActor();

  const previous = await db.offer.findUnique({ where: { id: offerId } });
  if (!previous || previous.pipelineId !== pipelineId) return { error: "Offer not found." };
  if (previous.status !== "issued") return { error: "Only an issued offer can be countered." };

  const built = await buildOfferRecord(pipelineId, { ...input, benchmarkSource: previous.benchmarkSource });
  if (!built.data) {
    logger.warn("offer.counter_refused", { actorId: session.user.id, pipelineId, offerId, reason: built.reason });
    return { error: built.error };
  }

  const latest = await db.offer.findFirst({ where: { pipelineId }, orderBy: { version: "desc" } });

  await db.$transaction([
    db.offer.update({ where: { id: offerId }, data: { status: "countered", respondedAt: new Date() } }),
    db.offer.create({
      data: {
        pipelineId,
        version: (latest?.version ?? 0) + 1,
        status: "draft",
        ...built.data,
        // A counter keeps the evidence the issued version was priced on.
        demoReportId: previous.demoReportId,
        counteredFromId: previous.id,
        responseNote: note.trim() || null,
      },
    }),
  ]);

  logger.info("offer.countered", { actorId: session.user.id, pipelineId, fromOfferId: offerId });
  revalidatePath(`/admin/pipeline/${pipelineId}/offer`);
  return {};
}

function currentPeriod(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Re-price a draft offer after its extrapolation base changed.
 *
 * An offer's per-circuit table is a SNAPSHOT (INV-02) — it keeps saying what
 * it was priced on, and correcting a circuit's represented count therefore
 * changes nothing on the offer. That is right, and it also read as a save that
 * had not worked ("Even after updating its not reflecting", 2026-09-08): the
 * correction had landed on the circuit and the offer, correctly, had not moved.
 *
 * The re-price is two acts and both are needed, which is exactly why it is one
 * control rather than an instruction to go and find them: the demo report
 * holds CON-11's extrapolation (`represented / metered`), so regenerating the
 * offer alone would re-read the OLD projection. The report is regenerated
 * first, then a new offer version is drawn from it carrying this draft's own
 * terms — nothing about the commercial terms is re-decided here.
 *
 * A new VERSION, never an edit in place: the superseded draft stays exactly as
 * it was, the same rule as every other versioned document in this codebase.
 */
export async function repriceOffer(pipelineId: string) {
  const session = await requireOfferActor();

  const current = await db.offer.findFirst({
    where: { pipelineId },
    orderBy: { version: "desc" },
  });
  if (!current) return { error: "There is no offer to re-price." };
  if (current.status !== "draft") {
    return {
      error:
        "Only a draft offer can be re-priced. This one has been issued — counter it with the corrected terms instead, so the society's copy is versioned rather than changed underneath them.",
    };
  }

  const regenerated = await generateDemoReportInternal(pipelineId, session.user.id);
  if (regenerated && "error" in regenerated && regenerated.error) return { error: regenerated.error };

  const result = await generateOffer(pipelineId, {
    benchmarkSource: current.benchmarkSource as OfferTermInput["benchmarkSource"],
    tolerancePct: current.tolerancePct,
    pricingModel: current.pricingModel as PricingModel,
    // The agreed benchmark and any typed consumption carry across unchanged;
    // the light count follows the corrected circuit record, which is the
    // point of re-pricing.
    circuits: worksheetInputsFromTerms(current.circuitTerms as OfferCircuitTerm[]).map(
      ({ circuitId, agreedBenchmarkSavingsPct, preInstallKwhPerDay }) => ({ circuitId, agreedBenchmarkSavingsPct, preInstallKwhPerDay }),
    ),
    unitElectricityRate: current.unitElectricityRate,
    monthlyFee: current.projectedMonthlyFee ?? 0,
    termMonths: current.termMonths,
    spareStockCount: current.spareStockCount,
    exclusions: Array.isArray(current.exclusions) ? (current.exclusions as string[]).join("\n") : "",
    amcTerms: amcSummary(current.amcTerms),
  });
  if (result && "error" in result && result.error) return { error: result.error };

  logger.info("offer.repriced", {
    actorId: session.user.id,
    pipelineId,
    fromVersion: current.version,
  });
  revalidatePath(`/admin/pipeline/${pipelineId}/offer`);
  return {};
}

function amcSummary(raw: unknown): string {
  return raw && typeof raw === "object" && "summary" in raw ? String((raw as { summary: unknown }).summary ?? "") : "";
}

/**
 * Correct when an offer was issued and responded to (user-asked 2026-09-15:
 * "for backdated offers allow date change" — a demo done in December, an offer
 * accepted in May, installed in May, billing from June, all typed up in
 * September).
 *
 * Operations only, like every other correction of what a record SAYS. Not
 * gated on demo mode: a pre-system deal is exactly the production case. Every
 * ordering rule holds in both directions — not in the future, issued no
 * earlier than the first meeting (a real-world date, itself correctable —
 * never against a row-creation stamp, the circular trap recorded three times
 * in PROJECT_CONTEXT), responded no earlier than issued, and no later than
 * the agreement's signature where one is recorded.
 */
export async function correctOfferDates(
  pipelineId: string,
  offerId: string,
  input: { issuedOn: string; respondedOn: string | null },
): Promise<{ error?: string }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!isOperations(actor.team) || !actor.permissions.includes("manage_pipeline")) {
    logger.warn("offer.dates_refused", { actorId: actor.id, pipelineId, offerId, reason: "not_operations" });
    return { error: "Correcting an offer's recorded dates is an operations action." };
  }
  const offer = await db.offer.findUnique({
    where: { id: offerId },
    include: { pipeline: { select: { id: true, meetingDate: true, agreement: { select: { signedAt: true } } } } },
  });
  if (!offer || offer.pipeline.id !== pipelineId) return { error: "Offer not found." };
  if (offer.status === "draft" || !offer.issuedAt) return { error: "A draft has no issue date yet — issue it first." };

  const day = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00.000Z`) : new Date(NaN));
  const issued = day(input.issuedOn);
  const now = new Date();
  const r1 = refuseOrderedDate({
    subject: "The issue date",
    date: issued,
    now,
    mustNotPrecede: [{ label: "the first meeting", date: offer.pipeline.meetingDate }],
  });
  if (r1) {
    logger.warn("offer.dates_refused", { actorId: actor.id, pipelineId, offerId, reason: r1 });
    return { error: r1 };
  }
  let responded: Date | null = null;
  if (offer.respondedAt) {
    if (!input.respondedOn) return { error: "This offer was responded to — give the response date as well." };
    responded = day(input.respondedOn);
    const r2 = refuseOrderedDate({
      subject: "The response date",
      date: responded,
      now,
      mustNotPrecede: [{ label: "the offer was issued", date: issued }],
    });
    if (r2) {
      logger.warn("offer.dates_refused", { actorId: actor.id, pipelineId, offerId, reason: r2 });
      return { error: r2 };
    }
    const signed = offer.pipeline.agreement?.signedAt ?? null;
    if (signed && responded.getTime() > signed.getTime()) {
      const msg = "The response cannot be dated after the agreement was signed — correct the signature date first.";
      logger.warn("offer.dates_refused", { actorId: actor.id, pipelineId, offerId, reason: "after_signature" });
      return { error: msg };
    }
  }

  await db.offer.update({
    where: { id: offerId },
    data: { issuedAt: issued, ...(responded ? { respondedAt: responded } : {}) },
  });
  logger.info("offer.dates_corrected", {
    actorId: actor.id,
    pipelineId,
    offerId,
    from: { issuedAt: offer.issuedAt, respondedAt: offer.respondedAt },
    to: { issuedAt: issued, respondedAt: responded },
  });
  revalidatePath(`/admin/pipeline/${pipelineId}/offer`);
  revalidatePath(`/admin/pipeline/${pipelineId}`);
  return {};
}

/**
 * Correct an ACCEPTED offer's terms (2026-12-02, user-asked: Galaxy North
 * Avenue-II's offer recorded 80.03% / 62.06% where the agreement says 45% to
 * FirsThing at a 62% saving). The main admin account only, with a reason.
 * The correction is carried into the contract's terms in force and into each
 * circuit's agreed saving, so reports and the calculation trace follow it.
 * Bills already released are never restated; old values go to the change log.
 */
export async function correctAcceptedOfferTerms(
  pipelineId: string,
  offerId: string,
  input: {
    circuits: { circuitId: string; agreedLightCount: number; agreedSavingsPct: number; preInstallKwhPerMonth?: number | null }[];
    unitElectricityRate: number;
    pricingModel: "revenue_share" | "lump_sum";
    firsthingSharePct: number | null;
    lumpSumMonthlyFee: number | null;
    tolerancePct: number;
    termMonths: number;
    spareStockCount: number;
    reason: string;
  },
): Promise<{ error?: string; ok?: true }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!isSuperAdmin(actor.email)) {
    logger.warn("offer.terms_correction_refused", { actorId: actor.id, pipelineId, offerId, reason: "not_super_admin" });
    return { error: "Correcting an accepted offer's terms is restricted to the main admin account." };
  }
  const reason = input.reason.trim();
  if (!reason) return { error: "Say why the terms are being corrected." };
  if (!(input.unitElectricityRate > 0)) return { error: "Enter the unit rate." };
  if (!ALLOWED_TOLERANCE_PCT.includes(input.tolerancePct)) return { error: OFFER_BLOCKER_MESSAGE["invalid-tolerance"] };
  if (!Number.isInteger(input.termMonths) || input.termMonths <= 0) return { error: OFFER_BLOCKER_MESSAGE["invalid-term"] };
  if (!Number.isInteger(input.spareStockCount) || input.spareStockCount < 0) return { error: "Spare lights must be zero or a whole number." };
  const lump = input.pricingModel === "lump_sum";
  if (lump && !((input.lumpSumMonthlyFee ?? 0) > 0)) return { error: "Enter the fixed monthly fee." };
  if (!lump && !(input.firsthingSharePct !== null && input.firsthingSharePct > 0 && input.firsthingSharePct < 100)) {
    return { error: "FirsThing's share is a percentage between 0 and 100." };
  }

  const offer = await db.offer.findUnique({ where: { id: offerId } });
  if (!offer || offer.pipelineId !== pipelineId) return { error: "Offer not found." };
  if (offer.status !== "accepted") return { error: "Only an accepted offer's terms are corrected here — a draft is edited, an issued one countered." };

  const oldTerms = (offer.circuitTerms as OfferCircuitTerm[]) ?? [];
  const byId = new Map(input.circuits.map((c) => [c.circuitId, c]));
  for (const c of input.circuits) {
    if (!Number.isInteger(c.agreedLightCount) || c.agreedLightCount <= 0) return { error: "Lights as per agreement must be a whole number." };
    if (!(c.agreedSavingsPct > 0 && c.agreedSavingsPct < 100)) return { error: "An agreed saving is a percentage between 0 and 100." };
    if (c.preInstallKwhPerMonth != null && !(c.preInstallKwhPerMonth > 0)) return { error: "Pre-installation consumption as per agreement must be above zero kWh a month." };
  }
  const newTerms: OfferCircuitTerm[] = oldTerms.map((t) => {
    const c = byId.get(t.circuitId);
    if (!c) return t;
    const oldLights = termPricedLights(t);
    const newRep = c.agreedLightCount - (t.demoLightCount ?? 0);
    const scaled = { ...t, representedLightCount: newRep > 0 ? newRep : c.agreedLightCount };
    const newLights = termPricedLights(scaled);
    // An older offer stored only the demo's baseline: the agreed lights' consumption
    // is that baseline extrapolated from the metered lights (CON-11).
    const oldPre = t.preInstallKwhPerDay ?? (t.meteredLightCount > 0 ? ((t.preInstallBaseline ?? 0) / t.meteredLightCount) * oldLights : 0);
    // The signed agreement's own figure, when typed (2026-12-04, the user's
    // rule: "it should come from the signed agreement and be in the accepted
    // offer") — its kWh a month over a 30-day month, recorded as the
    // agreement's. Otherwise the old figure follows the light count.
    const stated = c.preInstallKwhPerMonth != null && c.preInstallKwhPerMonth > 0 ? c.preInstallKwhPerMonth / 30 : null;
    const pre = stated ?? oldPre * (oldLights > 0 ? newLights / oldLights : 1);
    const { reconciledFromDemo, ...rest } = scaled;
    return {
      ...(stated !== null ? rest : scaled),
      ...(stated !== null ? { preInstallBasis: "agreement" as const } : {}),
      ...(stated === null && reconciledFromDemo !== undefined ? { reconciledFromDemo } : {}),
      benchmarkSavingsPct: c.agreedSavingsPct,
      preInstallKwhPerDay: pre,
      projectedSavedKwhPerDay: (pre * c.agreedSavingsPct) / 100,
    };
  });
  const savedKwhPerMonth = newTerms.reduce((n, t) => n + t.projectedSavedKwhPerDay, 0) * 30;
  const savedValue = savedKwhPerMonth * input.unitElectricityRate;
  const fee = lump ? input.lumpSumMonthlyFee! : (savedValue * input.firsthingSharePct!) / 100;
  const data = {
    circuitTerms: newTerms,
    pricingModel: input.pricingModel,
    revenueSharePct: lump ? null : 100 - input.firsthingSharePct!,
    lumpSumMonthlyFee: lump ? input.lumpSumMonthlyFee : null,
    unitElectricityRate: input.unitElectricityRate,
    tolerancePct: input.tolerancePct,
    termMonths: input.termMonths,
    spareStockCount: input.spareStockCount,
    projectedSavedKwhPerMonth: savedKwhPerMonth,
    projectedSavedValue: savedValue,
    projectedMonthlyFee: fee,
  };

  const contract = await db.contract.findFirst({
    where: { pipelineId },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  const version = contract?.versions[0] ?? null;

  await db.$transaction(async (tx) => {
    await tx.offer.update({ where: { id: offerId }, data: { ...data, circuitTerms: newTerms as never } });
    await syncAgreementKwhPerLight(tx, pipelineId);
    await logChange(tx, {
      entity: "offer", entityId: offerId, kind: "edit", field: "terms",
      oldValue: { circuitTerms: oldTerms, pricingModel: offer.pricingModel, revenueSharePct: offer.revenueSharePct, lumpSumMonthlyFee: offer.lumpSumMonthlyFee, unitElectricityRate: offer.unitElectricityRate, tolerancePct: offer.tolerancePct, termMonths: offer.termMonths, spareStockCount: offer.spareStockCount, projectedMonthlyFee: offer.projectedMonthlyFee },
      newValue: data, reason, actorId: actor.id,
    });
    if (version) {
      const vData = {
        pricingModel: data.pricingModel,
        revenueSharePct: data.revenueSharePct,
        lumpSumMonthlyFee: data.lumpSumMonthlyFee,
        unitElectricityRate: data.unitElectricityRate,
        tolerancePct: data.tolerancePct,
        spareStockCount: data.spareStockCount,
        circuitBenchmarks: newTerms as never,
      };
      await tx.contractTermVersion.update({ where: { id: version.id }, data: vData });
      await logChange(tx, {
        entity: "contract_term_version", entityId: version.id, kind: "edit", field: "terms",
        oldValue: { pricingModel: version.pricingModel, revenueSharePct: version.revenueSharePct, lumpSumMonthlyFee: version.lumpSumMonthlyFee, unitElectricityRate: version.unitElectricityRate, tolerancePct: version.tolerancePct, spareStockCount: version.spareStockCount },
        newValue: { ...vData, circuitBenchmarks: undefined }, reason, actorId: actor.id,
      });
    }
    // Each circuit's agreed saving: recorded as the agreed figure, as the
    // circuit page's own override does, so reports and the trace use it.
    for (const t of newTerms) {
      const old = oldTerms.find((o) => o.circuitId === t.circuitId);
      if (!old || old.benchmarkSavingsPct === t.benchmarkSavingsPct) continue;
      const circuit = await tx.circuit.findUnique({ where: { id: t.circuitId }, select: { benchmarkOverridePct: true } });
      if (!circuit) continue;
      await tx.circuit.update({
        where: { id: t.circuitId },
        data: { benchmarkOverridePct: t.benchmarkSavingsPct, benchmarkOverrideReason: reason, benchmarkOverrideById: actor.id, benchmarkOverrideAt: new Date() },
      });
      await logChange(tx, { entity: "circuit", entityId: t.circuitId, kind: "edit", field: "benchmarkOverride", circuitId: t.circuitId, oldValue: circuit.benchmarkOverridePct, newValue: t.benchmarkSavingsPct, reason, actorId: actor.id });
      await resyncCircuitFigures(tx, t.circuitId, actor.id);
    }
  });
  logger.info("offer.terms_corrected", { actorId: actor.id, pipelineId, offerId, contractVersionId: version?.id ?? null, fee });
  // Released months follow the corrected agreed saving as new versions; the
  // invoices themselves stay as billed.
  for (const t of newTerms) {
    try {
      await rederiveInvoiceMonthsAfterRescale(t.circuitId, "0000-00", actor.id);
    } catch (err) {
      logger.warn("offer.terms_rederive_failed", { circuitId: t.circuitId, error: err instanceof Error ? err.message : String(err) });
    }
  }
  revalidatePath(`/admin/pipeline/${pipelineId}/offer`);
  revalidatePath(`/admin/pipeline/${pipelineId}`);
  return { ok: true };
}
