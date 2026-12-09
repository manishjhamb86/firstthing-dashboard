import { describe, expect, it } from "vitest";
import { exclusionFromDevices, periodSavingsSummary } from "@/lib/circuit-load";
import { rescaledBaselineFor } from "@/lib/benchmark-rescale";
import { savingsWorking } from "@/lib/savings-working";

// Arihant Arden, November 2026 — the user's own working (2026-12-09).
const devices = [
  { count: 44, wattage: 20, hoursPerDay: 24, excludedFromCalculation: false, deviceTypeId: "tube", replacementCount: 44, deviceType: { name: "Tube Light 20W" } },
  {
    count: 9, wattage: 12, hoursPerDay: 12, excludedFromCalculation: true, deviceTypeId: "ramp", replacementCount: null,
    keptReplacedCount: 0, keptRemovedCount: 0, keptRecordedAt: new Date("2026-12-09"), deviceType: { name: "Ramp Light 12W" },
    keptChanges: [{ effectiveDate: new Date("2026-10-01T00:00:00Z"), count: 5, wattage: 24, hoursPerDay: 24, voidedAt: null }],
  },
];
const ex = exclusionFromDevices(devices, "monitoring");
const baseline = rescaledBaselineFor({ commissionedBaseline: 22.53875, commissionedLightCount: 44, newLightCount: 51, keptKwh: 1.296, keptLikeInCount: 0 });
const kwh = [11.58, 11.65, 11.69, 12.05, 12.03, 11.88, 11.8, 11.36, 11.29, 11.36, 11.42, 11.72, 11.59, 11.6, 11.74, 11.78, 11.54, 11.75];
const days = kwh.map((k, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, kWh: k }));
const summary = periodSavingsSummary(baseline, days, ex);

describe("savingsWorking", () => {
  const w = savingsWorking({
    monthLabel: "November 2026",
    lightsNow: 51,
    baseline,
    ex,
    at: "2026-11-18",
    averageKwh: summary.averageKwh!,
    countedDays: 18,
    origin: { demoBaseline: 22.53875, demoLights: 44, keptAtDemoKwh: 1.296 },
  })!;
  it("names the kept lights and the 5 × 24 W that replaced them, with their consumption", () => {
    expect(w.notOurs[0]).toContain("9 Ramp Light 12W, 12 hours a day = 1.30 kWh/day");
    expect(w.notOurs[1]).toContain("From 01-Oct-2026 there are 5 lights of 24 W");
    expect(w.notOurs[1]).toContain("5 × 24 W × 24 h = 2.88 kWh/day");
  });
  it("works the saving the user's way, step by step", () => {
    expect(w.steps[0]).toContain("used 24.62 kWh/day");
    expect(w.steps[0]).toContain("21.24 ÷ 44 × 51 = 24.62");
    expect(w.steps[1]).toContain("averaged 11.66 kWh/day over 18 counted days");
    expect(w.steps[1]).toContain("Taking out the 2.88 kWh/day");
    expect(w.steps[1]).toContain("leaves 8.78 kWh/day");
    expect(w.steps[2]).toBe("Saved each day: 24.62 − 8.78 = 15.84 kWh. Saving: 15.84 ÷ 24.62 × 100 = 64.34%.");
  });
  it("agrees with the report's own figure", () => expect(summary.savingsPct!.toFixed(2)).toBe("64.34"));
  it("says nothing when every light on the circuit is FirsThing's", () => {
    const plain = exclusionFromDevices([devices[0]], "monitoring");
    expect(savingsWorking({ monthLabel: "x", lightsNow: 44, baseline: 20, ex: plain, at: "2026-11-01", averageKwh: 8, countedDays: 1 })).toBeNull();
  });
});
