-- AlterTable
ALTER TABLE "email_logs" ADD COLUMN     "bcc_addresses" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "message_templates" ADD COLUMN     "bcc" TEXT[] DEFAULT ARRAY[]::TEXT[];

