import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { FileText } from "lucide-react";
import { db } from "@/lib/db";
import { s3, S3_BUCKET } from "@/lib/s3";
import { formatInstant, monthLabel } from "@/lib/format-date";
import { PageHeader, StatusChip } from "@/components/ui";
import { EMAIL_KIND_LABEL, attachmentsOf } from "@/lib/email-log";
import { closeRecipients } from "@/lib/monthly-close-loader";
import { emailBlockedReason } from "@/lib/ses";
import { requireBillingReader } from "@/app/admin/billing/access";
import { ResendForm } from "./resend-form";

export const dynamic = "force-dynamic";

/** One sent email, as it went (2026-12-01): its content, recipients, files, outcome and resends. */
export default async function SentEmailPage({ params }: { params: Promise<{ id: string }> }) {
  const gate = await requireBillingReader();
  if (!gate.ok) redirect("/admin");
  const { id } = await params;
  const log = await db.emailLog.findUnique({
    where: { id },
    include: {
      society: { select: { id: true, name: true } },
      sentBy: { select: { name: true, email: true } },
      resentFrom: { select: { id: true, sentAt: true } },
      resends: { orderBy: { sentAt: "desc" }, select: { id: true, sentAt: true, toAddresses: true, status: true, sentBy: { select: { name: true, email: true } } } },
    },
  });
  if (!log) notFound();
  const files = await Promise.all(
    attachmentsOf(log.attachments).map(async (f) => ({
      ...f,
      url: f.key ? await getSignedUrl(s3, new GetObjectCommand({ Bucket: S3_BUCKET, Key: f.key, ResponseContentDisposition: `inline; filename="${f.fileName}"` }), { expiresIn: 600 }) : null,
    })),
  );
  const isOps = gate.actor.permissions.includes("manage_pipeline") && gate.actor.permissions.includes("manage_survey");
  const options = new Map<string, string>();
  for (const e of log.toAddresses) options.set(e.toLowerCase(), "Sent to before");
  if (log.societyId) for (const r of await closeRecipients(log.societyId)) if (!options.has(r.email.toLowerCase())) options.set(r.email.toLowerCase(), `${r.name} · ${r.role}`);
  const canResend = isOps && files.every((f) => f.key) && (!!log.textBody || !!log.htmlBody);

  const meta: [string, React.ReactNode][] = [
    ["From", log.fromAddress || "—"],
    ["To", log.toAddresses.join(", ")],
    ...(log.bccAddresses.length ? ([["Bcc", log.bccAddresses.join(", ")]] as [string, React.ReactNode][]) : []),
    ["Subject", <strong key="s">{log.subject}</strong>],
    ["Sent", `${formatInstant(log.sentAt)} · ${log.sentBy ? (log.sentBy.name ?? log.sentBy.email) : "by the system"}`],
    ["Kind", [EMAIL_KIND_LABEL[log.kind] ?? log.kind, log.period ? monthLabel(log.period) : null].filter(Boolean).join(" · ")],
    ["Society", log.society ? <Link key="soc" href={`/admin/societies/${log.society.id}`} style={{ color: "var(--accent)" }}>{log.society.name}</Link> : "—"],
    ["Amazon message id", <span key="m" className="num text-[12px]">{log.messageId ?? "—"}</span>],
  ];

  return (
    <>
      <PageHeader
        backHref="/admin/emails"
        title={log.subject}
        subtitle={log.resentFrom ? `A resend of an email first sent ${formatInstant(log.resentFrom.sentAt)}` : undefined}
        chip={log.status === "sent" ? <StatusChip tone="ok">Sent</StatusChip> : <StatusChip tone="bad">Failed</StatusChip>}
      />
      <div className="flex flex-wrap items-start gap-4">
        <section className="card min-w-0 flex-[2_1_520px] overflow-hidden">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-b border-[var(--border)] p-5 text-[14px]">
            {meta.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-[var(--text-muted)]">{k}</dt>
                <dd className="min-w-0 break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {log.status === "failed" && <p className="border-b border-[var(--border)] p-5 text-[14px]" style={{ color: "var(--bad-fg)" }}>Not delivered to Amazon: {log.error}</p>}
          <div className="whitespace-pre-wrap p-5 text-[14.5px] leading-relaxed">{log.textBody || "The message text was not kept for this email."}</div>
          {files.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-[var(--border)] p-4">
              {files.map((f) =>
                f.url ? (
                  <a key={f.fileName} href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-[var(--r-md)] border border-[var(--border)] px-3 py-2 text-[13px]" style={{ color: "var(--accent)" }}>
                    <FileText size={16} aria-hidden /> {f.fileName}
                  </a>
                ) : (
                  <span key={f.fileName} className="inline-flex items-center gap-2 rounded-[var(--r-md)] border border-[var(--border)] px-3 py-2 text-[13px] text-[var(--text-muted)]" title="Sent before the history kept files">
                    <FileText size={16} aria-hidden /> {f.fileName} · file not kept
                  </span>
                ),
              )}
            </div>
          )}
        </section>

        <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4" style={{ maxWidth: 380 }}>
          <section className="card p-5">
            <h2 className="mb-2 text-[15px] font-bold">Send it again</h2>
            {canResend ? (
              <ResendForm id={log.id} options={[...options.entries()].map(([email, label]) => ({ email, label, checked: log.toAddresses.some((e) => e.toLowerCase() === email) }))} blocked={emailBlockedReason()} />
            ) : (
              <p className="text-[13.5px] text-[var(--text-muted)]">
                {!isOps
                  ? "Resending is an operations lead action."
                  : "This email was sent before the history kept its files — send it again from Monthly close instead."}
              </p>
            )}
          </section>
          {log.resends.length > 0 && (
            <section className="card p-5">
              <h2 className="mb-2 text-[15px] font-bold">Resent</h2>
              <ul className="space-y-2 text-[13px]">
                {log.resends.map((r) => (
                  <li key={r.id}>
                    <Link href={`/admin/emails/${r.id}`} style={{ color: "var(--accent)" }}>{formatInstant(r.sentAt)}</Link> — {r.toAddresses.join(", ")}
                    {r.status !== "sent" && " · failed"}
                    <span className="block text-[var(--text-muted)]">{r.sentBy ? (r.sentBy.name ?? r.sentBy.email) : ""}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
