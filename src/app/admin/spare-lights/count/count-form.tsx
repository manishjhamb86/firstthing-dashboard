"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setOpeningBalances } from "../actions";

type Row = { societyId: string; name: string; location: string | null; agreed: number | null };

function place(loc: string | null): string {
  if (!loc) return "";
  const parts = loc.split(",").map((s) => s.trim().replace(/\s*\d{6}$/, "")).filter((s) => s && !/^\d{6}$/.test(s) && !/^(uttar pradesh|up \d{6}|india)$/i.test(s));
  return parts.slice(-2).join(", ");
}

export function CountSeveralForm({ rows, today }: { rows: Row[]; today: string }) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const filled = rows.filter((r) => (counts[r.societyId] ?? "") !== "");
  const fillAgreed = () =>
    setCounts((c) => {
      const next = { ...c };
      for (const r of rows) if (r.agreed != null && (next[r.societyId] ?? "") === "") next[r.societyId] = String(r.agreed);
      return next;
    });

  function save() {
    setMsg(null);
    setErrors({});
    start(async () => {
      const res = await setOpeningBalances({ date, rows: filled.map((r) => ({ societyId: r.societyId, count: Number(counts[r.societyId]), note: notes[r.societyId] ?? "" })) });
      if (res.error) return setMsg({ tone: "bad", text: res.error });
      const failed = res.failed ?? [];
      setErrors(Object.fromEntries(failed.map((f) => [f.societyId, f.error])));
      setMsg(
        failed.length
          ? { tone: "bad", text: `${res.saved} saved. ${failed.length} not saved — see the rows marked below.` }
          : { tone: "ok", text: `${res.saved} count${res.saved === 1 ? "" : "s"} saved.` },
      );
      // The saved rows leave this screen (they are counted now); failed ones stay with their message.
      setCounts((c) => Object.fromEntries(Object.entries(c).filter(([id]) => failed.some((f) => f.societyId === id))));
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5 pb-24">
      <section aria-label="Fill every row" className="flex flex-wrap items-end gap-4 rounded-[18px] border border-[var(--accent-line)] bg-[var(--accent-subtle)] px-5 py-4">
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Counted on, for every row</span>
          <input type="date" className="field field-auto" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button type="button" className="btn-outline" onClick={fillAgreed}>Fill empty rows with the agreed figure</button>
        <span className="min-w-[220px] flex-1 text-[12.5px] text-[var(--text-muted)]">Use it when the spares were handed over in full at installation. Change any row that differs.</span>
      </section>

      {msg && (
        <p role="status" className="rounded-xl px-4 py-3 text-[13.5px]" style={{ background: `var(--${msg.tone}-bg)`, color: `var(--${msg.tone}-fg)`, border: `1px solid var(--${msg.tone}-line)` }}>
          {msg.text}
        </p>
      )}

      <section aria-label="Societies to count" className="card overflow-x-auto p-0">
        <table className="tbl min-w-[820px]">
          <thead>
            <tr>
              <th>Society</th>
              <th className="text-right">Agreed spares</th>
              <th style={{ width: 160 }}>Working spares</th>
              <th>Note (optional)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const v = counts[r.societyId] ?? "";
              const off = v !== "" && r.agreed != null && Number(v) !== r.agreed;
              return (
                <tr key={r.societyId} style={v !== "" ? { background: "var(--ok-bg)" } : undefined}>
                  <td>
                    <div className="font-semibold">{r.name}</div>
                    <div className="text-[12.5px] text-[var(--text-subtle)]">{place(r.location)}</div>
                    {errors[r.societyId] && <div role="alert" className="mt-1 text-[12.5px]" style={{ color: "var(--bad-fg)" }}>{errors[r.societyId]}</div>}
                  </td>
                  <td className="num text-right">{r.agreed != null ? r.agreed.toLocaleString("en-IN") : "—"}</td>
                  <td>
                    <input
                      inputMode="numeric"
                      aria-label={`Working spares at ${r.name}`}
                      placeholder="—"
                      className="field num"
                      value={v}
                      onChange={(e) => setCounts((c) => ({ ...c, [r.societyId]: e.target.value.replace(/\D/g, "") }))}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Note for ${r.name}`}
                      className="field"
                      value={notes[r.societyId] ?? ""}
                      placeholder={off ? `${Math.abs(Number(v) - (r.agreed ?? 0))} ${Number(v) < (r.agreed ?? 0) ? "fewer" : "more"} than agreed — say why` : "e.g. counted at the December visit"}
                      onChange={(e) => setNotes((n) => ({ ...n, [r.societyId]: e.target.value }))}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-[var(--chrome)] px-5 py-3.5 text-[var(--chrome-text)] shadow-[var(--e2)]">
        <span>
          <strong className="num">{filled.length}</strong> of {rows.length} rows filled
          {rows.length - filled.length > 0 ? ` · ${rows.length - filled.length} left empty will be skipped` : ""}
        </span>
        <span className="flex gap-2.5">
          <Link href="/admin/spare-lights" className="btn-neutral">Done</Link>
          <button type="button" className="btn-primary" disabled={pending || filled.length === 0} onClick={save}>
            {pending ? "Saving…" : `Save ${filled.length} count${filled.length === 1 ? "" : "s"}`}
          </button>
        </span>
      </div>
    </div>
  );
}
