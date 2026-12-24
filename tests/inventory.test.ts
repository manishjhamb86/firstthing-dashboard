import { describe, expect, it } from "vitest";
import { balanceAt, batchCode, nextBatchSeq, nextState, refuseQuantityMove, unitCode, warrantyState, warrantyUntil } from "@/lib/inventory";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("codes", () => {
  it("batch code is B{YYMM}-{nnn} and the next sequence follows the month's highest", () => {
    expect(batchCode(d("2026-09-25"), 17)).toBe("B2609-017");
    expect(nextBatchSeq(["B2609-001", "B2609-017"])).toBe(18);
    expect(nextBatchSeq([])).toBe(1);
  });
  it("unit code is the batch code plus a 5-digit number", () => {
    expect(unitCode("B2609-017", 42)).toBe("B2609-017-00042");
  });
});

describe("nextState — the unit lifecycle", () => {
  it("stock can be deployed; a deployed unit comes back to office as stock", () => {
    expect(nextState("in_stock", "deploy")).toEqual({ status: "deployed", to: "site" });
    expect(nextState("deployed", "return_to_office")).toEqual({ status: "in_stock", to: "office" });
  });
  it("a faulty unit stays faulty when brought back, and only repair returns it to stock", () => {
    expect(nextState("deployed", "mark_faulty", "site")).toEqual({ status: "faulty", to: "keep" });
    expect(nextState("faulty", "return_to_office", "site")).toEqual({ status: "faulty", to: "office" });
    expect(nextState("faulty", "repair", "office")).toEqual({ status: "in_stock", to: "keep" });
    expect(nextState("faulty", "deploy", "office")).toHaveProperty("error");
  });
  it("a unit can be found faulty on an office shelf too", () => {
    expect(nextState("in_stock", "mark_faulty", "office")).toEqual({ status: "faulty", to: "keep" });
    expect(nextState("faulty", "send_for_repair", "office")).toEqual({ status: "sent_for_repair", to: "keep" });
  });
  it("a faulty unit at a society comes back to an office before anything else happens to it", () => {
    for (const k of ["send_for_repair", "repair", "return_to_supplier", "scrap", "transfer"] as const) {
      const r = nextState("faulty", k, "site");
      expect(r).toHaveProperty("error");
      expect((r as { error: string }).error).toMatch(/bring it back to an office first/i);
    }
  });
  it("a repaired unit goes back into office stock, and is deployed from there", () => {
    expect(nextState("sent_for_repair", "repair", "office")).toEqual({ status: "in_stock", to: "keep" });
    expect(nextState("sent_for_repair", "deploy", "office")).toHaveProperty("error");
    expect(nextState("sent_for_repair", "return_to_office", "office")).toHaveProperty("error");
    expect(nextState("in_stock", "deploy", "office")).toEqual({ status: "deployed", to: "site" });
  });
  it("a unit out for repair can be returned to the supplier or scrapped on the supplier's word", () => {
    expect(nextState("sent_for_repair", "return_to_supplier", "office")).toEqual({ status: "returned_to_supplier", to: "none" });
    expect(nextState("sent_for_repair", "scrap", "office")).toEqual({ status: "scrapped", to: "none" });
  });
  it("a deployed unit must come back before it can be scrapped or returned to the supplier", () => {
    expect(nextState("deployed", "scrap", "site")).toHaveProperty("error");
    expect(nextState("faulty", "return_to_supplier", "office")).toEqual({ status: "returned_to_supplier", to: "none" });
  });
  it("a unit can be lost anywhere", () => {
    expect(nextState("faulty", "lost", "site")).toEqual({ status: "lost", to: "none" });
    expect(nextState("in_stock", "lost", "employee")).toEqual({ status: "lost", to: "none" });
  });
  it("scrapped, lost and returned units are final", () => {
    for (const s of ["scrapped", "lost", "returned_to_supplier"] as const) expect(nextState(s, "deploy")).toHaveProperty("error");
  });
  it("a faulty unit can be sent for repair, and repair brings it back to stock from either state", () => {
    expect(nextState("faulty", "send_for_repair")).toEqual({ status: "sent_for_repair", to: "keep" });
    expect(nextState("in_stock", "send_for_repair")).toHaveProperty("error");
    expect(nextState("sent_for_repair", "send_for_repair")).toHaveProperty("error");
    expect(nextState("sent_for_repair", "repair")).toEqual({ status: "in_stock", to: "keep" });
    expect(nextState("faulty", "repair")).toEqual({ status: "in_stock", to: "keep" });
    expect(nextState("sent_for_repair", "deploy")).toHaveProperty("error");
  });
});

describe("warranty", () => {
  it("runs from purchase, or from installation once installed", () => {
    expect(warrantyUntil({ warrantyMonths: 24, basis: "purchase", purchaseDate: d("2026-01-31"), deployedOn: null })).toEqual(d("2028-01-31"));
    expect(warrantyUntil({ warrantyMonths: 12, basis: "install", purchaseDate: d("2026-01-01"), deployedOn: null })).toBeNull();
    expect(warrantyUntil({ warrantyMonths: 12, basis: "install", purchaseDate: d("2026-01-01"), deployedOn: d("2026-03-10") })).toEqual(d("2027-03-10"));
  });
  it("states expired, expiring within 60 days, valid, or not started", () => {
    const now = d("2026-09-25");
    expect(warrantyState(d("2026-09-01"), true, now)).toBe("expired");
    expect(warrantyState(d("2026-11-01"), true, now)).toBe("expiring");
    expect(warrantyState(d("2027-09-01"), true, now)).toBe("valid");
    expect(warrantyState(null, true, now)).toBe("not_started");
    expect(warrantyState(null, false, now)).toBe("none");
  });
});

describe("quantities", () => {
  it("balance is what came in less what left", () => {
    const m = [
      { quantity: 300, fromLocationId: null, toLocationId: "office" },
      { quantity: 120.5, fromLocationId: "office", toLocationId: "site" },
    ];
    expect(balanceAt(m, "office")).toBe(179.5);
    expect(balanceAt(m, "site")).toBe(120.5);
  });
  it("refuses moving more than is there", () => {
    expect(refuseQuantityMove(100, 150, "m")).toMatch(/Only 100 m/);
    expect(refuseQuantityMove(100, 100, "m")).toBeNull();
  });
});

import { codeFromScan, isStockCode, labelLink } from "@/lib/inventory";

describe("scanning", () => {
  it("a label link, an old bare-code label and a typed code give the same code", () => {
    expect(codeFromScan("https://stage.firsthing.earth/i/B2609-001-00042")).toBe("B2609-001-00042");
    expect(codeFromScan("b2609-001-00042 ")).toBe("B2609-001-00042");
    expect(codeFromScan("https://x.firsthing.earth/admin/inventory/units/B2609-001-00042?x=1")).toBe("B2609-001-00042");
  });
  it("a batch code is recognised; anything else is returned as typed (a maker's serial)", () => {
    expect(codeFromScan("B2609-001")).toBe("B2609-001");
    expect(isStockCode("B2609-001")).toBe(true);
    expect(codeFromScan("8991234567890123456")).toBe("8991234567890123456");
    expect(isStockCode("8991234567890123456")).toBe(false);
  });
  it("builds the printed link", () => expect(labelLink("https://firsthing.earth/", "B2609-001-00042")).toBe("https://firsthing.earth/i/B2609-001-00042"));
});

import { refuseUnitCost, valueHoldings } from "@/lib/inventory";

describe("stock value", () => {
  it("values each location at cost, and counts what has no cost instead of treating it as free", () => {
    const v = valueHoldings([
      { locationId: "off", quantity: 20, unitCost: 185.5 },
      { locationId: "off", quantity: 120, unitCost: 12 },
      { locationId: "off", quantity: 5, unitCost: null },
      { locationId: "ace", quantity: 5, unitCost: 185.5 },
      { locationId: "ace", quantity: 0, unitCost: 99 },
    ]);
    expect(v.get("off")).toEqual({ value: 20 * 185.5 + 120 * 12, uncosted: 5 });
    expect(v.get("ace")).toEqual({ value: 927.5, uncosted: 0 });
  });
  it("refuses a negative or absurd cost; empty means not known", () => {
    expect(refuseUnitCost(null)).toBeNull();
    expect(refuseUnitCost(0)).toBeNull();
    expect(refuseUnitCost(-1)).toMatch(/positive/);
    expect(refuseUnitCost(Number.NaN)).toMatch(/positive/);
    expect(refuseUnitCost(2e7)).toMatch(/per piece/);
  });
});
