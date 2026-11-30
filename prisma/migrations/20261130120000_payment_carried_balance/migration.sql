-- A balance carried between invoices (2026-11-30): extra received or a
-- shortfall on one invoice moves to the society's next invoice as a pair of
-- adjustment entries that add up to nothing.
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'adjustment';
ALTER TABLE "payments" ADD COLUMN "adjusts_invoice_id" TEXT;
ALTER TABLE "payments" ADD CONSTRAINT "payments_adjusts_invoice_id_fkey" FOREIGN KEY ("adjusts_invoice_id") REFERENCES "billing_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
