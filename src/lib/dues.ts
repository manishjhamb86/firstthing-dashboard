/**
 * A society's dues: late fees, the hold and the termination date (2026-12-04,
 * the user's rules). Pure — the sweep, the portal and the back office all
 * read the same answer from it.
 *
 * - A bill is late the day after its due date (or after its release, when it
 *   was released only after its due date had passed — a society is never late
 *   for a bill it had not been shown).
 * - Each time a bill's due date passes unpaid, ONE late fee is charged: the
 *   contract's rate on everything then unpaid past due. Earlier late fees are
 *   included once they sit on an invoice, so the charge "applies again on the
 *   pending amount". A contract with no rate charges nothing, and late fees
 *   start only once `lateFeeAfterMonths` bills in a row are unpaid past due.
 * - `monthsBeforeHold` bills in a row unpaid past due put the society on hold;
 *   the portal names a termination date `daysToTerminate` days later.
 *   Paying everything past due lifts the hold. Termination is operations' act.
 * - Only bills falling due on or after the rules' start date count, and a
 *   late fee applies only to bills falling due after the contract's rate was
 *   recorded — nothing is charged or held retroactively.
 */

export const PAID_TOLERANCE = 1; // ₹ — the same rounding the payment screens allow

const DAY_MS = 86_400_000;
const dayStart = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
export const addDays = (d: Date, n: number) => new Date(dayStart(d) + n * DAY_MS);

export type DuesInvoice = {
  id: string;
  number: string;
  amount: number;
  /** Amount − payments − TDS. */
  outstanding: number;
  dueDate: Date;
  releasedAt: Date;
  /** The contract's late fee for this bill's service line; null = none. */
  lateFeePct: number | null;
  lateFeeAfterMonths: number;
  lateFeeSetAt: Date | null;
};

export type DuesCharge = { id: string; triggerInvoiceId: string; amount: number; dueDate: Date; billed: boolean; voided: boolean };

export type DuesSettings = { monthsBeforeHold: number; daysToTerminate: number; startsOn: Date };

export type NewCharge = { triggerInvoiceId: string; ratePct: number; basisAmount: number; amount: number; dueDate: Date };

export type DuesState = {
  phase: "clear" | "due" | "overdue" | "on_hold" | "termination_due";
  /** Everything unpaid on released bills. */
  totalDue: number;
  /** The part of it past its due date. */
  pastDueAmount: number;
  /** Days since the oldest unpaid bill fell due; 0 when nothing is late. */
  daysLate: number;
  oldestDueDate: Date | null;
  /** Late fees charged and not yet on an invoice — they go on the next one. */
  unbilledLateFees: number;
  /** Bills in a row unpaid past due, counting from the rules' start. */
  consecutiveUnpaid: number;
  /** The next bill not yet due, and the late fee its due date would bring. */
  nextDue: { invoiceId: string; number: string; dueDate: Date; amount: number; lateFeeIfMissed: number | null; holdIfMissed: boolean } | null;
  holdSince: Date | null;
  terminateOn: Date | null;
  /** Late fees the sweep should record now. */
  newCharges: NewCharge[];
  /** What the sweep should do with the stored hold. */
  hold: { set: Date; terminateOn: Date } | "release" | null;
};

/** The day a bill becomes late: the day after the later of its due date and its release. */
export function lateFrom(inv: Pick<DuesInvoice, "dueDate" | "releasedAt">): Date {
  const pivot = inv.dueDate.getTime() >= inv.releasedAt.getTime() ? inv.dueDate : inv.releasedAt;
  return addDays(pivot, 1);
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function duesState(
  invoices: DuesInvoice[],
  charges: DuesCharge[],
  settings: DuesSettings,
  stored: { holdSince: Date | null; terminateOn: Date | null },
  now: Date,
): DuesState {
  const sorted = [...invoices].sort((a, b) => lateFrom(a).getTime() - lateFrom(b).getTime() || a.number.localeCompare(b.number));
  const unpaid = (i: DuesInvoice) => i.outstanding > PAID_TOLERANCE;
  const isLate = (i: DuesInvoice) => unpaid(i) && now.getTime() >= lateFrom(i).getTime();
  const counts = (i: DuesInvoice) => i.dueDate.getTime() >= dayStart(settings.startsOn);

  // The run of bills unpaid past due ending at each late bill (in due order,
  // counting only bills under the rules).
  const runAt = new Map<string, number>();
  let run = 0;
  for (const i of sorted) {
    if (!counts(i)) continue;
    if (now.getTime() < lateFrom(i).getTime()) break; // not yet due — ends the history
    run = unpaid(i) ? run + 1 : 0;
    runAt.set(i.id, run);
  }
  const consecutiveUnpaid = run;

  const late = sorted.filter(isLate);
  const pastDueAmount = r2(late.reduce((n, i) => n + i.outstanding, 0));
  const totalDue = r2(sorted.filter(unpaid).reduce((n, i) => n + i.outstanding, 0));
  const oldest = late[0] ?? null;
  const daysLate = oldest ? Math.max(0, Math.floor((dayStart(now) - lateFrom(oldest).getTime()) / DAY_MS) + 1) : 0;

  const charged = new Set(charges.map((c) => c.triggerInvoiceId));
  const newCharges: NewCharge[] = [];
  for (const i of late) {
    if (charged.has(i.id) || i.lateFeePct === null || i.lateFeePct <= 0 || !counts(i)) continue;
    if (i.lateFeeSetAt && i.dueDate.getTime() < dayStart(i.lateFeeSetAt)) continue;
    if (!i.lateFeeSetAt) continue;
    if ((runAt.get(i.id) ?? 0) < Math.max(1, i.lateFeeAfterMonths)) continue;
    const from = lateFrom(i).getTime();
    const basis = r2(late.filter((x) => lateFrom(x).getTime() <= from).reduce((n, x) => n + x.outstanding, 0));
    newCharges.push({ triggerInvoiceId: i.id, ratePct: i.lateFeePct, basisAmount: basis, amount: r2((basis * i.lateFeePct) / 100), dueDate: i.dueDate });
  }
  const unbilledLateFees = r2(
    charges.filter((c) => !c.billed && !c.voided).reduce((n, c) => n + c.amount, 0) + newCharges.reduce((n, c) => n + c.amount, 0),
  );

  // The next bill not yet due, and what missing it would bring.
  const next = sorted.find((i) => unpaid(i) && now.getTime() < lateFrom(i).getTime()) ?? null;
  let nextDue: DuesState["nextDue"] = null;
  if (next) {
    const nextRun = counts(next) ? consecutiveUnpaid + 1 : 0;
    const feeApplies =
      next.lateFeePct !== null && next.lateFeePct > 0 && !!next.lateFeeSetAt && next.dueDate.getTime() >= dayStart(next.lateFeeSetAt) && counts(next) && nextRun >= Math.max(1, next.lateFeeAfterMonths);
    nextDue = {
      invoiceId: next.id,
      number: next.number,
      dueDate: next.dueDate,
      amount: r2(next.outstanding),
      lateFeeIfMissed: feeApplies ? r2(((pastDueAmount + next.outstanding) * next.lateFeePct!) / 100) : null,
      holdIfMissed: stored.holdSince === null && counts(next) && nextRun >= settings.monthsBeforeHold,
    };
  }

  // The hold.
  let hold: DuesState["hold"] = null;
  let holdSince = stored.holdSince;
  let terminateOn = stored.terminateOn;
  if (holdSince && pastDueAmount <= PAID_TOLERANCE) {
    hold = "release";
    holdSince = null;
    terminateOn = null;
  } else if (!holdSince && consecutiveUnpaid >= settings.monthsBeforeHold) {
    // It began the day the bill completing the run fell late.
    const completing = sorted.find((i) => runAt.get(i.id) === settings.monthsBeforeHold && isLate(i)) ?? late[late.length - 1];
    holdSince = lateFrom(completing);
    terminateOn = addDays(holdSince, settings.daysToTerminate);
    hold = { set: holdSince, terminateOn };
  }

  const phase: DuesState["phase"] = holdSince
    ? terminateOn && now.getTime() >= terminateOn.getTime()
      ? "termination_due"
      : "on_hold"
    : pastDueAmount > PAID_TOLERANCE
      ? "overdue"
      : totalDue > PAID_TOLERANCE
        ? "due"
        : "clear";

  return { phase, totalDue, pastDueAmount, daysLate, oldestDueDate: oldest?.dueDate ?? null, unbilledLateFees, consecutiveUnpaid, nextDue, holdSince, terminateOn, newCharges, hold };
}
