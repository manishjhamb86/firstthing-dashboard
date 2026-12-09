// CON-45 — the shared assembly behind all three consumption reports.
// Everything renders straight from the stored readings and the circuit's
// record, so the paper and the database can never disagree — the same
// property the agreement print route (FEAT-029) was built on.

import { rescaleBasisOf } from "@/lib/rescale-basis";
import { savingsWorking, type SavingsWorking } from "@/lib/savings-working";
import { monthLabel } from "@/lib/format-date";
import { rescaledBaselineFor } from "@/lib/benchmark-rescale";
import { db } from "@/lib/db";
import { termPricedLights, type OfferCircuitTerm } from "@/lib/offer";
import { baselineLightCount } from "@/lib/circuit-demos";
import { demoLightsInstalled, fullInstallSavingsEstimate, totalLights } from "@/lib/light-population";
import { currentDemoOf } from "@/lib/circuit-figures";
import { circuitMonitoringStart } from "@/lib/monitoring-projection";
import { daysInPeriod } from "@/lib/reading-normalize";
import {
  periodSavingsSummary,
  savingsBand,
  savingsPct,
  exclusionFromDevices,
  excludedKwhAt,
  type Exclusion,
  expectedDailyKwh,
  theoreticalDailyKwh,
  varianceAgainstTheoretical,
  monitoringDayAutoExclusion,
  type SavingsBand,
  type VarianceBand,
} from "@/lib/circuit-load";
import { savingsBaselineAt, commissionedLightCount, lightCountAt, type SavingsAgainst } from "@/lib/savings-baseline";
import { buildSavingsTrace, type SavingsTrace } from "@/lib/savings-trace";
import { agreementTerms } from "@/lib/agreement-tolerance";

export type ReportDay = {
  date: string;
  kWh: number;
  intervalCount: number | null;
  expectedIntervals: number | null;
  excluded: boolean;
  excludedReason: string | null;
  variancePct: number | null;
  varianceBand: VarianceBand | null;
  savingsPct: number | null;
  savingsBand: SavingsBand | null;
};

export type CircuitFeeLineForMonth = {
  savedValue: number;
  amount: number;
  societyNet: number;
};

/**
 * The ACTUAL invoiced fee for one circuit's one month — read ONLY from a
 * RELEASED calculation's own fee line (user-asked 2026-09-24). Still the
 * only source for `amount` (what the society is really charged); a
 * `superseded` version's status is no longer `released`, so this can never
 * read a stale re-derivation. Null for a month that has not been released
 * yet.
 *
 * `savedValue`/`societyNet` here are the MEASURED figures the real invoice
 * was reconciled against — `buildMonthlySnapshot` below replaces them with
 * its own benchmark-driven estimate when one can be computed (2026-10-12,
 * user-specified), deliberately now a second, independently-computed
 * figure for what was SAVED — but never for `amount`, which always stays
 * the one real, invoiced number.
 */
export async function circuitFeeLineFor(circuitId: string, period: string): Promise<CircuitFeeLineForMonth | null> {
  const line = await db.circuitFeeLine.findFirst({
    where: { circuitId, calculation: { period, status: "released" } },
    select: { savedValue: true, amount: true },
  });
  if (!line) return null;
  return { savedValue: line.savedValue, amount: line.amount, societyNet: line.savedValue - line.amount };
}

/**
 * One circuit's reports (2026-09-26). The pre- and post-installation reports
 * are a DEMO's — its own days inside its own periods, nothing before, between
 * or after — and `demoId` picks which demo (default: the current one). The
 * monthly report reads the monitoring rows, from the billing start.
 */
export async function loadCircuitReport(circuitId: string, demoId?: string | null) {
  const circuit = await db.circuit.findUnique({
    where: { id: circuitId },
    include: {
      society: true,
      devices: {
        orderBy: { createdAt: "asc" },
        include: {
          deviceType: { select: { name: true } },
          replacementType: { select: { name: true } },
          keptChanges: { where: { voidedAt: null }, orderBy: { effectiveDate: "asc" } },
        },
      },
      rescaleEvents: true,
      // NO supersededAt filter, deliberately: supersession is an in-place
      // UPDATE (one row per date; supersededValue keeps what was replaced),
      // so a non-null supersededAt marks a CORRECTED day whose kWh is the
      // value in force.
      meterReadings: { where: { source: "csv" }, orderBy: { date: "asc" } },
      demos: {
        where: { voidedAt: null },
        orderBy: { sequence: "asc" },
        include: { readings: { orderBy: { date: "asc" } } },
      },
      siteSurvey: {
        select: {
          pipeline: {
            select: {
              contract: {
                select: { versions: { orderBy: { version: "desc" }, take: 1, select: { unitElectricityRate: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!circuit) return null;

  const demo =
    (demoId ? circuit.demos.find((d) => d.id === demoId) : null) ?? currentDemoOf(circuit.demos) ?? null;
  // A line split across demos (CircuitDevice.demoId, 2026-10-17) belongs to
  // ONE demo only — a line with no demoId still belongs to every demo, the
  // ordinary one-demo-per-circuit case. This demo's own report must only
  // read ITS OWN lines, the same scoping recordDemoReplacementAs applies.
  const demoDevices = demo ? circuit.devices.filter((d) => d.demoId === null || d.demoId === demo.id) : circuit.devices;
  // A demo's own light count can be corrected (demo mode) without touching
  // the circuit's inventory — "a demo is measured on the lights it was run
  // on" — so the report's own theoretical has to follow THAT demo's count,
  // the same rule the meter's one-time load test already applies, not the
  // raw inventory total (2026-10-02, user-caught).
  const theoretical = demo
    ? expectedDailyKwh({ meteredLightCount: demo.meteredLightCount, wattage: circuit.wattage, workingHours: circuit.workingHours ?? 24, devices: demoDevices })
    : demoDevices.length > 0
      ? theoreticalDailyKwh(demoDevices)
      : null;
  // Fixtures left on the circuit unreplaced: their draw comes off both the
  // before and after figures before any saving is stated (2026-09-26).
  const exclusion = exclusionFromDevices(demoDevices);
  // The monthly report is monitoring: what the full installation recorded
  // about the kept fixtures applies (2026-09-27). The demo's reports keep the
  // deduction as it was at the demo.
  const monitoringExclusion = exclusionFromDevices(circuit.devices, "monitoring");

  type Row = {
    date: Date;
    kWh: number;
    excludedAt: Date | null;
    excludedReason: string | null;
    intervalCount?: number | null;
    hoursCovered?: number | null;
    expectedIntervals?: number | null;
  };
  const toDay = (r: Row, phase: "pre" | "post", baselineFor: (d: Date) => number | null, ex: Exclusion = exclusion): ReportDay => {
    let variancePct: number | null = null;
    let vBand: VarianceBand | null = null;
    let sPct: number | null = null;
    let sBand: SavingsBand | null = null;
    if (phase === "pre" && theoretical !== null) {
      const v = varianceAgainstTheoretical(r.kWh, theoretical);
      variancePct = v.pct;
      vBand = v.band;
    } else if (phase === "post") {
      const b = baselineFor(r.date);
      sPct = b === null ? null : savingsPct(b, r.kWh, ex, r.date);
      sBand = sPct === null ? null : savingsBand(sPct);
    }
    return {
      date: r.date.toISOString().slice(0, 10),
      kWh: r.kWh,
      intervalCount: r.intervalCount ?? r.hoursCovered ?? null,
      expectedIntervals: r.expectedIntervals ?? (r.hoursCovered != null ? 24 : null),
      excluded: r.excludedAt !== null,
      excludedReason: r.excludedReason,
      variancePct,
      varianceBand: vBand,
      savingsPct: sPct,
      savingsBand: sBand,
    };
  };

  // The demo's own days — only its own periods' rows live on it.
  // A set period is the only source of its days (2026-12-02, user-caught: a
  // demo whose period was moved still listed the days of its old period).
  const inPeriod = (d: Date, from: Date | null | undefined, to: Date | null | undefined) =>
    (!from || d.getTime() >= from.getTime()) && (!to || d.getTime() <= to.getTime());
  const preRows = demo ? demo.readings.filter((r) => r.phase === "pre" && inPeriod(r.date, demo.preFrom, demo.preTo)) : [];
  const preDays = preRows.map((r) => toDay(r, "pre", () => null));
  const preIncluded = preDays.filter((d) => !d.excluded);
  const preAverage =
    preIncluded.length > 0 ? preIncluded.reduce((s, d) => s + d.kWh, 0) / preIncluded.length : null;
  const demoBaseline = demo?.preInstallBaseline ?? preAverage;
  const demoPostDays = demo
    ? demo.readings.filter((r) => r.phase === "post" && inPeriod(r.date, demo.postFrom, demo.postTo)).map((r) => toDay(r, "post", () => demoBaseline))
    : [];

  // Monitoring days, from the billing start (when one is known). An
  // operator's own excludedAt always wins; otherwise an offline (0 kWh) or
  // more-than-5-hours-missing day is excluded automatically, so it can
  // never read as a real saving and can never enter the month's average
  // (2026-10-17, user-asked) — see monitoringDayAutoExclusion's own note.
  const monitoringStart = await circuitMonitoringStart(circuitId);
  const postDays = circuit.meterReadings
    .filter((r) => monitoringStart === null || r.date.getTime() >= monitoringStart.getTime())
    .map((r) => {
      const autoReason = r.excludedAt === null ? monitoringDayAutoExclusion(r) : null;
      const row = autoReason ? { ...r, excludedAt: r.date, excludedReason: autoReason } : r;
      // Each monitoring day uses the MONITORING deduction, the same one the
      // month's average uses (2026-12-09, user-caught: Arihant Arden's rows
      // read 56% under a 45.23% average because the rows took the demo's).
      return toDay(row, "post", (d) => savingsBaselineAt(circuit, d), monitoringExclusion);
    });

  const avgVariance =
    preAverage !== null && theoretical !== null ? varianceAgainstTheoretical(preAverage, theoretical) : null;
  const effBaselineNow = savingsBaselineAt(circuit, new Date());

  // Full installation + demo lights (2026-09-27): the stored count is the full
  // installation alone.
  const demoLights = demoLightsInstalled({ meteredLightCount: circuit.meteredLightCount, demos: circuit.demos, devices: circuit.devices });

  return {
    circuit,
    demoLights,
    monitoringExclusion,
    society: circuit.society,
    demo,
    demos: circuit.demos.map((d) => ({ id: d.id, sequence: d.sequence, rejected: d.rejected, combine: d.combine })),
    theoretical,
    preDays,
    postDays,
    demoPostDays,
    demoBaseline,
    demoWindows: {
      pre: demo?.preFrom && demo.preTo ? { from: demo.preFrom, to: demo.preTo } : null,
      post: demo?.postFrom && demo.postTo ? { from: demo.postFrom, to: demo.postTo } : null,
    },
    preAverage,
    preIncludedCount: preIncluded.length,
    avgVariance,
    effBaselineNow,
    exclusion,
    inventory: circuit.devices.map((l) => ({
      id: l.id,
      name: l.deviceType.name,
      count: l.count,
      wattage: l.wattage,
      hoursPerDay: l.hoursPerDay,
      kWhPerDay: (l.count * l.wattage * l.hoursPerDay) / 1000,
      replacementName: l.replacementType?.name ?? null,
      replacementCount: l.replacementCount,
      replacementWattage: l.replacementWattage,
      replacementUnitsInstalled: l.replacementUnitsInstalled,
      excluded: l.excludedFromCalculation,
    })),
  };
}

/** The monitoring days of one explicitly-selected month (INV-04). */
export function monthDays(
  report: NonNullable<Awaited<ReturnType<typeof loadCircuitReport>>>,
  month: string,
): ReportDay[] {
  return report.postDays.filter((d) => d.date.startsWith(month));
}

export function monthsWithData(
  report: NonNullable<Awaited<ReturnType<typeof loadCircuitReport>>>,
): string[] {
  return [...new Set(report.postDays.map((d) => d.date.slice(0, 7)))].sort();
}

export function summarize(
  baseline: number | null | ((date: Date) => number | null),
  days: ReportDay[],
  ex?: Exclusion,
) {
  return periodSavingsSummary(
    baseline,
    days.map((d) => ({ date: d.date, kWh: d.kWh, excluded: d.excluded })),
    ex,
  );
}

/**
 * Everything the monthly savings report shows, as plain data — so the SAME
 * sheet renders live for the operator and from a frozen, published copy for
 * the society (user-asked 2026-09-24: publish the report to the customer's
 * Documents tab). A published report is this object stored at the moment of
 * publishing; later reading corrections produce a new version rather than
 * silently changing what the society was shown (ADR-005).
 */
export type SavingsReportSnapshot = {
  societyName: string;
  societyLocation: string;
  circuitLabel: string;
  meteredLightCount: number;
  /** The full installation — not counting the demo lights. */
  representedLightCount: number;
  demoLights: number;
  benchmarkSavingsPct: number | null;
  /** What the savings are measured against. Absent = the benchmark consumption (the original behaviour). */
  savingsAgainst?: SavingsAgainst;
  month: string;
  baselineKwhPerDay: number | null;
  days: ReportDay[];
  summary: ReturnType<typeof summarize>;
  /** Fittings on the circuit that were not replaced, and how their draw comes
   *  off the saving (2026-12-09: the monthly report explains it the same way
   *  the demo reports do). Absent when nothing was kept. */
  exclusion?: Exclusion;
  /** The month's saving worked out in plain words (2026-12-09) — present when lights not ours are on the circuit. */
  working?: SavingsWorking;
  fee: CircuitFeeLineForMonth | null;
  generatedAt: string;
};

/**
 * The report's own rupee figure and the numbers it is made of (2026-10-12,
 * user-specified): the "before" figure of the demo's lights — the benchmark
 * consumption or the theoretical consumption, per the circuit's own basis —
 * extrapolated to every light installed, at the contracted benchmark %.
 * Shared by the snapshot and the calculation trace so the two cannot differ.
 */
export function monthlyEstimate(
  report: NonNullable<Awaited<ReturnType<typeof loadCircuitReport>>>,
  month: string,
) {
  const c = report.circuit;
  const unitRate = c.siteSurvey?.pipeline.contract?.versions[0]?.unitElectricityRate ?? null;
  // The lights the "before" figure was measured on: every demo the baseline
  // adds up (the first, plus each one on different lights) — never one demo
  // alone (2026-12-02, user-caught: Aditya Urban Casa divided its 122-light
  // consumption by demo 2's own count).
  const demoLightCount =
    baselineLightCount(c.demos.map((d) => ({ sequence: d.sequence, meteredLightCount: d.meteredLightCount, combine: d.combine, rejected: d.rejected }))) ??
    report.demo?.meteredLightCount ??
    null;
  // The demo's own "before" figure, on the basis the circuit is measured against.
  // Taken at the two places the report shows it, and the rest of the sum
  // worked from that in one step (2026-12-02, user's rule): 1.81 ÷ 16 ×
  // 1,155 × 30, never an unseen 1.808667 nor a rounded per-light figure.
  // As per agreement: the agreement's consumption per light × the lights the
  // demo's "before" figure covers, so the rest of the sum works on it exactly
  // as on the other two (2026-12-05).
  const rawBefore =
    c.savingsAgainst === "agreement"
      ? c.agreementKwhPerLight !== null && demoLightCount
        ? c.agreementKwhPerLight * demoLightCount
        : null
      : c.savingsAgainst === "theoretical"
        ? c.theoreticalBaseline
        : c.preInstallBaseline;
  const demoBefore = rawBefore === null ? null : Math.round(rawBefore * 100) / 100;
  const totalLightCount = totalLights(c.representedLightCount, report.demoLights);
  const daysInMonth = daysInPeriod(month);
  // Fixtures left on the circuit unreplaced at the demo (2026-12-03, user-
  // caught on a 47-light demo with 2 surface lights kept): the "before"
  // figure includes their draw, but they are not part of the lights the
  // installation stands for. Their share comes off first and the per-light
  // figure is over the replaced lights only — (20.37 − 0.86) ÷ 45, never
  // 20.37 ÷ 47. The same rule the bill's own stats already apply.
  const ex = report.exclusion;
  const keptCount = ex.keptLike.reduce((n, k) => n + k.count, 0) + ex.keptOther.reduce((n, k) => n + k.count, 0);
  const keptKwh = demoBefore === null || keptCount === 0 ? 0 : Math.round(excludedKwhAt(demoBefore, ex) * 100) / 100;
  const kept =
    demoLightCount !== null && keptCount > 0 && keptCount < demoLightCount && demoBefore !== null && keptKwh < demoBefore
      ? {
          count: keptCount,
          kwhPerDay: keptKwh,
          label: [...ex.keptLike, ...ex.keptOther].map((k) => `${k.count} × ${k.name}`).join(", "),
        }
      : null;
  const estimate =
    c.preInstallBaseline !== null &&
    demoBefore !== null &&
    demoLightCount !== null &&
    demoLightCount > 0 &&
    c.benchmarkSavingsPct !== null &&
    unitRate !== null
      ? fullInstallSavingsEstimate({
          demoBaselineKwhPerDay: kept ? demoBefore - kept.kwhPerDay : demoBefore,
          demoLightCount: kept ? demoLightCount - kept.count : demoLightCount,
          totalLightCount,
          benchmarkSavingsPct: c.benchmarkSavingsPct,
          daysInMonth,
          unitElectricityRate: unitRate,
        })
      : null;
  return {
    estimate,
    inputs:
      estimate && demoBefore !== null && demoLightCount !== null && unitRate !== null
        ? { baselineKwhPerDayUsed: demoBefore, demoLightCount, totalLightCount, daysInMonth, unitElectricityRate: unitRate, kept }
        : null,
  };
}

/**
 * The pre-installation consumption the signed agreement priced for this
 * circuit, and for how many lights (2026-12-04, user-asked): the accepted
 * offer's own circuit terms. An older offer without the figure is worked from
 * the demo baseline it carried, scaled to the lights it priced.
 */
async function agreementConsumptionFor(circuitId: string): Promise<{ kwhPerDay: number; lights: number; basis: string | null } | null> {
  const circuit = await db.circuit.findUnique({ where: { id: circuitId }, select: { siteSurvey: { select: { pipelineId: true } } } });
  const pipelineId = circuit?.siteSurvey?.pipelineId;
  if (!pipelineId) return null;
  const offer = await db.offer.findFirst({ where: { pipelineId, status: "accepted" }, orderBy: { version: "desc" }, select: { circuitTerms: true } });
  const term = ((offer?.circuitTerms as OfferCircuitTerm[] | null) ?? []).find((t) => t.circuitId === circuitId);
  if (!term) return null;
  const lights = termPricedLights(term);
  const kwh = term.preInstallKwhPerDay ?? (term.meteredLightCount > 0 ? (term.preInstallBaseline / term.meteredLightCount) * lights : null);
  const basis = term.reconciledFromDemo && term.preInstallBasis !== "agreement" ? "import" : (term.preInstallBasis ?? null);
  return kwh === null ? null : { kwhPerDay: kwh, lights, basis };
}

/** The released fee line's own figures for one circuit-month, for the trace's cross-checks. */
async function releasedLineFor(circuitId: string, period: string) {
  return db.circuitFeeLine.findFirst({
    where: { circuitId, calculation: { period, status: "released" } },
    select: {
      baselineKwhPerDay: true,
      savingsAgainst: true,
      measuredSavingsPct: true,
      benchmarkSavingsPct: true,
      savedKwh: true,
      savedValue: true,
      amount: true,
      coverageDays: true,
    },
  });
}

/**
 * The end-to-end calculation trace shown above the monthly report: every
 * figure in the order it was arrived at, with the arithmetic between them.
 * Built from the same data the report itself renders, by the pure
 * `buildSavingsTrace`, so a number on the trace and the same number on the
 * report can only disagree if there is a real bug — which its checks flag.
 */
export async function buildMonthlyTrace(
  report: NonNullable<Awaited<ReturnType<typeof loadCircuitReport>>>,
  month: string,
  snapshot: SavingsReportSnapshot,
): Promise<SavingsTrace> {
  const c = report.circuit;
  const { estimate, inputs } = monthlyEstimate(report, month);
  const [released, terms] = await Promise.all([releasedLineFor(c.id, month), agreementTerms(c.id, month)]);
  const monthEnd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
  // The lights the benchmark was measured on: the demos it adds up, else the
  // circuit's metered lights (a demo filed from its paper report).
  const demoLights =
    baselineLightCount(c.demos.map((d) => ({ sequence: d.sequence, meteredLightCount: d.meteredLightCount, combine: d.combine, rejected: d.rejected }))) ??
    report.demo?.meteredLightCount ??
    (c.meteredLightCount > 0 ? c.meteredLightCount : null);
  const inventoryLights = report.inventory.reduce((n, l) => n + l.count, 0);
  return buildSavingsTrace({
    period: month,
    basis: c.savingsAgainst,
    benchmarkLights: demoLights,
    theoreticalLights: inventoryLights > 0 ? inventoryLights : demoLights,
    agreement: await agreementConsumptionFor(c.id),
    benchmarkKwh: c.preInstallBaseline,
    theoreticalKwh: c.theoreticalBaseline,
    demos: c.demos
      .filter((d) => !d.voidedAt)
      .map((d) => ({ sequence: d.sequence, lights: d.meteredLightCount, preAverage: d.preInstallBaseline, postAverage: d.postInstallAverage, savingsPct: d.savingsPct, rejected: d.rejected })),
    inventory: report.inventory.map((l) => ({ name: l.name, count: l.count, wattage: l.wattage, hoursPerDay: l.hoursPerDay, excluded: l.excluded })),
    rescales: (() => {
      const basis = rescaleBasisOf(c);
      return c.rescaleEvents
        .filter((e) => !e.voidedAt && e.effectiveDate.getTime() <= monthEnd.getTime())
        .map((e) => ({ ...e, expected: c.preInstallBaseline == null ? undefined : rescaledBaselineFor({ ...basis, newLightCount: e.newLightCount }) }));
    })(),
    demoExclusion: report.exclusion,
    commissionedLights: commissionedLightCount(c.meteredLightCount, c.rescaleEvents),
    lightsAtMonthEnd: lightCountAt(c, monthEnd),
    baselineAt: (d) => savingsBaselineAt(c, d),
    exclusion: report.monitoringExclusion,
    days: snapshot.days.map((d) => ({ date: d.date, kWh: d.kWh, excluded: d.excluded, excludedReason: d.excludedReason })),
    contractedBenchmarkPct: c.benchmarkSavingsPct,
    reportedSavingsPct: snapshot.summary.savingsPct,
    reportedAverageKwh: snapshot.summary.averageKwh,
    estimate: estimate && inputs ? { ...inputs, baselineKwh: estimate.baselineKwh, savedKwh: estimate.savedKwh, savedValue: estimate.savedValue } : null,
    terms,
    releasedLine: released,
  });
}

export async function buildMonthlySnapshot(
  report: NonNullable<Awaited<ReturnType<typeof loadCircuitReport>>>,
  month: string,
): Promise<SavingsReportSnapshot> {
  const days = monthDays(report, month);
  // The baseline in force DURING the reported month, not at generation time
  // (2026-10-02, user-caught) — a report run after a later rescale was
  // headlining August against September's baseline while every one of its
  // own day rows correctly used August's. `summary` now resolves per day
  // (`periodSavingsSummary`); the single "Baseline in force" figure shown
  // alongside it is the baseline as of the last counted day of the month
  // itself, so the two can never disagree the way they did here.
  const baselineAt = (d: Date) => savingsBaselineAt(report.circuit, d);
  const lastDay = days.length > 0 ? new Date(days[days.length - 1].date) : null;

  // The report's OWN figure (2026-10-12, user-specified) — the demo's own
  // frozen baseline and light count, extrapolated to the whole-society total
  // at the LATEST benchmark, independent of any month's actual readings.
  // Deliberately separate from what is actually billed: `amount` below still
  // comes only from a released fee line (never computed here), so this
  // changes what the report SAYS was saved without touching what the
  // society is invoiced.
  const { estimate } = monthlyEstimate(report, month);
  const realFee = await circuitFeeLineFor(report.circuit.id, month);
  const fee: CircuitFeeLineForMonth | null =
    estimate && realFee
      ? { savedValue: estimate.savedValue, amount: realFee.amount, societyNet: estimate.savedValue - realFee.amount }
      : realFee;

  const summary = summarize(baselineAt, days, report.monitoringExclusion);
  const counted = days.filter((d) => !d.excluded);
  const lastCounted = counted.length > 0 ? counted[counted.length - 1].date : null;
  const basis = rescaleBasisOf(report.circuit);
  const working =
    hasKeptFittings(report.monitoringExclusion) && summary.averageKwh !== null && lastCounted
      ? savingsWorking({
          monthLabel: monthLabel(month),
          lightsNow: report.circuit.meteredLightCount,
          baseline: baselineAt(new Date(lastCounted)) ?? report.effBaselineNow ?? 0,
          ex: report.monitoringExclusion,
          at: lastCounted,
          averageKwh: summary.averageKwh,
          countedDays: counted.length,
          origin: basis.commissionedBaseline > 0
            ? { demoBaseline: basis.commissionedBaseline, demoLights: basis.commissionedLightCount, keptAtDemoKwh: basis.keptKwh }
            : null,
        })
      : null;

  return {
    societyName: report.society.name,
    societyLocation: report.society.location,
    circuitLabel: report.circuit.name,
    meteredLightCount: report.circuit.meteredLightCount,
    representedLightCount: report.circuit.representedLightCount,
    demoLights: report.demoLights,
    benchmarkSavingsPct: report.circuit.benchmarkSavingsPct,
    // Only a circuit measured against something other than its benchmark says
    // so: a benchmark circuit's snapshot stays byte-identical to the ones
    // already published (sameSnapshot would otherwise flag every one as changed).
    ...(report.circuit.savingsAgainst !== "benchmark" ? { savingsAgainst: report.circuit.savingsAgainst } : {}),
    month,
    baselineKwhPerDay: lastDay ? baselineAt(lastDay) : report.effBaselineNow,
    days,
    summary,
    ...(hasKeptFittings(report.monitoringExclusion) ? { exclusion: report.monitoringExclusion } : {}),
    ...(working ? { working } : {}),
    fee,
    generatedAt: new Date().toISOString(),
  };
}

/** Two snapshots say the same thing — the generated stamp aside. */
export function sameSnapshot(a: SavingsReportSnapshot, b: SavingsReportSnapshot): boolean {
  // Key order ignored (2026-12-03, user-caught: "Publish update" straight
  // after publishing) — Postgres's jsonb stores an object's keys in its own
  // order, so the published copy never text-matched the page's.
  const strip = (s: SavingsReportSnapshot) => canonicalJson({ ...s, generatedAt: "" });
  return strip(a) === strip(b);
}

/** JSON with every object's keys sorted and undefined members dropped. */
function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? "null" : canonicalJson(x))).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** Whether anything on the circuit was kept, removed or replaced later — the
 *  only case a report has a deduction to explain. */
function hasKeptFittings(ex: Exclusion | null | undefined): boolean {
  if (!ex) return false;
  return ex.keptLike.length + ex.keptOther.length + (ex.removedLike?.length ?? 0) + (ex.removedOther?.length ?? 0) + (ex.replacedLater?.length ?? 0) > 0;
}
