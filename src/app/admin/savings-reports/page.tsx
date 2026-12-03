import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, PageHeader, Stat, StatRow } from "@/components/ui";
import { monthLabel, monthShort } from "@/lib/format-date";
import { defaultClosePeriod } from "@/lib/monthly-close";
import { loadReportMatrix, loadReportRows } from "@/lib/savings-reports-loader";
import { monthsEnding, STATUS_LABEL, type ReportStatus } from "@/lib/savings-report-status";
import { requireBillingReader } from "../billing/access";
import { MonthPicker, recentMonths, validPeriod } from "../billing/close/close-ui";
import { ReportsTable } from "./reports-table";

export const dynamic = "force-dynamic";
export const metadata = { title: "Savings reports" };

const CELL: Record<ReportStatus, { bg: string; fg: string; short: string }> = {
  published: { bg: "var(--ok-bg)", fg: "var(--ok-fg)", short: "✓" },
  draft: { bg: "var(--warn-bg)", fg: "var(--warn-fg)", short: "Draft" },
  withdrawn: { bg: "var(--bad-bg)", fg: "var(--bad-fg)", short: "W/d" },
  no_readings: { bg: "var(--surface-sunken)", fg: "var(--text-subtle)", short: "—" },
};

/**
 * Every circuit's monthly savings report, by society (2026-12-03, from the
 * "Admin menu and savings reports" research). Opens on the month just closed
 * — the one being worked — with what still needs someone first; the matrix
 * shows a year at a glance. Publishing and withdrawing stay the circuit
 * report's own acts; this page batches the publish and reads the rest back.
 */
export default async function SavingsReportsPage({ searchParams }: { searchParams: Promise<{ period?: string; view?: string }> }) {
  const gate = await requireBillingReader();
  if (!gate.ok) redirect("/admin");
  const latest = defaultClosePeriod();
  const { period: raw, view } = await searchParams;
  const period = validPeriod(raw, latest);
  const matrix = view === "matrix";
  const canPublish = gate.actor.permissions.includes("manage_pipeline");

  const viewSwitch = (
    <nav className="seg" aria-label="View">
      <Link href={`/admin/savings-reports?period=${period}`} className={!matrix ? "on" : undefined} aria-current={!matrix ? "page" : undefined}>
        Month
      </Link>
      <Link href={`/admin/savings-reports?period=${period}&view=matrix`} className={matrix ? "on" : undefined} aria-current={matrix ? "page" : undefined}>
        12 months
      </Link>
    </nav>
  );

  if (matrix) {
    const months = monthsEnding(latest, 12);
    const rows = await loadReportMatrix(months);
    return (
      <>
        <PageHeader title="Savings reports" subtitle="Each society across the last twelve months — every cell shows its least finished circuit." action={viewSwitch} />
        {rows.length === 0 ? (
          <EmptyState title="No society is billing yet">A society appears here once its billing has started.</EmptyState>
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="tbl tbl-compact min-w-[860px]">
              <thead>
                <tr>
                  <th>Society</th>
                  {months.map((m) => (
                    <th key={m} className="text-center">
                      {monthShort(m)} {m.slice(2, 4)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.societyId}>
                    <td className="font-semibold">{r.societyName}</td>
                    {months.map((m) => {
                      const s = r.cells[m];
                      if (!s) return <td key={m} />;
                      const c = CELL[s];
                      return (
                        <td key={m} className="text-center">
                          <Link
                            href={`/admin/savings-reports?period=${m}`}
                            title={`${monthLabel(m)} · ${STATUS_LABEL[s]}`}
                            className="inline-block min-w-[44px] rounded-md px-1.5 py-0.5 text-[12px] font-semibold"
                            style={{ background: c.bg, color: c.fg }}
                          >
                            {c.short}
                          </Link>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[12.5px] text-[var(--text-muted)]">
          ✓ published · Draft = days on record, not published · W/d = withdrawn with nothing live · — = no counted days. Open a month for its circuits.
        </p>
      </>
    );
  }

  const rows = await loadReportRows(period);
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;

  return (
    <>
      <PageHeader
        title="Savings reports"
        subtitle={`${monthLabel(period)} · every monitored circuit's monthly report, by society. What still needs someone shows first.`}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <MonthPicker period={period} months={recentMonths(latest)} basePath="/admin/savings-reports" />
            {viewSwitch}
          </div>
        }
      />
      {rows.length === 0 ? (
        <EmptyState title="No circuit is being monitored this month">A circuit appears here once its society&rsquo;s billing has started.</EmptyState>
      ) : (
        <>
          <StatRow>
            <Stat label="Published" value={`${count((r) => r.status === "published")} of ${count((r) => r.status !== "no_readings")}`} />
            <Stat label="Not published" value={count((r) => r.status === "draft")} tone={count((r) => r.status === "draft") > 0 ? "warn" : undefined} />
            <Stat label="Changed since published" value={count((r) => r.changed)} tone={count((r) => r.changed) > 0 ? "warn" : undefined} />
            <Stat label="Emailed to society" value={count((r) => r.emailedAt !== null)} />
          </StatRow>
          <ReportsTable
            period={period}
            canPublish={canPublish}
            rows={rows.map((r) => ({
              ...r,
              publishedAt: r.publishedAt?.toISOString() ?? null,
              emailedAt: r.emailedAt?.toISOString() ?? null,
            }))}
          />
        </>
      )}
    </>
  );
}
