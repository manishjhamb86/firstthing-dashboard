import type { ReactNode } from "react";
import type { SavingsTrace, TraceOverview } from "@/lib/savings-trace";
import { StatusChip } from "@/components/ui";

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const kwh = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n: number) => `${Number(n.toFixed(2))}%`;

/**
 * How this month's bill is worked out (2026-12-02, designed on the "Monthly
 * report summary" canvas): four plain steps — what the lights used before,
 * which saving the month is billed on, what the whole installation saved, how
 * it is split — then the checks, with every figure behind one disclosure. For
 * the team, never the society: `no-print`, and not part of a published
 * snapshot.
 */
export function CalculationTrace({ trace }: { trace: SavingsTrace }) {
  const failing = trace.checks.filter((c) => !c.ok);
  const o = trace.overview;
  return (
    <section className="no-print mt-6 space-y-4" aria-label="How this month's bill is worked out">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="lbl">For the operator · not printed, not shown to the society</p>
          <h2 className="mt-1 text-[20px] font-bold tracking-[-0.01em]">How this month&rsquo;s bill is worked out</h2>
        </div>
        {o?.bill?.matches === true && failing.length === 0 && <StatusChip tone="ok">Matches the released bill</StatusChip>}
        {o?.bill?.matches === false && <StatusChip tone="warn">Doesn&rsquo;t match the released bill</StatusChip>}
        {o?.bill?.matches !== false && failing.length > 0 && (
          <StatusChip tone="warn">
            {failing.length} check{failing.length === 1 ? "" : "s"} to look at
          </StatusChip>
        )}
        {!o?.bill && failing.length === 0 && <StatusChip tone="info">Not billed yet</StatusChip>}
      </div>

      {o && <Overview o={o} />}

      {trace.checks.length > 0 && (
        <div className="card p-5">
          <h3 className="mb-2 text-[15px] font-bold">Checks</h3>
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {trace.checks.map((c, n) => (
              <li key={n} className="flex items-start gap-3 border-t border-[var(--border)] py-3">
                <span aria-label={c.ok ? "Passes" : "Look at this"} role="img" className="mt-0.5 shrink-0">
                  {c.ok ? <Tick /> : <Warn />}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold">{c.label}</p>
                  <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{c.detail}</p>
                </div>
              </li>
            ))}
          </ul>
          <details className="mt-3">
            <summary className="cursor-pointer text-[13px] font-semibold text-[var(--accent)]">Show every figure used</summary>
            <div className="mt-4 space-y-5">
              {trace.steps.map((step) => (
                <section key={step.id} aria-label={step.title}>
                  <h4 className="text-[13.5px] font-semibold">{step.title}</h4>
                  <p className="mb-2 text-xs text-[var(--text-muted)]">{step.summary}</p>
                  <div className="overflow-x-auto">
                    <table className="tbl">
                      <tbody>
                        {step.rows.map((r, n) => (
                          <tr key={`${step.id}-${n}`}>
                            <td className={r.key ? "font-semibold" : undefined}>{r.label}</td>
                            <td className={`num text-right ${r.key ? "font-bold" : ""}`}>{r.value}</td>
                            <td className="text-xs text-[var(--text-muted)]">{r.note ?? ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {step.formula && <p className="num mt-1.5 text-xs text-[var(--text-muted)]">{step.formula}</p>}
                </section>
              ))}
            </div>
          </details>
        </div>
      )}
    </section>
  );
}

function Overview({ o }: { o: TraceOverview }) {
  const s = o.saving;
  const band =
    s.agreedPct !== null && s.tolerancePct !== null
      ? { low: s.agreedPct - Math.abs(s.tolerancePct), high: s.agreedPct + Math.abs(s.tolerancePct) }
      : null;
  return (
    <>
      <Step
        n={1}
        title="What the lights used before FirsThing"
        text={
          <>
            The figure selected for this circuit{o.before.lights ? <>, for the {o.before.lights.toLocaleString("en-IN")} demo lights</> : null}.
          </>
        }
        value={o.before.kwhPerDay === null ? "—" : kwh(o.before.kwhPerDay)}
        unit={`kWh/day${o.before.lights ? ` · ${o.before.lights.toLocaleString("en-IN")} demo lights` : ""}`}
      >
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border-[1.5px] border-[var(--accent)] bg-[var(--accent-subtle)] px-3 py-1 text-[13px] font-semibold text-[var(--accent)]">
            {o.before.label} · {o.before.kwhPerDay === null ? "—" : kwh(o.before.kwhPerDay)} kWh/day · selected
          </span>
          {o.before.other.kwhPerDay !== null && (
            <span className="rounded-full border border-[var(--border)] px-3 py-1 text-[13px] text-[var(--text-muted)]">
              {o.before.other.label} · {kwh(o.before.other.kwhPerDay)} kWh/day
            </span>
          )}
        </div>
      </Step>

      {s.agreedPct !== null && (
        <Step
          n={2}
          title="Which saving the month is billed on"
          text={
            <>
              The meter measured <strong className="text-[var(--text)]">{s.measuredPct === null ? "—" : pct(s.measuredPct)}</strong> this month
              ({s.countedDays} of {s.recordedDays} days counted{s.averageKwh !== null ? `, ${kwh(s.averageKwh)} kWh/day` : ""}).
              {band ? <> The agreement&rsquo;s band is {pct(band.low)}–{pct(band.high)}.</> : null} The month is billed on the agreed saving unless
              someone verifies it and marks it to bill on the measured one.
            </>
          }
          value={pct(s.agreedPct)}
          valueClass="text-[var(--accent)]"
          unit={
            s.side === "within"
              ? "agreed · measured is within the band"
              : s.side
                ? `agreed · measured ${s.measuredPct === null ? "" : pct(s.measuredPct)} is ${s.side} the band`
                : "agreed"
          }
        >
          {band && s.measuredPct !== null && <BandBar low={band.low} high={band.high} agreed={s.agreedPct} measured={s.measuredPct} side={s.side} />}
        </Step>
      )}

      {o.money && (
        <Step
          n={3}
          title="What the whole installation saved"
          text={
            <>
              The demo lights&rsquo; use
              {o.money.kept && <> — less the {o.money.kept.label} kept on the circuit, over the {(o.money.demoLights - o.money.kept.count).toLocaleString("en-IN")} lights replaced —</>}{" "}
              scaled to all {o.money.totalLights.toLocaleString("en-IN")} lights for the month, at the {pct(o.money.pct)} agreed saving and the ₹{o.money.rate.toFixed(2)} unit rate.
            </>
          }
          value={inr(o.money.savedValue)}
          unit="saved this month"
        >
          <div className="num flex flex-wrap items-center gap-2 text-[14px]">
            <Chip>
              {o.money.kept ? (
                <>
                  ({kwh(o.money.beforeKwhPerDay)} − {kwh(o.money.kept.kwhPerDay)}) ÷ {(o.money.demoLights - o.money.kept.count).toLocaleString("en-IN")}
                </>
              ) : (
                <>
                  {kwh(o.money.beforeKwhPerDay)} ÷ {o.money.demoLights.toLocaleString("en-IN")}
                </>
              )}
            </Chip>
            <Op>×</Op>
            <Chip>{o.money.totalLights.toLocaleString("en-IN")} lights</Chip>
            <Op>×</Op>
            <Chip>{o.money.days} days</Chip>
            <Op>=</Op>
            <Chip>{kwh(o.money.monthKwh)} kWh</Chip>
            <Op>×</Op>
            <Chip accent>{pct(o.money.pct)}</Chip>
            <Op>=</Op>
            <Chip>{kwh(o.money.savedKwh)} kWh</Chip>
            <Op>×</Op>
            <Chip>₹{o.money.rate.toFixed(2)}</Chip>
          </div>
        </Step>
      )}

      {o.split && <Split o={o} />}
    </>
  );
}

function Split({ o }: { o: TraceOverview }) {
  const sp = o.split!;
  const share = sp.firsthingPct;
  const fHead = sp.model === "lump_sum" ? "FirsThing · fixed fee" : `FirsThing · ${share === null ? "—" : pct(share)}`;
  const sHead = sp.model === "lump_sum" ? "Society" : `Society · ${share === null ? "—" : pct(100 - share)}`;
  return (
    <div className="card grid grid-cols-[36px_minmax(0,1fr)] gap-4 p-5">
      <StepNo n={4} />
      <div className="min-w-0 space-y-3">
        <div>
          <h3 className="text-[16px] font-bold">How it&rsquo;s split</h3>
          <p className="mt-1 text-[14px] text-[var(--text-muted)]">
            {sp.model === "lump_sum" ? "The agreement's fixed monthly fee." : `The agreement's ${pct(share ?? 0)} / ${pct(100 - (share ?? 0))} share.`}
            {sp.charges.length > 0 && " The additional charges come after the saving."}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[14px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <th className="pb-2 text-left font-semibold" />
                <th className="w-40 pb-2 text-right font-semibold">Amount</th>
                <th className="w-40 pb-2 text-right font-semibold">{fHead}</th>
                <th className="w-40 pb-2 text-right font-semibold">{sHead}</th>
              </tr>
            </thead>
            <tbody className="num">
              <tr className="border-t border-[var(--border)]">
                <td className="py-3 font-sans">Energy saving</td>
                <td className="py-3 text-right">{inr(sp.energy.amount)}</td>
                <td className="py-3 text-right">{inr(sp.energy.firsthing)}</td>
                <td className="py-3 text-right">{inr(sp.energy.society)}</td>
              </tr>
              {sp.charges.map((c) => (
                <tr key={c.label} className="border-t border-[var(--border)]">
                  <td className="py-3 font-sans">
                    {c.label}{" "}
                    <span className="text-[var(--text-muted)]">
                      · {c.kind === "shared" ? "extra cost a month" : c.kind === "fixed" ? "fixed, to FirsThing" : "% of the fee, to FirsThing"}
                    </span>
                  </td>
                  <td className="py-3 text-right">{inr(c.amount)}</td>
                  <td className="py-3 text-right">{inr(c.firsthing)}</td>
                  <td className="py-3 text-right">{c.society > 0 ? inr(c.society) : "—"}</td>
                </tr>
              ))}
              {sp.charges.length > 0 && (
                <tr className="border-t-2 border-[var(--text)] font-bold">
                  <td className="py-3.5 font-sans">In all</td>
                  <td className="py-3.5 text-right">{inr(sp.total.amount)}</td>
                  <td className="py-3.5 text-right text-[var(--accent)]">{inr(sp.total.firsthing)}</td>
                  <td className="py-3.5 text-right text-[var(--ok-fg)]">{inr(sp.total.society)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {o.standardMonthNote && <p className="text-[13px] leading-relaxed text-[var(--text)]">{o.standardMonthNote}</p>}
        {o.bill && (
          <p className="text-[13px] text-[var(--text-muted)]">
            The released bill says <strong className="num text-[var(--text)]">{inr(o.bill.amount)}</strong> payable to FirsThing
            {o.bill.matches === true
              ? Math.abs(o.bill.amount - sp.total.firsthing) < 0.005
                ? " — the same as this calculation."
                : ` — ${inr(Math.abs(o.bill.amount - sp.total.firsthing))} from this calculation, rounding on the invoice.`
              : o.bill.matches === false
                ? ` — ${inr(Math.abs(o.bill.amount - sp.total.firsthing))} away from this calculation.`
                : "."}
          </p>
        )}
      </div>
    </div>
  );
}

function Step({ n, title, text, value, unit, valueClass, children }: { n: number; title: string; text: ReactNode; value: string; unit: string; valueClass?: string; children?: ReactNode }) {
  return (
    <div className="card grid grid-cols-[36px_minmax(0,1fr)] gap-4 p-5 md:grid-cols-[36px_minmax(0,1fr)_220px]">
      <StepNo n={n} />
      <div className="min-w-0 space-y-2.5">
        <h3 className="text-[16px] font-bold">{title}</h3>
        <p className="text-[14px] leading-relaxed text-[var(--text-muted)]">{text}</p>
        {children}
      </div>
      <div className="col-start-2 md:col-start-auto md:text-right">
        <p className={`num text-[24px] font-bold ${valueClass ?? ""}`}>{value}</p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">{unit}</p>
      </div>
    </div>
  );
}

function StepNo({ n }: { n: number }) {
  return (
    <span className="flex size-8 items-center justify-center rounded-full bg-[var(--accent-subtle)] text-[14px] font-bold text-[var(--accent)]" aria-hidden="true">
      {n}
    </span>
  );
}

function Chip({ children, accent }: { children: ReactNode; accent?: boolean }) {
  return (
    <span className={`rounded-lg px-2.5 py-2 ${accent ? "bg-[var(--accent-subtle)] text-[var(--accent)]" : "bg-[var(--surface-sunken)]"}`}>
      {children}
    </span>
  );
}

function Op({ children }: { children: ReactNode }) {
  return <span className="text-[var(--text-subtle)]">{children}</span>;
}

/** The agreement's band with the agreed line and this month's dot, on one scale. */
function BandBar({ low, high, agreed, measured, side }: { low: number; high: number; agreed: number; measured: number; side: "within" | "above" | "below" | null }) {
  const width = high - low;
  const min = Math.min(low - width / 2, measured - 1);
  const max = Math.max(high + width / 2, measured + 1);
  const at = (v: number) => `${((v - min) / (max - min)) * 100}%`;
  return (
    <div className="max-w-[560px] pt-1">
      <div className="relative h-7">
        <div className="absolute inset-x-0 top-3 h-1 rounded-full bg-[var(--border)]" />
        <div className="absolute top-2 h-3 rounded-full border border-[var(--ok-fg)] bg-[var(--ok-bg)]" style={{ left: at(low), width: `calc(${at(high)} - ${at(low)})` }} />
        <div className="absolute top-0.5 h-6 w-0.5 -translate-x-1/2 bg-[var(--accent)]" style={{ left: at(agreed) }} />
        <div
          className={`absolute top-[5px] size-[18px] -translate-x-1/2 rounded-full border-[3px] border-white shadow ${side === "within" ? "bg-[var(--text)]" : "bg-[var(--warn-fg)]"}`}
          style={{ left: at(Math.min(max, Math.max(min, measured))) }}
          aria-hidden="true"
        />
      </div>
      <div className="relative h-4 text-[11px] text-[var(--text-muted)]">
        <span className="num absolute -translate-x-1/2" style={{ left: at(low) }}>{pct(low)}</span>
        <span className="num absolute -translate-x-1/2 text-[var(--accent)]" style={{ left: at(agreed) }}>agreed {pct(agreed)}</span>
        <span className="num absolute -translate-x-1/2" style={{ left: at(high) }}>{pct(high)}</span>
      </div>
    </div>
  );
}

function Tick() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--ok-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m8 12 3 3 5-6" />
    </svg>
  );
}

function Warn() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--warn-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 7v6" />
      <path d="M12 17h.01" />
    </svg>
  );
}
