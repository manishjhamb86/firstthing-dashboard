// A change to fittings kept on a circuit, not replaced (2026-12-09,
// user-asked: "What if those 9 surface lights change. Count and wattage any
// of it or both? ... Since the day it changes the system should use that
// updated count and wattage afterwards that date. Like in this case it
// changed from 9 12 watts to 5, 24 watts.")
//
// The change is dated and versioned: the kept line itself is never edited, so
// every day before the change keeps the draw it had. From the change date the
// kept line comes off at its new count × watts × hours (`exclusionAt` in
// circuit-load.ts). Pure, so the rules are tested without a request.

export type KeptChangeInput = {
  /** The inventory line: only a kept line of a kind that was not replaced takes a change. */
  line: { excludedFromCalculation: boolean; deviceTypeId: string };
  /** What the full installation recorded about this kept line: how many are
   *  still on the circuit unreplaced. Null when nothing is recorded yet. */
  keptAfterInstallation: number | null;
  /** What the full installation recorded, to say it in words when refusing. */
  installationRecord?: { replaced: number; removed: number; at: Date | null } | null;
  /** Device types replaced elsewhere on the circuit (the "like" lights). */
  replacedTypeIds: string[];
  lightReplacementDate: Date | null;
  effectiveDate: Date | null;
  today: Date;
  count: number;
  wattage: number;
  hoursPerDay: number;
  note: string;
  /** Live changes already on record for this line. */
  existingDates: Date[];
};

const day = (d: Date) => d.toISOString().slice(0, 10);

export function refuseKeptFittingChange(i: KeptChangeInput): string | null {
  if (!i.line.excludedFromCalculation) return "Only fittings kept on the circuit, not replaced, can be changed here.";
  if (i.replacedTypeIds.includes(i.line.deviceTypeId)) {
    return "These kept fittings are the same kind as the lights that were replaced, so their share comes from what the meter measured. Correct the count on the replacement instead.";
  }
  if (i.keptAfterInstallation === 0) {
    const r = i.installationRecord;
    const what = !r
      ? "replaced or taken off"
      : [r.replaced > 0 ? `${r.replaced} replaced by FirsThing with our own lights` : null, r.removed > 0 ? `${r.removed} taken off the circuit` : null]
          .filter(Boolean)
          .join(" and ");
    return `The installation page records these fittings as ${what}, so from the billing start none of them is treated as not ours and there is nothing to apply a change to. If FirsThing did not replace them (for example the society swapped them for its own lights), open the deal's installation page → Fixtures kept during the demo → Change what was recorded, set FirsThing-replaced to 0, save, then record this change.`;
  }
  if (!i.effectiveDate || Number.isNaN(i.effectiveDate.getTime())) return "Give the date the change happened.";
  if (day(i.effectiveDate) > day(i.today)) return "The change cannot be dated in the future.";
  if (i.lightReplacementDate && day(i.effectiveDate) <= day(i.lightReplacementDate)) {
    return "The change must be after the lights were replaced — before that the kept fittings are part of the demo's own figures.";
  }
  if (!Number.isInteger(i.count) || i.count < 0) return "The count must be a whole number, 0 or more (0 if they were all taken off).";
  if (i.count > 0 && !(i.wattage > 0 && i.wattage <= 1000)) return "Give each fitting's wattage, between 1 and 1000 W.";
  if (!(i.hoursPerDay > 0 && i.hoursPerDay <= 24)) return "Hours a day must be between 0 and 24.";
  if (!i.note.trim()) return "Say what changed and how you know — a change with no stated reason cannot be reviewed later.";
  if (i.existingDates.some((d) => day(d) === day(i.effectiveDate!))) return "A change is already recorded for that day. Void it first if it is wrong.";
  return null;
}
