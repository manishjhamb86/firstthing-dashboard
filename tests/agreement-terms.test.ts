import { describe, expect, it } from "vitest";
import { matchArea, proposeTerms, startValue, type RecordedTerms } from "@/lib/agreement-terms";
import type { ExtractedAgreement } from "@/lib/agreement-extract";

const F = (value: number | null, sourceText = "") => ({ value, sourceText });
const read = (over: Partial<ExtractedAgreement> = {}): ExtractedAgreement => ({
  societyNameOnDocument: "Gaur Saundaryam",
  areas: [{ area: "basement parking area", minimumLights: F(2000, "minimum of 2000 lights"), preInstallKwhPerMonth: F(28800, "28800 kWh/month"), savingsPct: F(62.43, "62.43%") }],
  pricingModel: "share",
  firsthingSharePct: F(null),
  societySharePct: F(58, "the society retains 58%"),
  fixedMonthlyFeeInr: F(null),
  unitElectricityRateInr: F(7.5, "₹7.50 per unit"),
  tolerancePct: F(5, "±5%"),
  termMonths: F(60, "five years"),
  spareLights: F(null),
  lateFeePctPerMonth: F(2, "2% per month"),
  lateFeeAfterMonths: F(null),
  signedOn: { value: "2026-02-21", sourceText: "21st February 2026" },
  clarifications: [],
  notFound: ["spareLights"],
  ...over,
});
const recorded: RecordedTerms = {
  circuits: [{ circuitId: "c1", label: "Basement", lights: 2362, kwhPerMonth: 30708, savingsPct: 62.43 }],
  pricingModel: "revenue_share",
  firsthingSharePct: 42,
  lumpSumMonthlyFee: null,
  unitElectricityRate: 7.5,
  tolerancePct: 5,
  termMonths: 60,
  spareStockCount: 10,
  lateFeePct: null,
  lateFeeAfterMonths: 1,
};

describe("proposing the agreement's terms", () => {
  it("matches the only area to the only circuit and marks what differs", () => {
    const p = proposeTerms(read(), recorded);
    expect(p.circuits[0].area).toBe("basement parking area");
    expect(p.circuits[0].lights).toMatchObject({ recorded: 2362, read: 2000, differs: true });
    expect(p.circuits[0].kwhPerMonth).toMatchObject({ read: 28800, differs: true, sourceText: "28800 kWh/month" });
    expect(p.circuits[0].savingsPct.differs).toBe(false);
    expect(p.lateFeePct).toMatchObject({ recorded: null, read: 2, differs: true });
  });
  it("settles FirsThing's share from a society share stated alone", () => {
    expect(proposeTerms(read(), recorded).firsthingSharePct).toMatchObject({ read: 42, differs: false });
  });
  it("keeps the recorded figure where the agreement says nothing", () => {
    const p = proposeTerms(read(), recorded);
    expect(p.spareStockCount).toMatchObject({ recorded: 10, read: null, differs: false });
    expect(startValue(p.spareStockCount)).toBe("10");
    expect(startValue(p.circuits[0].lights)).toBe("2000");
  });
  it("matches several areas to circuits by name and lists the rest", () => {
    const areas = [
      { area: "Lift lobby Tower G", minimumLights: F(100), preInstallKwhPerMonth: F(1000), savingsPct: F(60) },
      { area: "Basement parking", minimumLights: F(900), preInstallKwhPerMonth: F(9000), savingsPct: F(62) },
      { area: "Street lights", minimumLights: F(20), preInstallKwhPerMonth: F(300), savingsPct: F(55) },
    ];
    expect(matchArea("Basement Parking", areas, false)?.area).toBe("Basement parking");
    const p = proposeTerms(read({ areas }), { ...recorded, circuits: [{ circuitId: "a", label: "Basement Parking", lights: 900, kwhPerMonth: null, savingsPct: 62 }, { circuitId: "b", label: "Tower G Lift Lobby", lights: 100, kwhPerMonth: null, savingsPct: 60 }] });
    expect(p.circuits.map((c) => c.area)).toEqual(["Basement parking", "Lift lobby Tower G"]);
    expect(p.unmatchedAreas).toEqual(["Street lights"]);
  });
});
