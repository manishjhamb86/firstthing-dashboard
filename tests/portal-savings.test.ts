import { describe, expect, it } from "vitest";
import { electricityFromBills, electricityFromDays, electricityFromHours, waterSeries } from "@/lib/portal-savings";

describe("portal savings bars", () => {
  it("a day: the metered saving scaled to every light, priced at the bill's rate", () => {
    const s = electricityFromDays([{ date: "2026-11-01", kWh: 9.32, baseline: 29.76, underReview: false }], 740 / 62, 6.3);
    expect(s.bars[0].savedKwh).toBeCloseTo((29.76 - 9.32) * (740 / 62), 6);
    expect(s.bars[0].savedValue).toBeCloseTo(s.bars[0].savedKwh * 6.3, 6);
    expect(s.pct).toBeCloseTo(((29.76 - 9.32) / 29.76) * 100, 6);
  });
  it("days under review or without a baseline are left out", () => {
    const s = electricityFromDays(
      [
        { date: "2026-11-01", kWh: 9, baseline: 30, underReview: true },
        { date: "2026-11-02", kWh: 9, baseline: null, underReview: false },
        { date: "2026-11-03", kWh: 9, baseline: 30, underReview: false },
      ],
      1,
      6,
    );
    expect(s.bars.map((b) => b.key)).toEqual(["2026-11-03"]);
  });
  it("the period's % is total saved over total before, never an average of percentages", () => {
    const s = electricityFromDays(
      [
        { date: "2026-11-01", kWh: 10, baseline: 20, underReview: false },
        { date: "2026-11-02", kWh: 1, baseline: 100, underReview: false },
      ],
      1,
      1,
    );
    expect(s.pct).toBeCloseTo(((10 + 99) / 120) * 100, 6);
  });
  it("an hour: the day's baseline spread over the hours the lights ran", () => {
    const s = electricityFromHours("2026-11-30", [{ hour: 0, kWh: 0.4 }, { hour: 1, kWh: 0.4 }], 2.4, 1, 1);
    expect(s.bars).toHaveLength(24);
    expect(s.bars[0].beforeKwh).toBeCloseTo(1.2, 6);
    expect(s.bars[0].savedKwh).toBeCloseTo(0.8, 6);
    expect(s.bars[5].beforeKwh).toBeNull();
  });
  it("month and overall come from the released bills", () => {
    const months = [
      { period: "2025-12", savedKwh: 6000, savedValue: 37800, savingsPct: 60 },
      { period: "2026-10", savedKwh: 6393.6, savedValue: 40279.68, savingsPct: 60 },
      { period: "2026-11", savedKwh: 6393.6, savedValue: 40279.68, savingsPct: 60 },
    ];
    expect(electricityFromBills(months, "month").bars.map((b) => b.key)).toEqual(["2026-10", "2026-11"]);
    const all = electricityFromBills(months, "overall");
    expect(all.savedValue).toBeCloseTo(118359.36, 2);
    expect(all.pct).toBeCloseTo(60, 6);
  });
  it("water: saved ÷ (used + saved), grouped by month", () => {
    const days = [
      { day: "2026-11-01", kwh: 500, savedKwh: 200 },
      { day: "2026-11-02", kwh: 500, savedKwh: 200 },
    ];
    const m = waterSeries(days, 7, "month");
    expect(m.bars).toHaveLength(1);
    expect(m.bars[0].pct).toBeCloseTo((400 / 1400) * 100, 6);
    expect(m.savedValue).toBeCloseTo(2800, 6);
  });
});
