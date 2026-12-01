import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { formatInstant, monthLabel } from "@/lib/format-date";
import { PageHeader, StatusChip } from "@/components/ui";
import { EMAIL_KIND_LABEL, attachmentsOf } from "@/lib/email-log";
import { requireBillingReader } from "@/app/admin/billing/access";
import { EmailFilters } from "./email-filters";

export const dynamic = "force-dynamic";

/**
 * Every email the app has sent (2026-12-01, user-asked): when, what, to whom,
 * whether it went, and its resends. Newest first; open one for its full
 * content and to resend it.
 */
export default async function SentEmailsPage({ searchParams }: { searchParams: Promise<{ q?: string; society?: string; kind?: string }> }) {
  const gate = await requireBillingReader();
  if (!gate.ok) redirect("/admin");
  const { q = "", society = "", kind = "" } = await searchParams;
  const words = q.trim().split(/\s+/).filter(Boolean);
  const rows = await db.emailLog.findMany({
    where: {
      ...(society ? { societyId: society } : {}),
      ...(kind ? { kind } : {}),
      AND: words.map((w) => ({
        OR: [
          { subject: { contains: w, mode: "insensitive" as const } },
          { toAddresses: { has: w.toLowerCase() } },
          { society: { name: { contains: w, mode: "insensitive" as const } } },
        ],
      })),
    },
    orderBy: { sentAt: "desc" },
    take: 200,
    include: { society: { select: { name: true } }, sentBy: { select: { name: true, email: true } }, _count: { select: { resends: true } } },
  });
  const societies = await db.society.findMany({ where: { emailLogs: { some: {} } }, select: { id: true, name: true }, orderBy: { name: "asc" } });

  return (
    <>
      <PageHeader title="Sent emails" subtitle="Every email sent from the app — what went, to whom, and when. Open one to read it or send it again." />
      <EmailFilters q={q} society={society} kind={kind} societies={societies} kinds={Object.entries(EMAIL_KIND_LABEL).map(([value, label]) => ({ value, label }))} />
      <section className="card overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-6 text-[var(--text-muted)]">No email{words.length || society || kind ? " matches" : " has been sent yet"}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th>Sent</th>
                  <th>Email</th>
                  <th>To</th>
                  <th>Attachments</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const files = attachmentsOf(r.attachments);
                  return (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap">
                        <span className="num">{formatInstant(r.sentAt)}</span>
                        <span className="block text-[12px] text-[var(--text-muted)]">{r.sentBy ? (r.sentBy.name ?? r.sentBy.email) : "Sent by the system"}</span>
                      </td>
                      <td>
                        <Link href={`/admin/emails/${r.id}`} className="font-semibold" style={{ color: "var(--text)" }}>
                          {r.subject}
                        </Link>
                        <span className="block text-[12px] text-[var(--text-muted)]">
                          {[EMAIL_KIND_LABEL[r.kind] ?? r.kind, r.society?.name, r.period ? monthLabel(r.period) : null, r.resentFromId ? "Resend" : null].filter(Boolean).join(" · ")}
                        </span>
                      </td>
                      <td className="text-[13px]">{r.toAddresses.join(", ")}</td>
                      <td className="text-[13px] text-[var(--text-muted)]">{files.length ? `${files.length} file${files.length === 1 ? "" : "s"}` : "—"}</td>
                      <td className="whitespace-nowrap">
                        {r.status === "sent" ? <StatusChip tone="ok">Sent</StatusChip> : <StatusChip tone="bad">Failed</StatusChip>}
                        {r._count.resends > 0 && <span className="block text-[12px] text-[var(--text-muted)]">Resent {r._count.resends}×</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
