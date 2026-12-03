import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { monthLabel, monthShort } from "@/lib/format-date";
import { defaultClosePeriod } from "@/lib/monthly-close";
import { loadReportMatrix, loadReportRows } from "@/lib/savings-reports-loader";
import { monthsEnding, STATUS_LABEL } from "@/lib/savings-report-status";
import { requireBillingReader } from "../../../billing/access";
import { MonthPicker, recentMonths, validPeriod } from "../../../billing/close/close-ui";
import { ReportsTable } from "../../../savings-reports/reports-table";
import { SocietyTabs } from "../society-tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Savings reports" };

/** One society's monthly savings reports: a year at a glance, then the chosen month's circuits. */
export default async function SocietyReportsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ period?: string }> }) {
  const gate = await requireBillingReader();
  if (!gate.ok) redirect("/admin");
  const { id } = await params;
  const society = await db.society.findUnique({ where: { id }, select: { id: true, name: true, location: true } });
  if (!society) notFound();
  const latest = defaultClosePeriod();
  const period = validPeriod((await searchParams).period, latest);
  const months = monthsEnding(latest, 12);
  const [rows, matrix] = await Promise.all([loadReportRows(period, id), loadReportMatrix(months, id)]);
  const cells = matrix[0]?.cells ?? {};
  const tone = { published: "var(--ok-fg)", draft: "var(--warn-fg)", withdrawn: "var(--bad-fg)", no_readings: "var(--text-subtle)" } as const;

  return (
    <>
      <PageHeader backHref="/admin/societies" title={society.name} subtitle={society.location} />
      <SocietyTabs societyId={id} active="reports" />
      <section className="card mb-4 overflow-x-auto p-4" aria-label="The last twelve months">
        <ul className="flex min-w-max gap-2">
          {months.map((m) => {
            const s = cells[m] ?? null;
            return (
              <li key={m}>
                <Link
                  href={`/admin/societies/${id}/reports?period=${m}`}
                  aria-current={m === period ? "page" : undefined}
                  className="flex w-[64px] flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-center"
                  style={{ borderColor: m === period ? "var(--accent)" : "var(--border)" }}
                  title={s ? `${monthLabel(m)} · ${STATUS_LABEL[s]}` : monthLabel(m)}
                >
                  <span className="text-[12px] font-semibold">{monthShort(m)} {m.slice(2, 4)}</span>
                  <span className="text-[11px]" style={{ color: s ? tone[s] : "var(--text-subtle)" }}>{s ? STATUS_LABEL[s] : "—"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold">{monthLabel(period)}</h2>
        <MonthPicker period={period} months={recentMonths(latest)} basePath={`/admin/societies/${id}/reports`} />
      </div>
      {rows.length === 0 ? (
        <div className="card mt-4 p-6 text-[14px] text-[var(--text-muted)]">No circuit of this society was being monitored in {monthLabel(period)}.</div>
      ) : (
        <ReportsTable period={period} canPublish={gate.actor.permissions.includes("manage_pipeline")} rows={rows.map((r) => ({ ...r, publishedAt: r.publishedAt?.toISOString() ?? null, emailedAt: r.emailedAt?.toISOString() ?? null }))} />
      )}
      <p className="mt-3 text-[13px]">
        <Link href={`/admin/billing/close/${id}?period=${period}`} className="font-semibold text-[var(--accent)]">Open this month&rsquo;s close for {society.name} →</Link>
      </p>
    </>
  );
}
