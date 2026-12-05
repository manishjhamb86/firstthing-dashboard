import { db } from "@/lib/db";
import type { SavingsAgainst } from "@/lib/savings-baseline";
import { circuitName } from "@/lib/circuit-label";
import { circuitMonitoringStart } from "@/lib/monitoring-projection";
import { periodBounds } from "@/lib/invoice-month-loader";
import { loadSocietyStandings } from "@/lib/society-standing-loader";
import { needsAttention, reportStatus, worstStatus, type ReportStatus } from "@/lib/savings-report-status";
import {
  buildMonthlySnapshot,
  loadCircuitReport,
  sameSnapshot,
  type SavingsReportSnapshot,
} from "@/app/admin/societies/[id]/circuits/[circuitId]/reports/report-data";

/**
 * The Savings reports library's reads (2026-12-03). Every monitored circuit of
 * a billing society, one month at a time, with where its monthly report
 * stands — or, for the matrix, every society across twelve months.
 *
 * A circuit is in the list once its monitoring has started by the month's
 * end (the same start the monthly report counts days from). Its days are the
 * counted (not excluded) days on or after that start.
 */

export type ReportRow = {
  societyId: string;
  societyName: string;
  location: string;
  circuitId: string;
  circuitName: string;
  status: ReportStatus;
  liveVersion: number | null;
  liveReportId: string | null;
  publishedAt: Date | null;
  publishedBy: string | null;
  /** The figures the report shows — the live version's, else what it would show now. */
  savingsPct: number | null;
  averageKwh: number | null;
  basis: SavingsAgainst;
  countedDays: number;
  daysInMonth: number;
  changed: boolean;
  emailedAt: Date | null;
  attention: string | null;
};

type CircuitMeta = { id: string; name: string; societyId: string; societyName: string; location: string; savingsAgainst: SavingsAgainst; start: Date | null };

async function billingCircuits(onlySocietyId?: string): Promise<CircuitMeta[]> {
  const standings = await loadSocietyStandings();
  // One society's own tab shows its circuits whatever its standing.
  const ids = onlySocietyId ? [onlySocietyId] : [...standings.entries()].filter(([, s]) => s.standing === "active" || s.standing === "suspended").map(([id]) => id);
  if (ids.length === 0) return [];
  const circuits = await db.circuit.findMany({
    where: { societyId: { in: ids }, voidedAt: null },
    orderBy: [{ society: { name: "asc" } }, { createdAt: "asc" }],
    select: { id: true, name: true, savingsAgainst: true, society: { select: { id: true, name: true, location: true } } },
  });
  return Promise.all(
    circuits.map(async (c) => ({
      id: c.id,
      name: circuitName(c),
      societyId: c.society.id,
      societyName: c.society.name,
      location: c.society.location,
      savingsAgainst: c.savingsAgainst,
      start: await circuitMonitoringStart(c.id),
    })),
  );
}

/** Counted days per circuit per month (YYYY-MM), on or after each circuit's monitoring start. */
async function countedDays(circuits: CircuitMeta[], from: Date, to: Date): Promise<Map<string, Map<string, number>>> {
  const out = new Map<string, Map<string, number>>();
  if (circuits.length === 0) return out;
  const starts = new Map(circuits.map((c) => [c.id, c.start]));
  const rows = await db.meterReading.findMany({
    where: { circuitId: { in: circuits.map((c) => c.id) }, date: { gte: from, lt: to }, excludedAt: null },
    select: { circuitId: true, date: true },
  });
  for (const r of rows) {
    const start = starts.get(r.circuitId);
    if (!start || r.date.getTime() < start.getTime()) continue;
    const p = r.date.toISOString().slice(0, 7);
    const m = out.get(r.circuitId) ?? new Map<string, number>();
    m.set(p, (m.get(p) ?? 0) + 1);
    out.set(r.circuitId, m);
  }
  return out;
}

async function limited<T, R>(items: T[], n: number, f: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await f(items[k]);
      }
    }),
  );
  return out;
}

export async function loadReportRows(period: string, onlySocietyId?: string): Promise<ReportRow[]> {
  const { from, to } = periodBounds(period);
  const all = await billingCircuits(onlySocietyId);
  const circuits = all.filter((c) => c.start !== null && c.start.getTime() < to.getTime());
  const ids = circuits.map((c) => c.id);
  const [days, published, emails] = await Promise.all([
    countedDays(circuits, from, to),
    db.publishedSavingsReport.findMany({
      where: { circuitId: { in: ids }, period },
      orderBy: { version: "desc" },
      select: { id: true, circuitId: true, version: true, voidedAt: true, publishedAt: true, snapshot: true, publishedBy: { select: { name: true, email: true } } },
    }),
    db.monthlyCloseEmail.findMany({
      where: { societyId: { in: [...new Set(circuits.map((c) => c.societyId))] }, period },
      orderBy: { sentAt: "desc" },
      select: { societyId: true, sentAt: true },
    }),
  ]);
  const daysInMonth = Math.round((to.getTime() - from.getTime()) / 86_400_000);

  return limited(circuits, 4, async (c): Promise<ReportRow> => {
    const versions = published.filter((p) => p.circuitId === c.id);
    const counted = days.get(c.id)?.get(period) ?? 0;
    const { status, liveVersion } = reportStatus({ countedDays: counted, versions: versions.map((v) => ({ version: v.version, voided: v.voidedAt !== null })) });
    const live = versions.find((v) => v.version === liveVersion) ?? null;

    // What the report would show now — for a draft's figures, and to say
    // whether a published version has gone out of date.
    let current: SavingsReportSnapshot | null = null;
    if (counted > 0) {
      const report = await loadCircuitReport(c.id);
      if (report) current = await buildMonthlySnapshot(report, period);
    }
    const liveSnap = (live?.snapshot ?? null) as SavingsReportSnapshot | null;
    const changed = liveSnap !== null && current !== null && !sameSnapshot(liveSnap, current);
    const shown = liveSnap ?? current;
    const email = emails.find((e) => e.societyId === c.societyId) ?? null;
    return {
      societyId: c.societyId,
      societyName: c.societyName,
      location: c.location,
      circuitId: c.id,
      circuitName: c.name,
      status,
      liveVersion,
      liveReportId: live?.id ?? null,
      publishedAt: live?.publishedAt ?? null,
      publishedBy: live ? (live.publishedBy.name ?? live.publishedBy.email) : null,
      savingsPct: shown?.summary.savingsPct ?? null,
      averageKwh: shown?.summary.averageKwh ?? null,
      basis: shown?.savingsAgainst ?? c.savingsAgainst,
      countedDays: liveSnap ? liveSnap.days.filter((d) => !d.excluded).length : counted,
      daysInMonth,
      changed,
      emailedAt: live && email && email.sentAt.getTime() >= live.publishedAt.getTime() ? email.sentAt : null,
      attention: needsAttention(status, changed),
    };
  });
}

export type MatrixRow = { societyId: string; societyName: string; cells: Record<string, ReportStatus | null> };

/** Each society across `months`, each cell its worst circuit's status (no "changed" check — that needs each report rebuilt). */
export async function loadReportMatrix(months: string[], onlySocietyId?: string): Promise<MatrixRow[]> {
  const from = periodBounds(months[0]).from;
  const to = periodBounds(months[months.length - 1]).to;
  const circuits = await billingCircuits(onlySocietyId);
  const ids = circuits.map((c) => c.id);
  const [days, published] = await Promise.all([
    countedDays(circuits, from, to),
    db.publishedSavingsReport.findMany({ where: { circuitId: { in: ids }, period: { in: months } }, select: { circuitId: true, period: true, version: true, voidedAt: true } }),
  ]);
  const societies = new Map<string, MatrixRow>();
  for (const c of circuits) {
    const row = societies.get(c.societyId) ?? { societyId: c.societyId, societyName: c.societyName, cells: {} };
    societies.set(c.societyId, row);
  }
  for (const s of societies.values()) {
    for (const m of months) {
      const end = periodBounds(m).to;
      const statuses = circuits
        .filter((c) => c.societyId === s.societyId && c.start !== null && c.start.getTime() < end.getTime())
        .map(
          (c) =>
            reportStatus({
              countedDays: days.get(c.id)?.get(m) ?? 0,
              versions: published.filter((p) => p.circuitId === c.id && p.period === m).map((p) => ({ version: p.version, voided: p.voidedAt !== null })),
            }).status,
        );
      s.cells[m] = worstStatus(statuses);
    }
  }
  return [...societies.values()];
}
