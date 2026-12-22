// Spare lights kept at societies (2026-12-08, user-specified). Pure rules; the
// loader and the actions are thin shells around them.
//
// The model is consignment stock (docs/research/reports/Spare light stock at
// societies.md): FirsThing's working spares sit at the society, the society
// swaps them for faulty fittings and says how many, and an exchange visit
// brings fresh ones and takes the faulty ones back. Every change is a ledger
// row; the two balances are sums, never typed totals.

export type SpareDelta = { workingDelta: number; faultyDelta: number };
export type SpareBalance = { working: number; faulty: number };

export function spareBalance(events: SpareDelta[]): SpareBalance {
  let working = 0;
  let faulty = 0;
  for (const e of events) {
    working += e.workingDelta;
    faulty += e.faultyDelta;
  }
  return { working, faulty };
}

export type SpareLevel = "routine" | "soon" | "urgent";

/**
 * How urgent the next visit is. A fifth or fewer of the agreed spares still
 * working is urgent, half or fewer is soon. With no agreed figure on record
 * the only signal is none left.
 */
export function spareLevel(working: number, agreed: number | null): SpareLevel {
  if (agreed == null || agreed <= 0) return working <= 0 ? "urgent" : "routine";
  if (working <= agreed * 0.2) return "urgent";
  if (working <= agreed * 0.5) return "soon";
  return "routine";
}

export const SPARE_LEVEL_META: Record<SpareLevel, { label: string; tone: "info" | "warn" | "bad" }> = {
  routine: { label: "Routine", tone: "info" },
  soon: { label: "Soon", tone: "warn" },
  urgent: { label: "Urgent", tone: "bad" },
};

/** The task priority an exchange carries, from the level. */
export function priorityForLevel(level: SpareLevel): "low" | "normal" | "high" {
  return level === "urgent" ? "high" : level === "soon" ? "normal" : "low";
}

/** Why a society's report of lights it swapped cannot be recorded, or null. */
export function refuseSwapReport(input: { count: number; working: number }): string | null {
  if (!Number.isInteger(input.count) || input.count < 1) return "Enter how many lights you replaced — 1 or more.";
  if (input.working <= 0) return "There are no working spares on record to replace from. Contact FirsThing.";
  if (input.count > input.working) {
    return `You have ${input.working} working spare${input.working === 1 ? "" : "s"} on record, so you can't have replaced ${input.count}. Enter ${input.working} or fewer, or contact FirsThing if the count is wrong.`;
  }
  return null;
}

/** Indian financial year of a date, "2026-27" (April to March, read in IST). */
export function financialYear(at: Date): string {
  const ist = new Date(at.getTime() + 5.5 * 3_600_000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** The gate pass number: GP/2026-27/0042. At most 16 characters, as a challan's serial must be. */
export function gatePassNumber(fy: string, seq: number): string {
  return `GP/${fy}/${String(seq).padStart(4, "0")}`;
}

/** The next sequence number in a financial year, from the numbers already used. */
export function nextGatePassSeq(fy: string, used: string[]): number {
  const prefix = `GP/${fy}/`;
  let max = 0;
  for (const n of used) {
    if (!n.startsWith(prefix)) continue;
    const v = Number(n.slice(prefix.length));
    if (Number.isInteger(v) && v > max) max = v;
  }
  return max + 1;
}

export const SHORT_REASONS = {
  still_at_society: { label: "Society still has them — collect next visit", writeOff: false },
  broken_in_handling: { label: "Broken in handling — write off", writeOff: true },
  over_reported: { label: "Society reported too many", writeOff: true },
  lost: { label: "Lost / not found", writeOff: true },
} as const;
export type ShortReason = keyof typeof SHORT_REASONS;

export function isShortReason(v: string): v is ShortReason {
  return Object.prototype.hasOwnProperty.call(SHORT_REASONS, v);
}

export type VisitInput = {
  given: number;
  collected: number;
  shortReason: string;
  shortNote: string;
  /** Faulty lights on record before the visit. */
  faultyBefore: number;
  signedCopy: boolean;
};

/** Why a visit cannot be recorded and closed as entered, or null. */
export function refuseVisit(v: VisitInput): string | null {
  if (!Number.isInteger(v.given) || v.given < 0) return "Enter how many working lights were given (0 or more).";
  if (!Number.isInteger(v.collected) || v.collected < 0) return "Enter how many faulty lights were collected (0 or more).";
  if (v.given === 0 && v.collected === 0) return "Nothing changed hands — cancel the exchange instead of closing it.";
  if (v.collected > v.faultyBefore) {
    return `Only ${v.faultyBefore} faulty light${v.faultyBefore === 1 ? " is" : "s are"} on record at the society, so ${v.collected} can't have been collected. Correct the count first if the record is wrong.`;
  }
  if (v.collected < v.faultyBefore) {
    if (!isShortReason(v.shortReason)) return `${v.faultyBefore - v.collected} fewer faulty lights came back than are on record — say why.`;
    if (SHORT_REASONS[v.shortReason].writeOff && !v.shortNote.trim()) return "Add a note — a write-off needs a word on what happened.";
  }
  if (!v.signedCopy) return "Upload the signed gate pass — the visit closes with it.";
  return null;
}

/**
 * The ledger rows a closed visit writes: the visit itself, and a write-off
 * for any shortfall the reason says is gone for good. A shortfall the society
 * still holds stays on record as faulty, to be collected next time.
 */
export function visitEvents(v: VisitInput): { visit: SpareDelta; writeOff: SpareDelta | null; faultyAfter: number } {
  const visit = { workingDelta: v.given, faultyDelta: -v.collected };
  const shortBy = v.faultyBefore - v.collected;
  const writeOff = shortBy > 0 && isShortReason(v.shortReason) && SHORT_REASONS[v.shortReason].writeOff ? { workingDelta: 0, faultyDelta: -shortBy } : null;
  return { visit, writeOff, faultyAfter: v.faultyBefore - v.collected - (writeOff ? shortBy : 0) };
}

/** Why a correction cannot be recorded, or null. Working and faulty must not go below zero. */
export function refuseCorrection(input: { working: number; faulty: number; newWorking: number; newFaulty: number; reason: string }): string | null {
  if (!Number.isInteger(input.newWorking) || input.newWorking < 0) return "Working spares must be 0 or more.";
  if (!Number.isInteger(input.newFaulty) || input.newFaulty < 0) return "Faulty lights must be 0 or more.";
  if (input.newWorking === input.working && input.newFaulty === input.faulty) return "Those are the counts already on record.";
  if (!input.reason.trim()) return "Say why the count is being corrected.";
  return null;
}

export function refuseOpening(input: { count: number; hasEvents: boolean }): string | null {
  if (input.hasEvents) return "This society already has spare lights on record — correct the count instead.";
  if (!Number.isInteger(input.count) || input.count < 0) return "Enter how many working spares are at the society (0 or more).";
  return null;
}

export type SpareFlag = { kind: "agreed_like_light_count" | "over_agreed"; title: string; detail: string; action: string };

/**
 * Figures that are probably wrong (2026-12-22, user-caught on ATS One Hamlet,
 * whose 1,200 agreed spares were its light count). Spares are a small stock
 * kept for swaps, so an agreed figure at half the installed lights or more is
 * almost certainly the light count; more working spares than agreed means the
 * count or the agreed figure is wrong.
 */
export function spareFlags(input: { agreed: number | null; working: number; hasEvents: boolean; installedLights: number }): SpareFlag[] {
  const out: SpareFlag[] = [];
  const n = (x: number) => x.toLocaleString("en-IN");
  if (input.agreed != null && input.agreed > 0 && input.installedLights > 0 && input.agreed >= input.installedLights * 0.5) {
    out.push({
      kind: "agreed_like_light_count",
      title: `${n(input.agreed)} agreed spares`,
      detail: `That is ${input.agreed >= input.installedLights ? "as many as" : "more than half of"} the ${n(input.installedLights)} lights installed — probably the light count typed into the spare field. Check the signed agreement.`,
      action: "Review agreed",
    });
  } else if (input.hasEvents && input.agreed != null && input.agreed > 0 && input.working > input.agreed) {
    out.push({
      kind: "over_agreed",
      title: `${n(input.working)} working, ${n(input.agreed)} agreed`,
      detail: "More spares on record than the contract gives. Either the count or the agreed figure is wrong.",
      action: "Check count",
    });
  }
  return out;
}
