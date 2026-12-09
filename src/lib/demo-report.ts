import { savingsFromPrinted } from "@/lib/circuit-load";
import { excludedKwhAt, hasExclusion, replacedLightCount, type Exclusion } from "@/lib/circuit-load";
// FEAT-020 — the demo savings report's arithmetic and its refusal rules,
// as a pure module. Same convention as portal-authority.ts and
// benchmark-rescale.ts: the real decision is unit-testable without a live
// request context, and the Server Action is a thin shell around it.

export type DemoReportReading = {
  date: string; // YYYY-MM-DD
  consumptionKwh: number;
};

export type DemoReportCircuitInput = {
  id: string;
  lightType: string;
  location: string | null;
  /** The name every screen shows (2026-11-23). */
  name?: string;
  meteredLightCount: number;
  representedLightCount: number;
  wattage: number;
  preInstallBaseline: number | null;
  benchmarkSavingsPct: number | null;
  state: string;
  preInstallReadings: DemoReportReading[];
  postInstallReadings: DemoReportReading[];
  /**
   * The circuit's post-install figure when its days cannot produce it.
   *
   * A circuit demonstrated in batches has no day on which the whole of it was
   * measured, so the figure is each demo's own recorded average added
   * together. Mirrors preInstallBaseline, which has always come from the
   * circuit's record rather than from re-averaging days.
   */
  postInstallAverage?: number | null;
  /**
   * Fixtures on the circuit that were NOT replaced and are excluded from the
   * benchmark (2026-09-26). Their daily draw comes off both the before and
   * after averages, and their lights do not count toward the population a
   * saving is extrapolated from.
   */
  excludedDevices?: DemoReportExcludedDevice[];
  /** What stayed on the circuit unreplaced (exclusionOf) — supersedes excludedDevices. */
  exclusion?: Exclusion;
};

export type DemoReportExcludedDevice = { name: string; count: number; wattage: number; kWhPerDay: number };

export type DemoReportCircuit = {
  circuitId: string;
  lightType: string;
  location: string | null;
  meteredLightCount: number;
  representedLightCount: number;
  // CON-11: the metered circuit stands in for every light of its type, so
  // its measured saving is scaled by this factor and never by a
  // society-wide average.
  extrapolationFactor: number;
  preInstallBaseline: number;
  postInstallAverage: number;
  /** What the days measured: baseline minus the post-install average. */
  savedKwhPerDay: number;
  /**
   * What the benchmark on record says this circuit saves.
   *
   * The two differ, and where they do the agreed figure is the one that
   * governs: Aditya Mega City's raw readings ratio to 58.48% while its
   * agreement carries 64%, because the street lights sharing the circuit
   * come off both sides of the calculation; Aditya Urban Casa's basement was
   * demonstrated twice and its benchmark is the mean of the two
   * percentages, not the ratio of the summed totals. A report that showed
   * its own recomputed number would disagree with the contract and the bill.
   */
  agreedSavedKwhPerDay: number;
  /** Unreplaced fixtures excluded from the benchmark, and their daily draw. */
  excludedDevices?: DemoReportExcludedDevice[];
  excludedKwhPerDay?: number;
  /** Kept like-lights by measured share, other items by rated draw (2026-09-26). */
  exclusion?: Exclusion;
  benchmarkSavingsPct: number;
  projectedSavedKwhPerDay: number;
  // INV-02 — the days behind both figures travel with the report, so a
  // society disputing the number can be shown what produced it.
  preInstallReadings: DemoReportReading[];
  postInstallReadings: DemoReportReading[];
};

export type DemoReportFigures = {
  preInstallBaselineTotal: number;
  postInstallAverageTotal: number;
  /** The ratio the stored days give. Kept because it is what was measured. */
  measuredSavingsPct: number;
  /** The benchmarks on record, weighted by each circuit's baseline. */
  agreedSavingsPct: number;
  societyLightCount: number;
  meteredLightCount: number;
  extrapolationFactor: number;
  projectedSavingsKwhPerDay: number;
  circuits: DemoReportCircuit[];
};

// FEAT-020-AC-3 — a generation failure names the specific missing input.
// "Report could not be generated" with no cause is exactly the silent
// absence the AC exists to prevent.
export type DemoReportBlocker =
  | "no-circuits"
  | "no-benchmarked-circuits"
  | "circuits-still-commissioning"
  | "no-lighting-inventory"
  | "no-post-install-readings";

export const BLOCKER_MESSAGE: Record<DemoReportBlocker, string> = {
  "no-circuits": "This deal has no demo circuits yet — select and commission at least one first.",
  "no-benchmarked-circuits":
    "No circuit has a confirmed benchmark yet. A report is never generated from an out-of-range result.",
  "circuits-still-commissioning":
    "Some circuits are still mid-commissioning. The report covers the whole demo, so it waits for every circuit to reach a confirmed benchmark.",
  "no-lighting-inventory":
    "The whole-society light count is missing (the lighting inventory) — the extrapolation can't be computed without it.",
  "no-post-install-readings": "A benchmarked circuit has no post-install readings to average.",
};

/**
 * The society-wide light count CON-11's extrapolation scales by, and where
 * it came from.
 *
 * FEAT-006's walked inventory is the normal source. A society commissioned
 * before this system existed never had one walked — its circuits were built
 * from a demo report — so the figure comes instead from what each circuit
 * already records as the population it represents, which is the same
 * quantity read off the first invoice rather than off a clipboard.
 *
 * Falling back rather than blocking matters because the alternative is a
 * report that can never generate: there is no site visit left to make, and
 * asking for one is the dead end this screen has hit before. The source is
 * returned so the report can say which figure it used instead of presenting
 * two different provenances as one number.
 */
export function resolveSocietyLightCount(input: {
  inventoryTotal: number;
  circuits: { representedLightCount: number }[];
}): { count: number; source: "inventory" | "represented" } {
  if (input.inventoryTotal > 0) return { count: input.inventoryTotal, source: "inventory" };
  return {
    count: input.circuits.reduce((s, c) => s + c.representedLightCount, 0),
    source: "represented",
  };
}

export function averageOf(readings: DemoReportReading[]): number {
  if (readings.length === 0) return 0;
  return readings.reduce((sum, r) => sum + r.consumptionKwh, 0) / readings.length;
}

/**
 * Builds the report figures, or names why it can't.
 *
 * Deliberately does no rounding anywhere: these figures feed the offer's
 * projected fee and eventually a rupee amount a society is billed on
 * (INV-02), and rounding at the report stage pushes error downstream where
 * nobody can see where it came from.
 */
export function buildDemoReport(input: {
  circuits: DemoReportCircuitInput[];
  societyLightCount: number;
}): { ok: true; figures: DemoReportFigures } | { ok: false; blocker: DemoReportBlocker } {
  const { circuits, societyLightCount } = input;

  if (circuits.length === 0) return { ok: false, blocker: "no-circuits" };

  const benchmarked = circuits.filter(
    (c) => c.state === "benchmark_confirmed" && c.preInstallBaseline != null && c.benchmarkSavingsPct != null,
  );
  if (benchmarked.length === 0) return { ok: false, blocker: "no-benchmarked-circuits" };

  // A report covering only some of the demo's circuits would understate the
  // result and read as authoritative anyway — so it waits for all of them.
  const stillGoing = circuits.filter(
    (c) => c.state !== "benchmark_confirmed" && c.state !== "ineligible" && c.state !== "retired",
  );
  if (stillGoing.length > 0) return { ok: false, blocker: "circuits-still-commissioning" };

  if (societyLightCount <= 0) return { ok: false, blocker: "no-lighting-inventory" };

  const built: DemoReportCircuit[] = [];
  for (const c of benchmarked) {
    if (c.postInstallReadings.length === 0 && c.postInstallAverage == null) {
      return { ok: false, blocker: "no-post-install-readings" };
    }

    const preInstallBaseline = c.preInstallBaseline!;
    const postInstallAverage = c.postInstallAverage ?? averageOf(c.postInstallReadings);
    const savedKwhPerDay = preInstallBaseline - postInstallAverage;
    // Kept like-lights come off as their share of the measured before figure,
    // anything different at its rated draw (2026-09-26, the user's rules).
    const exclusion = c.exclusion && hasExclusion(c.exclusion) ? c.exclusion : undefined;
    const excludedDevices = exclusion ? [] : (c.excludedDevices ?? []);
    const excludedKwhPerDay = exclusion
      ? excludedKwhAt(preInstallBaseline, exclusion)
      : excludedDevices.reduce((n, d) => n + d.kWhPerDay, 0);
    // The saving belongs to the lights that were replaced, so it is scaled
    // by them — a kept tube or an unreplaced street light is not one of the
    // population the replaced lights stand in for.
    const legacyKept = excludedDevices.reduce((n, d) => n + d.count, 0);
    const replacedLights = exclusion
      ? replacedLightCount(c.meteredLightCount, exclusion)
      : c.meteredLightCount - legacyKept > 0
        ? c.meteredLightCount - legacyKept
        : c.meteredLightCount;
    const extrapolationFactor = c.representedLightCount / replacedLights;
    // CON-11's extrapolation scales the AGREED saving, so the projected
    // figure — which feeds the offer's fee and from there a rupee amount a
    // society is billed on — can never disagree with what was signed. The
    // benchmark is a share of what the REPLACED lights drew: the excluded
    // fixtures' draw comes off the baseline first.
    const agreedSavedKwhPerDay = (preInstallBaseline - excludedKwhPerDay) * (c.benchmarkSavingsPct! / 100);

    built.push({
      circuitId: c.id,
      lightType: c.lightType,
      location: c.location,
      meteredLightCount: c.meteredLightCount,
      representedLightCount: c.representedLightCount,
      extrapolationFactor,
      preInstallBaseline,
      postInstallAverage,
      savedKwhPerDay,
      agreedSavedKwhPerDay,
      ...(exclusion ? { exclusion, excludedKwhPerDay } : excludedDevices.length > 0 ? { excludedDevices, excludedKwhPerDay } : {}),
      benchmarkSavingsPct: c.benchmarkSavingsPct!,
      projectedSavedKwhPerDay: agreedSavedKwhPerDay * extrapolationFactor,
      preInstallReadings: c.preInstallReadings,
      postInstallReadings: c.postInstallReadings,
    });
  }

  const preInstallBaselineTotal = built.reduce((s, c) => s + c.preInstallBaseline, 0);
  const postInstallAverageTotal = built.reduce((s, c) => s + c.postInstallAverage, 0);
  const meteredLightCount = built.reduce((s, c) => s + c.meteredLightCount, 0);
  const excludedTotal = built.reduce((s, c) => s + (c.excludedKwhPerDay ?? 0), 0);
  const replacedBaselineTotal = preInstallBaselineTotal - excludedTotal;

  return {
    ok: true,
    figures: {
      preInstallBaselineTotal,
      postInstallAverageTotal,
      // One circuit: the printed-figure sum its report shows (2026-12-09).
      measuredSavingsPct:
        built.length === 1
          ? savingsFromPrinted(built[0].preInstallBaseline, built[0].postInstallAverage, built[0].exclusion) ??
            ((preInstallBaselineTotal - postInstallAverageTotal) / replacedBaselineTotal) * 100
          : ((preInstallBaselineTotal - postInstallAverageTotal) / replacedBaselineTotal) * 100,
      agreedSavingsPct:
        (built.reduce((s, c) => s + c.agreedSavedKwhPerDay, 0) / replacedBaselineTotal) * 100,
      societyLightCount,
      meteredLightCount,
      extrapolationFactor: societyLightCount / meteredLightCount,
      projectedSavingsKwhPerDay: built.reduce((s, c) => s + c.projectedSavedKwhPerDay, 0),
      circuits: built,
    },
  };
}
