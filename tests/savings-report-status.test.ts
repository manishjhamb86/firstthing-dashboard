import { describe, expect, it } from "vitest";
import { monthsEnding, needsAttention, reportStatus, worstStatus } from "@/lib/savings-report-status";

describe("reportStatus", () => {
  it("a month with no counted day has no readings", () => {
    expect(reportStatus({ countedDays: 0, versions: [] })).toEqual({ status: "no_readings", liveVersion: null });
  });
  it("counted days and nothing published is not published yet", () => {
    expect(reportStatus({ countedDays: 12, versions: [] }).status).toBe("draft");
  });
  it("the newest version still live is the one shown", () => {
    expect(reportStatus({ countedDays: 30, versions: [{ version: 1, voided: false }, { version: 3, voided: true }, { version: 2, voided: false }] })).toEqual({
      status: "published",
      liveVersion: 2,
    });
  });
  it("every version withdrawn is withdrawn, not a draft", () => {
    expect(reportStatus({ countedDays: 30, versions: [{ version: 1, voided: true }] }).status).toBe("withdrawn");
  });
});

describe("needsAttention", () => {
  it("names what is owed", () => {
    expect(needsAttention("draft", false)).toMatch(/Not published/);
    expect(needsAttention("published", true)).toMatch(/changed/);
    expect(needsAttention("published", false)).toBeNull();
    expect(needsAttention("no_readings", false)).toBeNull();
  });
});

describe("worstStatus", () => {
  it("a society-month reads as its worst circuit", () => {
    expect(worstStatus(["published", "draft", "no_readings"])).toBe("draft");
    expect(worstStatus(["published", "withdrawn"])).toBe("withdrawn");
    expect(worstStatus([])).toBeNull();
  });
});

describe("monthsEnding", () => {
  it("counts back across a year end, oldest first", () => {
    expect(monthsEnding("2026-02", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
});
