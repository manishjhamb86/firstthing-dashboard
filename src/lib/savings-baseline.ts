// What a circuit's savings are measured against (2026-12-02, user-specified).
//
// Every saving the platform states — the monthly report, the portal, the live
// monitor, the bill's own fee line — is "(before − after) ÷ before". Until now
// "before" was always one thing: the pre-installation consumption the demo
// measured (the *benchmark* basis), rescaled when the light count changed.
// An agreement can instead be priced on the lights' THEORETICAL draw — rated
// watts × hours, straight off the load inventory. This module is the one place
// that decides which number is "before" for a circuit on a given day, so a
// screen cannot quietly disagree with a bill about it (INV-02).
//
// Pure and hook-free on purpose (see CLAUDE.md "Pure decision module"): the
// circuit page's switch, the billing loaders and every report read it, and
// `tests/savings-baseline.test.ts` asserts the arithmetic.

import { effectiveBaselineAt, effectiveLightCountAt, type RescaleEvent } from "./benchmark-rescale";

export type SavingsAgainst = "benchmark" | "theoretical" | "agreement";

export const SAVINGS_AGAINST_VALUES: SavingsAgainst[] = ["benchmark", "theoretical", "agreement"];

export function isSavingsAgainst(v: unknown): v is SavingsAgainst {
  return v === "benchmark" || v === "theoretical" || v === "agreement";
}

/** How each basis is named on screens and the printed report. */
export const SAVINGS_AGAINST_META: Record<
  SavingsAgainst,
  {
    /** The option, as the operator picks it. */
    label: string;
    /** The figure itself, as a heading ("Baseline in force"). */
    figureLabel: string;
    /** Mid-sentence: "…against the 35.56 kWh/day <noun>". */
    noun: string;
    /** One line saying what the figure is. */
    describe: string;
  }
> = {
  benchmark: {
    label: "Benchmark (demo consumption)",
    figureLabel: "Baseline in force",
    noun: "pre-installation baseline",
    describe: "What the demo measured the circuit drawing before the lights were replaced, rescaled for any light-count change.",
  },
  theoretical: {
    label: "Theoretical consumption",
    figureLabel: "Theoretical consumption in force",
    noun: "theoretical consumption of the lights",
    describe: "What the circuit's own lights are rated to draw: Σ count × watts × hours ÷ 1000 from its load inventory, stored beside the benchmark consumption.",
  },
  agreement: {
    label: "As per agreement",
    figureLabel: "Consumption as per agreement in force",
    noun: "consumption stated in the signed agreement",
    describe: "The signed agreement's consumption per light (its stated pre-installation consumption ÷ the lights it priced), × the lights on the circuit.",
  },
};

/**
 * Everything the resolver reads off a circuit. A `Circuit` row loaded with
 * `SAVINGS_BASELINE_SELECT` (or any `include`) satisfies this directly.
 */
export type SavingsBaselineSource = {
  /** The column that says which of the two stored figures this circuit uses. */
  savingsAgainst: SavingsAgainst;
  /** Benchmark consumption — the demo's measured baseline, kWh/day, as commissioned. Null until a demo is accepted. */
  preInstallBaseline: number | null;
  /** Theoretical consumption — the lights' rated draw, kWh/day, as commissioned. Kept beside the benchmark. */
  theoreticalBaseline: number | null;
  /** The signed agreement's consumption per light, kWh/day. Read only on the agreement basis. */
  agreementKwhPerLight: number | null;
  /** Live: follows rescale events. */
  meteredLightCount: number;
  rescaleEvents: RescaleEvent[];
};

/**
 * The columns a reader must select to hand a circuit to `savingsBaselineAt`.
 * One fragment, so adding a column here reaches every reader (the pattern
 * `EXCLUSION_DEVICE_SELECT` already set).
 */
export const SAVINGS_BASELINE_SELECT = {
  savingsAgainst: true,
  preInstallBaseline: true,
  theoreticalBaseline: true,
  agreementKwhPerLight: true,
  meteredLightCount: true,
  rescaleEvents: true,
} as const;

/**
 * The light count the circuit was commissioned at. `meteredLightCount` is
 * live (a rescale moves it), so the commissioned count is the first live
 * event's "previous" count — the same derivation rescale-actions makes.
 */
export function commissionedLightCount(currentCount: number, events: RescaleEvent[]): number {
  const live = events
    .filter((e) => !e.voidedAt)
    .sort((a, b) => a.effectiveDate.getTime() - b.effectiveDate.getTime());
  return live.length > 0 ? live[0].previousLightCount : currentCount;
}

/** The lights counted on the circuit on `at` — commissioned, then each live rescale in turn. */
export function lightCountAt(src: Pick<SavingsBaselineSource, "meteredLightCount" | "rescaleEvents">, at: Date): number {
  return effectiveLightCountAt(commissionedLightCount(src.meteredLightCount, src.rescaleEvents), src.rescaleEvents, at);
}

/**
 * The stored theoretical consumption, rescaled for the lights counted on
 * `at`. A light-count change rescales the benchmark by newCount ÷ oldCount
 * (CON-10); the theoretical is rescaled the same proportional way, so the two
 * figures move together and a rescale never favours one basis.
 */
export function theoreticalKwhAt(
  src: Pick<SavingsBaselineSource, "theoreticalBaseline" | "meteredLightCount" | "rescaleEvents">,
  at: Date,
): number | null {
  if (src.theoreticalBaseline == null || !(src.theoreticalBaseline > 0)) return null;
  const commissioned = commissionedLightCount(src.meteredLightCount, src.rescaleEvents);
  if (!(commissioned > 0)) return src.theoreticalBaseline;
  return (src.theoreticalBaseline / commissioned) * lightCountAt(src, at);
}

/**
 * The agreement's consumption for the lights counted on `at`: its per-light
 * figure × those lights. A light-count change therefore moves it by the same
 * newCount ÷ oldCount as the other two figures.
 */
export function agreementKwhAt(
  src: Pick<SavingsBaselineSource, "agreementKwhPerLight" | "meteredLightCount" | "rescaleEvents">,
  at: Date,
): number | null {
  if (src.agreementKwhPerLight == null || !(src.agreementKwhPerLight > 0)) return null;
  return src.agreementKwhPerLight * lightCountAt(src, at);
}

/**
 * THE check. The "before" figure in force on `at` for this circuit: its
 * benchmark consumption or its theoretical consumption, whichever its
 * `savingsAgainst` column names. Everything that needs the previous
 * consumption calls this and nothing else.
 *
 *  - benchmark: the commissioned baseline with every rescale applied — exactly
 *    `effectiveBaselineAt`, so a circuit left on the default sees no change.
 *  - agreement: the signed agreement's consumption per light × the lights
 *    counted on `at`.
 *  - theoretical: the stored theoretical, rescaled the same way. Only once the
 *    circuit has a commissioned baseline: before a demo is accepted there is no
 *    saving to state on either basis.
 */
export function savingsBaselineAt(src: SavingsBaselineSource, at: Date): number | null {
  if (src.savingsAgainst === "agreement") {
    if (src.preInstallBaseline == null) return null;
    return agreementKwhAt(src, at);
  }
  if (src.savingsAgainst === "theoretical") {
    if (src.preInstallBaseline == null) return null;
    return theoreticalKwhAt(src, at);
  }
  return effectiveBaselineAt(src.preInstallBaseline, src.rescaleEvents, at);
}

/**
 * Whether a switch to `next` is allowed, with the reason in words. A change
 * moves a billable figure, so it needs a reason (INV-03) and a circuit that
 * has something to compute on.
 */
export function refuseSavingsAgainstChange(input: {
  current: SavingsAgainst;
  next: unknown;
  reason: string;
  hasCommissionedBaseline: boolean;
  /** The circuit's stored theoretical consumption. */
  theoreticalBaseline: number | null;
  /** The agreement's consumption per light, from the accepted offer. */
  agreementKwhPerLight?: number | null;
}): string | null {
  if (!isSavingsAgainst(input.next)) return "Choose benchmark, theoretical consumption or as per agreement.";
  if (input.next === input.current) return "This circuit already calculates its savings against that figure.";
  if (!input.reason.trim()) {
    return "Changing what savings are measured against moves a billable figure — record why.";
  }
  if (input.next === "theoretical" && input.theoreticalBaseline === null) {
    return "This circuit has no theoretical consumption recorded — add its lights to the load inventory first.";
  }
  if (input.next === "agreement" && (input.agreementKwhPerLight == null || !(input.agreementKwhPerLight > 0))) {
    return "The accepted offer doesn't state this circuit's consumption as per the agreement — record it under the agreement's 'Correct the terms' first.";
  }
  if (input.next !== "benchmark" && !input.hasCommissionedBaseline) {
    return "This circuit has no commissioned baseline yet — finish the demo before choosing what savings are measured against.";
  }
  return null;
}
