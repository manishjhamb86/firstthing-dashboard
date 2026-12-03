"use server";

/**
 * Demo commissioning, one demo at a time (2026-09-26, user-specified).
 *
 * Every demo walks the full step set, and every step here writes to the DEMO,
 * not the circuit. Each action: resolve the account from its row, check the
 * permission, check the demo is editable (open until its report is shared,
 * always in demo mode, or unlocked for correction), log the old value, write,
 * and re-derive the circuit's figures through the one writer. Refusals return
 * a sentence — never a throw, which production turns into an opaque digest.
 */

import { revalidatePath } from "next/cache";
import { notifyReplacementAssigned } from "@/lib/push-notify";
import { db } from "@/lib/db";
import type { Tx } from "@/lib/tx";
import { resolveAdmin } from "@/lib/admin-permissions";
import { canOwn, teamMeta } from "@/lib/admin-teams";
import { eventTitle } from "@/lib/schedule";
import { logger } from "@/lib/logger";
import { rederiveInvoiceMonthsAfterRescale } from "@/lib/invoice-rederive";
import { formatDate } from "@/lib/format-date";
import { logChange } from "@/lib/change-log";
import { isDemoMode } from "@/lib/demo-mode";
import { liveDemoCountCorrectionAllowed } from "@/lib/operations-flags";
import { scheduleJob } from "@/lib/jobs";
import { MAX_DEMOS_PER_CIRCUIT } from "@/lib/deal-scope";
import { demoCountFeedsTotal, representedCountAfterDemoCorrection } from "@/lib/light-population";
import { refuseUnlock, unlockUntil } from "@/lib/demo-lock";
import { requireSuperApproval } from "@/lib/pending-approval";
import { isSuperAdmin } from "@/lib/super-admin";
import { periodDates, periodOfDay, refuseDemoPeriods, type PeriodInput } from "@/lib/demo-periods";
import { acceptanceOf, refuseAcceptance } from "@/lib/demo-acceptance";
import { refreshDemoFromMeter } from "@/lib/demo-refresh";
import { demoSelect, editableDemo, finish, iso, pathOf, recordDemoMeterAs, recordDemoReplacementAs, sharedInReport, type DemoReplacementLine } from "@/lib/demo-step-core";
import { generateDemoReportInternal } from "@/app/admin/pipeline/[id]/report/actions";

type Outcome = { ok?: true; error?: string };


const isOps = (p: string[]) => p.includes("manage_survey") && p.includes("manage_pipeline");

async function actor(permission: "field" | "ops") {
  const admin = await resolveAdmin();
  if (!admin) return { error: "Your session is no longer valid. Sign in again." } as const;
  const p = admin.permissions as string[];
  if (permission === "field" && !p.includes("manage_survey")) return { error: "Demo commissioning is a field-survey action." } as const;
  if (permission === "ops" && !isOps(p)) return { error: "This is an operations lead action." } as const;
  return { admin, perms: p } as const;
}


/** The reason stored when a day is simply left out of the average. */
const NOT_COUNTED = "Not counted in the average";



// ── Start a demo ────────────────────────────────────────────────────────────

export async function startDemo(input: { circuitId: string; combine: "batch" | "rerun"; meteredLightCount?: number; note?: string }): Promise<Outcome & { demoId?: string }> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const circuit = await db.circuit.findUnique({
    where: { id: input.circuitId },
    select: { id: true, societyId: true, voidedAt: true, state: true, meteredLightCount: true, demos: { select: { sequence: true, voidedAt: true, rejected: true, postInstallAverage: true } } },
  });
  if (!circuit || circuit.voidedAt) return { error: "That circuit no longer exists." };
  if (circuit.state === "surveyed" || circuit.state === "ineligible") {
    return { error: "The circuit has to pass its eligibility checklist on the survey page first." };
  }
  // Numbers are never reused (a removed demo keeps its number on record), but
  // a removed duplicate frees its slot: the cap counts demos still on record.
  const last = circuit.demos.reduce((m, d) => Math.max(m, d.sequence), 0);
  const live = circuit.demos.filter((d) => !d.voidedAt).length;
  if (live >= MAX_DEMOS_PER_CIRCUIT) {
    logger.warn("demo.cap_refused", { actorId: a.admin.id, circuitId: circuit.id });
    return { error: `This circuit already has ${MAX_DEMOS_PER_CIRCUIT} demos on record — the maximum. Reject the one that should not count, or record an agreed benchmark instead.` };
  }
  const n = input.meteredLightCount ?? circuit.meteredLightCount;
  if (!Number.isInteger(n) || n < 1) return { error: "Say how many lights this demo meters." };
  const demo = await db.$transaction(async (tx) => {
    const d = await tx.circuitDemo.create({
      data: {
        circuitId: circuit.id,
        sequence: last + 1,
        meteredLightCount: n,
        combine: last === 0 ? "rerun" : input.combine,
        note: input.note?.trim() || null,
      },
    });
    await logChange(tx, { entity: "circuit_demo", entityId: d.id, kind: "edit", field: "started", circuitId: circuit.id, demoId: d.id, newValue: { sequence: d.sequence, combine: d.combine, meteredLightCount: n }, actorId: a.admin.id });
    await finish(tx, circuit.id, a.admin.id);
    return d;
  });
  logger.info("demo.started", { actorId: a.admin.id, circuitId: circuit.id, demoId: demo.id, sequence: demo.sequence, combine: demo.combine });
  revalidatePath(`/admin/societies/${circuit.societyId}/circuits/${circuit.id}`);
  return { ok: true, demoId: demo.id };
}

// ── Meter install & load test ───────────────────────────────────────────────

/**
 * The meter install & load test. The step itself is in src/lib/demo-step-core.ts,
 * shared with the field app; a load outside tolerance is SAVED and reported
 * here as this screen's message, as before.
 */
export async function recordDemoMeter(input: {
  demoId: string;
  meterId: string | null;
  installedOn: string;
  /** Watts shown on the meter; null only when no meter is used. */
  displayedLoad: number | null;
}): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const r = await recordDemoMeterAs(a.admin, input);
  if (r.error) return { error: r.error };
  return r.warning ? { error: r.warning } : { ok: true };
}

export async function overrideDemoLoad(demoId: string, reason: string): Promise<Outcome> {
  const a = await actor("ops");
  if ("error" in a) return { error: a.error };
  if (!reason.trim()) return { error: "A reason is required to override a failed load test." };
  const g = await editableDemo(demoId, a.admin.id, "load_override");
  if ("error" in g) return { error: g.error };
  if (g.demo.meterDisplayedLoad === null) return { error: "No load reading has been recorded yet." };
  const gate = await requireSuperApproval({
    actorId: a.admin.id,
    actorEmail: a.admin.email,
    kind: "overrideDemoLoad",
    summary: `Override the failed load test on Demo ${g.demo.sequence}, ${g.demo.circuit.society.name} — ${reason.trim()}`,
    societyId: g.demo.circuit.societyId,
    args: { demoId, reason },
  });
  if (gate) return gate;
  await db.$transaction(async (tx) => {
    await tx.circuitDemo.update({ where: { id: demoId }, data: { loadValidationOverrideById: a.admin.id, loadValidationOverrideReason: reason.trim() } });
    await logChange(tx, { entity: "circuit_demo", entityId: demoId, kind: "edit", field: "load_override", circuitId: g.demo.circuitId, demoId, newValue: { reason: reason.trim() }, reason: reason.trim(), actorId: a.admin.id });
    await finish(tx, g.demo.circuitId, a.admin.id);
  });
  logger.info("demo.load_overridden", { actorId: a.admin.id, demoId, reason: reason.trim(), discrepancyPct: g.demo.loadDiscrepancyPct });
  revalidatePath(pathOf(g.demo));
  return { ok: true };
}

// ── Gate passes ─────────────────────────────────────────────────────────────

export async function submitDemoGatePass(input: {
  demoId: string;
  kind: "demo_install" | "demo_install_completion";
  items: string[];
  photoUrl?: string;
}): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const g = await editableDemo(input.demoId, a.admin.id, "gate_pass");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  const items = input.items.map((i) => i.trim()).filter(Boolean);
  if (items.length === 0) return { error: "At least one equipment item is required." };
  if (input.kind === "demo_install" && !demo.meterInstalledAt) return { error: "The install gate pass opens once the meter is installed." };
  if (input.kind === "demo_install_completion" && !demo.lightReplacementDate) {
    return { error: "The completion gate pass lists the work done — record the light replacement first." };
  }
  const pass = await db.$transaction(async (tx) => {
    const p = await tx.gatePass.create({
      data: { circuitId: demo.circuitId, demoId: demo.id, kind: input.kind, itemsJson: items, photoUrl: input.photoUrl?.trim() || null, submittedById: a.admin.id },
    });
    await finish(tx, demo.circuitId, a.admin.id);
    return p;
  });
  await scheduleJob("gatepass_sweep", new Date());
  logger.info("gatepass.submitted", { gatePassId: pass.id, circuitId: demo.circuitId, demoId: demo.id, kind: input.kind, submittedBy: a.admin.id });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

export async function decideDemoGatePass(gatePassId: string, decision: "approve" | "reject", reason?: string): Promise<Outcome> {
  const a = await actor("ops");
  if ("error" in a) return { error: a.error };
  if (decision === "reject" && !reason?.trim()) return { error: "A reason is required to reject a gate pass." };
  const pass = await db.gatePass.findUnique({ where: { id: gatePassId }, include: { circuit: { select: { societyId: true } } } });
  if (!pass) return { error: "Gate pass not found." };
  await db.gatePass.update({
    where: { id: gatePassId },
    data:
      decision === "approve"
        ? { status: "approved", approvedById: a.admin.id, approvedAt: new Date() }
        : { status: "rejected", rejectedReason: reason!.trim(), approvedById: a.admin.id, approvedAt: new Date() },
  });
  logger.info(decision === "approve" ? "gatepass.approved" : "gatepass.rejected", { gatePassId, by: a.admin.id, reason });
  revalidatePath(`/admin/societies/${pass.circuit.societyId}/circuits/${pass.circuitId}`);
  return { ok: true };
}

// ── Periods and readings ───────────────────────────────────────────────────

export async function setDemoPeriods(demoId: string, input: PeriodInput): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const g = await editableDemo(demoId, a.admin.id, "periods");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  const refusal = refuseDemoPeriods(input, { meterInstalledAt: demo.meterInstalledAt, lightReplacementDate: demo.lightReplacementDate });
  if (refusal) {
    logger.warn("demo.periods_refused", { actorId: a.admin.id, demoId, reason: refusal });
    return { error: refusal };
  }
  const dates = periodDates(input);
  await db.$transaction(
    async (tx) => {
      await logChange(tx, {
        entity: "circuit_demo", entityId: demoId, kind: "edit", field: "periods", circuitId: demo.circuitId, demoId, actorId: a.admin.id,
        oldValue: { preFrom: iso(demo.preFrom), preTo: iso(demo.preTo), postFrom: iso(demo.postFrom), postTo: iso(demo.postTo) },
        newValue: input,
      });
      await tx.circuitDemo.update({ where: { id: demoId }, data: dates });
      await refreshDemoFromMeter(tx, demoId);
      await finish(tx, demo.circuitId, a.admin.id);
    },
    { timeout: 60_000, maxWait: 20_000 },
  );
  logger.info("demo.periods_set", { actorId: a.admin.id, demoId, ...input });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

export async function refreshDemoReadings(demoId: string): Promise<Outcome & { created?: number; updated?: number; deleted?: number }> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const g = await editableDemo(demoId, a.admin.id, "refresh");
  if ("error" in g) return { error: g.error };
  const res = await db.$transaction(
    async (tx) => {
      const r = await refreshDemoFromMeter(tx, demoId);
      await finish(tx, g.demo.circuitId, a.admin.id);
      return r;
    },
    { timeout: 60_000, maxWait: 20_000 },
  );
  logger.info("demo.readings_refreshed", { actorId: a.admin.id, demoId, ...res });
  revalidatePath(pathOf(g.demo));
  return { ok: true, ...res };
}

/** Type or correct one day. A meter day keeps its meter figure beside the typed one. */
export async function setDemoDay(input: { demoId: string; date: string; phase: "pre" | "post"; kWh: number }): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const g = await editableDemo(input.demoId, a.admin.id, "set_day");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Pick the day." };
  if (!Number.isFinite(input.kWh) || input.kWh < 0) return { error: "The reading must be zero or a positive number of kWh." };
  const date = new Date(`${input.date}T00:00:00Z`);
  if (periodOfDay(date, demo) !== input.phase) {
    return { error: `That day is outside the ${input.phase === "pre" ? "pre" : "post"}-installation period — only the period's own days are this demo's readings.` };
  }
  const demoMode = await isDemoMode();
  const existing = await db.circuitDemoReading.findUnique({ where: { demoId_date_phase: { demoId: demo.id, date, phase: input.phase } } });
  await db.$transaction(async (tx) => {
    if (existing) {
      await tx.circuitDemoReading.update({
        where: { id: existing.id },
        data: {
          kWh: input.kWh,
          source: existing.source === "meter" ? "manual" : existing.source === "demo_generated" && !demoMode ? "manual" : existing.source,
          meterKwh: existing.source === "meter" ? existing.kWh : existing.meterKwh,
          editedById: a.admin.id,
        },
      });
    } else {
      await tx.circuitDemoReading.create({
        data: { demoId: demo.id, date, phase: input.phase, kWh: input.kWh, source: "manual", editedById: a.admin.id, hoursCovered: 24 },
      });
    }
    await logChange(tx, { entity: "circuit_demo_reading", entityId: existing?.id ?? `${demo.id}:${input.date}:${input.phase}`, kind: "edit", field: "kWh", circuitId: demo.circuitId, demoId: demo.id, oldValue: existing ? { kWh: existing.kWh, source: existing.source } : null, newValue: { kWh: input.kWh }, actorId: a.admin.id });
    await finish(tx, demo.circuitId, a.admin.id);
  });
  logger.info("demo.day_set", { actorId: a.admin.id, demoId: demo.id, date: input.date, phase: input.phase, kWh: input.kWh, replaced: existing?.kWh ?? null });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

/**
 * Save the period's typed days in one go (2026-09-26, user-asked): every date
 * of the period is laid out at once, the operator removes the ones they have
 * no figure for, and the rest are stored together. Each day follows the same
 * rules as typing it singly; nothing is stored unless every day passes.
 */
export async function saveDemoDays(input: {
  demoId: string;
  phase: "pre" | "post";
  /** `counted: false` keeps the day on the demo but out of its average. */
  days: { date: string; kWh: number; counted?: boolean }[];
}): Promise<Outcome & { saved?: number }> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const g = await editableDemo(input.demoId, a.admin.id, "save_days");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  if (input.days.length === 0) return { error: "There are no days to save — every date was removed." };
  const seen = new Set<string>();
  for (const d of input.days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return { error: "One of the days has no date." };
    if (seen.has(d.date)) return { error: `${formatDate(d.date)} is listed twice.` };
    seen.add(d.date);
    if (!Number.isFinite(d.kWh) || d.kWh < 0) return { error: `${formatDate(d.date)}: the reading must be zero or a positive number of kWh.` };
    if (periodOfDay(new Date(`${d.date}T00:00:00Z`), demo) !== input.phase) {
      return { error: `${formatDate(d.date)} is outside the ${input.phase === "pre" ? "pre" : "post"}-installation period.` };
    }
  }
  const demoMode = await isDemoMode();
  await db.$transaction(
    async (tx) => {
      for (const d of input.days) {
        const date = new Date(`${d.date}T00:00:00Z`);
        const existing = await tx.circuitDemoReading.findUnique({ where: { demoId_date_phase: { demoId: demo.id, date, phase: input.phase } } });
        const exclusion =
          d.counted === false
            ? { excludedAt: new Date(), excludedById: a.admin.id, excludedReason: NOT_COUNTED }
            : d.counted === true
              ? { excludedAt: null, excludedById: null, excludedReason: null }
              : {};
        if (existing) {
          const sameCount = d.counted === undefined || (existing.excludedAt === null) === d.counted;
          if (Math.abs(existing.kWh - d.kWh) < 1e-9 && sameCount) continue;
          await tx.circuitDemoReading.update({
            where: { id: existing.id },
            data: {
              ...exclusion,
              kWh: d.kWh,
              source: existing.source === "meter" ? "manual" : existing.source === "demo_generated" && !demoMode ? "manual" : existing.source,
              meterKwh: existing.source === "meter" ? existing.kWh : existing.meterKwh,
              editedById: a.admin.id,
            },
          });
        } else {
          await tx.circuitDemoReading.create({
            data: { demoId: demo.id, date, phase: input.phase, kWh: d.kWh, source: "manual", editedById: a.admin.id, hoursCovered: 24, ...exclusion },
          });
        }
        await logChange(tx, {
          entity: "circuit_demo_reading", entityId: existing?.id ?? `${demo.id}:${d.date}:${input.phase}`, kind: "edit", field: d.counted === false ? "kWh_not_counted" : "kWh",
          circuitId: demo.circuitId, demoId: demo.id, oldValue: existing ? { kWh: existing.kWh, source: existing.source } : null, newValue: { kWh: d.kWh }, actorId: a.admin.id,
        });
      }
      await finish(tx, demo.circuitId, a.admin.id);
    },
    { timeout: 60_000, maxWait: 20_000 },
  );
  logger.info("demo.days_saved", { actorId: a.admin.id, demoId: demo.id, phase: input.phase, days: input.days.length });
  revalidatePath(pathOf(demo));
  return { ok: true, saved: input.days.length };
}

/**
 * Take a typed day out of the demo period altogether. A day the meter
 * recorded is not removed — the next fill from the meter would bring it back —
 * it is left out of the average instead.
 */
export async function deleteDemoDay(readingId: string): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const r = await db.circuitDemoReading.findUnique({ where: { id: readingId }, select: { id: true, demoId: true, date: true, phase: true, kWh: true, source: true } });
  if (!r) return { error: "That reading is no longer on record." };
  // A meter day ordinarily stays — the next "Fill from the meter" would bring
  // it straight back, so untick is the honest control for everyone else. The
  // named account may remove it anyway (2026-10-21, user-asked), for the
  // case this rule doesn't cover: the day belongs to the demo's own period
  // but the figure itself is wrong (e.g. it came from a meter whose history
  // was misattributed — the exact class of bug this session kept finding).
  if (r.source === "meter" && !isSuperAdmin(a.admin.email)) {
    return { error: "The meter recorded that day, so it stays on the demo — untick it to leave it out of the average." };
  }
  const g = await editableDemo(r.demoId, a.admin.id, "delete_day");
  if ("error" in g) return { error: g.error };
  await db.$transaction(async (tx) => {
    await tx.circuitDemoReading.delete({ where: { id: r.id } });
    await logChange(tx, { entity: "circuit_demo_reading", entityId: r.id, kind: "edit", field: "removed", circuitId: g.demo.circuitId, demoId: r.demoId, oldValue: { date: r.date.toISOString().slice(0, 10), kWh: r.kWh, source: r.source }, newValue: null, actorId: a.admin.id });
    await finish(tx, g.demo.circuitId, a.admin.id);
  });
  logger.info("demo.day_removed", { actorId: a.admin.id, readingId, demoId: r.demoId });
  revalidatePath(pathOf(g.demo));
  return { ok: true };
}

/** Put a typed day back to what the meter recorded. */
export async function revertDemoDayToMeter(readingId: string): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const r = await db.circuitDemoReading.findUnique({ where: { id: readingId }, select: { id: true, demoId: true, kWh: true, meterKwh: true } });
  if (!r) return { error: "That reading is no longer on record." };
  if (r.meterKwh === null) return { error: "There is no meter figure for that day to go back to." };
  const g = await editableDemo(r.demoId, a.admin.id, "revert_day");
  if ("error" in g) return { error: g.error };
  await db.$transaction(async (tx) => {
    await tx.circuitDemoReading.update({ where: { id: r.id }, data: { kWh: r.meterKwh!, source: "meter", meterKwh: null, editedById: a.admin.id } });
    await logChange(tx, { entity: "circuit_demo_reading", entityId: r.id, kind: "edit", field: "revert_to_meter", circuitId: g.demo.circuitId, demoId: r.demoId, oldValue: { kWh: r.kWh }, newValue: { kWh: r.meterKwh }, actorId: a.admin.id });
    await finish(tx, g.demo.circuitId, a.admin.id);
  });
  revalidatePath(pathOf(g.demo));
  return { ok: true };
}

export async function setDemoDayExclusion(readingId: string, exclude: boolean, reason?: string): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  if (exclude && !reason?.trim()) return { error: "Say why the day is excluded — it stays listed with its reason." };
  const r = await db.circuitDemoReading.findUnique({ where: { id: readingId }, select: { id: true, demoId: true, excludedAt: true, excludedReason: true } });
  if (!r) return { error: "That reading is no longer on record." };
  const g = await editableDemo(r.demoId, a.admin.id, "exclude_day");
  if ("error" in g) return { error: g.error };
  await db.$transaction(async (tx) => {
    await tx.circuitDemoReading.update({
      where: { id: r.id },
      data: exclude ? { excludedAt: new Date(), excludedById: a.admin.id, excludedReason: reason!.trim() } : { excludedAt: null, excludedById: null, excludedReason: null },
    });
    await logChange(tx, { entity: "circuit_demo_reading", entityId: r.id, kind: "edit", field: "excluded", circuitId: g.demo.circuitId, demoId: r.demoId, oldValue: { excluded: r.excludedAt !== null, reason: r.excludedReason }, newValue: { excluded: exclude, reason: reason?.trim() ?? null }, reason: reason?.trim() ?? null, actorId: a.admin.id });
    await finish(tx, g.demo.circuitId, a.admin.id);
  });
  logger.info("demo.day_exclusion", { actorId: a.admin.id, readingId, exclude, reason });
  revalidatePath(pathOf(g.demo));
  return { ok: true };
}

/** "Accept these N days" — a new version; the figures follow. */
export async function acceptDemoPhase(demoId: string, phase: "pre" | "post"): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const g = await editableDemo(demoId, a.admin.id, "accept");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  if (phase === "post" && !demo.lightReplacementDate) return { error: "Record the light replacement before accepting post-installation readings." };
  const rows = (await db.circuitDemoReading.findMany({ where: { demoId, phase } })).filter((r) => periodOfDay(r.date, demo) === phase);
  const refusal = refuseAcceptance(rows);
  if (refusal) return { error: refusal };
  const snap = acceptanceOf(rows);
  let confirmedInBand = false;
  await db.$transaction(async (tx) => {
    const last = await tx.circuitDemoAcceptance.findFirst({ where: { demoId, phase }, orderBy: { version: "desc" }, select: { version: true } });
    await tx.circuitDemoAcceptance.create({
      data: { demoId, phase, version: (last?.version ?? 0) + 1, days: snap.days, averageKwh: snap.averageKwh, countedDays: snap.countedDays, acceptedById: a.admin.id },
    });
    await finish(tx, demo.circuitId, a.admin.id);
    const after = await tx.circuit.findUnique({ where: { id: demo.circuitId }, select: { state: true } });
    confirmedInBand = phase === "post" && after?.state === "benchmark_confirmed";
  });
  logger.info("demo.phase_accepted", { actorId: a.admin.id, demoId, phase, days: snap.countedDays, averageKwh: snap.averageKwh });
  // The demo report generates itself once every circuit of the deal is confirmed.
  if (confirmedInBand && demo.circuit.siteSurvey?.pipelineId) {
    await generateDemoReportInternal(demo.circuit.siteSurvey.pipelineId, null).catch((err) =>
      logger.warn("demo.report_autogen_failed", { demoId, error: String(err) }),
    );
  }
  revalidatePath(pathOf(demo));
  revalidatePath("/portal");
  return { ok: true };
}

// ── The replacement ─────────────────────────────────────────────────────────

export async function assignDemoReplacement(input: { demoId: string; toId: string | null }): Promise<Outcome> {
  const admin = await resolveAdmin();
  if (!admin) return { error: "Your session is no longer valid. Sign in again." };
  const g = await editableDemo(input.demoId, admin.id, "assign_replacement");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  const ops = isOps(admin.permissions as string[]);
  if (!ops && demo.circuit.siteSurvey?.pipeline?.surveyOwnerId !== admin.id) {
    logger.warn("demo.replacement_assign_refused", { demoId: demo.id, actorId: admin.id });
    return { error: "Only operations, or whoever is holding this deal's field work, can hand on the replacement." };
  }
  if (input.toId) {
    const to = await db.adminUser.findFirst({ where: { id: input.toId, isActive: true, deletedAt: null }, select: { id: true, team: true, name: true, email: true, permissions: true } });
    if (!to) return { error: "That account cannot take the replacement." };
    if (!canOwn(to.team, "survey")) return { error: `${to.name ?? to.email} is on the ${teamMeta(to.team).label} team — the replacement goes to engineering or inspection.` };
    if (!to.permissions.includes("manage_survey")) return { error: `${to.name ?? to.email} does not hold Manage survey, so they could not record the work.` };
  }
  await db.$transaction(async (tx) => {
    await tx.circuitDemo.update({
      where: { id: demo.id },
      data: { replacementOwnerId: input.toId, replacementAssignedAt: input.toId ? new Date() : null, replacementAssignedById: input.toId ? admin.id : null },
    });
    if (input.toId) {
      await tx.scheduledEvent.updateMany({ where: { demoId: demo.id, kind: "installation_day", status: "scheduled" }, data: { assigneeId: input.toId } });
    } else {
      await tx.scheduledEvent.updateMany({
        where: { demoId: demo.id, kind: "installation_day", status: "scheduled" },
        data: { status: "cancelled", cancelledAt: new Date(), cancelledReason: "The replacement was unassigned — nobody is coming." },
      });
    }
    await logChange(tx, { entity: "circuit_demo", entityId: demo.id, kind: "edit", field: "replacementOwner", circuitId: demo.circuitId, demoId: demo.id, oldValue: demo.replacementOwnerId, newValue: input.toId, actorId: admin.id });
    await finish(tx, demo.circuitId, admin.id);
  });
  logger.info("demo.replacement_assigned", { demoId: demo.id, toId: input.toId, byId: admin.id });
  if (input.toId !== demo.replacementOwnerId) await notifyReplacementAssigned({ demoId: demo.id, toId: input.toId, byId: admin.id });
  revalidatePath(pathOf(demo));
  revalidatePath("/admin/schedule");
  return { ok: true };
}

export async function updateDemoReplacementVisit(
  demoId: string,
  input: { scheduledAt?: string; contactName?: string; contactPhone?: string; note?: string },
): Promise<Outcome> {
  const admin = await resolveAdmin();
  if (!admin) return { error: "Your session is no longer valid. Sign in again." };
  const g = await editableDemo(demoId, admin.id, "replacement_visit");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  if (!demo.replacementOwnerId) return { error: "Assign the replacement to someone first — the visit is theirs to arrange." };
  if (demo.replacementOwnerId !== admin.id && !isOps(admin.permissions as string[])) {
    logger.warn("demo.replacement_visit_refused", { demoId, actorId: admin.id });
    return { error: "Only the assignee or operations can arrange this visit." };
  }
  let scheduledAt: Date | null = null;
  if (input.scheduledAt) {
    scheduledAt = new Date(`${input.scheduledAt}:00.000Z`);
    if (Number.isNaN(scheduledAt.getTime())) return { error: "That is not a valid date and time." };
  }
  const contactName = input.contactName?.trim() || null;
  const contactPhone = input.contactPhone?.trim() || null;
  if (contactPhone && !contactName) return { error: "Say who the number belongs to — a phone number with no name helps nobody at the gate." };
  const existing = await db.scheduledEvent.findFirst({ where: { demoId, kind: "installation_day", status: "scheduled" }, orderBy: { startAt: "asc" } });
  await db.$transaction(async (tx) => {
    if (!scheduledAt) {
      if (existing) {
        await tx.scheduledEvent.update({ where: { id: existing.id }, data: { status: "cancelled", cancelledAt: new Date(), cancelledReason: "The slot was cleared — no visit is booked." } });
      }
    } else if (existing) {
      await tx.scheduledEvent.update({
        where: { id: existing.id },
        data: { startAt: scheduledAt, assigneeId: demo.replacementOwnerId!, contactName, contactPhone, note: input.note?.trim() || null },
      });
    } else {
      await tx.scheduledEvent.create({
        data: {
          kind: "installation_day",
          title: eventTitle("installation_day", demo.circuit.society.name),
          startAt: scheduledAt,
          assigneeId: demo.replacementOwnerId!,
          createdById: admin.id,
          societyId: demo.circuit.societyId,
          circuitId: demo.circuitId,
          demoId,
          contactName,
          contactPhone,
          note: input.note?.trim() || null,
        },
      });
    }
    await logChange(tx, { entity: "circuit_demo", entityId: demoId, kind: "edit", field: "replacementVisit", circuitId: demo.circuitId, demoId, oldValue: existing ? existing.startAt.toISOString() : null, newValue: input.scheduledAt ?? null, actorId: admin.id });
    await finish(tx, demo.circuitId, admin.id);
  });
  logger.info("demo.replacement_visit_updated", { demoId, actorId: admin.id, scheduledAt: input.scheduledAt });
  revalidatePath(pathOf(demo));
  revalidatePath("/admin/schedule");
  return { ok: true };
}

export type { DemoReplacementLine } from "@/lib/demo-step-core";

/** Record the replacement (the pivot day) — or correct it. The step itself is in src/lib/demo-step-core.ts. */
export async function recordDemoReplacement(input: {
  demoId: string;
  replacedOn: string;
  lines?: DemoReplacementLine[];
  followUp?: { plan: "field_revisit" | "society_completes"; reason: string };
}): Promise<Outcome> {
  const a = await actor("field");
  if ("error" in a) return { error: a.error };
  const r = await recordDemoReplacementAs(a.admin, input);
  return r.error ? { error: r.error } : { ok: true };
}

// ── Lock, unlock, reject ────────────────────────────────────────────────────

export async function unlockDemo(demoId: string, reason: string): Promise<Outcome> {
  const admin = await resolveAdmin();
  if (!admin) return { error: "Your session is no longer valid. Sign in again." };
  const demo = await db.circuitDemo.findUnique({ where: { id: demoId }, select: demoSelect });
  if (!demo) return { error: "That demo is no longer on record." };
  const shared = await sharedInReport(demo.id, demo.circuit.siteSurvey?.pipelineId);
  const refusal = refuseUnlock({ isOps: isOps(admin.permissions as string[]), reason, sharedInReport: shared });
  if (refusal) {
    logger.warn("demo.unlock_refused", { actorId: admin.id, demoId, refusal });
    return { error: refusal };
  }
  const until = unlockUntil(new Date());
  const gate = await requireSuperApproval({
    actorId: admin.id,
    actorEmail: admin.email,
    kind: "unlockDemo",
    summary: `Unlock Demo ${demo.sequence}, ${demo.circuit.society.name}, for editing after its report was shared — ${reason.trim()}`,
    societyId: demo.circuit.societyId,
    args: { demoId, reason },
  });
  if (gate) return gate;
  await db.$transaction(async (tx) => {
    await tx.circuitDemo.update({ where: { id: demoId }, data: { unlockedUntil: until, unlockedById: admin.id, unlockReason: reason.trim() } });
    await logChange(tx, { entity: "circuit_demo", entityId: demoId, kind: "unlock", circuitId: demo.circuitId, demoId, newValue: { until: until.toISOString() }, reason: reason.trim(), actorId: admin.id });
  });
  await scheduleJob("demo_relock_sweep", until);
  logger.info("demo.unlocked", { actorId: admin.id, demoId, until: until.toISOString(), reason: reason.trim() });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

export async function relockDemo(demoId: string): Promise<Outcome> {
  const a = await actor("ops");
  if ("error" in a) return { error: a.error };
  const demo = await db.circuitDemo.findUnique({ where: { id: demoId }, select: demoSelect });
  if (!demo) return { error: "That demo is no longer on record." };
  await db.$transaction(async (tx) => {
    await tx.circuitDemo.update({ where: { id: demoId }, data: { unlockedUntil: null } });
    await logChange(tx, { entity: "circuit_demo", entityId: demoId, kind: "relock", circuitId: demo.circuitId, demoId, actorId: a.admin.id });
  });
  logger.info("demo.relocked", { actorId: a.admin.id, demoId });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

/**
 * Change the number of lights a demo meters — demo mode only (2026-09-26,
 * user-asked). Outside demo mode the count a demo ran on is fixed with the
 * demo; a count typed wrong on a locked circuit goes through "Correct count"
 * on the inventory instead. The demo's figures re-derive, and the old value
 * is kept in the change log.
 */
export async function setDemoLightCount(input: { demoId: string; count: number; reason?: string }): Promise<Outcome> {
  const demoMode = await isDemoMode();
  // Demo mode: free, for field staff, as before. Live (2026-10-12,
  // user-asked — a demo's OWN historical count was mistakenly typed over
  // with the circuit's later, larger live count, and the only visible fix
  // was demo-mode-only): an operations lead may correct it too, same gate
  // and reason requirement as `correctLockedCount`'s inventory-line
  // correction — a demo's count is a historical fact, not something a
  // later recount of the circuit should silently override, and fixing a
  // past mistake has to stay possible once the system is live.
  const a = await actor(demoMode ? "field" : "ops");
  if ("error" in a) return { error: a.error };
  if (!demoMode) {
    if (!input.reason?.trim()) {
      return { error: "Say what was wrong — a correction with no stated reason cannot be reviewed later." };
    }
    if (!(await liveDemoCountCorrectionAllowed())) {
      logger.warn("demo.light_count_refused", { actorId: a.admin.id, demoId: input.demoId, reason: "live_correction_disabled" });
      return { error: "Live correction of a demo's light count is switched off for now — ask an operations lead to turn it back on in Settings if this is genuinely needed." };
    }
  }
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > 5000) return { error: "The light count must be a whole number between 1 and 5000." };
  const g = await editableDemo(input.demoId, a.admin.id, "light_count");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  if (demo.meteredLightCount === input.count) return { error: "That is already the demo's light count." };

  // The first live demo always feeds the full-installation/demo split; any
  // OTHER live demo only does when its own `combine` says it is a separate
  // population ("batch") rather than the same lights measured again
  // ("rerun") — demoLightsInstalled() adds exactly those (2026-10-17,
  // generalised from "the initial demo only" once a circuit's two real
  // demos both turned out to need to count).
  const liveDemos = await db.circuitDemo.findMany({
    where: { circuitId: demo.circuitId, voidedAt: null, rejected: false },
    orderBy: { sequence: "asc" },
    select: { id: true, combine: true },
  });
  const adjustment = representedCountAfterDemoCorrection({
    countsTowardTotal: demoCountFeedsTotal(liveDemos, demo.id),
    representedLightCount: demo.circuit.representedLightCount,
    oldDemoCount: demo.meteredLightCount,
    newDemoCount: input.count,
  });
  if ("error" in adjustment) {
    logger.warn("demo.light_count_refused", { actorId: a.admin.id, demoId: demo.id, reason: "represented_floor" });
    return { error: adjustment.error };
  }

  if (!demoMode) {
    const gate = await requireSuperApproval({
      actorId: a.admin.id,
      actorEmail: a.admin.email,
      kind: "setDemoLightCount",
      summary: `Correct Demo ${demo.sequence}'s light count on ${demo.circuit.society.name} — ${demo.meteredLightCount} → ${input.count}`,
      societyId: demo.circuit.societyId,
      args: input,
    });
    if (gate) return gate;
  }

  await db.$transaction(async (tx) => {
    await tx.circuitDemo.update({ where: { id: demo.id }, data: { meteredLightCount: input.count } });
    await logChange(tx, { entity: "circuit_demo", entityId: demo.id, kind: "edit", field: "meteredLightCount", circuitId: demo.circuitId, demoId: demo.id, oldValue: demo.meteredLightCount, newValue: input.count, reason: input.reason?.trim() || null, actorId: a.admin.id });
    // The total actually installed (full installation + demo lights) must
    // stay what it always was — the correction moves the SPLIT, not the
    // total (2026-10-05, user-asked, from an ATS Greens Paradiso report).
    if (adjustment.changed) {
      await tx.circuit.update({ where: { id: demo.circuitId }, data: { representedLightCount: adjustment.newRepresentedLightCount } });
      await logChange(tx, {
        entity: "circuit",
        entityId: demo.circuitId,
        kind: "edit",
        field: "representedLightCount",
        circuitId: demo.circuitId,
        demoId: demo.id,
        oldValue: demo.circuit.representedLightCount,
        newValue: adjustment.newRepresentedLightCount,
        reason: `The demo's own light count was corrected ${demo.meteredLightCount} → ${input.count} — the full installation moved by the same amount the other way, so the total installed stays unchanged.`,
        actorId: a.admin.id,
      });
    }
    // The survey page's own frozen "as recorded" snapshot (lightCountAtDemoLock)
    // is deliberately never touched by a later rescale or by the circuit's own
    // count moving on — but a CORRECTION is a different claim: it says the
    // figure locked in was never right, not that something changed since. If
    // the snapshot currently holds exactly the wrong value this demo is being
    // corrected FROM, it follows; a snapshot that reflects something else
    // (another demo, or a value nobody has seen since) is left alone — the
    // same "only values that coincide follow" rule as planCountCorrection
    // (2026-10-12, user-caught: "it should show 42 everywhere unless a
    // corrected count is added" — the survey page kept showing the pre-
    // correction figure).
    if (demo.circuit.lightCountAtDemoLock === demo.meteredLightCount) {
      await tx.circuit.update({ where: { id: demo.circuitId }, data: { lightCountAtDemoLock: input.count } });
      await logChange(tx, {
        entity: "circuit",
        entityId: demo.circuitId,
        kind: "edit",
        field: "lightCountAtDemoLock",
        circuitId: demo.circuitId,
        demoId: demo.id,
        oldValue: demo.circuit.lightCountAtDemoLock,
        newValue: input.count,
        reason: "The demo's own light count was corrected — the survey page's frozen record of what was recorded at demo-lock follows the correction, since it was the wrong figure that got frozen.",
        actorId: a.admin.id,
      });
    }
    await finish(tx, demo.circuitId, a.admin.id);
  });
  logger.info("demo.light_count_changed", { actorId: a.admin.id, demoId: demo.id, from: demo.meteredLightCount, to: input.count, representedLightCountChanged: adjustment.changed });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

/**
 * Correct a replacement line's own physical-unit count, directly — not
 * through the full replacement form, which re-asks for every line's type,
 * count and wattage at once (2026-11-04, user-asked: a lighter, one-field
 * edit for the one figure that's actually wrong). Display only — never
 * touches replacementCount, so unlike every other correction on this line
 * it needs no circuit-figure resync and cannot move the benchmark.
 */
export async function correctReplacementUnitsInstalled(input: { demoId: string; lineId: string; physicalUnits: number | null; reason: string }): Promise<Outcome> {
  const demoMode = await isDemoMode();
  const a = await actor(demoMode ? "field" : "ops");
  if ("error" in a) return { error: a.error };
  if (!input.reason.trim()) return { error: "Say what was wrong — a correction with no stated reason cannot be reviewed later." };
  if (input.physicalUnits !== null && (!Number.isInteger(input.physicalUnits) || input.physicalUnits < 1)) {
    return { error: "The physical unit count must be a whole number of 1 or more, or left blank to match Replaced." };
  }
  const g = await editableDemo(input.demoId, a.admin.id, "replacement_units");
  if ("error" in g) return { error: g.error };
  const line = await db.circuitDevice.findUnique({
    where: { id: input.lineId },
    select: { id: true, circuitId: true, replacementUnitsInstalled: true },
  });
  if (!line || line.circuitId !== g.demo.circuitId) return { error: "That inventory line is no longer on record." };

  await db.$transaction(async (tx) => {
    await tx.circuitDevice.update({ where: { id: input.lineId }, data: { replacementUnitsInstalled: input.physicalUnits } });
    await logChange(tx, {
      entity: "circuit_device", entityId: input.lineId, kind: "edit", field: "replacementUnitsInstalled",
      circuitId: g.demo.circuitId, demoId: input.demoId,
      oldValue: line.replacementUnitsInstalled, newValue: input.physicalUnits,
      reason: input.reason.trim(), actorId: a.admin.id,
    });
  });
  logger.info("demo.replacement_units_corrected", { actorId: a.admin.id, demoId: input.demoId, lineId: input.lineId, from: line.replacementUnitsInstalled, to: input.physicalUnits });
  revalidatePath(pathOf(g.demo));
  return { ok: true };
}

/**
 * Delete a demo completely — until go-live (2026-09-26, the user's call:
 * "when user deletes a demo it should get deleted completely, no history, no
 * record remains"). Demo mode is the pre-go-live switch (production runs
 * without DEMO_MODE), so there the demo, its days, accepted sets, gate
 * passes, booked visits, reviews and every change-log line about it are
 * removed, and its id is taken out of any demo report. Figures re-derive.
 *
 * The meter's own installation history is left alone: it records where a
 * physical meter was, which stays true whichever demo recorded it.
 */
async function purgeDemo(tx: Tx, demo: { id: string; circuitId: string }) {
  await tx.changeLog.deleteMany({ where: { demoId: demo.id } });
  await tx.changeLog.deleteMany({ where: { entity: "circuit_demo", entityId: demo.id } });
  const reports = await tx.demoReport.findMany({ where: { demoIds: { has: demo.id } }, select: { id: true, demoIds: true } });
  for (const r of reports) {
    await tx.demoReport.update({ where: { id: r.id }, data: { demoIds: r.demoIds.filter((x) => x !== demo.id) } });
  }
  // Readings, acceptances, gate passes, scheduled visits and reviews cascade.
  await tx.circuitDemo.delete({ where: { id: demo.id } });
}

/**
 * Remove a demo started by mistake — a duplicate (2026-09-26, user-asked).
 * In demo mode (before go-live) it is deleted completely (purgeDemo). In
 * normal operation it is soft-removed: the row stays with who removed it,
 * when and why, listed under "removed". Operations only; a demo in a report
 * shared with the society has to be unlocked first, as for any edit.
 */
export async function removeDemo(input: { demoId: string; reason: string }): Promise<Outcome> {
  const a = await actor("ops");
  if ("error" in a) {
    logger.warn("demo.remove_refused", { demoId: input.demoId, reason: "not_ops" });
    return { error: "Removing a demo is an operations lead action." };
  }
  const whitewash = await isDemoMode();
  const reason = input.reason?.trim() ?? "";
  if (!reason && !whitewash) return { error: "Say why the demo is being removed — for example that it duplicates another." };
  const g = await editableDemo(input.demoId, a.admin.id, "remove");
  if ("error" in g) return { error: g.error };
  const demo = g.demo;
  if (!whitewash) {
    const gate = await requireSuperApproval({
      actorId: a.admin.id,
      actorEmail: a.admin.email,
      kind: "removeDemo",
      summary: `Remove Demo ${demo.sequence}, ${demo.circuit.society.name} — ${reason}`,
      societyId: demo.circuit.societyId,
      args: input,
    });
    if (gate) return gate;
  }
  await db.$transaction(async (tx) => {
    if (whitewash) {
      await purgeDemo(tx, demo);
    } else {
      await tx.circuitDemo.update({ where: { id: demo.id }, data: { voidedAt: new Date(), voidedById: a.admin.id, voidReason: reason } });
      // A booked replacement day for a demo that no longer exists is a visit
      // nobody should make.
      await tx.scheduledEvent.updateMany({
        where: { demoId: demo.id, status: "scheduled" },
        data: { status: "cancelled", cancelledAt: new Date(), cancelledReason: `Demo ${demo.sequence} removed: ${reason}` },
      });
      await tx.demoResultReview.updateMany({
        where: { demoId: demo.id, state: "open" },
        data: { state: "resolved", resolvedAt: new Date(), resolvedById: a.admin.id, resolutionNote: `Demo removed: ${reason}` },
      });
      await logChange(tx, { entity: "circuit_demo", entityId: demo.id, kind: "edit", field: "removed", circuitId: demo.circuitId, demoId: demo.id, oldValue: { sequence: demo.sequence }, newValue: null, reason, actorId: a.admin.id });
    }
    await finish(tx, demo.circuitId, a.admin.id);
  });
  logger.info(whitewash ? "demo.deleted" : "demo.removed", { actorId: a.admin.id, circuitId: demo.circuitId, sequence: demo.sequence });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

/** Demo mode: delete a demo that was soft-removed earlier, completely. */
export async function purgeRemovedDemo(input: { demoId: string }): Promise<Outcome> {
  const a = await actor("ops");
  if ("error" in a) return { error: "Deleting a demo is an operations lead action." };
  if (!(await isDemoMode())) return { error: "Deleting a demo completely is only available in demo mode, before go-live." };
  const demo = await db.circuitDemo.findUnique({ where: { id: input.demoId }, select: { id: true, circuitId: true, voidedAt: true, sequence: true, circuit: { select: { societyId: true } } } });
  if (!demo || !demo.voidedAt) return { error: "That removed demo is no longer on record." };
  await db.$transaction(async (tx) => {
    await purgeDemo(tx, demo);
    await finish(tx, demo.circuitId, a.admin.id);
  });
  logger.info("demo.deleted", { actorId: a.admin.id, circuitId: demo.circuitId, sequence: demo.sequence });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

export async function setDemoRejected(input: { demoId: string; rejected: boolean; reason?: string }): Promise<Outcome> {
  const a = await actor("ops");
  if ("error" in a) return { error: "Deciding which demos count is an operations lead action." };
  if (input.rejected && !input.reason?.trim()) return { error: "Say why this demo is being rejected — a rejection with no stated reason cannot be reviewed later." };
  const demo = await db.circuitDemo.findUnique({ where: { id: input.demoId }, select: demoSelect });
  if (!demo) return { error: "That demo is no longer on record." };
  if (!(await isDemoMode())) {
    const gate = await requireSuperApproval({
      actorId: a.admin.id,
      actorEmail: a.admin.email,
      kind: "setDemoRejected",
      summary: `${input.rejected ? "Reject" : "Un-reject"} Demo ${demo.sequence}, ${demo.circuit.society.name}${input.reason ? ` — ${input.reason}` : ""}`,
      societyId: demo.circuit.societyId,
      args: input,
    });
    if (gate) return gate;
  }
  await db.$transaction(async (tx) => {
    await tx.circuitDemo.update({
      where: { id: input.demoId },
      data: { rejected: input.rejected, rejectionReason: input.rejected ? input.reason!.trim() : null, decidedById: a.admin.id, decidedAt: new Date() },
    });
    await logChange(tx, { entity: "circuit_demo", entityId: input.demoId, kind: "edit", field: "rejected", circuitId: demo.circuitId, demoId: input.demoId, oldValue: demo.rejected, newValue: input.rejected, reason: input.reason?.trim() ?? null, actorId: a.admin.id });
    await finish(tx, demo.circuitId, a.admin.id);
  });
  logger.info("demo.decided", { actorId: a.admin.id, demoId: input.demoId, rejected: input.rejected });
  revalidatePath(pathOf(demo));
  return { ok: true };
}

export async function setBenchmarkOverride(input: { circuitId: string; pct: number | null; reason?: string }): Promise<Outcome> {
  const a = await actor("ops");
  if ("error" in a) return { error: "Overriding a benchmark is an operations lead action." };
  if (input.pct !== null) {
    if (!Number.isFinite(input.pct) || input.pct <= 0 || input.pct >= 100) return { error: "A savings benchmark is a percentage between 0 and 100." };
    if (!input.reason?.trim()) return { error: "Say why — an overridden benchmark with no stated reason is indistinguishable from a typo." };
  }
  const circuit = await db.circuit.findUnique({
    where: { id: input.circuitId },
    select: { id: true, societyId: true, benchmarkOverridePct: true, society: { select: { name: true } } },
  });
  if (!circuit) return { error: "That circuit no longer exists." };
  if (!(await isDemoMode())) {
    const gate = await requireSuperApproval({
      actorId: a.admin.id,
      actorEmail: a.admin.email,
      kind: "setBenchmarkOverride",
      summary:
        input.pct === null
          ? `Clear the benchmark override on ${circuit.society.name} — was ${circuit.benchmarkOverridePct}%`
          : `Set the benchmark override on ${circuit.society.name} — ${circuit.benchmarkOverridePct ?? "the demo's measured figure"} → ${input.pct}% — ${input.reason!.trim()}`,
      societyId: circuit.societyId,
      args: input,
    });
    if (gate) return gate;
  }
  await db.$transaction(async (tx) => {
    await tx.circuit.update({
      where: { id: input.circuitId },
      data:
        input.pct === null
          ? { benchmarkOverridePct: null, benchmarkOverrideReason: null, benchmarkOverrideById: null, benchmarkOverrideAt: null }
          : { benchmarkOverridePct: input.pct, benchmarkOverrideReason: input.reason!.trim(), benchmarkOverrideById: a.admin.id, benchmarkOverrideAt: new Date() },
    });
    await logChange(tx, { entity: "circuit", entityId: input.circuitId, kind: "edit", field: "benchmarkOverride", circuitId: input.circuitId, oldValue: circuit.benchmarkOverridePct, newValue: input.pct, reason: input.reason?.trim() ?? null, actorId: a.admin.id });
    await finish(tx, input.circuitId, a.admin.id);
  });
  logger.info("circuit.benchmark_override", { actorId: a.admin.id, circuitId: input.circuitId, pct: input.pct });
  // The agreed saving is what every month is billed on, so the released
  // months follow it as new versions — the invoices themselves untouched
  // (2026-12-03, user's rule: a bill shows the agreed figure as it stands).
  try {
    await rederiveInvoiceMonthsAfterRescale(circuit.id, "0000-00", a.admin.id);
  } catch (err) {
    logger.warn("circuit.benchmark_override_rederive_failed", { circuitId: circuit.id, error: err instanceof Error ? err.message : String(err) });
  }
  revalidatePath(`/admin/societies/${circuit.societyId}/circuits/${circuit.id}`);
  return { ok: true };
}

/**
 * The pre-installation report's "assign for investigation": a demo's
 * before-average far from the circuit's theoretical load is filed as a
 * non-blocking anomaly for somebody to look at on site.
 */
export async function raisePreInstallInvestigation(
  circuitId: string,
  note: string,
  variancePct: number,
): Promise<{ error: string } | { ok: true }> {
  const admin = await resolveAdmin();
  if (!admin || !(admin.permissions as string[]).includes("manage_survey")) {
    return { error: "Raising an investigation is a field-survey action." };
  }
  if (!note.trim()) return { error: "Say what the inspector should look for." };
  const circuit = await db.circuit.findUnique({
    where: { id: circuitId },
    select: { id: true, societyId: true, voidedAt: true },
  });
  if (!circuit || circuit.voidedAt) return { error: "That circuit no longer exists." };
  await db.readingAnomaly.create({
    data: {
      circuitId: circuit.id,
      period: new Date().toISOString().slice(0, 7),
      kind: "out_of_range",
      detail: `Pre-installation average varies ${variancePct > 0 ? "+" : ""}${variancePct.toFixed(1)}% from the circuit's theoretical load — assigned for on-site investigation: ${note.trim()}`,
      deviationPct: variancePct,
      blocksBilling: false,
    },
  });
  logger.info("circuit.investigation_raised", { actorId: admin.id, circuitId: circuit.id, variancePct });
  revalidatePath(`/admin/societies/${circuit.societyId}/circuits/${circuit.id}`);
  return { ok: true };
}
