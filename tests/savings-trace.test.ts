import { describe, it, expect } from "vitest";
import { buildSavingsTrace, type TraceInput } from "@/lib/savings-trace";
import { NO_EXCLUSION } from "@/lib/circuit-load";

// The Galaxy North Avenue-II November 2026 report: 30 days at 12.80 kWh/day
// against a 35.56 kWh/day benchmark consumption → 64.0% saved.
const days = Array.from({ length: 30 }, (_, n) => ({ date: `2026-11-${String(n + 1).padStart(2, "0")}`, kWh: 12.8, excluded: false, excludedReason: null }));
const input = (over: Partial<TraceInput> = {}): TraceInput => ({
  period: "2026-11",
  basis: "benchmark",
  benchmarkKwh: 35.56,
  theoreticalKwh: 40,
  demos: [{ sequence: 1, lights: 76, preAverage: 35.56, postAverage: 12.8, savingsPct: 64.0, rejected: false }],
  inventory: [{ name: "Tube light", count: 76, wattage: 22, hoursPerDay: 24, excluded: false }],
  rescales: [],
  commissionedLights: 76,
  lightsAtMonthEnd: 76,
  baselineAt: () => 35.56,
  exclusion: NO_EXCLUSION,
  days,
  contractedBenchmarkPct: 62.06,
  reportedSavingsPct: ((35.56 - 12.8) / 35.56) * 100,
  reportedAverageKwh: 12.8,
  estimate: null,
  releasedLine: null,
  ...over,
});
const step = (t: ReturnType<typeof buildSavingsTrace>, id: string) => t.steps.find((s) => s.id === id)!;

describe("buildSavingsTrace", () => {
  it("arrives at the report's own 64% and shows the arithmetic", () => {
    const t = buildSavingsTrace(input());
    const saving = step(t, "saving");
    expect(saving.formula).toContain("(35.56 − 12.80) ÷ 35.56 × 100 = 64.0%");
    expect(saving.rows.find((r) => r.key)?.value).toBe("64.0%");
    expect(step(t, "readings").rows.find((r) => r.key)?.value).toBe("12.80 kWh/day");
  });

  it("every check agrees on a clean month", () => {
    const t = buildSavingsTrace(input());
    expect(t.checks.length).toBeGreaterThan(0);
    expect(t.checks.every((c) => c.ok)).toBe(true);
  });

  it("marks which stored figure is used", () => {
    const b = step(buildSavingsTrace(input()), "basis").rows;
    expect(b[0].label).toContain("USED");
    expect(b[1].label).not.toContain("USED");
    const t = step(buildSavingsTrace(input({ basis: "theoretical", baselineAt: () => 40 })), "basis").rows;
    expect(t[1].label).toContain("USED");
    expect(t[0].label).not.toContain("USED");
  });

  it("on the theoretical basis the saving is measured against the theoretical figure", () => {
    const t = buildSavingsTrace(input({ basis: "theoretical", baselineAt: () => 40, reportedSavingsPct: ((40 - 12.8) / 40) * 100 }));
    expect(step(t, "saving").formula).toContain("(40.00 − 12.80) ÷ 40.00 × 100 = 68.0%");
    expect(step(t, "baseline").rows.some((r) => r.note?.includes("76 × 22 W × 24 h"))).toBe(true);
  });

  it("flags a report that disagrees with the trace", () => {
    const t = buildSavingsTrace(input({ reportedSavingsPct: 60 }));
    const c = t.checks.find((x) => x.label.startsWith("Verified savings"))!;
    expect(c.ok).toBe(false);
    expect(c.detail).toContain("64.00%");
  });

  it("holds excluded days out of the average and says why", () => {
    const withExcluded = days.map((d, n) => (n < 2 ? { ...d, kWh: 0, excluded: true, excludedReason: "meter offline" } : d));
    const t = buildSavingsTrace(input({ days: withExcluded }));
    const r = step(t, "readings").rows;
    expect(r.find((x) => x.label === "Days counted")?.value).toBe("28");
    expect(r.find((x) => x.label === "Days excluded")?.note).toBe("2 × meter offline");
  });

  it("flags a stored theoretical that no longer matches the inventory", () => {
    // 76 × 22 W × 24 h = 40.13 kWh/day; stored 30 is stale.
    const t = buildSavingsTrace(input({ theoreticalKwh: 30 }));
    const c = t.checks.find((x) => x.label.startsWith("Stored theoretical"))!;
    expect(c.ok).toBe(false);
    expect(c.detail).toContain("not refreshed");
  });

  it("flags a bill raised on the other basis", () => {
    const t = buildSavingsTrace(
      input({ releasedLine: { baselineKwhPerDay: 40, savingsAgainst: "theoretical", measuredSavingsPct: 68, benchmarkSavingsPct: 62.06, savedKwh: 1, savedValue: 1, amount: 1, coverageDays: 30 } }),
    );
    const c = t.checks.find((x) => x.label.startsWith("Baseline: the bill vs"))!;
    expect(c.ok).toBe(false);
    expect(c.detail).toContain("worked out against theoretical consumption");
  });

  it("traces the rupee figure from lights to rupees", () => {
    const t = buildSavingsTrace(
      input({
        estimate: { baselineKwhPerDayUsed: 35.56, demoLightCount: 76, totalLightCount: 1180, daysInMonth: 30, unitElectricityRate: 7.24, baselineKwh: 16565.18, savedKwh: 10280.1, savedValue: 74000 },
      }),
    );
    const m = step(t, "money");
    expect(m.formula).toContain("1,180 lights");
    expect(m.rows.find((r) => r.key)?.value).toContain("₹74,000.00");
  });
  it("states each figure's lights and per-light value, and checks the one in use against the agreement", () => {
    const t = buildSavingsTrace(input({ benchmarkKwh: 18.72, theoreticalKwh: 19.2, benchmarkLights: 40, theoreticalLights: 40, agreement: { kwhPerDay: 936, lights: 2000, basis: "demo" } }));
    const rows = step(t, "basis").rows;
    expect(rows[0].note).toContain("40 lights · 0.4680 kWh/day per light");
    expect(rows[2].label).toBe("As per agreement consumption");
    expect(rows[2].note).toContain("2,000 lights · 0.4680 kWh/day per light");
    expect(t.checks.find((c) => c.label.startsWith("Consumption per light"))?.ok).toBe(true);
    const off = buildSavingsTrace(input({ benchmarkKwh: 18.71, benchmarkLights: 40, agreement: { kwhPerDay: 960, lights: 2000, basis: "theoretical" } }));
    const c = off.checks.find((x) => x.label.startsWith("Consumption per light"));
    expect(c?.ok).toBe(false);
    expect(c?.detail).toContain("0.4800");
  });
  it("takes the fixtures kept at the demo off the before figure and the light count", () => {
    const t = buildSavingsTrace(
      input({
        estimate: {
          baselineKwhPerDayUsed: 20.37,
          demoLightCount: 47,
          kept: { count: 2, kwhPerDay: 0.86, label: "2 × Surface Light 18W" },
          totalLightCount: 2362,
          daysInMonth: 30,
          unitElectricityRate: 6.67,
          baselineKwh: ((20.37 - 0.86) / 45) * 2362 * 30,
          savedKwh: 0,
          savedValue: 0,
        },
      }),
    );
    const m = step(t, "money");
    expect(m.formula).toContain("(20.37 − 0.86) ÷ 45 × 2,362 lights");
    expect(m.rows.some((r) => r.label === "Kept on the circuit, not replaced")).toBe(true);
    expect(t.overview?.money?.kept?.count).toBe(2);
  });
  it("calculates FirsThing's fee from the agreement's share and checks it against the bill", () => {
    const est = { baselineKwhPerDayUsed: 35.56, demoLightCount: 76, totalLightCount: 1180, daysInMonth: 30, unitElectricityRate: 6.3, baselineKwh: 16565.18, savedKwh: 10545.14, savedValue: 66434.36 };
    const bill = { baselineKwhPerDay: 36.48, savingsAgainst: "theoretical" as const, measuredSavingsPct: 65, benchmarkSavingsPct: 62.06, savedKwh: 10545.14, savedValue: 66434.36, amount: 29895.46, coverageDays: 30 };
    const t = buildSavingsTrace(input({ estimate: est, terms: { pricingModel: "revenue_share", societySharePct: 55, lumpSumMonthlyFee: null }, releasedLine: bill }));
    const fee = step(t, "money").rows.find((r) => r.label.startsWith("FirsThing's fee (calculated)"));
    expect(fee?.value).toBe("₹29,895.46");
    expect(t.checks.find((c) => c.label.startsWith("FirsThing's fee"))?.ok).toBe(true);
    const off = buildSavingsTrace(input({ estimate: est, terms: { pricingModel: "revenue_share", societySharePct: 58, lumpSumMonthlyFee: null }, releasedLine: bill }));
    expect(off.checks.find((c) => c.label.startsWith("FirsThing's fee"))?.ok).toBe(false);
  });
});

describe("buildSavingsTrace · additional charges", () => {
  const est = { baselineKwhPerDayUsed: 35.56, demoLightCount: 76, totalLightCount: 1180, daysInMonth: 30, unitElectricityRate: 6.3, baselineKwh: 16565.18, savedKwh: 6393.6, savedValue: 40279.68 };
  const bill = { baselineKwhPerDay: 35.56, savingsAgainst: "benchmark" as const, measuredSavingsPct: 60, benchmarkSavingsPct: 60, savedKwh: 6393.6, savedValue: 40279.68, amount: 20699.84, coverageDays: 30 };
  it("adds a DG charge to the fee and checks the total against the bill", () => {
    const t = buildSavingsTrace(input({ estimate: est, releasedLine: bill, terms: { pricingModel: "revenue_share", societySharePct: 50, lumpSumMonthlyFee: null, additionalCharges: [{ label: "DG charges", kind: "shared", value: 1120 }] } }));
    const rows = step(t, "money").rows;
    // The main split is untouched: the society keeps its 50% of the energy saving.
    expect(rows.find((r) => r.label === "Kept by the society (calculated)")?.value).toBe("₹20,139.84");
    expect(rows.find((r) => r.label.startsWith("DG charges"))?.value).toBe("₹1,120.00");
    expect(rows.find((r) => r.label.startsWith("· FirsThing's share"))?.value).toBe("₹560.00");
    expect(rows.find((r) => r.label === "· Saved by the society")?.value).toBe("₹560.00");
    expect(rows.find((r) => r.label === "Payable to FirsThing (total)")?.value).toBe("₹20,699.84");
    expect(rows.find((r) => r.label === "Kept by the society (total)")?.value).toBe("₹20,699.84");
    expect(t.checks.find((c) => c.label.startsWith("FirsThing's fee"))?.ok).toBe(true);
  });
  it("shows no charge rows when none are on record", () => {
    const t = buildSavingsTrace(input({ estimate: est, terms: { pricingModel: "revenue_share", societySharePct: 50, lumpSumMonthlyFee: null, additionalCharges: [] } }));
    expect(step(t, "money").rows.some((r) => r.label.startsWith("Payable to FirsThing"))).toBe(false);
  });
});

describe("buildSavingsTrace · bill stats recorded on the other basis", () => {
  it("is a note, not a problem, when the billed amount matches", () => {
    const est = { baselineKwhPerDayUsed: 29.76, demoLightCount: 62, totalLightCount: 740, daysInMonth: 30, unitElectricityRate: 6.3, baselineKwh: 10656, savedKwh: 6393.6, savedValue: 40279.68 };
    const bill = { baselineKwhPerDay: 28.79, savingsAgainst: "benchmark" as const, measuredSavingsPct: 67.7, benchmarkSavingsPct: 60, savedKwh: 6393.6, savedValue: 40279.68, amount: 20139.84, coverageDays: 25 };
    const t = buildSavingsTrace(input({ basis: "theoretical", baselineAt: () => 29.76, theoreticalKwh: 29.76, contractedBenchmarkPct: 60, estimate: est, releasedLine: bill, terms: { pricingModel: "revenue_share", societySharePct: 50, lumpSumMonthlyFee: null } }));
    const c = t.checks.find((x) => x.label.startsWith("Baseline: the bill vs"))!;
    expect(c.ok).toBe(true);
    expect(c.detail).toContain("amount matches");
    expect(t.checks.some((x) => x.label.startsWith("Measured saving"))).toBe(false);
    expect(t.checks.find((x) => x.label.startsWith("Agreed saving"))?.detail).toBe("both 60.00%");
  });
});
