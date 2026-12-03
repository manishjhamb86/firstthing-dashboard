/**
 * One-off (2026-12-03, user-caught): Gateway Towers' October 2026 bill
 * FT/2026-27/108 was submitted with its line at ₹15,470.53; the invoice
 * prints 559 × ₹27.67 = ₹15,467.53 (its own subtotal agrees). The line is
 * corrected, the submitted review follows, and the circuit's released months
 * are re-derived on the agreed 61% (new versions; invoice totals untouched).
 *
 * pnpm tsx scripts/fix-gateway-oct-line.ts --dry-run
 */
import "./load-env";
import { db } from "../src/lib/db";
import { logChange } from "../src/lib/change-log";
import { rederiveInvoiceMonthsAfterRescale } from "../src/lib/invoice-rederive";

const dryRun = process.argv.includes("--dry-run");
const CIRCUIT = "cmu5bji2s0aq2ioqsoapmfqi7";
const ACTOR = "cmt9ocs8l0000nnqsiztkadmc";
const RIGHT = 15467.53;

async function main() {
  const line = await db.billingInvoiceLine.findFirstOrThrow({
    where: { amount: 15470.53, invoice: { number: "FT/2026-27/108", voidedAt: null } },
    select: { id: true, qty: true, rate: true },
  });
  console.log("line", line, "qty × rate =", (line.qty ?? 0) * (line.rate ?? 0));
  const intake = await db.invoiceIntake.findFirstOrThrow({ where: { status: "submitted", review: { path: ["invoiceNumber"], equals: "FT/2026-27/108" } }, select: { id: true, review: true } });
  if (dryRun) return;
  const review = intake.review as { lines: { amount: number }[] };
  review.lines = review.lines.map((l) => (l.amount === 15470.53 ? { ...l, amount: RIGHT } : l));
  await db.$transaction(async (tx) => {
    await tx.billingInvoiceLine.update({ where: { id: line.id }, data: { amount: RIGHT } });
    await tx.invoiceIntake.update({ where: { id: intake.id }, data: { review } });
    await logChange(tx, { entity: "billing_invoice_line", entityId: line.id, kind: "edit", field: "amount", circuitId: CIRCUIT, oldValue: 15470.53, newValue: RIGHT, reason: "Entered as ₹15,470.53; the invoice prints 559 × ₹27.67 = ₹15,467.53.", actorId: ACTOR });
  });
  console.log(await rederiveInvoiceMonthsAfterRescale(CIRCUIT, "0000-00", ACTOR));
}
main().finally(() => db.$disconnect());
