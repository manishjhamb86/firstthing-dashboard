import { describe, expect, it } from "vitest";
import { duesState, lateFrom, type DuesInvoice, type DuesSettings } from "@/lib/dues";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const settings: DuesSettings = { monthsBeforeHold: 3, daysToTerminate: 30, startsOn: d("2026-01-01") };
const none = { holdSince: null, terminateOn: null };
const bill = (id: string, due: string, amount: number, paid = 0, extra: Partial<DuesInvoice> = {}): DuesInvoice => ({
  id,
  number: id,
  amount,
  outstanding: amount - paid,
  dueDate: d(due),
  releasedAt: d("2026-01-01"),
  lateFeePct: 2,
  lateFeeAfterMonths: 1,
  lateFeeSetAt: d("2026-01-01"),
  ...extra,
});

describe("a bill falling late", () => {
  it("is late the day after its due date, or after a late release", () => {
    expect(lateFrom({ dueDate: d("2026-02-10"), releasedAt: d("2026-02-01") })).toEqual(d("2026-02-11"));
    expect(lateFrom({ dueDate: d("2026-02-10"), releasedAt: d("2026-02-20") })).toEqual(d("2026-02-21"));
  });
  it("on the due date itself it is still due, with the late fee it would bring", () => {
    const s = duesState([bill("jan", "2026-02-10", 10000)], [], settings, none, d("2026-02-10"));
    expect(s.phase).toBe("due");
    expect(s.nextDue).toMatchObject({ amount: 10000, lateFeeIfMissed: 200, holdIfMissed: false });
    expect(s.newCharges).toEqual([]);
  });
  it("the day after, it charges one late fee on what is past due", () => {
    const s = duesState([bill("jan", "2026-02-10", 10000)], [], settings, none, d("2026-02-11"));
    expect(s.phase).toBe("overdue");
    expect(s.daysLate).toBe(1);
    expect(s.newCharges).toEqual([{ triggerInvoiceId: "jan", ratePct: 2, basisAmount: 10000, amount: 200, dueDate: d("2026-02-10") }]);
    expect(s.unbilledLateFees).toBe(200);
  });
});

describe("the second late month", () => {
  it("charges again on the whole pending amount, the billed late fee included", () => {
    // Feb's invoice carries Jan's ₹200 late fee, so it is ₹10,200.
    const s = duesState(
      [bill("jan", "2026-02-10", 10000), bill("feb", "2026-03-10", 10200)],
      [{ id: "c1", triggerInvoiceId: "jan", amount: 200, dueDate: d("2026-02-10"), billed: true, voided: false }],
      settings,
      none,
      d("2026-03-11"),
    );
    expect(s.newCharges).toEqual([{ triggerInvoiceId: "feb", ratePct: 2, basisAmount: 20200, amount: 404, dueDate: d("2026-03-10") }]);
    expect(s.consecutiveUnpaid).toBe(2);
  });
  it("starts late fees only after the contract's number of late months", () => {
    const after2 = { lateFeeAfterMonths: 2 };
    const one = duesState([bill("jan", "2026-02-10", 10000, 0, after2)], [], settings, none, d("2026-02-11"));
    expect(one.newCharges).toEqual([]);
    const two = duesState([bill("jan", "2026-02-10", 10000, 0, after2), bill("feb", "2026-03-10", 10000, 0, after2)], [], settings, none, d("2026-03-11"));
    expect(two.newCharges.map((c) => c.triggerInvoiceId)).toEqual(["feb"]);
  });
  it("charges nothing on a contract with no rate", () => {
    const s = duesState([bill("jan", "2026-02-10", 10000, 0, { lateFeePct: null, lateFeeSetAt: null })], [], settings, none, d("2026-03-01"));
    expect(s.newCharges).toEqual([]);
    expect(s.phase).toBe("overdue");
  });
  it("never charges for a bill that fell due before the rate was recorded", () => {
    const s = duesState([bill("jan", "2026-02-10", 10000, 0, { lateFeeSetAt: d("2026-02-15") })], [], settings, none, d("2026-03-01"));
    expect(s.newCharges).toEqual([]);
  });
  it("a paid bill breaks the run", () => {
    const s = duesState([bill("jan", "2026-02-10", 10000, 10000), bill("feb", "2026-03-10", 10000)], [], settings, none, d("2026-03-11"));
    expect(s.consecutiveUnpaid).toBe(1);
  });
});

describe("the hold", () => {
  const three = [bill("jan", "2026-02-10", 10000), bill("feb", "2026-03-10", 10000), bill("mar", "2026-04-10", 10000)];
  it("warns before the third due date that missing it means a hold", () => {
    const s = duesState(three, [], settings, none, d("2026-04-05"));
    expect(s.nextDue?.holdIfMissed).toBe(true);
    expect(s.hold).toBeNull();
  });
  it("holds when three bills in a row are unpaid past due, with a termination date 30 days on", () => {
    const s = duesState(three, [], settings, none, d("2026-04-11"));
    expect(s.hold).toEqual({ set: d("2026-04-11"), terminateOn: d("2026-05-11") });
    expect(s.phase).toBe("on_hold");
  });
  it("follows the configured months and days", () => {
    const s = duesState(three.slice(0, 2), [], { ...settings, monthsBeforeHold: 2, daysToTerminate: 15 }, none, d("2026-03-11"));
    expect(s.hold).toEqual({ set: d("2026-03-11"), terminateOn: d("2026-03-26") });
  });
  it("reads as termination due once the date passes unpaid", () => {
    const s = duesState(three, [], settings, { holdSince: d("2026-04-11"), terminateOn: d("2026-05-11") }, d("2026-05-11"));
    expect(s.phase).toBe("termination_due");
    expect(s.hold).toBeNull();
  });
  it("lifts once everything past due is paid", () => {
    const paid = three.map((b) => ({ ...b, outstanding: 0 }));
    const s = duesState(paid, [], settings, { holdSince: d("2026-04-11"), terminateOn: d("2026-05-11") }, d("2026-04-20"));
    expect(s.hold).toBe("release");
    expect(s.phase).toBe("clear");
  });
  it("counts only bills falling due from the rules' start", () => {
    const s = duesState(three, [], { ...settings, startsOn: d("2026-03-01") }, none, d("2026-04-11"));
    expect(s.consecutiveUnpaid).toBe(2);
    expect(s.hold).toBeNull();
  });
});

import { classifyLine, isLateFeeLine } from "@/lib/invoice-intake";

describe("a late fee on an invoice", () => {
  it("is recognised whatever it is called, and never read as a savings fee", () => {
    for (const d of ["Late fee for Jan-2026", "Late payment charges", "Penalty on delayed payment", "Interest on delayed payment"]) {
      expect(isLateFeeLine(d)).toBe(true);
      expect(classifyLine({ hsn: "998719", description: d, qty: 1 })).toBe("other");
    }
    expect(isLateFeeLine("Energy Efficiency services for March-2026")).toBe(false);
  });
});
