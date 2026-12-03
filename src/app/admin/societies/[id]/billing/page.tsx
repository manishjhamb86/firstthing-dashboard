import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminPage, resolveAdmin } from "@/lib/admin-permissions";
import { EmptyState, PageHeader, StatusChip, type ChipTone } from "@/components/ui";
import { formatDate, monthLabel } from "@/lib/format-date";
import { inr } from "@/lib/monthly-close";
import { SocietyTabs } from "../society-tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing" };

const INVOICE: Record<string, [ChipTone, string]> = {
  attached: ["info", "Awaiting release"],
  released: ["info", "Released · unpaid"],
  overdue: ["warn", "Overdue"],
  warning: ["warn", "Overdue · warning"],
  suspended: ["bad", "Suspended"],
  paid: ["ok", "Paid"],
};

/** One society's billed months, newest first, each linking to its calculation; the month's close is one click away. */
export default async function SocietyBillingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const actor = await resolveAdmin();
  const { id } = await params;
  const society = await db.society.findUnique({ where: { id }, select: { id: true, name: true, location: true } });
  if (!society) notFound();
  const canRead = !!actor && (actor.permissions.includes("manage_pipeline") || actor.permissions.includes("release_billing"));
  const months = canRead
    ? await db.monthlyCalculation.findMany({
        where: { societyId: id, status: { in: ["submitted", "released", "calculated", "sent_back"] }, supersededById: null },
        orderBy: [{ period: "desc" }, { version: "desc" }],
        select: {
          id: true,
          period: true,
          status: true,
          serviceLine: true,
          totalSavedValue: true,
          invoices: { where: { voidedAt: null }, select: { id: true, number: true, amount: true, dueDate: true, status: true } },
        },
      })
    : [];
  return (
    <>
      <PageHeader backHref="/admin/societies" title={society.name} subtitle={society.location} />
      <SocietyTabs societyId={id} active="billing" />
      {!canRead ? (
        <div className="card p-6 text-[14px] text-[var(--text-muted)]">Billing is open to the pipeline team and the accountant.</div>
      ) : months.length === 0 ? (
        <EmptyState title="Nothing billed yet">A month appears here once its invoice is submitted from Invoice intake.</EmptyState>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="tbl min-w-[640px]">
            <thead>
              <tr>
                <th>Month</th>
                <th>Invoice</th>
                <th className="text-right">Amount</th>
                <th>Due</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {months.map((m) => {
                const inv = m.invoices[0] ?? null;
                const [tone, label] = m.status === "released" ? (inv ? INVOICE[inv.status] : ["ok", "Released"]) : m.status === "submitted" ? ["info", "Awaiting release"] : ["neu", m.status.replace("_", " ")];
                return (
                  <tr key={m.id}>
                    <td className="font-semibold">{monthLabel(m.period)}</td>
                    <td>{inv?.number ?? "—"}</td>
                    <td className="num text-right">{inv ? inr(inv.amount) : "—"}</td>
                    <td>{inv ? formatDate(inv.dueDate) : "—"}</td>
                    <td><StatusChip tone={tone as ChipTone}>{label}</StatusChip></td>
                    <td className="whitespace-nowrap text-right text-[13px] font-semibold">
                      <Link href={`/admin/billing/${m.id}`} className="text-[var(--accent)]">Open month</Link>
                      <span className="text-[var(--text-subtle)]"> · </span>
                      <Link href={`/admin/billing/close/${id}?period=${m.period}`} className="text-[var(--accent)]">Close</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
