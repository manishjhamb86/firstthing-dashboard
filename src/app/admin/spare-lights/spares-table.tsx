"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SpareBar } from "@/components/spare-lights-ui";
import { formatDate } from "@/lib/format-date";
import type { SpareListRow } from "@/lib/spare-lights-loader";
import { SpareForms } from "@/app/admin/societies/[id]/spares/spare-forms";

type Can = { ops: boolean; mayDo: boolean; today: string };
type Group = "look" | "visit" | "low" | "none" | "fine";

const GROUPS: { id: Group; label: string; tint: string; ink: string }[] = [
  { id: "look", label: "Needs a look", tint: "var(--warn-bg)", ink: "var(--warn-fg)" },
  { id: "visit", label: "Exchange visit open", tint: "var(--warn-bg)", ink: "var(--warn-fg)" },
  { id: "low", label: "Running low", tint: "var(--warn-bg)", ink: "var(--warn-fg)" },
  { id: "none", label: "Not counted yet", tint: "var(--accent-subtle)", ink: "var(--accent)" },
  { id: "fine", label: "Counted, nothing to do", tint: "", ink: "var(--text-muted)" },
];

function groupOf(r: SpareListRow): Group {
  if (r.flags.length > 0) return "look";
  if (r.live) return "visit";
  if (!r.hasEvents) return "none";
  if (r.level !== "routine") return "low";
  return "fine";
}

/** One short place line: the last two parts of an address, not eight lines of it. */
function place(loc: string | null): string {
  if (!loc) return "";
  const parts = loc.split(",").map((s) => s.trim().replace(/\s*\d{6}$/, "")).filter((s) => s && !/^\d{6}$/.test(s) && !/^(uttar pradesh|up \d{6}|india)$/i.test(s));
  return parts.slice(-2).join(", ");
}

/** The all-societies table (2026-12-22): grouped by what each society needs, filtered and searched in place. */
export function SparesTable({ rows, can }: { rows: SpareListRow[]; can: Can }) {
  const [view, setView] = useState<"all" | Group>("all");
  const [q, setQ] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matched = useMemo(
    () => rows.filter((r) => words.every((w) => `${r.societyName} ${r.location ?? ""}`.toLowerCase().includes(w))),
    [rows, words],
  );
  const count = (g: Group) => matched.filter((r) => groupOf(r) === g).length;
  const chips: { id: "all" | Group; label: string; n: number }[] = [
    { id: "all", label: "All", n: matched.length },
    { id: "none", label: "Not counted", n: count("none") },
    { id: "look", label: "Needs a look", n: count("look") },
    { id: "low", label: "Running low", n: count("low") },
    { id: "visit", label: "Visit open", n: count("visit") },
  ];
  const shown = GROUPS.filter((g) => view === "all" || view === g.id)
    .map((g) => ({ ...g, rows: matched.filter((r) => groupOf(r) === g.id).sort((a, b) => a.societyName.localeCompare(b.societyName)) }))
    .filter((g) => g.rows.length > 0);

  return (
    <section aria-label="Societies" className="card p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button key={c.id} type="button" aria-pressed={view === c.id} className={`chip-filter${view === c.id ? " is-on" : ""}`} onClick={() => setView(c.id)}>
              {c.label} · {c.n}
            </button>
          ))}
        </div>
        <label className="flex h-9 min-w-[220px] items-center gap-2 rounded-xl border border-[var(--field-border)] px-3">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="text-[var(--text-subtle)]"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
          <span className="sr-only">Find a society</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a society" className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
        </label>
      </div>

      <div className="relative overflow-x-auto">
        {shown.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13.5px] text-[var(--text-muted)]">No society matches.</p>
        ) : (
          <table className="tbl min-w-[900px]">
            <thead>
              <tr>
                <th>Society</th>
                <th className="text-right">Agreed spares</th>
                <th style={{ width: 230 }}>With the society now</th>
                <th>Level</th>
                <th>Last counted</th>
                <th className="text-right">Next step</th>
              </tr>
            </thead>
            {shown.map((g) => (
              <tbody key={g.id}>
                <tr>
                  <td colSpan={6} className="!py-2 text-[12.5px] font-semibold" style={{ color: g.ink, background: g.tint || undefined }}>
                    {g.label} · {g.rows.length}
                  </td>
                </tr>
                {g.rows.map((r) => (
                  <Row key={r.societyId} r={r} g={g.id} tint={g.tint} can={can} />
                ))}
              </tbody>
            ))}
          </table>
        )}
      </div>
    </section>
  );
}

function Row({ r, g, tint, can }: { r: SpareListRow; g: Group; tint: string; can: Can }) {
  const forms = {
    societyId: r.societyId,
    societyName: r.societyName,
    hasEvents: r.hasEvents,
    working: r.working,
    faulty: r.faulty,
    agreed: r.agreed,
    agreedParts: r.agreedParts,
    today: can.today,
    ops: can.ops,
    mayDo: can.mayDo,
  };
  const flag = r.flags[0]?.kind;
  const primary = flag === "agreed_like_light_count" ? "agreed" : flag === "over_agreed" ? "correct" : !r.hasEvents ? "opening" : r.live ? null : "swap";
  const levelChip = !r.hasEvents
    ? { label: "Not counted", bg: "var(--neu-bg)", fg: "var(--neu-fg)" }
    : flag === "over_agreed"
      ? { label: "Over agreed", bg: "var(--warn-bg)", fg: "var(--warn-fg)" }
      : r.level === "urgent" && flag !== "agreed_like_light_count"
        ? { label: "Urgent", bg: "var(--bad-bg)", fg: "var(--bad-fg)" }
        : r.level === "soon" && flag !== "agreed_like_light_count"
          ? { label: "Running low", bg: "var(--warn-bg)", fg: "var(--warn-fg)" }
          : flag === "agreed_like_light_count"
            ? { label: "Check agreed", bg: "var(--warn-bg)", fg: "var(--warn-fg)" }
            : { label: "Enough", bg: "var(--ok-bg)", fg: "var(--ok-fg)" };

  return (
    <tr id={`row-${r.societyId}`} style={tint ? { background: tint } : undefined} className="scroll-mt-24">
      <td className="max-w-[280px]">
        <Link href={`/admin/societies/${r.societyId}/spares`} className="font-semibold hover:underline">{r.societyName}</Link>
        <div className="truncate text-[12.5px] text-[var(--text-subtle)]" title={r.location ?? undefined}>{place(r.location)}</div>
      </td>
      <td className="text-right">
        <span className="inline-flex items-center gap-1.5">
          <span className="num" style={flag === "agreed_like_light_count" ? { color: "var(--warn-fg)", fontWeight: 600 } : undefined}>{r.agreed != null ? r.agreed.toLocaleString("en-IN") : "—"}</span>
          <SpareForms {...forms} slot="agreed" />
        </span>
      </td>
      <td>
        {r.hasEvents ? (
          <div className="flex flex-col gap-1.5">
            <SpareBar working={r.working} faulty={r.faulty} height={8} />
            <span className="text-[12.5px] text-[var(--text-muted)]"><span className="num">{r.working}</span> working · <span className="num">{r.faulty}</span> faulty</span>
          </div>
        ) : (
          <span className="text-[13px] text-[var(--text-subtle)]">No count on record</span>
        )}
      </td>
      <td>
        <span className="inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-semibold" style={{ background: levelChip.bg, color: levelChip.fg }}>{levelChip.label}</span>
      </td>
      <td className="whitespace-nowrap text-[13.5px]">{r.lastAt ? formatDate(r.lastAt) : <span className="text-[var(--text-subtle)]">Never</span>}</td>
      <td className="text-right">
        <div className="inline-flex items-center justify-end gap-1.5">
          {r.live &&
            (r.live.status === "open" ? (
              <Link href={`/admin/spare-lights/${r.live.id}`} className="btn-tone-warn btn-sm whitespace-nowrap">Take the visit</Link>
            ) : (
              <Link href={`/admin/spare-lights/${r.live.id}`} className="whitespace-nowrap text-[13px] hover:underline">
                {r.live.takenBy ?? "Taken"}
                {r.live.visitOn ? ` · ${formatDate(r.live.visitOn)}` : ""}
              </Link>
            ))}
          <SpareForms {...forms} slot="actions" primary={primary} primaryTone={g === "look" ? "warn" : "accent"} />
        </div>
      </td>
    </tr>
  );
}
