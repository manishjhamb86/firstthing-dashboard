"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { StatusChip, type ChipTone } from "@/components/ui";
import { formatDate } from "@/lib/format-date";
import { STATUS_LABEL, type ReportStatus } from "@/lib/savings-report-status";
import type { SavingsAgainst } from "@/lib/savings-baseline";
import { publishReports } from "./actions";

type Row = {
  societyId: string;
  societyName: string;
  location: string;
  circuitId: string;
  circuitName: string;
  status: ReportStatus;
  liveVersion: number | null;
  liveReportId: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  savingsPct: number | null;
  averageKwh: number | null;
  basis: SavingsAgainst;
  countedDays: number;
  daysInMonth: number;
  changed: boolean;
  emailedAt: string | null;
  attention: string | null;
};

type StatusFilter = "attention" | "all" | ReportStatus;
const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "attention", label: "Needs attention" },
  { id: "all", label: "All" },
  { id: "draft", label: "Not published" },
  { id: "published", label: "Published" },
  { id: "withdrawn", label: "Withdrawn" },
  { id: "no_readings", label: "No readings" },
];
const TONE: Record<ReportStatus, ChipTone> = { published: "ok", draft: "warn", withdrawn: "bad", no_readings: "neu" };

const inFilter = (f: StatusFilter, r: Row) => (f === "all" ? true : f === "attention" ? r.attention !== null : r.status === f);
const publishable = (r: Row) => r.status === "draft" || r.status === "withdrawn" || (r.status === "published" && r.changed);

function readUrl(): { status: StatusFilter | null; society: string; basis: string; q: string } {
  if (typeof window === "undefined") return { status: null, society: "", basis: "", q: "" };
  const p = new URLSearchParams(window.location.search);
  const s = p.get("status") as StatusFilter | null;
  return { status: s && FILTERS.some((f) => f.id === s) ? s : null, society: p.get("society") ?? "", basis: p.get("basis") ?? "", q: p.get("q") ?? "" };
}

export function ReportsTable({ rows, period, canPublish }: { rows: Row[]; period: string; canPublish: boolean }) {
  const router = useRouter();
  const anyAttention = rows.some((r) => r.attention);
  const [status, setStatus] = useState<StatusFilter>(anyAttention ? "attention" : "all");
  const [society, setSociety] = useState("");
  const [basis, setBasis] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, start] = useTransition();
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  // Filters live in the address so a view can be shared and survives a
  // reload; read once after mount (the server render has no URL).
  useEffect(() => {
    const u = readUrl();
    /* eslint-disable react-hooks/set-state-in-effect */
    if (u.status) setStatus(u.status);
    setSociety(u.society);
    setBasis(u.basis);
    setQ(u.q);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const set = (k: string, v: string, dflt = "") => (v && v !== dflt ? p.set(k, v) : p.delete(k));
    set("status", status, anyAttention ? "attention" : "all");
    set("society", society);
    set("basis", basis);
    set("q", q);
    const qs = p.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, [status, society, basis, q, anyAttention]);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matchesRest = (r: Row) =>
    (!society || r.societyId === society) &&
    (!basis || r.basis === basis) &&
    words.every((w) => `${r.societyName} ${r.location} ${r.circuitName}`.toLowerCase().includes(w));
  const shown = rows.filter((r) => matchesRest(r) && inFilter(status, r));
  const groupMap = new Map<string, Row[]>();
  for (const r of shown) groupMap.set(r.societyId, [...(groupMap.get(r.societyId) ?? []), r]);
  const groups = [...groupMap.values()];
  const societies = useMemo(() => [...new Map(rows.map((r) => [r.societyId, r.societyName])).entries()], [rows]);

  const chosen = rows.filter((r) => picked.has(r.circuitId));
  const toPublish = chosen.filter(publishable);
  const toDownload = chosen.filter((r) => r.liveReportId);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const publish = () =>
    start(async () => {
      setNotice(null);
      const r = await publishReports(toPublish.map((x) => ({ circuitId: x.circuitId, month: period })));
      if ("error" in r) return setNotice({ tone: "bad", text: r.error });
      const ok = r.outcomes.filter((o) => o.ok).length;
      const failed = r.outcomes.filter((o) => !o.ok);
      setNotice({
        tone: failed.length ? "bad" : "ok",
        text: `${ok} published.${failed.length ? ` ${failed.length} not: ${failed.map((f) => `${rows.find((x) => x.circuitId === f.circuitId)?.circuitName} — ${f.message}`).join("; ")}` : ""}`,
      });
      setPicked(new Set());
      router.refresh();
    });

  const reportHref = (r: Row) => `/admin/societies/${r.societyId}/circuits/${r.circuitId}/reports/monthly?month=${period}`;
  const counts = (f: StatusFilter) => rows.filter((r) => matchesRest(r) && inFilter(f, r)).length;

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <nav className="seg" aria-label="Status">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={status === f.id ? "on" : undefined} aria-pressed={status === f.id} onClick={() => setStatus(f.id)}>
              {f.label}<span className="num ml-1.5 opacity-70">{counts(f.id)}</span>
            </button>
          ))}
        </nav>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search societies and circuits</span>
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" aria-hidden="true" />
          <input className="field pl-8" placeholder="Search society or circuit" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="field field-auto" aria-label="Society" value={society} onChange={(e) => setSociety(e.target.value)}>
          <option value="">All societies</option>
          {societies.map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
        <select className="field field-auto" aria-label="Measured against" value={basis} onChange={(e) => setBasis(e.target.value)}>
          <option value="">Any basis</option>
          <option value="benchmark">Benchmark consumption</option>
          <option value="theoretical">Theoretical consumption</option>
          <option value="agreement">As per agreement</option>
        </select>
      </div>

      {(chosen.length > 0 || notice) && (
        <div className="card flex flex-wrap items-center gap-3 p-3" role="status">
          {chosen.length > 0 && (
            <>
              <span className="text-[13.5px] font-semibold">{chosen.length} chosen</span>
              {canPublish && (
                <button type="button" className="btn-primary" disabled={busy || toPublish.length === 0} onClick={publish}>
                  {busy ? "Publishing…" : `Publish ${toPublish.length} report${toPublish.length === 1 ? "" : "s"}`}
                </button>
              )}
              {toDownload.length > 0 ? (
                <a className="btn-secondary" href={`/admin/savings-reports/pdf?ids=${toDownload.map((r) => r.liveReportId).join(",")}`}>
                  Download {toDownload.length} PDF{toDownload.length === 1 ? "" : "s"}
                </a>
              ) : (
                <span className="text-[12.5px] text-[var(--text-muted)]">Only published reports can be downloaded.</span>
              )}
              <button type="button" className="text-[13px] font-semibold text-[var(--accent)]" onClick={() => setPicked(new Set())}>
                Clear
              </button>
            </>
          )}
          {notice && <p className="w-full text-[13px]" style={{ color: notice.tone === "ok" ? "var(--ok-fg)" : "var(--bad-fg)" }}>{notice.text}</p>}
        </div>
      )}

      {groups.length === 0 ? (
        <div className="card p-6 text-[14px] text-[var(--text-muted)]">
          Nothing in this view.{status !== "all" && <> <button type="button" className="font-semibold text-[var(--accent)]" onClick={() => setStatus("all")}>Show all</button></>}
        </div>
      ) : (
        groups.map((g) => {
          const ids = g.map((r) => r.circuitId);
          const allOn = ids.every((id) => picked.has(id));
          return (
            <section key={g[0].societyId} className="card overflow-hidden p-0" aria-label={g[0].societyName}>
              <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3" style={{ borderColor: "var(--border)" }}>
                <input
                  type="checkbox"
                  aria-label={`Choose every circuit of ${g[0].societyName}`}
                  checked={allOn}
                  onChange={() => setPicked((s) => { const n = new Set(s); for (const id of ids) { if (allOn) n.delete(id); else n.add(id); } return n; })}
                />
                <Link href={`/admin/societies/${g[0].societyId}/reports?period=${period}`} className="text-[14.5px] font-bold hover:underline">
                  {g[0].societyName}
                </Link>
                <span className="text-[12.5px] text-[var(--text-subtle)]">{g[0].location}</span>
                {g[0].emailedAt && <StatusChip tone="ok">Emailed {formatDate(g[0].emailedAt)}</StatusChip>}
              </header>
              <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
                {g.map((r) => (
                  <li key={r.circuitId} className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 px-4 py-3 md:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1.3fr)_auto] md:items-center">
                    <input type="checkbox" className="mt-1 md:mt-0" aria-label={`Choose ${r.circuitName}`} checked={picked.has(r.circuitId)} onChange={() => toggle(r.circuitId)} />
                    <div className="min-w-0">
                      <Link href={reportHref(r)} className="font-semibold hover:underline">{r.circuitName}</Link>
                      {r.attention && <p className="text-[12.5px] text-[var(--warn-fg)]">{r.attention}</p>}
                    </div>
                    <div className="col-start-2 flex flex-wrap items-center gap-1.5 md:col-start-auto">
                      <StatusChip tone={TONE[r.status]}>{r.status === "published" ? `Published v${r.liveVersion}` : STATUS_LABEL[r.status]}</StatusChip>
                      {r.changed && <StatusChip tone="warn">Changed since v{r.liveVersion}</StatusChip>}
                    </div>
                    <div className="col-start-2 text-[13px] md:col-start-auto">
                      {r.savingsPct === null ? (
                        <span className="text-[var(--text-subtle)]">—</span>
                      ) : (
                        <>
                          <span className="num font-semibold">{r.savingsPct.toFixed(2)}%</span>
                          <span className="text-[var(--text-subtle)]"> saved</span>
                        </>
                      )}
                    </div>
                    <div className="col-start-2 text-[12.5px] text-[var(--text-muted)] md:col-start-auto">
                      {r.countedDays} of {r.daysInMonth} days · {r.basis === "agreement" ? "as per agreement" : r.basis}
                    </div>
                    <div className="col-start-2 text-[12.5px] text-[var(--text-muted)] md:col-start-auto">
                      {r.publishedAt ? `${formatDate(r.publishedAt)}${r.publishedBy ? ` · ${r.publishedBy}` : ""}` : "—"}
                    </div>
                    <div className="col-start-2 flex gap-3 text-[13px] font-semibold md:col-start-auto">
                      <Link href={reportHref(r)} className="text-[var(--accent)]">
                        {publishable(r) && canPublish ? "Review & publish" : "Open"}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
      <p className="text-[12.5px] text-[var(--text-muted)]">
        A report is built from the readings each time it opens; publishing freezes a version for the society. Withdraw a version from its report page. The month&rsquo;s email goes from Monthly close.
      </p>
    </div>
  );
}
