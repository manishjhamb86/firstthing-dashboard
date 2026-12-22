import { describe, expect, it } from "vitest";
import {
  financialYear,
  spareFlags,
  gatePassNumber,
  nextGatePassSeq,
  refuseCorrection,
  refuseOpening,
  refuseSwapReport,
  refuseVisit,
  spareBalance,
  spareLevel,
  visitEvents,
} from "@/lib/spare-lights";

describe("spare light balances", () => {
  it("sums the ledger: the user's example, 50 spares and 25 swapped", () => {
    const events = [
      { workingDelta: 50, faultyDelta: 0 },
      { workingDelta: -25, faultyDelta: 25 },
    ];
    expect(spareBalance(events)).toEqual({ working: 25, faulty: 25 });
    expect(spareBalance([...events, { workingDelta: 25, faultyDelta: -25 }])).toEqual({ working: 50, faulty: 0 });
  });

  it("levels: half or fewer is soon, a fifth or fewer urgent", () => {
    expect(spareLevel(26, 50)).toBe("routine");
    expect(spareLevel(25, 50)).toBe("soon");
    expect(spareLevel(10, 50)).toBe("urgent");
    expect(spareLevel(3, null)).toBe("routine");
    expect(spareLevel(0, null)).toBe("urgent");
  });
});

describe("a society's swap report", () => {
  it("cannot exceed the working spares on record", () => {
    expect(refuseSwapReport({ count: 25, working: 25 })).toBeNull();
    expect(refuseSwapReport({ count: 26, working: 25 })).toMatch(/25 working spares/);
    expect(refuseSwapReport({ count: 0, working: 25 })).toMatch(/1 or more/);
    expect(refuseSwapReport({ count: 1, working: 0 })).toMatch(/no working spares/);
  });
});

describe("gate pass numbers", () => {
  it("run per financial year, April to March in IST", () => {
    expect(financialYear(new Date("2026-12-08T10:00:00Z"))).toBe("2026-27");
    expect(financialYear(new Date("2027-03-31T19:00:00Z"))).toBe("2027-28"); // 1 April in IST
    expect(financialYear(new Date("2026-03-31T10:00:00Z"))).toBe("2025-26");
    expect(gatePassNumber("2026-27", 42)).toBe("GP/2026-27/0042");
    expect(gatePassNumber("2026-27", 42).length).toBeLessThanOrEqual(16);
    expect(nextGatePassSeq("2026-27", ["GP/2026-27/0041", "GP/2025-26/0090", "GP/2026-27/0003"])).toBe(42);
    expect(nextGatePassSeq("2027-28", ["GP/2026-27/0041"])).toBe(1);
  });
});

describe("closing an exchange visit", () => {
  const base = { given: 25, collected: 25, shortReason: "", shortNote: "", faultyBefore: 25, signedCopy: true };

  it("a full swap needs only the signed copy", () => {
    expect(refuseVisit(base)).toBeNull();
    expect(refuseVisit({ ...base, signedCopy: false })).toMatch(/signed gate pass/);
    expect(visitEvents(base)).toEqual({ visit: { workingDelta: 25, faultyDelta: -25 }, writeOff: null, faultyAfter: 0 });
  });

  it("a shortfall needs a reason; a write-off clears it, 'still at society' keeps it", () => {
    const short = { ...base, collected: 23 };
    expect(refuseVisit(short)).toMatch(/2 fewer faulty lights/);
    expect(refuseVisit({ ...short, shortReason: "lost" })).toMatch(/note/);
    expect(refuseVisit({ ...short, shortReason: "lost", shortNote: "Not found in the store room" })).toBeNull();
    expect(visitEvents({ ...short, shortReason: "lost", shortNote: "x" })).toEqual({
      visit: { workingDelta: 25, faultyDelta: -23 },
      writeOff: { workingDelta: 0, faultyDelta: -2 },
      faultyAfter: 0,
    });
    expect(refuseVisit({ ...short, shortReason: "still_at_society" })).toBeNull();
    expect(visitEvents({ ...short, shortReason: "still_at_society" }).faultyAfter).toBe(2);
  });

  it("cannot collect more faulty lights than are on record", () => {
    expect(refuseVisit({ ...base, collected: 26 })).toMatch(/Only 25 faulty lights/);
  });

  it("refuses a visit where nothing changed hands", () => {
    expect(refuseVisit({ ...base, given: 0, collected: 0, faultyBefore: 0 })).toMatch(/cancel/);
  });
});

describe("corrections and the opening balance", () => {
  it("a correction needs a change and a reason", () => {
    const r = { working: 25, faulty: 25 };
    expect(refuseCorrection({ ...r, newWorking: 25, newFaulty: 25, reason: "x" })).toMatch(/already on record/);
    expect(refuseCorrection({ ...r, newWorking: 24, newFaulty: 25, reason: " " })).toMatch(/why/);
    expect(refuseCorrection({ ...r, newWorking: -1, newFaulty: 25, reason: "x" })).toMatch(/0 or more/);
    expect(refuseCorrection({ ...r, newWorking: 24, newFaulty: 26, reason: "Counted at the visit" })).toBeNull();
  });

  it("the opening balance is set once", () => {
    expect(refuseOpening({ count: 50, hasEvents: false })).toBeNull();
    expect(refuseOpening({ count: 50, hasEvents: true })).toMatch(/correct the count/);
  });
});


describe("spareFlags", () => {
  it("flags an agreed figure that looks like the light count (ATS One Hamlet)", () => {
    const f = spareFlags({ agreed: 1200, working: 50, hasEvents: true, installedLights: 1250 });
    expect(f.map((x) => x.kind)).toEqual(["agreed_like_light_count"]);
  });
  it("flags more working than agreed (Arihant Arden)", () => {
    expect(spareFlags({ agreed: 10, working: 11, hasEvents: true, installedLights: 750 }).map((x) => x.kind)).toEqual(["over_agreed"]);
  });
  it("leaves an ordinary society alone", () => {
    expect(spareFlags({ agreed: 50, working: 50, hasEvents: true, installedLights: 2000 })).toEqual([]);
    expect(spareFlags({ agreed: 20, working: 0, hasEvents: false, installedLights: 0 })).toEqual([]);
  });
});
