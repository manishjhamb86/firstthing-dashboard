// The calculation trace above a monthly savings report (2026-12-02,
// user-asked): every number the report states, in the order it was arrived at,
// with the arithmetic that links one to the next — so a wrong figure can be
// found by reading down the page instead of by re-deriving it.
//
// Pure on purpose. The page gathers plain inputs; this module does the
// arithmetic with the SAME functions the report and the bill use
// (`savingsBaselineAt`, `excludedKwhAt`, `comparableBaseline`, …) and prints
// strings, so the trace cannot drift into a second, disagreeing calculation.
// Where it recomputes something the report already states, it says so as a
// CHECK and flags a disagreement rather than hiding it (INV-02).

import { applyAdditionalCharges, STANDARD_BILLING_DAYS, standardMonth, standardMonthNote, type AdditionalCharge } from "@/lib/additional-charges";
import {
  SAVINGS_BAND_META,
  comparableBaseline,
  excludedKwhAt,
  exclusionAt,
  periodSavingsSummary,
  replacedLightCount,
  hasExclusion,
  keptKwhAt,
  removedKwhAt,
  savingsBand,
  type Exclusion,
} from "./circuit-load";
import { SAVINGS_AGAINST_META, type SavingsAgainst } from "./savings-baseline";
import { savingsFromPrinted } from "./circuit-load";
import { formatDate } from "./format-date";

export type TraceRow = {
  label: string;
  value: string;
  /** Where the number comes from, or what it means. */
  note?: string;
  /** The row's figure is the answer of its step. */
  key?: boolean;
};

export type TraceStep = {
  id: string;
  title: string;
  /** One line saying what this step settles. */
  summary: string;
  rows: TraceRow[];
  /** The arithmetic of the step with its real numbers substituted. */
  formula?: string;
};

export type TraceCheck = {
  label: string;
  ok: boolean;
  /** What agrees, or exactly how it disagrees. */
  detail: string;
};

/**
 * The four-step story the operator reads first (2026-12-02, designed): what
 * the lights used before, which saving the month is billed on, what the whole
 * installation saved, and how it is split. Every figure is one the full steps
 * below also state.
 */
export type TraceOverview = {
  before: { label: string; kwhPerDay: number | null; lights: number | null; other: { label: string; kwhPerDay: number | null } };
  saving: {
    measuredPct: number | null;
    countedDays: number;
    recordedDays: number;
    averageKwh: number | null;
    agreedPct: number | null;
    tolerancePct: number | null;
    side: "within" | "above" | "below" | null;
  };
  money: {
    beforeKwhPerDay: number;
    demoLights: number;
    kept: { count: number; kwhPerDay: number; label: string } | null;
    totalLights: number;
    days: number;
    monthKwh: number;
    pct: number;
    savedKwh: number;
    rate: number;
    savedValue: number;
  } | null;
  split: {
    model: "revenue_share" | "lump_sum";
    firsthingPct: number | null;
    energy: { amount: number; firsthing: number; society: number };
    charges: { label: string; kind: AdditionalCharge["kind"]; amount: number; firsthing: number; society: number }[];
    total: { amount: number; firsthing: number; society: number };
  } | null;
  bill: { amount: number; matches: boolean | null } | null;
  /** The 30-day billing month, when this month isn't 30 days. */
  standardMonthNote: string | null;
};

export type SavingsTrace = {
  basis: SavingsAgainst;
  steps: TraceStep[];
  checks: TraceCheck[];
  overview?: TraceOverview;
};

export type TraceInput = {
  period: string;
  basis: SavingsAgainst;
  /** Stored, as commissioned. */
  benchmarkKwh: number | null;
  theoreticalKwh: number | null;
  /** The lights each figure is for (2026-12-04, user-asked): the demo lights the benchmark was measured on, the lights the theoretical draw counts. */
  benchmarkLights?: number | null;
  theoreticalLights?: number | null;
  /** The pre-installation consumption the signed agreement priced, for the lights it priced (the accepted offer's circuit terms). */
  agreement?: { kwhPerDay: number; lights: number; basis: string | null } | null;
  demos: { sequence: number; lights: number; preAverage: number | null; postAverage: number | null; savingsPct: number | null; rejected: boolean }[];
  inventory: { name: string; count: number; wattage: number; hoursPerDay: number; excluded: boolean }[];
  /** `expected`: what the shared rescale formula gives for this entry — shown beside a stored figure still waiting to be fixed. */
  rescales: { effectiveDate: Date; previousLightCount: number; newLightCount: number; previousBaseline: number; rescaledBaseline: number; expected?: number }[];
  /** What stayed on the circuit at the demo, for each demo's own saving (the shared saving function). */
  demoExclusion?: Exclusion;
  commissionedLights: number;
  lightsAtMonthEnd: number;
  /** The baseline in force on a day, under the circuit's own basis — `savingsBaselineAt` bound to the circuit. */
  baselineAt: (d: Date) => number | null;
  exclusion: Exclusion;
  days: { date: string; kWh: number; excluded: boolean; excludedReason: string | null }[];
  contractedBenchmarkPct: number | null;
  reportedSavingsPct: number | null;
  reportedAverageKwh: number | null;
  /** The report's own rupee figure (full-installation estimate at the benchmark %). */
  estimate: {
    baselineKwhPerDayUsed: number;
    demoLightCount: number;
    totalLightCount: number;
    daysInMonth: number;
    unitElectricityRate: number;
    baselineKwh: number;
    savedKwh: number;
    savedValue: number;
    /** Fixtures left unreplaced at the demo: their draw comes off the before figure, their count off the lights it is divided by. */
    kept?: { count: number; kwhPerDay: number; label: string } | null;
  } | null;
  /** How the agreement sets FirsThing's fee, for the month (2026-12-02): a share of the saving, or a fixed amount. */
  terms?: { pricingModel: string; societySharePct: number | null; lumpSumMonthlyFee: number | null; additionalCharges?: AdditionalCharge[]; tolerancePct?: number | null } | null;
  /** The released calculation's fee line for this circuit and month, when there is one. */
  releasedLine: {
    baselineKwhPerDay: number;
    savingsAgainst: SavingsAgainst;
    measuredSavingsPct: number;
    benchmarkSavingsPct: number;
    savedKwh: number;
    savedValue: number;
    amount: number;
    coverageDays: number;
  } | null;
};

const f2 = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? "—" : n.toFixed(2));
const f1 = (n: number) => n.toFixed(1);
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (n: number) => n.toLocaleString("en-IN");

const AGREEMENT_BASIS: Record<string, string> = {
  agreement: "figure stated in the signed agreement",
  demo: "demo's measured figure",
  theoretical: "theoretical draw",
  custom: "figure typed at the offer",
  import: "demo's figure, worked out at import — not yet checked against the signed agreement",
};

/** "40 lights · 0.4678 kWh/day per light" — so figures for different light counts compare per light. */
function lightsNote(kwh: number, lights: number | null | undefined): string {
  if (!lights || lights <= 0) return "the lights on record";
  return `${lights.toLocaleString("en-IN")} lights · ${(kwh / lights).toFixed(4)} kWh/day per light`;
}

export function buildSavingsTrace(i: TraceInput): SavingsTrace {
  const steps: TraceStep[] = [];
  const checks: TraceCheck[] = [];
  const meta = SAVINGS_AGAINST_META[i.basis];
  const monthEnd = lastDayOf(i.period);
  const counted = i.days.filter((d) => !d.excluded);
  const excluded = i.days.filter((d) => d.excluded);

  // ── 1. The two stored figures, and which one this circuit uses ───────────
  const inventoryKwh = i.inventory.reduce((s, l) => s + (l.count * l.wattage * l.hoursPerDay) / 1000, 0);
  steps.push({
    id: "basis",
    title: "1 · What savings are measured against",
    summary: `This circuit is set to ${meta.label.toLowerCase()}. Both figures are stored on the circuit; only the chosen one is used below.`,
    rows: [
      {
        label: `Benchmark consumption${i.basis === "benchmark" ? " — USED" : ""}`,
        value: `${f2(i.benchmarkKwh)} kWh/day`,
        note: i.benchmarkKwh === null ? "no demo accepted yet" : `for ${lightsNote(i.benchmarkKwh, i.benchmarkLights)} — what the demo measured before the lights were replaced`,
        key: i.basis === "benchmark",
      },
      {
        label: `Theoretical consumption${i.basis === "theoretical" ? " — USED" : ""}`,
        value: `${f2(i.theoreticalKwh)} kWh/day`,
        note: i.theoreticalKwh === null ? "not recorded" : `for ${lightsNote(i.theoreticalKwh, i.theoreticalLights)} — the rated draw: Σ count × watts × hours ÷ 1000`,
        key: i.basis === "theoretical",
      },
      {
        label: `As per agreement consumption${i.basis === "agreement" ? " — USED" : ""}`,
        value: i.agreement ? `${f2(i.agreement.kwhPerDay)} kWh/day` : "—",
        key: i.basis === "agreement",
        note: i.agreement
          ? `for ${lightsNote(i.agreement.kwhPerDay, i.agreement.lights)} — ${i.agreement.basis === "agreement" ? "as stated in the signed agreement" : `from the accepted offer, on the ${AGREEMENT_BASIS[i.agreement.basis ?? "demo"] ?? i.agreement.basis}`}`
          : "no accepted offer with this circuit's terms",
      },
    ],
  });

  // ── 2. Where the used figure comes from ─────────────────────────────────
  const originRows: TraceRow[] = [];
  let originFormula: string | undefined;
  if (i.basis === "benchmark") {
    for (const d of i.demos) {
      originRows.push({
        label: `Demo ${d.sequence}${d.rejected ? " (rejected — not counted)" : ""}`,
        value: d.preAverage === null ? "—" : `${f2(d.preAverage)} kWh/day`,
        note: `${num(d.lights)} lights${d.postAverage !== null ? ` · after the replacement ${f2(d.postAverage)} kWh/day` : ""}${(() => {
          // Worked out with the shared saving function, never the figure
          // stored when the demo was accepted (2026-12-09).
          const pct = d.preAverage !== null && d.postAverage !== null ? savingsFromPrinted(d.preAverage, d.postAverage, i.demoExclusion ?? i.exclusion) : d.savingsPct;
          return pct !== null ? ` · saved ${f2(pct)}%` : "";
        })()}`,
      });
    }
    originFormula = `Benchmark consumption = the accepted demos' pre-installation average = ${f2(i.benchmarkKwh)} kWh/day`;
  } else if (i.basis === "agreement") {
    const perLight = i.agreement && i.agreement.lights > 0 ? i.agreement.kwhPerDay / i.agreement.lights : null;
    originRows.push({
      label: "The agreement's consumption per light",
      value: perLight === null ? "—" : `${perLight.toFixed(4)} kWh/day`,
      note: i.agreement ? `${f2(i.agreement.kwhPerDay)} kWh/day ÷ ${num(i.agreement.lights)} lights, from the accepted offer` : "no accepted offer with this circuit's terms",
    });
    originFormula =
      perLight === null
        ? undefined
        : `As per agreement = ${perLight.toFixed(4)} kWh/day per light × the lights on the circuit (${num(i.commissionedLights)} as commissioned) = ${f2(perLight * i.commissionedLights)} kWh/day`;
  } else {
    for (const l of i.inventory) {
      originRows.push({
        label: `${l.name}${l.excluded ? " (kept, not replaced)" : ""}`,
        value: `${f2((l.count * l.wattage * l.hoursPerDay) / 1000)} kWh/day`,
        note: `${num(l.count)} × ${l.wattage} W × ${l.hoursPerDay} h ÷ 1000`,
      });
    }
    originRows.push({ label: "Load inventory total", value: `${f2(inventoryKwh)} kWh/day`, note: "what the lines above add up to now" });
    originFormula = `Theoretical consumption = ${f2(i.theoreticalKwh)} kWh/day (stored when the demo was accepted)`;
  }
  const live = i.rescales;
  const b0 = i.baselineAt(monthEnd);
  if (live.length > 0) {
    for (const r of live) {
      originRows.push({
        label: `Light-count change · ${formatDate(r.effectiveDate)}`,
        value: `${num(r.previousLightCount)} → ${num(r.newLightCount)} lights`,
        note:
          i.basis === "benchmark"
            ? `baseline ${f2(r.rescaledBaseline)} kWh/day${
                r.expected !== undefined && Math.abs(r.expected - r.rescaledBaseline) >= 0.005
                  ? ` stored — the formula gives ${f2(r.expected)}; apply it on Lighting → Light-count fixes`
                  : ""
              }`
            : `the ${i.basis === "agreement" ? "agreement" : "theoretical"} figure is rescaled by the same ratio`,
      });
    }
  }
  originRows.push({
    label: `${meta.figureLabel} at the end of ${i.period}`,
    value: `${f2(b0)} kWh/day`,
    note:
      live.length === 0
        ? `no light-count change, so this is the commissioned figure (${num(i.commissionedLights)} lights)`
        : `${num(i.commissionedLights)} lights as commissioned, ${num(i.lightsAtMonthEnd)} lights at month end`,
    key: true,
  });
  steps.push({
    id: "baseline",
    title: `2 · The ${meta.noun} in force`,
    summary: meta.describe,
    rows: originRows,
    formula: originFormula,
  });

  // ── 3. What stayed on the circuit unreplaced ────────────────────────────
  if (b0 !== null && hasExclusion(i.exclusion)) {
    const kept = keptKwhAt(b0, i.exclusion);
    const removed = removedKwhAt(b0, i.exclusion);
    steps.push({
      id: "exclusion",
      title: "3 · Fixtures left out of the saving",
      summary: "Lights kept on the circuit draw the same before and after, so they come off both sides; lights taken off come off the before side only.",
      rows: [
        ...i.exclusion.keptLike.map((k) => ({ label: `Kept: ${k.name}`, value: `${num(k.count)} lights`, note: "the same item as the replaced lights — a share of what the meter measured" })),
        ...i.exclusion.keptOther.map((k) => ({ label: `Kept: ${k.name}`, value: `${f2(k.kWhPerDay)} kWh/day`, note: `${num(k.count)} lights at their rated draw` })),
        { label: "Kept on the circuit", value: `${f2(kept)} kWh/day`, note: "off the before AND the after figure" },
        { label: "Taken off the circuit", value: `${f2(removed)} kWh/day`, note: "off the before figure only" },
        { label: "Baseline of the replaced lights", value: `${f2(b0 - kept - removed)} kWh/day`, note: `${f2(b0)} − ${f2(kept)} − ${f2(removed)}`, key: true },
      ],
    });
  }

  // ── 4. The month's readings ──────────────────────────────────────────────
  const sum = counted.reduce((s, d) => s + d.kWh, 0);
  const avg = counted.length > 0 ? sum / counted.length : null;
  steps.push({
    id: "readings",
    title: `${hasExclusion(i.exclusion) ? "4" : "3"} · The month's readings`,
    summary: "Every recorded day is listed in the report below; excluded days are shown there and are not in the average.",
    rows: [
      { label: "Days recorded", value: num(i.days.length) },
      { label: "Days counted", value: num(counted.length), note: "excluded and automatically-excluded days are held out" },
      ...(excluded.length > 0
        ? [{ label: "Days excluded", value: num(excluded.length), note: summariseReasons(excluded) }]
        : [{ label: "Days excluded", value: "0" }]),
      { label: "Total on counted days", value: `${f2(sum)} kWh` },
      { label: "Average consumption", value: avg === null ? "—" : `${f2(avg)} kWh/day`, note: `${f2(sum)} ÷ ${num(counted.length)} days`, key: true },
    ],
  });

  // ── 5. The saving ────────────────────────────────────────────────────────
  let savedSum = 0;
  let replacedSum = 0;
  const distinct = new Set<number>();
  // Kept fittings changed on a date (2026-12-09): from that day their new draw
  // comes off and the before figure moves with it — exclusionAt, the same as
  // the report. A trace that skipped it disagreed with the report it checks.
  for (const d of counted) {
    const b0d = i.baselineAt(new Date(d.date));
    if (b0d === null) continue;
    const { ex: exd, shift } = exclusionAt(i.exclusion, d.date);
    const b = b0d + shift;
    distinct.add(Math.round(b * 1e6));
    const replaced = b - excludedKwhAt(b, exd);
    if (replaced <= 0) continue;
    savedSum += comparableBaseline(b, exd) - d.kWh;
    replacedSum += replaced;
  }
  // The figure itself comes from the report's own function, so the two cannot differ.
  const recomputed = replacedSum > 0 ? periodSavingsSummary(i.baselineAt, counted, i.exclusion).savingsPct : null;
  const lastCountedDate = counted.length > 0 ? counted[counted.length - 1].date : null;
  const { ex: exNow, shift: shiftNow } = exclusionAt(i.exclusion, lastCountedDate);
  const bNow = b0 === null ? null : b0 + shiftNow;
  const single = distinct.size <= 1 && b0 !== null && avg !== null;
  const nStep = hasExclusion(i.exclusion) ? 5 : 4;
  steps.push({
    id: "saving",
    title: `${nStep} · The verified saving`,
    summary: "(what the lights would have drawn − what they drew) ÷ what they would have drawn.",
    rows: [
      ...(distinct.size > 1
        ? [{ label: "Baseline changed during the month", value: `${distinct.size} figures`, note: "a light-count change landed mid-month — each day uses the baseline in force that day, then the days are summed" }]
        : []),
      ...(shiftNow !== 0
        ? [{ label: "Kept fittings changed", value: `${shiftNow >= 0 ? "+" : "−"}${f2(Math.abs(shiftNow))} kWh/day`, note: "a dated change to fittings that are not ours — their new draw comes off, and the before figure moves by the same amount" }]
        : []),
      { label: "Before (comparable baseline)", value: single ? `${f2(comparableBaseline(bNow!, exNow))} kWh/day` : "per day", note: "baseline less any fixtures taken off the circuit" },
      { label: "After (average consumption)", value: `${f2(avg)} kWh/day` },
      { label: "Saved per day", value: single ? `${f2(comparableBaseline(bNow!, exNow) - avg!)} kWh/day` : `${f2(counted.length > 0 ? savedSum / counted.length : null)} kWh/day`, note: "average over counted days" },
      { label: "Verified savings", value: recomputed === null ? "—" : `${f1(recomputed)}%`, note: recomputed === null ? undefined : SAVINGS_BAND_META[savingsBand(recomputed)].label, key: true },
    ],
    formula: single
      ? `(${f2(comparableBaseline(bNow!, exNow))} − ${f2(avg)}) ÷ ${f2(bNow! - excludedKwhAt(bNow!, exNow))} × 100 = ${recomputed === null ? "—" : f1(recomputed)}%`
      : `Σ(before − day) ÷ Σ(replaced baseline) × 100 = ${f2(savedSum)} ÷ ${f2(replacedSum)} × 100 = ${recomputed === null ? "—" : f1(recomputed)}%`,
  });

  // ── 6. Against the contract ──────────────────────────────────────────────
  if (i.contractedBenchmarkPct !== null) {
    const dev = recomputed === null ? null : recomputed - i.contractedBenchmarkPct;
    steps.push({
      id: "contract",
      title: `${nStep + 1} · Against the contracted benchmark`,
      summary: "The agreed saving the fee is priced on. Saving more than it is never a breach.",
      rows: [
        { label: "Contracted benchmark", value: `${f2(i.contractedBenchmarkPct)}%`, note: "the agreed percentage — not the same thing as the benchmark consumption in step 1" },
        { label: "Verified savings", value: recomputed === null ? "—" : `${f2(recomputed)}%` },
        { label: "Difference", value: dev === null ? "—" : `${dev >= 0 ? "+" : ""}${f2(dev)} points`, key: true },
      ],
    });
  }

  // ── 7. The rupee figures ─────────────────────────────────────────────────
  const money: TraceRow[] = [];
  let moneyFormula: string | undefined;
  if (i.estimate) {
    const e = i.estimate;
    const k = e.kept ?? null;
    const lights = k ? e.demoLightCount - k.count : e.demoLightCount;
    const before = k ? e.baselineKwhPerDayUsed - k.kwhPerDay : e.baselineKwhPerDayUsed;
    const perLight = lights > 0 ? before / lights : 0;
    const perLightExpr = k ? `(${f2(e.baselineKwhPerDayUsed)} − ${f2(k.kwhPerDay)}) ÷ ${num(lights)}` : `${f2(e.baselineKwhPerDayUsed)} ÷ ${num(lights)}`;
    money.push(
      { label: `${meta.figureLabel}, per demo lights`, value: `${f2(e.baselineKwhPerDayUsed)} kWh/day`, note: `${num(e.demoLightCount)} lights` },
      ...(k
        ? [{ label: "Kept on the circuit, not replaced", value: `${f2(k.kwhPerDay)} kWh/day`, note: `${k.label} — off the before figure; ${num(lights)} lights replaced` }]
        : []),
      { label: "Per light", value: `${perLight.toFixed(4)} kWh/day`, note: perLightExpr },
      { label: "Whole installation, this month", value: `${f2(e.baselineKwh)} kWh`, note: `${perLightExpr} × ${num(e.totalLightCount)} lights × ${e.daysInMonth} days` },
      { label: "Saved at the contracted benchmark", value: `${f2(e.savedKwh)} kWh`, note: `${f2(e.baselineKwh)} × ${f2(i.contractedBenchmarkPct)}%` },
      { label: "Unit rate", value: `₹${f2(e.unitElectricityRate)} / kWh` },
      { label: "Saved this month (as reported)", value: inr(e.savedValue), note: `${f2(e.savedKwh)} × ₹${f2(e.unitElectricityRate)}`, key: true },
    );
    moneyFormula = `${perLightExpr} × ${num(e.totalLightCount)} lights × ${e.daysInMonth} d × ${f2(i.contractedBenchmarkPct)}% × ₹${f2(e.unitElectricityRate)} = ${inr(e.savedValue)}`;
  }
  // FirsThing's fee, CALCULATED from the agreement (2026-12-02, user-asked):
  // a share of the saved value, or the agreed fixed amount. The released
  // bill's figure follows as a comparison and a check.
  let calculatedFee: number | null = null;
  let baseFee: number | null = null;
  let stdMonth: ReturnType<typeof standardMonth> | null = null;
  let extraSplit: ReturnType<typeof applyAdditionalCharges> | null = null;
  if (i.estimate && i.terms) {
    const t = i.terms;
    if (t.pricingModel === "lump_sum" && t.lumpSumMonthlyFee !== null) {
      calculatedFee = Math.round(t.lumpSumMonthlyFee * 100) / 100;
      money.push({ label: "FirsThing's fee (calculated)", value: inr(calculatedFee), note: "the agreement's fixed monthly fee", key: true });
    } else if (t.societySharePct !== null) {
      const share = 100 - t.societySharePct;
      // FirsThing's share is always of a standard 30-day month (2026-12-02,
      // the user's rule); the saving above is the month's actual days.
      const std = standardMonth(i.estimate.savedValue, i.estimate.daysInMonth, share);
      stdMonth = std;
      if (std.days !== STANDARD_BILLING_DAYS) {
        money.push({ label: "Saved over a standard 30-day month", value: inr(std.saved30), note: `${inr(i.estimate.savedValue)} ÷ ${std.days} × 30 — FirsThing's fee is always for 30 days` });
      }
      calculatedFee = std.fee;
      money.push({
        label: "FirsThing's fee (calculated)",
        value: inr(calculatedFee),
        note: `${inr(std.saved30)} × ${f2(share)}% (the society keeps ${f2(t.societySharePct)}%)`,
        key: true,
      });
    }
    baseFee = calculatedFee;
    if (calculatedFee !== null) {
      money.push({ label: "Kept by the society (calculated)", value: inr(i.estimate.savedValue - calculatedFee), note: `${inr(i.estimate.savedValue)} − ${inr(calculatedFee)}` });
    }
    const stdNote = stdMonth ? standardMonthNote(monthName(i.period), stdMonth.days, stdMonth.feeDiff, inr) : null;
    if (stdNote) money.push({ label: "The 30-day billing month", value: "", note: stdNote });
    // Additional charges (DG charges and the like) — worked out after the
    // main split, never inside it, so the society's share of the energy
    // saving stays what the agreement says. None on record → no rows.
    const firsthingShare = t.pricingModel === "lump_sum" || t.societySharePct === null ? null : 100 - t.societySharePct;
    const extra = calculatedFee !== null && t.additionalCharges?.length ? applyAdditionalCharges(calculatedFee, t.additionalCharges, firsthingShare) : null;
    if (extra && calculatedFee !== null) {
      for (const l of extra.lines) {
        if (l.kind === "shared") {
          money.push({ label: `${l.label} — extra cost per month`, value: inr(l.amount), note: "split at the agreement's share, after the saving above" });
          money.push({ label: `· FirsThing's share (${f2(firsthingShare ?? 0)}%)`, value: inr(l.firsthing), note: `${inr(l.amount)} × ${f2(firsthingShare ?? 0)}%` });
          money.push({ label: "· Saved by the society", value: inr(l.society), note: `${inr(l.amount)} − ${inr(l.firsthing)}` });
        } else {
          money.push({ label: l.label, value: inr(l.amount), note: l.kind === "fixed" ? "fixed monthly charge to FirsThing, per the agreement" : `${f2(l.value)}% of ${inr(calculatedFee)}, to FirsThing` });
        }
      }
      const kept = i.estimate.savedValue - calculatedFee;
      money.push({ label: "Payable to FirsThing (total)", value: inr(extra.total), note: `${inr(calculatedFee)} + ${inr(extra.toFirsthing)}`, key: true });
      if (extra.toSociety > 0) {
        money.push({ label: "Kept by the society (total)", value: inr(kept + extra.toSociety), note: `${inr(kept)} + ${inr(extra.toSociety)}`, key: true });
      }
      calculatedFee = extra.total;
      extraSplit = extra;
    }
  }
  if (i.releasedLine) {
    const r = i.releasedLine;
    money.push({ label: "Released bill · FirsThing's fee", value: inr(r.amount), note: "the invoiced figure, for comparison", key: calculatedFee === null && !i.estimate });
    if (calculatedFee !== null) {
      const d = Math.abs(calculatedFee - r.amount);
      checks.push({
        label: "FirsThing's fee: calculated vs the released bill",
        // ₹2 covers an invoice priced at a rounded rate per light.
        ok: d < 2,
        detail: d < 0.005 ? `both ${inr(r.amount)}` : d < 2 ? `${inr(d)} apart — rounding on the invoice` : `calculated ${inr(calculatedFee)} but the bill says ${inr(r.amount)} (${inr(d)} apart)`,
      });
    }
  }
  if (money.length > 0) {
    steps.push({
      id: "money",
      title: `${nStep + (i.contractedBenchmarkPct !== null ? 2 : 1)} · The rupee figures`,
      summary: calculatedFee !== null ? "The saved value and FirsThing's fee are calculated here from the agreement; the released bill follows for comparison." : i.releasedLine ? "The saved value is the report's own estimate; the fee is the released bill." : "Not billed yet — the fee is added once this month's bill is released.",
      rows: money,
      formula: moneyFormula,
    });
  }

  // ── Checks ───────────────────────────────────────────────────────────────
  if (recomputed !== null && i.reportedSavingsPct !== null) {
    const d = Math.abs(recomputed - i.reportedSavingsPct);
    checks.push({
      label: "Verified savings: trace vs report",
      ok: d < 0.005,
      detail: d < 0.005 ? `both ${f2(i.reportedSavingsPct)}%` : `trace ${f2(recomputed)}% but the report shows ${f2(i.reportedSavingsPct)}%`,
    });
  }
  if (avg !== null && i.reportedAverageKwh !== null) {
    const d = Math.abs(avg - i.reportedAverageKwh);
    checks.push({
      label: "Average consumption: trace vs report",
      ok: d < 0.005,
      detail: d < 0.005 ? `both ${f2(avg)} kWh/day` : `trace ${f2(avg)} but the report shows ${f2(i.reportedAverageKwh)}`,
    });
  }
  // Is the per-light consumption in use the one the agreement priced? (2026-12-04, user-asked)
  {
    // On the benchmark the demo's figure includes fittings that are not ours,
    // so they come out and it is divided by the lights replaced (2026-12-09,
    // user-caught: 22.54 ÷ 53 counted Arihant Arden's 9 kept ramp lights).
    const demoEx = i.demoExclusion ?? i.exclusion;
    const benchKwh = i.benchmarkKwh === null ? null : i.benchmarkKwh - excludedKwhAt(i.benchmarkKwh, demoEx);
    const benchLights = i.benchmarkLights ? replacedLightCount(i.benchmarkLights, demoEx) : i.benchmarkLights;
    const usedKwh = i.basis === "agreement" ? (i.agreement?.kwhPerDay ?? null) : i.basis === "theoretical" ? i.theoreticalKwh : benchKwh;
    const usedLights = i.basis === "agreement" ? i.agreement?.lights : i.basis === "theoretical" ? i.theoreticalLights : benchLights;
    if (usedKwh !== null && usedLights && usedLights > 0 && i.agreement && i.agreement.lights > 0) {
      const used = usedKwh / usedLights;
      const agreed = i.agreement.kwhPerDay / i.agreement.lights;
      const off = agreed > 0 ? Math.abs(used - agreed) / agreed : 1;
      checks.push({
        label: "Consumption per light: in use vs the agreement",
        ok: off <= 0.005,
        detail:
          off <= 0.005
            ? `both ${agreed.toFixed(4)} kWh/day per light`
            : `${meta.label.toLowerCase()} gives ${used.toFixed(4)} kWh/day per light (${i.basis === "benchmark" && i.benchmarkKwh !== null && benchKwh !== null && benchKwh < i.benchmarkKwh ? `(${f2(i.benchmarkKwh)} − ${f2(i.benchmarkKwh - benchKwh)} for the fittings not ours)` : f2(usedKwh)} ÷ ${usedLights}); the agreement priced ${agreed.toFixed(4)} (${f2(i.agreement.kwhPerDay)} ÷ ${i.agreement.lights}) — ${(off * 100).toFixed(1)}% apart`,
      });
    }
  }
  if (i.theoreticalKwh !== null && i.inventory.length > 0) {
    const rel = Math.abs(i.theoreticalKwh - inventoryKwh) / Math.max(i.theoreticalKwh, 1e-9);
    const rescaled = i.rescales.length > 0;
    checks.push({
      label: "Stored theoretical consumption vs the load inventory",
      ok: rel < 0.005 || rescaled,
      detail:
        rel < 0.005
          ? `both ${f2(inventoryKwh)} kWh/day`
          : rescaled
            ? `differ (${f2(i.theoreticalKwh)} vs ${f2(inventoryKwh)}) — expected after a light-count change, the stored figure stays as commissioned`
            : `stored ${f2(i.theoreticalKwh)} kWh/day but the inventory adds up to ${f2(inventoryKwh)} — the figure was not refreshed`,
    });
  }
  if (i.releasedLine) {
    const r = i.releasedLine;
    // Compared against what is SELECTED for the circuit (2026-12-02, user's
    // rule). The bill stores the stats worked out when it was released; when
    // they were measured against the other figure, they are restated on the
    // selected one before comparing.
    const amountMatches = calculatedFee !== null && Math.abs(calculatedFee - r.amount) < 2;
    const sameBasis = r.savingsAgainst === i.basis && (b0 === null || Math.abs(r.baselineKwhPerDay - b0) < 0.005);
    const selected = `${meta.noun}${b0 === null ? "" : ` (${f2(b0)} kWh/day)`}`;
    checks.push({
      label: "Baseline: the bill vs what's selected for this circuit",
      ok: sameBasis || amountMatches,
      detail: sameBasis
        ? `both ${selected}`
        : amountMatches
          ? `${selected} is selected, and the bill's amount matches a calculation on it`
          : `${selected} is selected, but the bill's amount doesn't match a calculation on it — its stats were worked out against ${SAVINGS_AGAINST_META[r.savingsAgainst].noun} (${f2(r.baselineKwhPerDay)} kWh/day)`,
    });
    // The bill is always calculated on the agreed saving, never the measured
    // one (2026-12-02, user's rule) — so that is the figure compared.
    if (i.contractedBenchmarkPct !== null) {
      // A bill stores the agreed saving in force when it was released — often
      // the demo's measured figure (60.0063%) before an exact agreed one (60%)
      // was set. Under a twentieth of a point it is the same agreement.
      const d = Math.abs(r.benchmarkSavingsPct - i.contractedBenchmarkPct);
      checks.push({
        label: "Agreed saving: the bill vs this report",
        ok: d < 0.05,
        detail:
          d < 0.0005
            ? `both ${f2(r.benchmarkSavingsPct)}%`
            : d < 0.05
              ? `both ${f1(i.contractedBenchmarkPct)}% — the bill stored ${r.benchmarkSavingsPct.toFixed(4)}%, the figure in force when it was released`
              : `the bill was calculated on ${f2(r.benchmarkSavingsPct)}%, this report on ${f2(i.contractedBenchmarkPct)}%`,
      });
    }
  }
  // ── The four-step overview ───────────────────────────────────────────────
  const tol = i.terms?.tolerancePct ?? null;
  const agreed = i.contractedBenchmarkPct;
  const side =
    recomputed === null || agreed === null || tol === null
      ? null
      : recomputed - agreed > Math.abs(tol)
        ? "above"
        : recomputed - agreed < -Math.abs(tol)
          ? "below"
          : "within";
  const other = i.basis === "benchmark" ? { label: "Theoretical consumption", kwhPerDay: i.theoreticalKwh } : { label: "Pre-installation baseline", kwhPerDay: i.benchmarkKwh };
  const e = i.estimate;
  const firsthingPct = i.terms && i.terms.pricingModel !== "lump_sum" && i.terms.societySharePct !== null ? 100 - i.terms.societySharePct : null;
  const overview: TraceOverview = {
    before: { label: meta.label, kwhPerDay: e?.baselineKwhPerDayUsed ?? b0, lights: e?.demoLightCount ?? null, other },
    saving: { measuredPct: recomputed, countedDays: counted.length, recordedDays: i.days.length, averageKwh: avg, agreedPct: agreed, tolerancePct: tol, side },
    money:
      e && agreed !== null
        ? { beforeKwhPerDay: e.baselineKwhPerDayUsed, demoLights: e.demoLightCount, kept: e.kept ?? null, totalLights: e.totalLightCount, days: e.daysInMonth, monthKwh: e.baselineKwh, pct: agreed, savedKwh: e.savedKwh, rate: e.unitElectricityRate, savedValue: e.savedValue }
        : null,
    split:
      e && baseFee !== null
        ? {
            model: i.terms?.pricingModel === "lump_sum" ? "lump_sum" : "revenue_share",
            firsthingPct,
            energy: { amount: e.savedValue, firsthing: baseFee, society: e.savedValue - baseFee },
            charges: (extraSplit?.lines ?? []).map((l) => ({ label: l.label, kind: l.kind, amount: l.amount, firsthing: l.firsthing, society: l.society })),
            total: {
              amount: e.savedValue + (extraSplit?.lines ?? []).reduce((n, l) => n + l.society + l.firsthing, 0),
              firsthing: extraSplit ? extraSplit.total : baseFee,
              society: e.savedValue - baseFee + (extraSplit?.toSociety ?? 0),
            },
          }
        : null,
    standardMonthNote: stdMonth ? standardMonthNote(monthName(i.period), stdMonth.days, stdMonth.feeDiff, inr) : null,
    bill: i.releasedLine ? { amount: i.releasedLine.amount, matches: calculatedFee === null ? null : Math.abs(calculatedFee - i.releasedLine.amount) < 2 } : null,
  };
  return { basis: i.basis, steps, checks, overview };
}

function lastDayOf(period: string): Date {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0));
}

function summariseReasons(days: { excludedReason: string | null }[]): string {
  const m = new Map<string, number>();
  for (const d of days) {
    const k = d.excludedReason?.trim() || "no reason recorded";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([k, n]) => `${n} × ${k}`).join("; ");
}

function monthName(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-IN", { month: "long", timeZone: "UTC" });
}
