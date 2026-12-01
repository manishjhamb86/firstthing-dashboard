"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Eye, FileCheck, FlaskConical, Receipt, Search, Send } from "lucide-react";
import type { BillState, CloseStage, ReportState } from "@/lib/monthly-close";
import { BillChip, EmailChip, ReportChip } from "./close-ui";

type Row = {
  societyId: string;
  name: string;
  location: string;
  report: ReportState;
  reportsPublished: number;
  reportsTotal: number;
  bill: BillState;
  invoiceNumber: string | null;
  invoiceAmount: number | null;
  emailedAt: string | null;
  emailReady: boolean;
  stage: CloseStage;
};

type Filter = "todo" | "all" | CloseStage;

// The list opens on what is still to do; "All" brings the finished months
// back (2026-12-01, user-asked). Each step's chip carries the dot its rows
// are tinted with, so the chips are the key.
const FILTERS: { id: Filter; label: string; dot?: string }[] = [
  { id: "todo", label: "To do" },
  { id: "all", label: "All" },
  { id: "report", label: "Report to publish", dot: "var(--warn-fg)" },
  { id: "bill", label: "Bill to process", dot: "var(--accent)" },
  { id: "email", label: "Ready to email", dot: "var(--ok-fg)" },
  { id: "done", label: "Done" },
];

const inFilter = (f: Filter, stage: CloseStage) => (f === "all" ? true : f === "todo" ? stage !== "done" : stage === f);

const NEXT: Record<CloseStage, string> = {
  report: "Review report",
  bill: "Process bill",
  email: "Email both",
  done: "View",
};

// The button colour system (2026-12-01, designed and approved): fill shows
// how much a click commits — solid changes something, light rehearses,
// outline only opens — colour names the step, and each carries its own icon
// so none is told apart by colour alone. Green is the send, and nothing else.
const NEXT_CLASS: Record<CloseStage, string> = {
  report: "btn-tone-warn",
  bill: "btn-primary",
  email: "btn-tone-ok",
  done: "btn-neutral",
};
const NEXT_ICON: Record<CloseStage, typeof Send> = {
  report: FileCheck,
  bill: Receipt,
  email: Send,
  done: Eye,
};

/** The societies for the month — filter by next step, search by name, open one. */
export function CloseTable({ period, rows }: { period: string; rows: Row[] }) {
  const [filter, setFilter] = useState<Filter>("todo");
  const [q, setQ] = useState("");
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matching = rows.filter((r) => words.every((w) => `${r.name} ${r.location}`.toLowerCase().includes(w)));
  const shown = matching.filter((r) => inFilter(filter, r.stage));

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-4">
        <div role="group" aria-label="Filter by next step" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const n = matching.filter((r) => inFilter(f.id, r.stage)).length;
            const on = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                aria-pressed={on}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold"
                style={on ? { background: "var(--text)", color: "var(--surface)", border: "1px solid var(--text)" } : { background: "var(--surface)", color: "var(--text-muted)", border: "1px solid var(--field-border)" }}
              >
                {f.dot && <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: f.dot }} />}
                {f.id === "done" && <Check size={14} aria-hidden style={{ color: on ? "var(--surface)" : "var(--ok-fg)" }} />}
                {f.label} <span className="num opacity-75">{n}</span>
              </button>
            );
          })}
        </div>
        <label className="flex min-h-[40px] min-w-[220px] items-center gap-2 rounded-[var(--r-md)] border border-[var(--field-border)] px-3">
          <Search size={16} aria-hidden style={{ color: "var(--text-muted)" }} />
          <span className="sr-only">Search societies</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a society" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none" />
        </label>
      </div>

      {shown.length === 0 ? (
        <p className="p-6 text-[var(--text-muted)]">
          {q ? `Nothing matches "${q}".` : filter === "todo" ? "Every society's month is done. Choose All to see them." : "Nothing here."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl" style={{ minWidth: 820 }}>
            <thead>
              <tr>
                <th>Society</th>
                <th>Savings report</th>
                <th>Invoice</th>
                <th>Emailed</th>
                <th style={{ textAlign: "right" }}>Next step</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const href = `/admin/billing/close/${r.societyId}?period=${period}`;
                return (
                  // A row still needing someone is tinted with its next button's
                  // colour; a finished one goes plain and quiet (2026-12-01, designed).
                  <tr key={r.societyId} className={`close-row close-row-${r.stage}`}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        {r.stage === "done" && <Check size={18} strokeWidth={2.5} role="img" aria-label="Done" style={{ color: "var(--ok-fg)", flex: "none" }} />}
                        <div>
                          <Link href={href} className="font-semibold" style={{ color: r.stage === "done" ? "var(--text-muted)" : "var(--text)" }}>
                            {r.name}
                          </Link>
                          <div className="text-[12px] text-[var(--text-muted)]">{r.location}</div>
                        </div>
                      </div>
                    </td>
                    <td><ReportChip state={r.report} published={r.reportsPublished} total={r.reportsTotal} /></td>
                    <td>
                      <BillChip state={r.bill} />
                      {r.invoiceNumber && (
                        <div className="num mt-1 text-[12px] text-[var(--text-muted)]">
                          {r.invoiceNumber}
                          {r.invoiceAmount !== null && ` · ₹${r.invoiceAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`}
                        </div>
                      )}
                    </td>
                    <td><EmailChip emailedAt={r.emailedAt ? new Date(r.emailedAt) : null} ready={r.emailReady} /></td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <div className="inline-flex flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
                        {r.emailReady && !r.emailedAt && (
                          // Test before emailing the society (2026-11-30, user-asked).
                          <Link href={`/admin/billing/close/${r.societyId}/email?period=${period}#test`} className="btn-tone-ok-soft">
                            <FlaskConical size={16} aria-hidden /> Send test
                          </Link>
                        )}
                        <Link href={href} className={NEXT_CLASS[r.stage]} style={{ display: "inline-flex", minHeight: 40, alignItems: "center", gap: 8 }}>
                          {(() => { const Icon = NEXT_ICON[r.stage]; return <Icon size={16} aria-hidden />; })()} {NEXT[r.stage]}
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
