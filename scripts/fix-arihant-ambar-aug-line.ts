/**
 * One-off (2026-12-03, user-caught): Arihant Ambar's August 2026 bill
 * (FT/2026-27/075) has its service line on the removed old Basement circuit,
 * so the released month could not be worked out and its report showed "—".
 * The line moves to the live Basement circuit; the month is re-derived as a
 * new version (the invoice and its amount are untouched).
 *
 * pnpm tsx scripts/fix-arihant-ambar-aug-line.ts --dry-run
 */
import "./load-env";
import { db } from "../src/lib/db";
import { logChange } from "../src/lib/change-log";
import { rederiveUnderivedMonthsForSociety } from "../src/lib/invoice-rederive";

const dryRun = process.argv.includes("--dry-run");
const OLD = "cmtpblbpo1i8ipiqsi4onmdsw";
const NEW = "cmu403hzf000sioqsvjmaytpg";
const ACTOR = "cmt9ocs8l0000nnqsiztkadmc";

async function main() {
  const line = await db.billingInvoiceLine.findFirstOrThrow({
    where: { circuitId: OLD, invoice: { number: "FT/2026-27/075", voidedAt: null } },
    select: { id: true, billingInvoiceId: true },
  });
  console.log("line", line.id);
  if (dryRun) return;
  await db.$transaction(async (tx) => {
    await tx.billingInvoiceLine.update({ where: { id: line.id }, data: { circuitId: NEW } });
    await logChange(tx, { entity: "billing_invoice_line", entityId: line.id, kind: "edit", field: "circuitId", circuitId: NEW, oldValue: OLD, newValue: NEW, reason: "The line pointed at the removed old Basement circuit; moved to the live one so the month can be worked out.", actorId: ACTOR });
  });
  console.log(await rederiveUnderivedMonthsForSociety("soc-arihant-ambar", ACTOR));
}
main().finally(() => db.$disconnect());
