import { describe, expect, it } from "vitest";
import { applyAdditionalCharges, parseAdditionalCharges, refuseAdditionalCharges } from "@/lib/additional-charges";

describe("additional charges", () => {
  it("adds a fixed amount and a share of the fee", () => {
    const r = applyAdditionalCharges(20139.84, [
      { label: "DG charges", kind: "fixed", value: 560 },
      { label: "AMC", kind: "percent_of_fee", value: 2 },
    ]);
    expect(r.lines.map((l) => l.amount)).toEqual([560, 402.8]);
    expect(r.total).toBe(21102.64);
  });
  it("none on record adds nothing", () => {
    expect(applyAdditionalCharges(100, []).total).toBe(100);
    expect(parseAdditionalCharges(null)).toEqual([]);
  });
  it("drops malformed stored entries", () => {
    expect(parseAdditionalCharges([{ label: "DG", kind: "fixed", value: 560 }, { label: "", kind: "fixed", value: 1 }, { label: "x", kind: "other", value: 1 }])).toHaveLength(1);
  });
  it("refuses duplicates, zero and a percentage above 100", () => {
    expect(refuseAdditionalCharges([{ label: "DG", kind: "fixed", value: 1 }, { label: "dg", kind: "fixed", value: 2 }])).toContain("twice");
    expect(refuseAdditionalCharges([{ label: "DG", kind: "fixed", value: 0 }])).toContain("above zero");
    expect(refuseAdditionalCharges([{ label: "DG", kind: "percent_of_fee", value: 120 }])).toContain("100%");
    expect(refuseAdditionalCharges([{ label: "DG", kind: "fixed", value: 560 }])).toBeNull();
  });
});
