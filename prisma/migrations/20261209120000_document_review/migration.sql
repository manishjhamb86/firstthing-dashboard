-- AlterEnum
ALTER TYPE "job_type" ADD VALUE 'document_review_read';

-- AlterTable
ALTER TABLE "stored_documents" ADD COLUMN     "document_date" TIMESTAMP(3),
ADD COLUMN     "original_file_name" TEXT,
ADD COLUMN     "prepared_on" TIMESTAMP(3),
ADD COLUMN     "review_note" TEXT,
ADD COLUMN     "reviewed_at" TIMESTAMP(3),
ADD COLUMN     "reviewed_by_id" TEXT,
ADD COLUMN     "signed_on" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "document_ai_readings" (
    "id" TEXT NOT NULL,
    "stored_document_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "model" TEXT,
    "society_name" TEXT,
    "matched_society_id" TEXT,
    "document_kind" TEXT,
    "document_date" TIMESTAMP(3),
    "report_period" TEXT,
    "prepared_on" TIMESTAMP(3),
    "signed_on" TIMESTAMP(3),
    "evidence" JSONB,
    "error" TEXT,

    CONSTRAINT "document_ai_readings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_ai_readings_stored_document_id_key" ON "document_ai_readings"("stored_document_id");

-- AddForeignKey
ALTER TABLE "stored_documents" ADD CONSTRAINT "stored_documents_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_ai_readings" ADD CONSTRAINT "document_ai_readings_stored_document_id_fkey" FOREIGN KEY ("stored_document_id") REFERENCES "stored_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

