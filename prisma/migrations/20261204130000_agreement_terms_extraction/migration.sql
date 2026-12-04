-- AlterTable
ALTER TABLE "agreements" ADD COLUMN     "terms_extracted_at" TIMESTAMP(3),
ADD COLUMN     "terms_extracted_by_id" TEXT,
ADD COLUMN     "terms_extraction" JSONB;

