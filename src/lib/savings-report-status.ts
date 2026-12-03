/**
 * The Savings reports library's status rules (2026-12-03, from the "Admin
 * menu and savings reports" research). Pure, so the list, the matrix and the
 * tests read one rule.
 *
 * A circuit-month is in exactly one state:
 * - "no_readings": the circuit is being monitored but holds no counted day
 *   in the month — there is nothing a report could say yet;
 * - "draft": it has counted days and nothing is published (the report is
 *   built live from the readings, so "draft" means "not published", never a
 *   saved draft);
 * - "published": a version is live on the society's portal;
 * - "withdrawn": every published version was withdrawn and none is live.
 *
 * Two badges sit beside a published report: "changed" (the figures the report
 * would show now differ from the live version) and "emailed" (the month's
 * close email went after that version was published).
 */
export type ReportStatus = "no_readings" | "draft" | "published" | "withdrawn";

export type ReportStatusInput = {
  countedDays: number;
  /** Version numbers of every published row for the circuit-month, with whether each was withdrawn. */
  versions: { version: number; voided: boolean }[];
};

export function reportStatus(i: ReportStatusInput): { status: ReportStatus; liveVersion: number | null } {
  const live = i.versions.filter((v) => !v.voided).sort((a, b) => b.version - a.version)[0];
  if (live) return { status: "published", liveVersion: live.version };
  if (i.versions.length > 0) return { status: "withdrawn", liveVersion: null };
  return { status: i.countedDays > 0 ? "draft" : "no_readings", liveVersion: null };
}

/** What a row needs from someone, in words; null = nothing. */
export function needsAttention(status: ReportStatus, changed: boolean): string | null {
  if (status === "draft") return "Not published yet";
  if (status === "withdrawn") return "Withdrawn — nothing on the portal";
  if (status === "published" && changed) return "Figures changed since it was published";
  return null;
}

/** Worst first — the matrix shows a society-month by its worst circuit. */
const SEVERITY: Record<ReportStatus, number> = { withdrawn: 3, draft: 2, no_readings: 1, published: 0 };

export function worstStatus(statuses: ReportStatus[]): ReportStatus | null {
  if (statuses.length === 0) return null;
  return [...statuses].sort((a, b) => SEVERITY[b] - SEVERITY[a])[0];
}

export const STATUS_LABEL: Record<ReportStatus, string> = {
  no_readings: "No readings",
  draft: "Not published",
  published: "Published",
  withdrawn: "Withdrawn",
};

/** The last `count` months ending at `latest` (YYYY-MM), oldest first. */
export function monthsEnding(latest: string, count: number): string[] {
  const y = Number(latest.slice(0, 4));
  const m = Number(latest.slice(5, 7));
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}
