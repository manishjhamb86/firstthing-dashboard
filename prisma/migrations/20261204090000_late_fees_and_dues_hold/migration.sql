-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "late_fee_after_months" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "late_fee_pct" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "societies" ADD COLUMN     "dues_hold_since" TIMESTAMP(3),
ADD COLUMN     "dues_terminate_on" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "late_fee_charges" (
    "id" TEXT NOT NULL,
    "society_id" TEXT NOT NULL,
    "trigger_invoice_id" TEXT NOT NULL,
    "rate_pct" DOUBLE PRECISION NOT NULL,
    "basis_amount" DOUBLE PRECISION NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "charged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "billed_on_invoice_id" TEXT,
    "billed_at" TIMESTAMP(3),
    "voided_at" TIMESTAMP(3),
    "voided_by_id" TEXT,
    "void_reason" TEXT,

    CONSTRAINT "late_fee_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dues_setting" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "months_before_hold" INTEGER NOT NULL DEFAULT 3,
    "days_to_terminate" INTEGER NOT NULL DEFAULT 30,
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dues_setting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "late_fee_charges_trigger_invoice_id_key" ON "late_fee_charges"("trigger_invoice_id");

-- CreateIndex
CREATE INDEX "late_fee_charges_society_id_idx" ON "late_fee_charges"("society_id");

-- AddForeignKey
ALTER TABLE "late_fee_charges" ADD CONSTRAINT "late_fee_charges_society_id_fkey" FOREIGN KEY ("society_id") REFERENCES "societies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "late_fee_charges" ADD CONSTRAINT "late_fee_charges_trigger_invoice_id_fkey" FOREIGN KEY ("trigger_invoice_id") REFERENCES "billing_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "late_fee_charges" ADD CONSTRAINT "late_fee_charges_billed_on_invoice_id_fkey" FOREIGN KEY ("billed_on_invoice_id") REFERENCES "billing_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- AlterTable
ALTER TABLE "contracts" ADD COLUMN "late_fee_set_at" TIMESTAMP(3);
ALTER TABLE "dues_setting" ADD COLUMN "starts_on" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
