/**
 * Additional charges on an agreement (2026-12-02, user-asked: Arihant Ambar's
 * bill carries DG charges on top of FirsThing's share). Each is a fixed amount
 * a month, or a percentage of FirsThing's calculated fee, and is added to that
 * fee wherever it is calculated. None on record → nothing is shown anywhere.
 */
export type AdditionalCharge = { label: string; kind: "fixed" | "percent_of_fee"; value: number };

/** Read the stored JSON, keeping only well-formed entries. */
export function parseAdditionalCharges(raw: unknown): AdditionalCharge[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c) => {
    if (!c || typeof c !== "object") return [];
    const { label, kind, value } = c as Record<string, unknown>;
    if (typeof label !== "string" || !label.trim()) return [];
    if (kind !== "fixed" && kind !== "percent_of_fee") return [];
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return [];
    return [{ label: label.trim(), kind, value }];
  });
}

/** Refuse a list in words, or null when it is fine. */
export function refuseAdditionalCharges(charges: AdditionalCharge[]): string | null {
  const seen = new Set<string>();
  for (const c of charges) {
    if (!c.label.trim()) return "Give each charge a name.";
    const key = c.label.trim().toLowerCase();
    if (seen.has(key)) return `"${c.label.trim()}" is listed twice.`;
    seen.add(key);
    if (!Number.isFinite(c.value) || c.value <= 0) return `Give "${c.label.trim()}" an amount above zero.`;
    if (c.kind === "percent_of_fee" && c.value > 100) return `"${c.label.trim()}" is a percentage of FirsThing's fee — it cannot be above 100%.`;
    if (c.kind === "fixed" && c.value > 10_000_000) return `"${c.label.trim()}" looks too large.`;
  }
  return null;
}

const paise = (n: number) => Math.round(n * 100) / 100;

/** Each charge's amount for a month on top of `fee`, and the total payable. */
export function applyAdditionalCharges(fee: number, charges: readonly AdditionalCharge[]) {
  const lines = charges.map((c) => ({ ...c, amount: paise(c.kind === "fixed" ? c.value : (fee * c.value) / 100) }));
  const charged = paise(lines.reduce((s, l) => s + l.amount, 0));
  return { lines, charged, total: paise(fee + charged) };
}
