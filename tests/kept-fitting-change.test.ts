import { describe, expect, it } from "vitest";
import { exclusionAt, exclusionOf, periodSavingsSummary, savingsPct } from "@/lib/circuit-load";
import { refuseKeptFittingChange, type KeptChangeInput } from "@/lib/kept-fitting-change";

// Arihant Arden: 44 tube lights replaced; 9 × 12 W ramp lights kept at 12 h a
// day (1.296 kWh/day). On 01-Dec-2026 the ramp lights become 5 × 24 W.
const tubes = { deviceTypeId: "tube", name: "Tube Light 20W", count: 44, wattage: 20, hoursPerDay: 24, replacementCount: 44 };
const ramp = { deviceTypeId: "ramp", name: "Ramp Light 12W", count: 9, wattage: 12, hoursPerDay: 12, excludedFromCalculation: true };
const change = { from: new Date("2026-12-01T00:00:00Z"), count: 5, wattage: 24, hoursPerDay: 12 };
const ex = exclusionOf([tubes, { ...ramp, keptFrom: [change] }]);

describe("kept fittings changed on a date (2026-12-09)", () => {
  it("before the change nothing moves", () => {
    const r = exclusionAt(ex, new Date("2026-11-30T00:00:00Z"));
    expect(r.shift).toBe(0);
    expect(savingsPct(22.54, 8.92, ex, new Date("2026-11-30T00:00:00Z"))!.toFixed(2)).toBe("64.12");
  });
  it("from the change the kept draw is 5 × 24 W × 12 h and the before figure moves with it", () => {
    const r = exclusionAt(ex, new Date("2026-12-05T00:00:00Z"));
    expect(r.shift).toBeCloseTo(1.44 - 1.296, 9);
    expect(r.ex!.keptOther[0]).toMatchObject({ count: 5, kWhPerDay: 1.44 });
    // (22.68 − 9.06) ÷ (22.68 − 1.44): the replaced lights' share (21.24) is unchanged.
    expect(savingsPct(22.54, 9.06, ex, new Date("2026-12-05T00:00:00Z"))).toBeCloseTo(((22.68 - 9.06) / (22.68 - 1.44)) * 100, 9);
  });
  it("a month spanning the change is worked day by day", () => {
    const days = [
      { date: new Date("2026-11-30T00:00:00Z"), kWh: 8.92 },
      { date: new Date("2026-12-01T00:00:00Z"), kWh: 9.06 },
    ];
    const s = periodSavingsSummary(22.54, days, ex);
    const expected = (((22.54 - 8.92) + (22.684 - 9.06)) / ((22.54 - 1.296) + (22.684 - 1.44))) * 100;
    expect(s.savingsPct).toBeCloseTo(expected, 6);
  });
});


describe("refuseKeptFittingChange", () => {
  const base: KeptChangeInput = {
    line: { excludedFromCalculation: true, deviceTypeId: "ramp" },
    replacedTypeIds: ["tube"],
    keptAfterInstallation: null,
    lightReplacementDate: new Date("2026-08-01T00:00:00Z"),
    effectiveDate: new Date("2026-12-01T00:00:00Z"),
    today: new Date("2026-12-09T00:00:00Z"),
    count: 5,
    wattage: 24,
    hoursPerDay: 12,
    note: "Ramp lights swapped by the society",
    existingDates: [],
  };
  it("accepts the user's 9 × 12 W → 5 × 24 W change", () => expect(refuseKeptFittingChange(base)).toBeNull());
  it("refuses a replaced line", () => expect(refuseKeptFittingChange({ ...base, line: { ...base.line, excludedFromCalculation: false } })).toMatch(/kept/));
  it("refuses a kind that was also replaced", () => expect(refuseKeptFittingChange({ ...base, replacedTypeIds: ["ramp"] })).toMatch(/same kind/));
  it("refuses a future date and a date before replacement", () => {
    expect(refuseKeptFittingChange({ ...base, effectiveDate: new Date("2027-01-01T00:00:00Z") })).toMatch(/future/);
    expect(refuseKeptFittingChange({ ...base, effectiveDate: new Date("2026-07-01T00:00:00Z") })).toMatch(/after the lights/);
  });
  it("needs a note and one change per day", () => {
    expect(refuseKeptFittingChange({ ...base, note: " " })).toMatch(/reason/);
    expect(refuseKeptFittingChange({ ...base, existingDates: [new Date("2026-12-01T00:00:00Z")] })).toMatch(/already/);
  });
  it("refuses when the full installation left none kept", () => expect(refuseKeptFittingChange({ ...base, keptAfterInstallation: 0 })).toMatch(/installation page/));
  it("allows all taken off (count 0)", () => expect(refuseKeptFittingChange({ ...base, count: 0, wattage: 0 })).toBeNull());
});
