import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { logger } from "@/lib/logger";
import { buildMimeMessage, formatFrom } from "@/lib/mime";
import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { db } from "@/lib/db";
import { s3, S3_BUCKET } from "@/lib/s3";

/**
 * Transactional email (2026-10-02, user-specified: AWS SES). Same convention
 * as s3.ts — no explicit `credentials`, the SDK's default provider chain
 * reads AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY from env (an instance role
 * would be picked up automatically with no code change either way). This is
 * a SEPARATE AWS capability from the S3 bucket's own IAM user, which is
 * deliberately PutObject-only — sending mail needs its own ses:SendEmail
 * grant, which is an AWS-console step for whoever holds the account, not
 * something this code can set up.
 *
 * SES_FROM_EMAIL must be a verified identity (a verified address, or any
 * address on a verified domain) in the SES console for the same region —
 * an unverified sender is refused by SES itself, not by this module. A
 * brand-new SES account also starts in the sandbox, which can only send TO
 * addresses that are themselves verified — real delivery to portal users
 * needs production access requested in the SES console first.
 */
const ses = new SESv2Client({ region: process.env.AWS_REGION });

/**
 * Email leaves ONLY from production (2026-11-18, the user's standing rule:
 * "never send mail to customer from staging, in fact anywhere other than
 * production"). A server must say so explicitly with APP_ENV=production —
 * stage, dev and any copy of the app default to not sending, so a society
 * can never get an email from a test or staging run, whatever else is
 * configured. Enforced here because every email in the app goes through
 * sendEmail below; screens read emailBlockedReason() to say why instead of
 * offering a Send that cannot work.
 */
export function emailAllowedHere(): boolean {
  return process.env.APP_ENV === "production";
}

/** Why this server cannot send email right now, in words — or null when it can. */
export function emailBlockedReason(): string | null {
  if (!emailAllowedHere()) return "Email is switched off on this server: it is only ever sent from production.";
  if (!sesConfigured()) return "Email is not set up on this server yet (SES_FROM_EMAIL/AWS_REGION missing).";
  return null;
}

export function sesConfigured(): boolean {
  return Boolean(process.env.SES_FROM_EMAIL && process.env.AWS_REGION);
}

export type EmailLogMeta = {
  /** monthly_close | monthly_close_test | invoice_ready | settings_test | resend */
  kind: string;
  societyId?: string | null;
  period?: string | null;
  actorId?: string | null;
  resentFromId?: string | null;
};

export async function sendEmail(input: {
  to: string[];
  subject: string;
  html: string;
  text: string;
  /** Files sent with the message (2026-11-18, the monthly-close email). SES limits a message to 40 MB in all. */
  attachments?: { fileName: string; contentType: string; bytes: Uint8Array }[];
  /** What the email was, for the history (2026-12-01). Every attempted send is recorded. */
  log?: EmailLogMeta;
  /** Copied blind (2026-12-01) — on the envelope only, never in the message's headers. */
  bcc?: string[];
}): Promise<{ error?: string; messageId?: string; logId?: string }> {
  if (!emailAllowedHere()) {
    logger.info("email.suppressed_non_production", { to: input.to.length, subject: input.subject, appEnv: process.env.APP_ENV ?? null });
    return { error: "Email is switched off on this server: it is only ever sent from production." };
  }
  if (!sesConfigured()) return { error: "Email is not configured (SES_FROM_EMAIL/AWS_REGION missing)." };
  if (input.to.length === 0) return { error: "No recipient." };
  // Raw MIME (2026-11-30): attachments base64-encoded by us, and the
  // sender shown as "FirsThing.earth" (SES_FROM_NAME overrides).
  const from = formatFrom(process.env.SES_FROM_NAME || "FirsThing.earth", process.env.SES_FROM_EMAIL!);
  let messageId: string | undefined;
  let error: string | undefined;
  try {
    const out = await ses.send(
      new SendEmailCommand({
        FromEmailAddress: from,
        Destination: { ToAddresses: input.to, ...(input.bcc?.length ? { BccAddresses: input.bcc } : {}) },
        Content: { Raw: { Data: buildMimeMessage({ from, to: input.to, subject: input.subject, text: input.text, html: input.html, attachments: input.attachments }) } },
      }),
    );
    messageId = out.MessageId;
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    logger.warn("email.send_failed", { to: input.to, subject: input.subject, error });
  }
  const logId = await recordEmail({ from, input, messageId, error });
  return error ? { error, logId } : { messageId, logId };
}

/**
 * The history row (2026-12-01): the message as sent, and its attachments
 * stored privately under Emails/ so a resend carries the same files. A
 * failure to record never turns a delivered email into an error.
 */
async function recordEmail(r: {
  from: string;
  input: { to: string[]; bcc?: string[]; subject: string; html: string; text: string; attachments?: { fileName: string; contentType: string; bytes: Uint8Array }[]; log?: EmailLogMeta };
  messageId?: string;
  error?: string;
}): Promise<string | undefined> {
  const id = `em_${randomUUID().replace(/-/g, "")}`;
  try {
    const stored: { fileName: string; contentType: string; size: number; key: string | null }[] = [];
    for (const [i, a] of (r.input.attachments ?? []).entries()) {
      const key = `Emails/${id}/${i + 1}-${a.fileName.replace(/[^a-zA-Z0-9._-]+/g, "_")}`;
      try {
        await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, Body: a.bytes, ContentType: a.contentType }));
        stored.push({ fileName: a.fileName, contentType: a.contentType, size: a.bytes.length, key });
      } catch (err) {
        logger.warn("email.attachment_not_stored", { id, fileName: a.fileName, error: err instanceof Error ? err.message : String(err) });
        stored.push({ fileName: a.fileName, contentType: a.contentType, size: a.bytes.length, key: null });
      }
    }
    const meta = r.input.log ?? { kind: "other" };
    await db.emailLog.create({
      data: {
        id,
        kind: meta.kind,
        societyId: meta.societyId ?? null,
        period: meta.period ?? null,
        fromAddress: r.from,
        toAddresses: r.input.to,
        bccAddresses: r.input.bcc ?? [],
        subject: r.input.subject,
        textBody: r.input.text,
        htmlBody: r.input.html,
        attachments: stored,
        status: r.error ? "failed" : "sent",
        error: r.error ?? null,
        messageId: r.messageId ?? null,
        sentById: meta.actorId ?? null,
        resentFromId: meta.resentFromId ?? null,
      },
    });
    return id;
  } catch (err) {
    logger.error("email.log_failed", { subject: r.input.subject, error: err instanceof Error ? err.message : String(err) });
    return undefined;
  }
}
