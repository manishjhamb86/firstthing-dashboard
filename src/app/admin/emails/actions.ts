"use server";

import { GetObjectCommand } from "@aws-sdk/client-s3";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { s3, S3_BUCKET } from "@/lib/s3";
import { emailBlockedReason, sendEmail } from "@/lib/ses";
import { closeRecipients } from "@/lib/monthly-close-loader";
import { attachmentsOf } from "@/lib/email-log";
import { manualEmailBcc } from "@/lib/monthly-close-email";
import { requireBillingOps } from "@/app/admin/billing/access";

/**
 * Resend a recorded email (2026-12-01, user-asked: "resend if someone says
 * they haven't received it"): the same subject, message and attachment files,
 * to the original recipients or any of the society's own addresses — never a
 * typed one. Recorded as its own email, linked to the one it resends.
 */
export async function resendEmail(id: string, to: string[]): Promise<{ error?: string; logId?: string }> {
  const ops = await requireBillingOps();
  if (!ops.ok) return { error: ops.error };
  const blocked = emailBlockedReason();
  if (blocked) return { error: blocked };
  const log = await db.emailLog.findUnique({ where: { id } });
  if (!log) return { error: "That email is no longer on record." };

  const wanted = [...new Set(to.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (wanted.length === 0) return { error: "Choose who to send it to." };
  const allowed = new Set(log.toAddresses.map((e) => e.toLowerCase()));
  if (log.societyId) for (const r of await closeRecipients(log.societyId)) allowed.add(r.email.toLowerCase());
  const strays = wanted.filter((e) => !allowed.has(e));
  if (strays.length) {
    logger.warn("email.resend_refused", { actorId: ops.actor.id, id, reason: "not_allowed", strays: strays.length });
    return { error: "It can only go to the original recipients or the society's own addresses on record." };
  }
  if (!log.htmlBody && !log.textBody) return { error: "This email's message was not kept, so it cannot be resent." };

  const files = attachmentsOf(log.attachments);
  if (files.some((f) => !f.key)) {
    return { error: "This email's attachment files were not kept (it was sent before the history began) — send it again from Monthly close instead." };
  }
  const attachments: { fileName: string; contentType: string; bytes: Uint8Array }[] = [];
  try {
    for (const f of files) {
      const obj = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: f.key! }));
      attachments.push({ fileName: f.fileName, contentType: f.contentType, bytes: await obj.Body!.transformToByteArray() });
    }
  } catch (err) {
    logger.error("email.resend_attachment_failed", { id, error: err instanceof Error ? err.message : String(err) });
    return { error: "The attachments could not be read back — try again in a moment." };
  }

  const sent = await sendEmail({
    to: wanted,
    subject: log.subject,
    text: log.textBody,
    html: log.htmlBody || log.textBody,
    attachments,
    bcc: (await manualEmailBcc()).filter((e) => !wanted.includes(e)),
    log: { kind: log.kind, societyId: log.societyId, period: log.period, actorId: ops.actor.id, resentFromId: log.id },
  });
  if (sent.error) return { error: `It was not sent: ${sent.error}` };
  logger.info("email.resent", { actorId: ops.actor.id, from: id, to: wanted.length, logId: sent.logId });
  revalidatePath("/admin/emails");
  revalidatePath(`/admin/emails/${id}`);
  return { logId: sent.logId };
}
