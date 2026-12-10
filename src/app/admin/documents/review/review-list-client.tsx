"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Card, StatusChip, type ChipTone } from "@/components/ui";
import type { ReviewFlag, ReviewState } from "@/lib/document-naming";

export type ReviewRow = {
  id: string;
  fileName: string;
  originalFileName: string | null;
  type: string;
  filedOn: string;
  society: string;
  filedFor: string;
  state: ReviewState;
  read: { society: string; detail: string; failed: boolean } | null;
  flags: ReviewFlag[];
  reviewedBy: string | null;
  reupload: { reason: string; by: string } | null;
};

type View = "todo" | "reupload" | "reviewed" | "all";

const STATE: Record<ReviewState, { label: string; tone: ChipTone }> = {
  not_read: { label: "Not read yet", tone: "neu" },
  ready: { label: "Ready for review", tone: "info" },
  reviewed: { label: "Reviewed", tone: "ok" },
};

const FLAG_TONE: Record<ReviewFlag["kind"], ChipTone> = { society: "bad", date: "warn", unread: "warn", unknown_society: "warn", type: "warn" };

export function ReviewListClient({ rows }: { rows: ReviewRow[] }) {
  const [view, setView] = useState<View>("todo");
  const [q, setQ] = useState("");
  const [onlyMismatch, setOnlyMismatch] = useState(false);

  const counts = {
    todo: rows.filter((r) => r.state !== "reviewed" && !r.reupload).length,
    reupload: rows.filter((r) => r.reupload).length,
    reviewed: rows.filter((r) => r.state === "reviewed").length,
    all: rows.length,
  };
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => {
      if (view === "todo" && (r.state === "reviewed" || r.reupload)) return false;
      if (view === "reupload" && !r.reupload) return false;
      if (view === "reviewed" && r.state !== "reviewed") return false;
      if (onlyMismatch && !r.flags.some((f) => f.kind === "society" || f.kind === "date")) return false;
      const hay = `${r.fileName} ${r.originalFileName ?? ""} ${r.society} ${r.type} ${r.read?.society ?? ""}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [rows, view, q, onlyMismatch]);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
        <div role="tablist" aria-label="Which documents" className="seg">
          {(
            [
              ["todo", "Not reviewed"],
              ["reupload", "Needs a new copy"],
              ["reviewed", "Reviewed"],
              ["all", "All"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={view === id} className={view === id ? "on" : ""} onClick={() => setView(id)}>
              {label} <span className="num opacity-80">{counts[id]}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <label htmlFor="review-q" className="sr-only">
            Search
          </label>
          <input id="review-q" className="field w-56" placeholder="Society, file or type" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border)] px-3 text-[13px]">
            <input type="checkbox" checked={onlyMismatch} onChange={(e) => setOnlyMismatch(e.target.checked)} /> Only mismatches
          </label>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="border-t border-[var(--border-subtle)] px-5 py-8 text-center text-[var(--text-muted)]">
          {view === "todo" && !q && !onlyMismatch ? "Every filed document has been reviewed." : view === "reupload" && !q ? "No document is waiting for a new copy." : "Nothing matches."}
        </p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="tbl min-w-[900px]">
            <thead>
              <tr>
                <th>Document</th>
                <th>Filed under</th>
                <th>What AI read</th>
                <th>Status</th>
                <th className="text-right">Next step</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} style={r.state === "ready" && !r.reupload ? { background: "var(--warn-bg)" } : undefined}>
                  <td>
                    <div className="font-semibold break-all">{r.fileName}</div>
                    <div className="text-[12.5px] text-[var(--text-subtle)]">
                      {r.type} · filed {r.filedOn}
                      {r.originalFileName && r.originalFileName !== r.fileName ? ` · uploaded as ${r.originalFileName}` : ""}
                    </div>
                  </td>
                  <td>
                    <div>{r.society}</div>
                    <div className="text-[12.5px] text-[var(--text-subtle)]">{r.filedFor}</div>
                  </td>
                  <td>
                    {r.read ? (
                      <>
                        <div className={r.read.failed ? "font-semibold text-[var(--warn-fg)]" : r.flags.some((f) => f.kind === "society") ? "font-semibold text-[var(--bad-fg)]" : ""}>
                          {r.read.society}
                        </div>
                        <div className="text-[12.5px] text-[var(--text-subtle)]">{r.read.detail}</div>
                      </>
                    ) : (
                      <div className="text-[var(--text-subtle)]">Not read yet</div>
                    )}
                    {r.flags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {r.flags.map((f) => (
                          <StatusChip key={f.kind} tone={FLAG_TONE[f.kind]}>
                            {f.text}
                          </StatusChip>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    {r.reupload ? (
                      <>
                        <StatusChip tone="bad">Needs a new copy</StatusChip>
                        <div className="mt-1 text-[12.5px] text-[var(--text-subtle)]">
                          {r.reupload.reason} · {r.reupload.by}
                        </div>
                      </>
                    ) : (
                      <>
                        <StatusChip tone={STATE[r.state].tone}>{r.state === "reviewed" ? "✓ Reviewed" : STATE[r.state].label}</StatusChip>
                        <div className="mt-1 text-[12.5px] text-[var(--text-subtle)]">
                          {r.state === "reviewed" ? `On the portal · ${r.reviewedBy}` : `Hidden from ${r.society}`}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="text-right">
                    <Link
                      href={`/admin/documents/review/${r.id}`}
                      className={r.reupload ? "btn-outline whitespace-nowrap" : r.state === "ready" ? "btn-tone-warn whitespace-nowrap" : r.state === "not_read" ? "btn-neutral whitespace-nowrap" : "btn-outline whitespace-nowrap"}
                    >
                      {r.reupload ? "Open" : r.state === "ready" ? "Review" : r.state === "not_read" ? "Review without AI" : "Open"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex justify-between border-t border-[var(--border-subtle)] px-5 py-3 text-[12.5px] text-[var(--text-subtle)]">
        <span>
          Showing {shown.length} of {counts[view]}
        </span>
        <span>Oldest filed first</span>
      </div>
    </Card>
  );
}
