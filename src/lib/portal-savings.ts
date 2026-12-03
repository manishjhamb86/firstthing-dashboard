/**
 * The society's Savings tab (2026-12-03, designed on the "Customer savings
 * tab" canvas): electricity and water, each by hour / day / month / overall,
 * with the savings % and the rupees for every bar. Pure — the page loads the
 * figures the portal already has (released bills, meter readings, the pump
 * room's daily savings) and this turns them into bars.
 *
 * A bar's % is always saved ÷ what would have been used without FirsThing,
 * summed over the bar's own days or hours, never an average of percentages.
 */
export type SavingsPeriod = "hour" | "day" | "month" | "overall";

export type SavingsBar = {
  key: string;
  /** Read out above the chart when the bar is selected. */
  label: string;
  /** Under the bar; empty when the bar is too narrow to carry one. */
  tick: string;
  savedKwh: number;
  savedValue: number;
  /** What would have been used without FirsThing, for the %; null = no figure for this bar. */
  beforeKwh: number | null;
  pct: number | null;
};

export type SavingsSeries = {
  bars: SavingsBar[];
  savedKwh: number;
  savedValue: number;
  pct: number | null;
  /** One line under the chart: where these figures come from. */
  note: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (period: string) => `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
const dayLabel = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

function pctOf(saved: number, before: number | null): number | null {
  return before !== null && before > 0 ? (saved / before) * 100 : null;
}

export function seriesOf(bars: SavingsBar[], note: string): SavingsSeries {
  const savedKwh = bars.reduce((n, b) => n + b.savedKwh, 0);
  const savedValue = bars.reduce((n, b) => n + b.savedValue, 0);
  const withBefore = bars.filter((b) => b.beforeKwh !== null);
  const before = withBefore.reduce((n, b) => n + (b.beforeKwh ?? 0), 0);
  const savedForPct = withBefore.reduce((n, b) => n + b.savedKwh, 0);
  return { bars, savedKwh, savedValue, pct: pctOf(savedForPct, withBefore.length ? before : null), note };
}

/** A month's bill, as the published months list carries it. */
export type BilledMonth = { period: string; savedKwh: number; savedValue: number; savingsPct: number | null };

/** Electricity by month or overall: the released bills, as billed. */
export function electricityFromBills(months: BilledMonth[], period: "month" | "overall"): SavingsSeries {
  const sorted = [...months].sort((a, b) => a.period.localeCompare(b.period));
  const year = sorted.length ? sorted[sorted.length - 1].period.slice(0, 4) : null;
  const pick = period === "month" ? sorted.filter((m) => m.period.slice(0, 4) === year) : sorted;
  const bars = pick.map((m) => {
    const before = m.savingsPct && m.savingsPct > 0 ? m.savedKwh / (m.savingsPct / 100) : null;
    return {
      key: m.period,
      label: monthLabel(m.period),
      tick: period === "month" ? MONTHS[Number(m.period.slice(5, 7)) - 1].slice(0, 1) : m.period.slice(5, 7) === "01" || pick.length <= 12 ? MONTHS[Number(m.period.slice(5, 7)) - 1].slice(0, 1) : "",
      savedKwh: m.savedKwh,
      savedValue: m.savedValue,
      beforeKwh: before,
      pct: m.savingsPct,
    };
  });
  return seriesOf(bars, period === "month" ? `${year ?? ""} — from your released bills, at the agreed saving.` : "Every billed month since FirsThing started — from your released bills.");
}

/**
 * Electricity by day: the metered circuits' own readings against the
 * consumption they replaced, scaled to every light in the society (the same
 * extrapolation the bill uses) and priced at the rate the bills are priced at.
 */
export function electricityFromDays(
  days: { date: string; kWh: number; baseline: number | null; underReview: boolean }[],
  scale: number,
  rate: number | null,
  count = 30,
): SavingsSeries {
  const recent = days.filter((d) => !d.underReview && d.baseline !== null).slice(-count);
  const bars = recent.map((d, i) => {
    const before = d.baseline! * scale;
    const saved = Math.max(0, (d.baseline! - d.kWh) * scale);
    return {
      key: d.date,
      label: dayLabel(d.date),
      tick: i % 7 === 0 ? String(Number(d.date.slice(8, 10))) : "",
      savedKwh: saved,
      savedValue: rate !== null ? saved * rate : 0,
      beforeKwh: before,
      pct: pctOf(saved, before),
    };
  });
  return seriesOf(bars, `Last ${bars.length} days with readings, worked out from the meter.`);
}

/**
 * Electricity by hour, for one day: the society's metered hours against the
 * consumption replaced, spread over the hours the lights ran that day.
 */
export function electricityFromHours(
  day: string,
  hours: { hour: number; kWh: number }[],
  baselinePerDay: number,
  scale: number,
  rate: number | null,
): SavingsSeries {
  const running = hours.filter((h) => h.kWh > 0).length;
  const perHour = running > 0 ? baselinePerDay / running : 0;
  const byHour = new Map(hours.map((h) => [h.hour, h.kWh]));
  const bars = Array.from({ length: 24 }, (_, hour) => {
    const kWh = byHour.get(hour) ?? 0;
    const on = kWh > 0;
    const before = on ? perHour * scale : null;
    const saved = on ? Math.max(0, (perHour - kWh) * scale) : 0;
    return {
      key: String(hour),
      label: `${dayLabel(day)}, ${String(hour).padStart(2, "0")}:00`,
      tick: hour % 6 === 0 ? String(hour) : "",
      savedKwh: saved,
      savedValue: rate !== null ? saved * rate : 0,
      beforeKwh: before,
      pct: pctOf(saved, before),
    };
  });
  return seriesOf(bars, `${dayLabel(day)}, hour by hour — the latest day the meter has reported.`);
}

/** The pump room's days (pump-savings.ts's SavingsDay). */
export type PumpDay = { day: string; kwh: number; savedKwh: number };

/** Water: the pump room's electricity per kilolitre against before automation. */
export function waterSeries(days: PumpDay[], tariff: number | null, period: "day" | "month" | "overall"): SavingsSeries {
  const rate = tariff ?? 0;
  if (period === "day") {
    const recent = days.slice(-30);
    const bars = recent.map((d, i) => ({
      key: d.day,
      label: dayLabel(d.day),
      tick: i % 7 === 0 ? String(Number(d.day.slice(8, 10))) : "",
      savedKwh: d.savedKwh,
      savedValue: d.savedKwh * rate,
      beforeKwh: d.kwh + d.savedKwh,
      pct: pctOf(d.savedKwh, d.kwh + d.savedKwh),
    }));
    return seriesOf(bars, "Last 30 days, from the pump room's daily report.");
  }
  const byMonth = new Map<string, { kwh: number; saved: number }>();
  for (const d of days) {
    const m = d.day.slice(0, 7);
    const t = byMonth.get(m) ?? { kwh: 0, saved: 0 };
    t.kwh += d.kwh;
    t.saved += d.savedKwh;
    byMonth.set(m, t);
  }
  const all = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b));
  const year = all.length ? all[all.length - 1][0].slice(0, 4) : null;
  const pick = period === "month" ? all.filter(([m]) => m.slice(0, 4) === year) : all;
  const bars = pick.map(([m, t]) => ({
    key: m,
    label: monthLabel(m),
    tick: MONTHS[Number(m.slice(5, 7)) - 1].slice(0, 1),
    savedKwh: t.saved,
    savedValue: t.saved * rate,
    beforeKwh: t.kwh + t.saved,
    pct: pctOf(t.saved, t.kwh + t.saved),
  }));
  return seriesOf(bars, period === "month" ? `${year ?? ""}, month by month, from the pump room's daily reports.` : "Every month since the automation started.");
}
