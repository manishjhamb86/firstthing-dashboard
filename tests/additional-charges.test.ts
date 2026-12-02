import { describe, expect, it } from "vitest";
import { applyAdditionalCharges, parseAdditionalCharges, refuseAdditionalCharges } from "@/lib/additional-charges";

describe("additional charges", () => {
  it("splits a DG charge at the agreement's share, after the main split", () => {
    const r = applyAdditionalCharges(20139.84, [{ label: "DG charges", kind: "shared", value: 1120 }], 50);
    expect(r.lines[0]).toMatchObject({ amount: 1120, firsthing: 560, society: 560 });
    expect(r.total).toBe(20699.84);
    expect(r.toSociety).toBe(560);
  });
  it("splits unevenly at an uneven share, to the paisa", () => {
    const r = applyAdditionalCharges(100, [{ label: "DG", kind: "shared", value: 1000 }], 42);
    expect(r.lines[0]).toMatchObject({ firsthing: 420, society: 580 });
  });
  it("a fixed amount or a share of the fee goes to FirsThing's side only", () => {
    const r = applyAdditionalCharges(20139.84, [
      { label: "Service", kind: "fixed", value: 560 },
      { label: "AMC", kind: "percent_of_fee", value: 2 },
    ]);
    expect(r.lines.map((l) => [l.firsthing, l.society])).toEqual([[560, 0], [402.8, 0]]);
    expect(r.total).toBe(21102.64);
  });
  it("none on record adds nothing", () => {
    expect(applyAdditionalCharges(100, []).total).toBe(100);
    expect(parseAdditionalCharges(null)).toEqual([]);
  });
  it("drops malformed stored entries", () => {
    expect(parseAdditionalCharges([{ label: "DG", kind: "shared", value: 1120 }, { label: "", kind: "fixed", value: 1 }, { label: "x", kind: "other", value: 1 }])).toHaveLength(1);
  });
  it("refuses duplicates, zero, a percentage above 100, and a split with no share", () => {
    expect(refuseAdditionalCharges([{ label: "DG", kind: "fixed", value: 1 }, { label: "dg", kind: "fixed", value: 2 }])).toContain("twice");
    expect(refuseAdditionalCharges([{ label: "DG", kind: "fixed", value: 0 }])).toContain("above zero");
    expect(refuseAdditionalCharges([{ label: "DG", kind: "percent_of_fee", value: 120 }])).toContain("100%");
    expect(refuseAdditionalCharges([{ label: "DG", kind: "shared", value: 1120 }], { hasShare: false })).toContain("fixed monthly fee");
    expect(refuseAdditionalCharges([{ label: "DG", kind: "shared", value: 1120 }])).toBeNull();
  });
});

import { splitBilledAmount } from "@/lib/additional-charges";
describe("splitBilledAmount", () => {
  it("works the bill back into the energy fee and the DG split", () => {
    const r = splitBilledAmount(20700.2, [{ label: "DG charges", kind: "shared", value: 1120 }], 50);
    expect(r.baseFee).toBe(20140.2);
    expect(r.lines[0]).toMatchObject({ firsthing: 560, society: 560 });
  });
});

import { standardMonth, standardMonthNote } from "@/lib/additional-charges";
describe("the 30-day billing month", () => {
  const inr = (n: number) => `₹${n.toFixed(2)}`;
  it("a 31-day month: the fee is for 30 days, the society keeps the extra day", () => {
    const r = standardMonth(41622.34, 31, 50);
    expect(r.fee).toBe(20139.84);
    expect(r.feeDiff).toBe(-671.33);
    expect(standardMonthNote("October", 31, r.feeDiff, inr)).toContain("₹671.33 less");
  });
  it("a 28-day month: the fee is still for 30 days", () => {
    const r = standardMonth(37594.37, 28, 50);
    expect(r.fee).toBe(20139.84);
    expect(standardMonthNote("February", 28, r.feeDiff, inr)).toContain("more than its share of the 28 days");
  });
  it("a 30-day month needs no note", () => {
    expect(standardMonth(40279.68, 30, 50).fee).toBe(20139.84);
    expect(standardMonthNote("November", 30, 0, inr)).toBeNull();
  });
});
