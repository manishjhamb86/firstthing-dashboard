-- AlterTable
ALTER TABLE "completion_certificates" ADD COLUMN     "signed_copy_at" TIMESTAMP(3),
ADD COLUMN     "signed_copy_by_id" TEXT,
ADD COLUMN     "signed_copy_key" TEXT;

