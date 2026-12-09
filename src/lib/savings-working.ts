// The monthly saving, worked out in plain words with the month's own figures
// (2026-12-09, the user's rule: "the report should always clearly mention the
// extra lights, their consumption and how it is used for calculation —
// everything logically so simplified that everyone can understand it").
//
// It follows the user's own working for Arihant Arden, November 2026:
//   1. Before FirsThing, the lights we replaced used (demo − lights we did not
//      replace) ÷ demo lights × lights now = 21.24 ÷ 44 × 51 = 24.62 kWh/day.
//   2. This month the meter averaged 11.66; less the 2.88 the other lights use
//      = 8.78 kWh/day for our lights.
//   3. Saved 24.62 − 8.78 = 15.84 kWh a day; 15.84 ÷ 24.62 = 64.34%.
// Every figure is the printed (two-decimal) one, and the result is the same
// figure `savingsFromPrinted` gives, so the words and the number never differ.
// Pure: built when the report is generated and stored with it.

import { formatDate } from "@/lib/format-date";
import { comparableBaseline, excludedKwhAt, exclusionAt, r2, type Exclusion } from "@/lib/circuit-load";

export type SavingsWorking = {
  /** The lights on the circuit that are not FirsThing's, each with its consumption. */
  notOurs: string[];
  /** The numbered steps of the saving. */
  steps: string[];
  /** FirsThing's lights before FirsThing, kWh/day (step 1). */
  oursBefore: number;
  /** FirsThing's lights this month, kWh/day (step 2). */
  oursAfter: number;
  /** What the lights not ours use this month, kWh/day. */
  keptNow: number;
};

const f2 = (n: number) => n.toFixed(2);
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

export function savingsWorking(input: {
  monthLabel: string;
  /** Lights counted on the circuit this month (after any light-count change). */
  lightsNow: number;
  /** The baseline in force on `at` (the demo's figure, rescaled when the count changed). */
  baseline: number;
  ex: Exclusion | undefined;
  /** The last counted day of the month. */
  at: Date | string | null;
  averageKwh: number;
  countedDays: number;
  /** Where the baseline came from, when known. */
  origin?: { demoBaseline: number; demoLights: number; keptAtDemoKwh: number } | null;
}): SavingsWorking | null {
  const { ex: exNow, shift } = exclusionAt(input.ex, input.at);
  if (!exNow) return null;

  const notOurs: string[] = [];
  const changed = new Set<string>();
  for (const line of input.ex?.keptTimeline ?? []) {
    const t = input.at == null ? null : new Date(input.at).getTime();
    const c = t === null ? undefined : [...line.changes].reverse().find((x) => x.from.getTime() <= t);
    if (!c) continue;
    changed.add(line.name);
    const was = line.wattage && line.hoursPerDay ? `, ${line.hoursPerDay} hours a day` : "";
    const now = (c.count * c.wattage * c.hoursPerDay) / 1000;
    notOurs.push(
      `At the demo: ${line.count} ${line.name}${was} = ${f2(line.kWhPerDay)} kWh/day. These were not replaced by FirsThing.`,
      c.count === 0
        ? `From ${formatDate(c.from)} they are no longer on the circuit, so nothing is taken off for them.`
        : `From ${formatDate(c.from)} there ${plural(c.count, "is", "are")} ${c.count} ${plural(c.count, "light")} of ${c.wattage} W in their place, on ${c.hoursPerDay} hours a day: ${c.count} × ${c.wattage} W × ${c.hoursPerDay} h = ${f2(now)} kWh/day. ${plural(c.count, "It is", "They are")} not FirsThing's ${plural(c.count, "light")}, so ${f2(now)} kWh/day is taken off this month's meter reading.`,
    );
  }
  for (const k of exNow.keptOther) {
    if (changed.has(k.name)) continue;
    const how = k.wattage && k.hoursPerDay ? ` (${k.count} × ${k.wattage} W × ${k.hoursPerDay} h)` : "";
    notOurs.push(`${k.count} ${k.name} stay on the circuit and were not replaced by FirsThing: ${f2(k.kWhPerDay)} kWh/day${how}, taken off this month's meter reading.`);
  }
  for (const k of exNow.keptLike) {
    notOurs.push(`${k.count} ${k.name} were kept, not replaced. Their share of what the meter measures is taken off the reading.`);
  }
  for (const k of [...(exNow.removedOther ?? []), ...(exNow.removedLike ?? [])]) {
    notOurs.push(`${k.count} ${k.name} were taken off the circuit at the full installation. The meter no longer sees them, so they are left out of the "before" figure.`);
  }
  if (notOurs.length === 0) return null;

  // The same printed figures savingsFromPrinted works from.
  const before = r2(input.baseline + shift);
  const excluded = r2(excludedKwhAt(before, exNow));
  const comparable = r2(comparableBaseline(before, exNow));
  const removed = r2(before - comparable);
  const keptNow = r2(excluded - removed);
  const oursBefore = r2(before - excluded);
  const after = r2(input.averageKwh);
  const oursAfter = r2(after - keptNow);
  const saved = r2(oursBefore - oursAfter);
  if (oursBefore <= 0) return null;
  const pct = (saved / oursBefore) * 100;
  const lights = `${input.lightsNow} ${plural(input.lightsNow, "light")} FirsThing replaced`;

  const steps: string[] = [];
  const o = input.origin;
  if (o && o.demoLights > 0) {
    const demoOurs = r2(r2(o.demoBaseline) - r2(o.keptAtDemoKwh));
    const scaled = o.demoLights !== input.lightsNow;
    steps.push(
      `Before FirsThing, the ${lights} used ${f2(oursBefore)} kWh/day. ` +
        `At the demo the circuit used ${f2(o.demoBaseline)} kWh/day` +
        (o.keptAtDemoKwh > 0 ? `; taking out the ${f2(o.keptAtDemoKwh)} kWh/day of the lights not replaced leaves ${f2(demoOurs)} kWh/day for the ${o.demoLights} lights replaced` : ` for ${o.demoLights} lights`) +
        (scaled ? `, and for ${input.lightsNow} lights that is ${f2(demoOurs)} ÷ ${o.demoLights} × ${input.lightsNow} = ${f2(r2((demoOurs / o.demoLights) * input.lightsNow))} kWh/day.` : "."),
    );
  } else {
    steps.push(`Before FirsThing, the ${lights} used ${f2(oursBefore)} kWh/day (the baseline in force, less the lights that are not ours).`);
  }
  steps.push(
    keptNow > 0
      ? `In ${input.monthLabel} the meter averaged ${f2(after)} kWh/day over ${input.countedDays} counted ${plural(input.countedDays, "day")}. Taking out the ${f2(keptNow)} kWh/day used by the lights that are not ours leaves ${f2(oursAfter)} kWh/day for FirsThing's lights.`
      : `In ${input.monthLabel} the meter averaged ${f2(after)} kWh/day over ${input.countedDays} counted ${plural(input.countedDays, "day")}, all of it FirsThing's lights.`,
  );
  steps.push(`Saved each day: ${f2(oursBefore)} − ${f2(oursAfter)} = ${f2(saved)} kWh. Saving: ${f2(saved)} ÷ ${f2(oursBefore)} × 100 = ${pct.toFixed(2)}%.`);
  return { notOurs, steps, oursBefore, oursAfter, keptNow };
}
