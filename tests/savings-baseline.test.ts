import { describe, it, expect } from "vitest";
import {
  commissionedLightCount,
  lightCountAt,
  refuseSavingsAgainstChange,
  savingsBaselineAt,
  theoreticalKwhAt,
  type SavingsBaselineSource,
} from "@/lib/savings-baseline";
import type { RescaleEvent } from "@/lib/benchmark-rescale";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
// 100 lights: the demo measured 54 kWh/day, the lights are rated for 62.4 (100 × 26 W × 24 h).
const base: SavingsBaselineSource = {
  savingsAgainst: "benchmark",
  preInstallBaseline: 54,
  theoreticalBaseline: 62.4,
  agreementKwhPerLight: 0.48,
  meteredLightCount: 100,
  rescaleEvents: [],
};
// CON-10: 100 → 150 lights on 1 Mar scales the benchmark 54 → 81.
const rescale: RescaleEvent = {
  previousLightCount: 100,
  newLightCount: 150,
  previousBaseline: 54,
  rescaledBaseline: 81,
  effectiveDate: d("2026-03-01"),
};
const rescaled: SavingsBaselineSource = { ...base, meteredLightCount: 150, rescaleEvents: [rescale] };

describe("savingsBaselineAt — the one check every reader goes through", () => {
  it("benchmark: the commissioned baseline, exactly as effectiveBaselineAt gave it", () => {
    expect(savingsBaselineAt(base, d("2026-02-01"))).toBe(54);
  });
  it("theoretical: the stored theoretical consumption, not the benchmark", () => {
    expect(savingsBaselineAt({ ...base, savingsAgainst: "theoretical" }, d("2026-02-01"))).toBe(62.4);
  });
  it("benchmark replays a rescale by date", () => {
    expect(savingsBaselineAt(rescaled, d("2026-02-28"))).toBe(54);
    expect(savingsBaselineAt(rescaled, d("2026-03-01"))).toBe(81);
  });
  it("theoretical rescales by the same light-count ratio, by date", () => {
    const t = { ...rescaled, savingsAgainst: "theoretical" as const };
    expect(savingsBaselineAt(t, d("2026-02-28"))).toBeCloseTo(62.4, 10);
    expect(savingsBaselineAt(t, d("2026-03-01"))).toBeCloseTo(93.6, 10); // 62.4 ÷ 100 × 150
  });
  it("a voided rescale is struck from both bases", () => {
    const voided = { ...rescaled, rescaleEvents: [{ ...rescale, voidedAt: d("2026-03-05") }], meteredLightCount: 100 };
    expect(savingsBaselineAt(voided, d("2026-04-01"))).toBe(54);
    expect(savingsBaselineAt({ ...voided, savingsAgainst: "theoretical" }, d("2026-04-01"))).toBeCloseTo(62.4, 10);
  });
  it("no commissioned baseline means no saving on either basis", () => {
    expect(savingsBaselineAt({ ...base, preInstallBaseline: null }, d("2026-02-01"))).toBeNull();
    expect(savingsBaselineAt({ ...base, preInstallBaseline: null, savingsAgainst: "theoretical" }, d("2026-02-01"))).toBeNull();
  });
  it("theoretical with nothing stored is null, never zero", () => {
    expect(savingsBaselineAt({ ...base, theoreticalBaseline: null, savingsAgainst: "theoretical" }, d("2026-02-01"))).toBeNull();
    expect(theoreticalKwhAt({ ...base, theoreticalBaseline: 0 }, d("2026-02-01"))).toBeNull();
  });
});

describe("the commissioned light count", () => {
  it("is the current count with no rescale, the first live event's previous count otherwise", () => {
    expect(commissionedLightCount(100, [])).toBe(100);
    expect(commissionedLightCount(150, [rescale])).toBe(100);
    expect(commissionedLightCount(150, [{ ...rescale, voidedAt: d("2026-03-02") }])).toBe(150);
  });
  it("lightCountAt follows the replay", () => {
    expect(lightCountAt(rescaled, d("2026-02-01"))).toBe(100);
    expect(lightCountAt(rescaled, d("2026-03-01"))).toBe(150);
  });
});

describe("refuseSavingsAgainstChange", () => {
  const ok = { current: "benchmark" as const, next: "theoretical", reason: "agreement prices on rated load", hasCommissionedBaseline: true, theoreticalBaseline: 62.4 };
  it("allows a reasoned switch", () => expect(refuseSavingsAgainstChange(ok)).toBeNull());
  it("refuses an unknown value, a no-op, a missing reason", () => {
    expect(refuseSavingsAgainstChange({ ...ok, next: "median" })).toMatch(/Choose/);
    expect(refuseSavingsAgainstChange({ ...ok, next: "benchmark" })).toMatch(/already/);
    expect(refuseSavingsAgainstChange({ ...ok, reason: "  " })).toMatch(/why/);
  });
  it("refuses theoretical when there is nothing to measure against", () => {
    expect(refuseSavingsAgainstChange({ ...ok, theoreticalBaseline: null })).toMatch(/theoretical consumption recorded/);
    expect(refuseSavingsAgainstChange({ ...ok, hasCommissionedBaseline: false })).toMatch(/commissioned baseline/);
  });
  it("lets a circuit return to the benchmark without needing a theoretical", () => {
    expect(refuseSavingsAgainstChange({ ...ok, current: "theoretical", next: "benchmark", theoreticalBaseline: null })).toBeNull();
  });
});

describe("savings measured as per the agreement", () => {
  it("is the agreement's consumption per light × the lights on the circuit", () => {
    expect(savingsBaselineAt({ ...base, savingsAgainst: "agreement" }, d("2026-02-01"))).toBeCloseTo(48, 9);
  });
  it("moves with a light-count change like the other two figures", () => {
    const src = { ...base, savingsAgainst: "agreement" as const, meteredLightCount: 150, rescaleEvents: [rescale] };
    expect(savingsBaselineAt(src, d("2026-02-01"))).toBeCloseTo(48, 9);
    expect(savingsBaselineAt(src, d("2026-03-15"))).toBeCloseTo(72, 9);
  });
  it("states nothing before a demo is accepted or without an agreement figure", () => {
    expect(savingsBaselineAt({ ...base, savingsAgainst: "agreement", preInstallBaseline: null }, d("2026-02-01"))).toBeNull();
    expect(savingsBaselineAt({ ...base, savingsAgainst: "agreement", agreementKwhPerLight: null }, d("2026-02-01"))).toBeNull();
  });
  it("refuses the switch when the accepted offer states no figure", () => {
    const input = { current: "theoretical" as const, next: "agreement", reason: "Priced on the agreement", hasCommissionedBaseline: true, theoreticalBaseline: 62.4 };
    expect(refuseSavingsAgainstChange({ ...input, agreementKwhPerLight: null })).toMatch(/Correct the terms/);
    expect(refuseSavingsAgainstChange({ ...input, agreementKwhPerLight: 0.48 })).toBeNull();
  });
});
