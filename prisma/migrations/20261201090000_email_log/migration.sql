-- CreateTable
CREATE TABLE "email_logs" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "society_id" TEXT,
    "period" TEXT,
    "from_address" TEXT NOT NULL,
    "to_addresses" TEXT[],
    "subject" TEXT NOT NULL,
    "text_body" TEXT NOT NULL,
    "html_body" TEXT NOT NULL,
    "attachments" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL,
    "error" TEXT,
    "message_id" TEXT,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_by_id" TEXT,
    "resent_from_id" TEXT,

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_logs_society_id_sent_at_idx" ON "email_logs"("society_id", "sent_at");

-- CreateIndex
CREATE INDEX "email_logs_sent_at_idx" ON "email_logs"("sent_at");

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_society_id_fkey" FOREIGN KEY ("society_id") REFERENCES "societies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_sent_by_id_fkey" FOREIGN KEY ("sent_by_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_resent_from_id_fkey" FOREIGN KEY ("resent_from_id") REFERENCES "email_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Emails already sent from Monthly close: carried into the history. Their
-- attachment files were not kept, so only the names are recorded.
INSERT INTO "email_logs" ("id", "kind", "society_id", "period", "from_address", "to_addresses", "subject", "text_body", "html_body", "attachments", "status", "sent_at", "sent_by_id")
SELECT 'mce-' || "id", 'monthly_close', "society_id", "period", '', "recipients", "subject", "body", '', 
       COALESCE((SELECT jsonb_agg(jsonb_build_object('fileName', a, 'contentType', 'application/pdf', 'size', NULL, 'key', NULL)) FROM unnest("attachments") a), '[]'::jsonb),
       'sent', "sent_at", "sent_by_id"
FROM "monthly_close_emails";
