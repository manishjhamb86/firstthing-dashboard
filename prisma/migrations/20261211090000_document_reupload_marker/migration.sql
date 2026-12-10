-- AlterTable
ALTER TABLE "stored_documents" ADD COLUMN     "reupload_reason" TEXT,
ADD COLUMN     "reupload_requested_at" TIMESTAMP(3),
ADD COLUMN     "reupload_requested_by_id" TEXT;

-- AddForeignKey
ALTER TABLE "stored_documents" ADD CONSTRAINT "stored_documents_reupload_requested_by_id_fkey" FOREIGN KEY ("reupload_requested_by_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

