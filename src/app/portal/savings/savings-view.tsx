"use client";

import { useState } from "react";
import { Droplets, Zap } from "lucide-react";
import type { SavingsPeriod, SavingsSeries } from "@/lib/portal-savings";

const PERIODS: { key: SavingsPeriod; label: string; long: string }[] = [
  { key: "hour", label: "Hour", long: "the latest day, by hour" },
  { key: "day", label: "Day", long: "the last 30 days" },
  { key: "month", label: "Month", long: "this year, by month" },
  { key: "overall", label: "Overall", long: "since FirsThing started" },
];

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: n >= 1000 ? 0 : 2, maximumFractionDigits: n >= 1000 ? 0 : 2 })}`;
const pct = (n: number | null) => (n === null ? "—" : `${n.toFixed(2)}%`);
const kwh = (n: number) => Math.round(n).toLocaleString("en-IN");

type Series = Partial<Record<SavingsPeriod, SavingsSeries>>;

/** The Savings tab: one period switch, a combined total, then electricity and water. */
export function SavingsView({ elec, water, lights, waterSince }: { elec: Series | null; water: Series | null; lights: number; waterSince: string | null }) {
  const available = PERIODS.filter((p) => elec?.[p.key] || water?.[p.key]);
  const [period, setPeriod] = useState<SavingsPeriod>(available.find((p) => p.key === "day")?.key ?? available[0]?.key ?? "day");
  const e = elec?.[period] ?? null;
  const w = water?.[period] ?? null;

  if (available.length === 0) {
    return (
      <div className="card p-6 text-[14px] text-[var(--text-muted)]">
        Your savings appear here once the first readings or bill are in.
      </div>
    );
  }

  const total = (e?.savedValue ?? 0) + (w?.savedValue ?? 0);
  const elecShare = total > 0 ? Math.round(((e?.savedValue ?? 0) / total) * 100) : 0;
  const long = PERIODS.find((p) => p.key === period)!.long;

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-4">
      <div role="tablist" aria-label="Show savings by" className="grid grid-cols-4 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
        {PERIODS.map((p) => {
          const on = p.key === period;
          const can = available.some((a) => a.key === p.key);
          return (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={on}
              disabled={!can}
              onClick={() => setPeriod(p.key)}
              className={`min-h-[40px] rounded-full text-[13.5px] font-semibold transition ${
                on ? "bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--e-btn)]" : "text-[var(--text-muted)] disabled:opacity-40"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <section aria-label="Total saved" className="rounded-[18px] bg-[#1c2434] p-5 text-[#f2f6fc] shadow-[var(--e1)]">
        <p className="text-[12.5px] text-[#9db0cc]">Saved with FirsThing · {long}</p>
        <p className="num mt-2 text-[34px] font-bold leading-none tracking-[-0.02em]">{inr(total)}</p>
        {e && w && (
          <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-[#263043]" aria-hidden="true">
            <div style={{ width: `${elecShare}%`, background: "#849dff" }} />
            <div style={{ width: `${100 - elecShare}%`, background: "#2fc4ae" }} />
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {elec && (
            <TotalSide colour="#849dff" label="Electricity" amount={e ? inr(e.savedValue) : "—"} sub={e ? `${pct(e.pct)} saved` : "not shown by this period"} />
          )}
          {water && (
            <TotalSide colour="#2fc4ae" label="Pump room" amount={w ? inr(w.savedValue) : "—"} sub={w ? `${pct(w.pct)} saved` : "no hourly readings"} />
          )}
        </div>
      </section>

      {elec && (
        <ServiceCard
          key={`e-${period}`}
          icon={<Zap size={18} aria-hidden="true" />}
          tone="elec"
          title="Electricity"
          subtitle={lights > 0 ? `LED lighting · ${lights.toLocaleString("en-IN")} lights` : "LED lighting"}
          pctCaption="of what the old lights used"
          series={e}
          empty={period === "hour" ? "No hour-by-hour readings from your meters yet." : "No figures for this period yet."}
        />
      )}
      {water && (
        <ServiceCard
          key={`w-${period}`}
          icon={<Droplets size={18} aria-hidden="true" />}
          tone="water"
          title="Pump room savings"
          subtitle={waterSince ? "Electricity saved by pump automation" : "Electricity saved by the pump room"}
          pctCaption="less electricity per kilolitre pumped"
          series={w}
          empty={period === "hour" ? "The pump room sends one report a day, so there's no hour-by-hour view." : "No figures for this period yet."}
        />
      )}

      <section className="card p-4">
        <h2 className="text-[13.5px] font-bold">How we work this out</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--text-muted)]">
          {elec && "Electricity: by hour and day, what your old lights used against what the new ones use, from the meter, for all your lights; by month and overall, your released bills. "}
          {water && "Water: the pump room's electricity per kilolitre before automation, against each day's."}
        </p>
      </section>
    </div>
  );
}

function TotalSide({ colour, label, amount, sub }: { colour: string; label: string; amount: string; sub: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="flex items-center gap-1.5 text-[12.5px] text-[#9db0cc]">
        <span className="size-2 rounded-full" style={{ background: colour }} />
        {label}
      </span>
      <span className="num text-[16px] font-semibold">{amount}</span>
      <span className="text-xs text-[#9db0cc]">{sub}</span>
    </div>
  );
}

const TONES = {
  elec: { soft: "var(--accent-subtle)", ink: "var(--accent)", bar: "var(--chart-mark)", barSoft: "var(--accent-line)" },
  water: { soft: "var(--cyan-bg)", ink: "var(--cyan-fg)", bar: "var(--chart-mark-2)", barSoft: "var(--cyan-line)" },
} as const;

function ServiceCard({
  icon,
  tone,
  title,
  subtitle,
  pctCaption,
  series,
  empty,
}: {
  icon: React.ReactNode;
  tone: keyof typeof TONES;
  title: string;
  subtitle: string;
  pctCaption: string;
  series: SavingsSeries | null;
  empty: string;
}) {
  const t = TONES[tone];
  const bars = series?.bars ?? [];
  const [sel, setSel] = useState(Math.max(0, bars.length - 1));
  const max = Math.max(1, ...bars.map((b) => b.savedValue || b.savedKwh));
  const useValue = bars.some((b) => b.savedValue > 0);
  const s = bars[sel];
  return (
    <section aria-label={`${title} savings`} className="card flex flex-col gap-3.5 p-[18px]">
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-xl" style={{ background: t.soft, color: t.ink }}>
          {icon}
        </span>
        <div>
          <h2 className="text-[15px] font-bold">{title}</h2>
          <p className="text-[12.5px] text-[var(--text-subtle)]">{subtitle}</p>
        </div>
      </div>

      {!series || bars.length === 0 ? (
        <p className="rounded-xl bg-[var(--surface-sunken)] p-4 text-[13px] text-[var(--text-muted)]">{empty}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1 rounded-xl p-3" style={{ background: t.soft }}>
              <span className="lbl" style={{ color: t.ink }}>Saved</span>
              <span className="num text-[26px] font-bold leading-none" style={{ color: t.ink }}>{pct(series.pct)}</span>
              <span className="text-xs text-[var(--text-muted)]">{pctCaption}</span>
            </div>
            <div className="flex flex-col gap-1 rounded-xl bg-[var(--surface-sunken)] p-3">
              <span className="lbl">In rupees</span>
              <span className="num text-[20px] font-bold leading-tight">{useValue ? inr(series.savedValue) : "—"}</span>
              <span className="text-xs text-[var(--text-muted)]">{kwh(series.savedKwh)} kWh saved</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
              <span className="font-semibold">{s?.label}</span>
              <span className="text-[var(--text-muted)]">
                <span className="num font-semibold text-[var(--text)]">{s ? (useValue ? inr(s.savedValue) : `${kwh(s.savedKwh)} kWh`) : "—"}</span> · {pct(s?.pct ?? null)} saved
              </span>
            </div>
            <div className="flex h-[132px] items-end gap-[3px] border-b border-[var(--border)] pt-2">
              {bars.map((b, i) => {
                const v = useValue ? b.savedValue : b.savedKwh;
                const h = v > 0 ? Math.max(4, Math.round((v / max) * 120)) : 0;
                return (
                  <button
                    key={b.key}
                    type="button"
                    aria-label={`${b.label}: ${useValue ? inr(b.savedValue) : `${kwh(b.savedKwh)} kWh`} saved, ${pct(b.pct)}`}
                    aria-pressed={i === sel}
                    onClick={() => setSel(i)}
                    className="min-w-0 flex-1 rounded-t"
                    style={{ height: `${h}px`, background: i === sel ? t.bar : t.barSoft }}
                  />
                );
              })}
            </div>
            <div className="flex gap-[3px]" aria-hidden="true">
              {bars.map((b) => (
                <span key={b.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[10px] text-[var(--text-subtle)]">
                  {b.tick}
                </span>
              ))}
            </div>
            <p className="text-xs text-[var(--text-subtle)]">{series.note} Tap a bar for its saving.</p>
          </div>
        </>
      )}
    </section>
  );
}
