/**
 * Turns what the AI read from a signed agreement into a proposal beside the
 * terms on record (2026-12-04). Pure: the review screen shows it, a person
 * edits and confirms it, and only then is anything saved.
 */
import type { AgreementArea, ExtractedAgreement } from "@/lib/agreement-extract";

export type RecordedCircuit = { circuitId: string; label: string; lights: number; kwhPerMonth: number | null; savingsPct: number };

export type RecordedTerms = {
  circuits: RecordedCircuit[];
  pricingModel: "revenue_share" | "lump_sum";
  firsthingSharePct: number | null;
  lumpSumMonthlyFee: number | null;
  unitElectricityRate: number;
  tolerancePct: number;
  termMonths: number;
  spareStockCount: number;
  lateFeePct: number | null;
  lateFeeAfterMonths: number;
};

export type ProposedField = { recorded: number | null; read: number | null; sourceText: string; differs: boolean };

export type ProposedCircuit = {
  circuitId: string;
  label: string;
  /** The agreement's area this circuit was matched to; null = none matched, the reviewer chooses. */
  area: string | null;
  lights: ProposedField;
  kwhPerMonth: ProposedField;
  savingsPct: ProposedField;
};

export type TermsProposal = {
  circuits: ProposedCircuit[];
  /** Areas the agreement names that no circuit was matched to. */
  unmatchedAreas: string[];
  pricingModel: { recorded: "revenue_share" | "lump_sum"; read: "revenue_share" | "lump_sum" | null };
  firsthingSharePct: ProposedField;
  lumpSumMonthlyFee: ProposedField;
  unitElectricityRate: ProposedField;
  tolerancePct: ProposedField;
  termMonths: ProposedField;
  spareStockCount: ProposedField;
  lateFeePct: ProposedField;
  lateFeeAfterMonths: ProposedField;
  clarifications: ExtractedAgreement["clarifications"];
  notFound: string[];
};

const close = (a: number | null, b: number | null) => a !== null && b !== null && Math.abs(a - b) < 0.005;
const field = (recorded: number | null, read: { value: number | null; sourceText: string } | null): ProposedField => ({
  recorded,
  read: read?.value ?? null,
  sourceText: read?.sourceText ?? "",
  differs: read?.value != null && !close(recorded, read.value),
});

const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["area", "the", "and", "lights"].includes(w)));

/** The agreement area a circuit belongs to: the only one, or the one sharing most words with its label. */
export function matchArea(label: string, areas: AgreementArea[], alone: boolean): AgreementArea | null {
  if (areas.length === 0) return null;
  if (areas.length === 1 && alone) return areas[0];
  const mine = words(label);
  let best: AgreementArea | null = null;
  let bestScore = 0;
  for (const a of areas) {
    const score = [...words(a.area)].filter((w) => mine.has(w)).length;
    if (score > bestScore) {
      best = a;
      bestScore = score;
    }
  }
  return best;
}

export function proposeTerms(read: ExtractedAgreement, recorded: RecordedTerms): TermsProposal {
  const used = new Set<string>();
  const circuits = recorded.circuits.map((c) => {
    const a = matchArea(c.label, read.areas.filter((x) => !used.has(x.area)), recorded.circuits.length === 1);
    if (a) used.add(a.area);
    return {
      circuitId: c.circuitId,
      label: c.label,
      area: a?.area ?? null,
      lights: field(c.lights, a?.minimumLights ?? null),
      kwhPerMonth: field(c.kwhPerMonth, a?.preInstallKwhPerMonth ?? null),
      savingsPct: field(c.savingsPct, a?.savingsPct ?? null),
    };
  });
  // A society share stated alone still settles FirsThing's.
  const fShare =
    read.firsthingSharePct.value !== null
      ? read.firsthingSharePct
      : read.societySharePct.value !== null
        ? { value: 100 - read.societySharePct.value, sourceText: read.societySharePct.sourceText }
        : null;
  return {
    circuits,
    unmatchedAreas: read.areas.filter((a) => !used.has(a.area)).map((a) => a.area),
    pricingModel: { recorded: recorded.pricingModel, read: read.pricingModel === "share" ? "revenue_share" : read.pricingModel === "fixed" ? "lump_sum" : null },
    firsthingSharePct: field(recorded.firsthingSharePct, fShare),
    lumpSumMonthlyFee: field(recorded.lumpSumMonthlyFee, read.fixedMonthlyFeeInr),
    unitElectricityRate: field(recorded.unitElectricityRate, read.unitElectricityRateInr),
    tolerancePct: field(recorded.tolerancePct, read.tolerancePct),
    termMonths: field(recorded.termMonths, read.termMonths),
    spareStockCount: field(recorded.spareStockCount, read.spareLights),
    lateFeePct: field(recorded.lateFeePct, read.lateFeePctPerMonth),
    lateFeeAfterMonths: field(recorded.lateFeeAfterMonths, read.lateFeeAfterMonths),
    clarifications: read.clarifications,
    notFound: read.notFound,
  };
}

/** The value a review form starts with: what was read, else what is recorded. */
export const startValue = (f: ProposedField): string => {
  const v = f.read ?? f.recorded;
  return v === null ? "" : String(Math.round(v * 10000) / 10000);
};
