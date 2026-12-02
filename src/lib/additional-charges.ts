/**
 * Additional charges on an agreement (2026-12-02, user-asked from Arihant
 * Ambar's bill). Worked out AFTER the main split, never inside it, so the
 * society's share of the energy saving stays exactly what the agreement says:
 *
 * - `shared` — an extra monthly amount split at the agreement's share. DG
 *   charges are this: DG power costs more than grid power, so the saving
 *   during DG hours is worth more; ₹1,120 extra a month at 50/50 is ₹560 to
 *   FirsThing and ₹560 saved by the society.
 * - `fixed` — a fixed amount a month added to FirsThing's side only.
 * - `percent_of_fee` — a percentage of FirsThing's calculated fee, its side only.
 *
 * None on record → nothing is shown anywhere.
 */
export type AdditionalCharge = { label: string; kind: "shared" | "fixed" | "percent_of_fee"; value: number };

export const CHARGE_KINDS: AdditionalCharge["kind"][] = ["shared", "fixed", "percent_of_fee"];

/** Read the stored JSON, keeping only well-formed entries. */
export function parseAdditionalCharges(raw: unknown): AdditionalCharge[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c) => {
    if (!c || typeof c !== "object") return [];
    const { label, kind, value } = c as Record<string, unknown>;
    if (typeof label !== "string" || !label.trim()) return [];
    if (!CHARGE_KINDS.includes(kind as AdditionalCharge["kind"])) return [];
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return [];
    return [{ label: label.trim(), kind: kind as AdditionalCharge["kind"], value }];
  });
}

/** Refuse a list in words, or null when it is fine. */
export function refuseAdditionalCharges(charges: AdditionalCharge[], opts: { hasShare: boolean } = { hasShare: true }): string | null {
  const seen = new Set<string>();
  for (const c of charges) {
    const name = c.label.trim();
    if (!name) return "Give each charge a name.";
    if (seen.has(name.toLowerCase())) return `"${name}" is listed twice.`;
    seen.add(name.toLowerCase());
    if (!Number.isFinite(c.value) || c.value <= 0) return `Give "${name}" an amount above zero.`;
    if (c.kind === "percent_of_fee" && c.value > 100) return `"${name}" is a percentage of FirsThing's fee — it cannot be above 100%.`;
    if (c.kind !== "percent_of_fee" && c.value > 10_000_000) return `"${name}" looks too large.`;
    if (c.kind === "shared" && !opts.hasShare) return `"${name}" is split at the agreement's share, but this agreement is a fixed monthly fee with no share — enter it as a fixed amount instead.`;
  }
  return null;
}

const paise = (n: number) => Math.round(n * 100) / 100;

export type ChargeLine = AdditionalCharge & { amount: number; firsthing: number; society: number };

/**
 * Each charge's split for a month, given FirsThing's calculated fee and its
 * share of the saving (null on a fixed-fee agreement), plus the totals each
 * side ends with on top of the main split.
 */
export function applyAdditionalCharges(fee: number, charges: readonly AdditionalCharge[], firsthingSharePct: number | null = null) {
  const lines: ChargeLine[] = charges.map((c) => {
    if (c.kind === "shared") {
      const firsthing = paise((c.value * (firsthingSharePct ?? 0)) / 100);
      return { ...c, amount: paise(c.value), firsthing, society: paise(c.value - firsthing) };
    }
    const amount = paise(c.kind === "fixed" ? c.value : (fee * c.value) / 100);
    return { ...c, amount, firsthing: amount, society: 0 };
  });
  const toFirsthing = paise(lines.reduce((s, l) => s + l.firsthing, 0));
  const toSociety = paise(lines.reduce((s, l) => s + l.society, 0));
  return { lines, toFirsthing, toSociety, total: paise(fee + toFirsthing) };
}

/**
 * Split a billed amount back into FirsThing's share of the energy saving and
 * the additional charges on top of it — the report reads the bill's real
 * amount, so this works backwards from it.
 */
export function splitBilledAmount(amount: number, charges: readonly AdditionalCharge[], firsthingSharePct: number | null) {
  const flat = charges.reduce((s, c) => (c.kind === "fixed" ? s + c.value : c.kind === "shared" ? s + (c.value * (firsthingSharePct ?? 0)) / 100 : s), 0);
  const pct = charges.reduce((s, c) => (c.kind === "percent_of_fee" ? s + c.value : s), 0);
  const baseFee = paise((amount - flat) / (1 + pct / 100));
  return { baseFee, ...applyAdditionalCharges(baseFee, charges, firsthingSharePct) };
}

/** Every month is billed as 30 days (2026-12-02, the user's rule). */
export const STANDARD_BILLING_DAYS = 30;

/**
 * The saving over a standard 30-day month, from the saving over the month's
 * actual days. FirsThing's share is always taken of this; the society keeps
 * the rest of the actual month's saving — more in a 31-day month, less in a
 * 28- or 29-day one.
 */
export function standardMonth(savedValue: number, daysInMonth: number, firsthingSharePct: number) {
  const saved30 = daysInMonth > 0 ? (savedValue / daysInMonth) * STANDARD_BILLING_DAYS : savedValue;
  const fee = Math.round(saved30 * firsthingSharePct) / 100;
  // How FirsThing's 30-day fee differs from its share of the actual days.
  const feeDiff = Math.round((saved30 - savedValue) * firsthingSharePct) / 100;
  return { saved30, fee, feeDiff, days: daysInMonth };
}

/** One sentence on the 30-day rule for a month that isn't 30 days, else null. */
export function standardMonthNote(monthName: string, daysInMonth: number, feeDiff: number, inr: (n: number) => string): string | null {
  if (daysInMonth === STANDARD_BILLING_DAYS) return null;
  const d = inr(Math.abs(feeDiff));
  return daysInMonth > STANDARD_BILLING_DAYS
    ? `${monthName} has ${daysInMonth} days. FirsThing's fee is for a standard 30-day month, so the society keeps the extra day's saving in full — FirsThing's fee is ${d} less than its share of all ${daysInMonth} days.`
    : `${monthName} has ${daysInMonth} days. FirsThing's fee is still for a standard 30-day month — ${d} more than its share of the ${daysInMonth} days.`;
}
