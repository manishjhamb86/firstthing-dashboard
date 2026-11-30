// Recording an invoice payment (2026-09-25, user-asked: TDS, cheque details
// and copies, UTR). Pure rules; the action is a thin shell.

export type PaymentMethod = "bank_transfer" | "upi" | "cheque" | "cash" | "other" | "adjustment";

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  bank_transfer: "Bank transfer",
  upi: "UPI",
  cheque: "Cheque",
  cash: "Cash",
  other: "Other",
  adjustment: "Carried balance",
};

/** The ways a payment is recorded by hand — a carried balance is made only by "Carry to next invoice". */
export const RECORDABLE_METHODS: PaymentMethod[] = ["bank_transfer", "upi", "cheque", "cash", "other"];

/**
 * What an invoice's payments come to against its amount (2026-11-30,
 * user-asked): positive = more received than invoiced (a credit), negative =
 * short. Within a rupee of rounding it is nothing.
 */
export function invoiceBalance(invoiceAmount: number, payments: Array<{ amount: number; tdsAmount?: number | null }>): number {
  const b = Math.round((settledTotal(payments) - invoiceAmount) * 100) / 100;
  return Math.abs(b) <= SETTLE_TOLERANCE ? 0 : b;
}

/**
 * Carrying a balance to the next invoice is a pair of entries that add up to
 * nothing: the first invoice is brought exactly to its amount, and the next
 * one takes the difference — a credit lowers what it still needs, a
 * shortfall raises it. Real money is counted once.
 */
export function carryPair(balance: number): { onThis: number; onNext: number } {
  return { onThis: -balance, onNext: balance };
}

/** A rupee of rounding: a settlement within ₹1 of the invoice is settled. */
export const SETTLE_TOLERANCE = 1;

/** What a payment settles: the money received plus the tax deducted at source. */
export function settles(p: { amount: number; tdsAmount?: number | null }): number {
  return p.amount + (p.tdsAmount ?? 0);
}

export function settledTotal(payments: Array<{ amount: number; tdsAmount?: number | null }>): number {
  return Math.round(payments.reduce((n, p) => n + settles(p), 0) * 100) / 100;
}

export function isSettled(invoiceAmount: number, payments: Array<{ amount: number; tdsAmount?: number | null }>): boolean {
  return settledTotal(payments) >= invoiceAmount - SETTLE_TOLERANCE;
}

/**
 * TDS from a rate: deducted on the invoice's value BEFORE GST (the usual
 * treatment — GST shown separately on the invoice is outside the TDS base),
 * rounded to the rupee as it appears on a TDS certificate.
 */
export function tdsFromRate(subtotalBeforeGst: number, ratePct: number): number {
  return Math.round((subtotalBeforeGst * ratePct) / 100);
}

export type PaymentInput = {
  amount: number;
  tdsAmount: number;
  method: PaymentMethod;
  utrNumber: string;
  chequeNumber: string;
  chequeDate: string;
  chequeBank: string;
};

/** Why a payment cannot be recorded as entered, or null. */
export function refusePayment(p: PaymentInput, outstanding: number, opts: { allowExcess?: boolean } = {}): string | null {
  if (p.method === "adjustment") return "A carried balance is made with \u201cCarry to next invoice\u201d, not recorded by hand.";
  if (!Number.isFinite(p.amount) || p.amount < 0) return "The amount received must be a positive number.";
  if (!Number.isFinite(p.tdsAmount) || p.tdsAmount < 0) return "TDS must be zero or a positive amount.";
  if (p.amount + p.tdsAmount <= 0) return "Enter the amount received, the TDS deducted, or both.";
  if (!opts.allowExcess && p.amount + p.tdsAmount > outstanding + SETTLE_TOLERANCE)
    return `That settles ₹${(p.amount + p.tdsAmount).toLocaleString("en-IN")} against ₹${outstanding.toLocaleString("en-IN")} still outstanding — check the amounts.`;
  if (!(p.method in METHOD_LABEL)) return "Choose how it was paid.";
  if ((p.method === "bank_transfer" || p.method === "upi") && p.amount > 0 && !/^[A-Za-z0-9]{6,30}$/.test(p.utrNumber.trim()))
    return "Enter the UTR / transaction reference — letters and digits, as on the bank statement.";
  if (p.method === "cheque") {
    if (!/^\d{6}$/.test(p.chequeNumber.trim())) return "Enter the six-digit cheque number.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.chequeDate)) return "Enter the date on the cheque.";
    if (!p.chequeBank.trim()) return "Enter the bank the cheque is drawn on.";
  }
  return null;
}
