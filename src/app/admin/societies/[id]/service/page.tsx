import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/admin-permissions";
import { PageHeader, StatusChip, type ChipTone } from "@/components/ui";
import { formatDate, monthLabel } from "@/lib/format-date";
import { PURPOSE_LABEL, STATUS_LABEL as VISIT_STATUS } from "@/lib/customer-visits";
import { SocietyTabs } from "../society-tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Service" };

const VISIT_TONE: Record<string, ChipTone> = { pending: "info", approved: "ok", sent_back: "warn" };
const TICKET: Record<string, [ChipTone, string]> = { open: ["warn", "Open"], in_progress: ["info", "In progress"], resolved: ["ok", "Resolved"] };
const TICKET_TYPE: Record<string, string> = { complaint: "Complaint", device_replacement: "Device replacement", pickup: "Pickup", enquiry: "Sales enquiry" };


function Section({ title, more, children, empty }: { title: string; more: string; children: React.ReactNode; empty: boolean }) {
  return (
    <section className="card p-0" aria-label={title}>
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor: "var(--border)" }}>
        <h2 className="text-[15px] font-bold">{title}</h2>
        <Link href={more} className="text-[13px] font-semibold text-[var(--accent)]">All →</Link>
      </div>
      {empty ? <p className="p-4 text-[13.5px] text-[var(--text-muted)]">None yet.</p> : <ul className="divide-y" style={{ borderColor: "var(--border)" }}>{children}</ul>}
    </section>
  )
}

/** Looking after one society: its visits, inspections and requests, most recent first. */
export default async function SocietyServicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const society = await db.society.findUnique({ where: { id }, select: { id: true, name: true, location: true } });
  if (!society) notFound();
  const [visits, inspections, tickets] = await Promise.all([
    db.customerVisit.findMany({ where: { societyId: id, voidedAt: null }, orderBy: { visitedAt: "desc" }, take: 8, select: { id: true, visitedAt: true, purpose: true, status: true, loggedBy: { select: { name: true, email: true } } } }),
    db.inspection.findMany({ where: { societyId: id, voidedAt: null }, orderBy: { inspectedAt: "desc" }, take: 8, select: { id: true, period: true, area: true, inspectedAt: true, inspectorName: true, totalLightsChecked: true } }),
    db.ticket.findMany({ where: { societyId: id }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 10, select: { id: true, type: true, status: true, subject: true, createdAt: true } }),
  ]);
  return (
    <>
      <PageHeader backHref="/admin/societies" title={society.name} subtitle={society.location} />
      <SocietyTabs societyId={id} active="service" />
      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Section title="Society requests" more="/admin/tickets" empty={tickets.length === 0}>
          {tickets.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{t.subject}</span>
                <span className="block text-[12.5px] text-[var(--text-subtle)]">{TICKET_TYPE[t.type] ?? t.type} · raised {formatDate(t.createdAt)}</span>
              </span>
              <StatusChip tone={TICKET[t.status][0]}>{TICKET[t.status][1]}</StatusChip>
            </li>
          ))}
        </Section>
        <Section title="Society visits" more="/admin/visits" empty={visits.length === 0}>
          {visits.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <Link href={`/admin/visits/${v.id}`} className="min-w-0 flex-1 hover:underline">
                <span className="font-semibold">{PURPOSE_LABEL[v.purpose]}</span>
                <span className="block text-[12.5px] text-[var(--text-subtle)]">{formatDate(v.visitedAt)} · {v.loggedBy.name ?? v.loggedBy.email}</span>
              </Link>
              <StatusChip tone={VISIT_TONE[v.status]}>{VISIT_STATUS[v.status]}</StatusChip>
            </li>
          ))}
        </Section>
        <Section title="Inspections" more={`/admin/inspections?societyId=${id}`} empty={inspections.length === 0}>
          {inspections.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <Link href={`/admin/inspections/${i.id}`} className="min-w-0 flex-1 hover:underline">
                <span className="font-semibold">{monthLabel(i.period)}{i.area ? ` · ${i.area}` : ""}</span>
                <span className="block text-[12.5px] text-[var(--text-subtle)]">{formatDate(i.inspectedAt)} · {i.inspectorName}</span>
              </Link>
              <StatusChip tone={i.totalLightsChecked === null ? "info" : "ok"}>{i.totalLightsChecked === null ? "In progress" : "Filed"}</StatusChip>
            </li>
          ))}
        </Section>
      </div>
    </>
  );
}
