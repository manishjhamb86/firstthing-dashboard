import type { ReactNode } from "react";
import { StatusChip } from "@/components/ui";
import { formatDate } from "@/lib/format-date";
import { SPARE_LEVEL_META, type SpareLevel } from "@/lib/spare-lights";
import type { SpareHistoryRow } from "@/lib/spare-lights-loader";

// Spare lights at societies (2026-12-08): the pieces the portal and the back
// office both show, so the two read the same. Hook-free.

/** Working (accent) beside faulty (amber), each as its share of the two. */
export function SpareBar({ working, faulty, height = 12 }: { working: number; faulty: number; height?: number }) {
  const w = Math.max(0, working);
  const f = Math.max(0, faulty);
  const label = `${w} working, ${f} faulty`;
  if (w + f === 0) {
    return <div role="img" aria-label="No spares on record" className="rounded" style={{ height, background: "var(--neu-bg)" }} />;
  }
  return (
    <div role="img" aria-label={label} className="flex gap-[2px] overflow-hidden rounded" style={{ height }}>
      {w > 0 && <div style={{ flex: w, background: "var(--chart-mark)" }} />}
      {f > 0 && <div style={{ flex: f, background: "var(--chart-mark-alert)" }} />}
    </div>
  );
}

export function SpareLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[var(--text-muted)]">
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--chart-mark)" }} />Working spares</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--chart-mark-alert)" }} />Faulty, waiting to be collected</span>
    </div>
  );
}

export function SpareLevelChip({ level }: { level: SpareLevel }) {
  const m = SPARE_LEVEL_META[level];
  return <StatusChip tone={m.tone}>{m.label}</StatusChip>;
}

const KIND_META: Record<SpareHistoryRow["kind"], { label: string; tone: "ok" | "warn" | "neu" | "info" }> = {
  opening: { label: "Start", tone: "neu" },
  society_swap: { label: "Swapped", tone: "warn" },
  visit: { label: "Visit", tone: "ok" },
  correction: { label: "Correction", tone: "info" },
};

export function describeSpareEvent(r: SpareHistoryRow): string {
  switch (r.kind) {
    case "opening":
      return `${r.workingDelta} spare light${r.workingDelta === 1 ? "" : "s"} on record at the start`;
    case "society_swap":
      return `${r.faultyDelta} faulty light${r.faultyDelta === 1 ? "" : "s"} replaced with spares`;
    case "visit":
      return `Exchange visit: ${r.workingDelta} given, ${-r.faultyDelta} collected`;
    case "correction":
      return `Count corrected (working ${r.workingDelta >= 0 ? "+" : ""}${r.workingDelta}, faulty ${r.faultyDelta >= 0 ? "+" : ""}${r.faultyDelta})`;
  }
}

/** The ledger, newest first. `gatePass` renders the link for a row's exchange. */
export function SpareHistoryList({ rows, gatePass, empty }: { rows: SpareHistoryRow[]; gatePass?: (r: SpareHistoryRow) => ReactNode; empty: ReactNode }) {
  if (rows.length === 0) return <div className="px-4 py-6 text-[13.5px] text-[var(--text-subtle)]">{empty}</div>;
  return (
    <ul className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
      {rows.map((r) => {
        const m = KIND_META[r.kind];
        const extra = [r.area, r.replacedBy ? `by ${r.replacedBy}` : null, r.reason, r.note].filter(Boolean).join(" · ");
        return (
          <li key={r.id} className="flex gap-3 px-4 py-3">
            <span className="shrink-0 pt-0.5"><StatusChip tone={m.tone}>{m.label}</StatusChip></span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{describeSpareEvent(r)}</p>
              {extra && <p className="text-[12.5px] text-[var(--text-muted)]">{extra}</p>}
              <p className="text-[12.5px] text-[var(--text-subtle)]">
                {formatDate(r.occurredAt)}
                {r.by ? ` · ${r.by}${r.byPortal ? " (society)" : ""}` : ""} · after: <span className="num">{r.workingAfter}</span> working, <span className="num">{r.faultyAfter}</span> faulty
              </p>
              {gatePass && r.exchange && gatePass(r)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
