import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { eptStateFromLiquid, normaliseMac, parseEptTime } from "@/lib/ept-reading";

describe("normaliseMac", () => {
  it("accepts the label's forms and returns the bare lowercase MAC", () => {
    expect(normaliseMac("3C:8A:1F:68:62:70")).toBe("3c8a1f686270");
    expect(normaliseMac(" 3c-8a-1f-68-62-70 ")).toBe("3c8a1f686270");
    expect(normaliseMac("3c8a1f686270")).toBe("3c8a1f686270");
  });
  it("refuses anything that is not a MAC", () => {
    expect(normaliseMac("3c8a1f68627")).toBeNull();
    expect(normaliseMac("3c8a1f68627z")).toBeNull();
    expect(normaliseMac("")).toBeNull();
  });
});

describe("parseEptTime", () => {
  it("reads the vendor's timestamp as UTC", () => {
    expect(parseEptTime("2026-04-27 08:34:48")?.toISOString()).toBe("2026-04-27T08:34:48.000Z");
  });
  it("returns null for an empty or unreadable time", () => {
    expect(parseEptTime(null)).toBeNull();
    expect(parseEptTime("27/04/2026")).toBeNull();
  });
});

describe("eptStateFromLiquid", () => {
  it("maps the guide's sample reading", () => {
    const s = eptStateFromLiquid({
      online: true,
      heartbeatTime: "2026-04-27 08:34:48",
      heartbeatTimeUtc: "2026-04-27 08:34:48",
      sleep: false,
      ratio: 93.0,
      capacity: 18799.94,
      totalCapacity: 19602.43,
      pump: -1,
      volumeUnit: "l",
    });
    expect(s).toEqual({
      online: true,
      reportedAt: new Date("2026-04-27T08:34:48Z"),
      levelPercent: 93,
      volumeLitres: 18799.94,
      totalVolumeLitres: 19602.43,
      sleeping: false,
      motorOn: null,
    });
  });

  it("reads a monitor that has never reported as no level, never as empty", () => {
    const s = eptStateFromLiquid({ online: false, heartbeatTime: null, ratio: null, capacity: null, totalCapacity: null, pump: null });
    expect(s.online).toBe(false);
    expect(s.levelPercent).toBeNull();
    expect(s.volumeLitres).toBeNull();
    expect(s.reportedAt).toBeNull();
  });

  it("prefers the UTC heartbeat and clamps the level", () => {
    const s = eptStateFromLiquid({ heartbeatTime: "2026-04-27 16:34:48", heartbeatTimeUtc: "2026-04-27 08:34:48", ratio: 104.2 });
    expect(s.reportedAt?.toISOString()).toBe("2026-04-27T08:34:48.000Z");
    expect(s.levelPercent).toBe(100);
  });

  it("reads the pump socket's state without inventing one", () => {
    expect(eptStateFromLiquid({ pump: 1 }).motorOn).toBe(true);
    expect(eptStateFromLiquid({ pump: 0 }).motorOn).toBe(false);
    expect(eptStateFromLiquid({ pump: -1 }).motorOn).toBeNull();
  });

  it("drops volumes that are not in litres", () => {
    const s = eptStateFromLiquid({ capacity: 500, totalCapacity: 1000, volumeUnit: "gal" });
    expect(s.volumeLitres).toBeNull();
    expect(s.totalVolumeLitres).toBeNull();
  });
});

describe("the EPT client is read-only (INV-08)", () => {
  it("knows no register or control endpoint", () => {
    const src = readFileSync(join(__dirname, "../src/lib/ept.ts"), "utf8");
    expect(src).not.toMatch(/["'`/]\s*(liquid|flow)\/(control|register)/);
    expect(src).not.toMatch(/\/reset\b/);
  });
});
