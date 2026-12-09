import { describeLights } from "@/lib/light-population";
import { Letterhead } from "@/components/letterhead";
import { monthLabel, shortDate } from "@/lib/format-date";
import { SAVINGS_BAND_META, SAVINGS_WARN_BELOW } from "@/lib/circuit-load";
import { ExclusionNote } from "@/components/exclusion-note";
import { DaysGrid, ExclusionNotes, ReportLegend, benchmarkPct, pct } from "./report-format";
import type { SavingsReportSnapshot } from "./report-data";
import { SAVINGS_AGAINST_META } from "@/lib/savings-baseline";
import { splitBilledAmount, standardMonth, standardMonthNote, type AdditionalCharge } from "@/lib/additional-charges";

function inr(n: number): string {
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * The monthly savings report sheet, rendered from a snapshot. One renderer,
 * two sources: the operator's page builds the snapshot live; the society's
 * portal renders the copy frozen when it was published — so what the society
 * downloads is exactly what was published, never a figure that moved
 * afterwards (ADR-005).
 */
/**
 * Why the agreed saving is what the month is billed on (2026-12-02,
 * user-asked): the measured figure against the agreement's ± tolerance.
 * Under the band is the only case the agreement treats differently — beating
 * the agreed figure is never billed above it (evaluateCompliance's rule).
 */
function agreedBasisNote(measured: number | null, agreed: number | null, tolerance: number | null): string | null {
  if (measured === null || agreed === null) return null;
  const m = `${measured.toFixed(2)}%`;
  const a = benchmarkPct(agreed);
  if (tolerance === null) return `Billed on the agreed ${a}; this month measured ${m}.`;
  const t = Math.abs(tolerance);
  const low = benchmarkPct(agreed - t);
  const high = benchmarkPct(agreed + t);
  const dev = measured - agreed;
  if (dev < -t) {
    return `This month measured ${m}, more than ${t}% below the agreed ${a} — outside the agreement's ±${t}% band (${low}–${high}), so the month is reviewed before it is billed.`;
  }
  if (dev > t) {
    return `Billed on the agreed ${a}: this month measured ${m}, above the agreement's ±${t}% band (${low}–${high}). The agreement bills on the agreed figure, never above it.`;
  }
  return `Billed on the agreed ${a}: this month measured ${m}, within the agreement's ±${t}% of it (${low}–${high}), so the agreed figure stands.`;
}

export function MonthlySavingsSheet({
  s,
  tolerancePct = null,
  charges = [],
  firsthingSharePct = null,
}: {
  s: SavingsReportSnapshot;
  tolerancePct?: number | null;
  charges?: AdditionalCharge[];
  firsthingSharePct?: number | null;
}) {
  // Additional charges (DG and the like) are told after the main split, so
  // the society's share of the energy saving reads as the agreement says.
  const split = s.fee && charges.length > 0 ? splitBilledAmount(s.fee.amount, charges, firsthingSharePct) : null;
  // FirsThing's share is always of a standard 30-day month (2026-12-02).
  const [yy, mm] = s.month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const thirtyDayNote =
    s.fee && firsthingSharePct !== null
      ? standardMonthNote(monthLabel(s.month).split(" ")[0], daysInMonth, standardMonth(s.fee.savedValue, daysInMonth, firsthingSharePct).feeDiff, inr)
      : null;
  const measured = s.summary.savingsPct;
  const band =
    tolerancePct !== null && s.benchmarkSavingsPct !== null
      ? { low: s.benchmarkSavingsPct - Math.abs(tolerancePct), high: s.benchmarkSavingsPct + Math.abs(tolerancePct), t: Math.abs(tolerancePct) }
      : null;
  const against = SAVINGS_AGAINST_META[s.savingsAgainst ?? "benchmark"];
  const basisNote = agreedBasisNote(s.summary.savingsPct, s.benchmarkSavingsPct, tolerancePct);
  const excludedCount = s.days.filter((d) => d.excluded).length;
  const countedCount = s.days.length - excludedCount;
  const monthTitle = monthLabel(s.month);
  const generated = shortDate(new Date(s.generatedAt));
  // The report is a sheet: it is a document, and it prints.
  return (
  <Letterhead>
  <article className="report-sheet">
    <header className="report-masthead">
      <div className="min-w-0 flex-1">
        <p className="lbl" style={{ color: "var(--accent)" }}>
          FirsThing · Monthly savings report
        </p>
        <h1 className="mt-2 text-[26px] font-extrabold leading-tight tracking-[-0.02em]">
          {s.societyName}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
          {s.societyLocation}
          <br />
          {s.circuitLabel} circuit ·{" "}
          {s.meteredLightCount.toLocaleString("en-IN")} metered lights of{" "}
          {describeLights(s.representedLightCount, s.demoLights ?? 0)} across the society
        </p>
      </div>
      <div className="report-period">
        <p className="text-[20px] font-bold tracking-[-0.01em]">{monthTitle}</p>
        <p className="mt-1 text-xs text-[var(--text-subtle)]">
          Generated <span className="num">{generated}</span>
        </p>
      </div>
    </header>

    {/* The answer, first. It was the last paragraph on the page, at body
        size, after every row of the evidence it summarises. */}
    {/* The answer, before the evidence (2026-12-02, redesigned on the
        "Monthly report summary" canvas): what the meter measured beside the
        agreed saving on one band, the month's money at the agreed figure,
        and one sentence on why the agreed figure is what's billed. */}
    <section className="report-result report-summary">
      <div className="report-summary-grid">
        <div className="report-summary-card">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="lbl">Measured this month</p>
              <p className={`num mt-2 text-[38px] font-bold leading-none ${band && measured !== null && measured < band.low ? "text-[var(--warn-fg)]" : ""}`}>
                {measured === null ? "—" : `${measured.toFixed(2)}%`}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-subtle)]">
                from {countedCount} counted day{countedCount === 1 ? "" : "s"}
              </p>
            </div>
            {s.benchmarkSavingsPct !== null && (
              <div>
                <p className="lbl">Agreed saving</p>
                <p className="num mt-2 text-[38px] font-bold leading-none text-[var(--accent)]">{benchmarkPct(s.benchmarkSavingsPct)}</p>
                <p className="mt-1.5 text-xs text-[var(--text-subtle)]">what the month is billed on</p>
              </div>
            )}
          </div>
          {band && measured !== null && s.benchmarkSavingsPct !== null && (
            <SummaryBand low={band.low} high={band.high} agreed={s.benchmarkSavingsPct} measured={measured} tolerance={band.t} />
          )}
        </div>

        <div className="report-summary-card">
          <p className="lbl">
            This month{s.benchmarkSavingsPct !== null ? `, at the agreed ${benchmarkPct(s.benchmarkSavingsPct)}` : ""}
          </p>
          {/* The same rows every month, in the same places (2026-12-03, the
              user's rule: every content has its fixed space and location) —
              "—" until the month's bill is released. */}
          <dl className="mt-2.5 space-y-0">
            <div className="report-summary-row">
              <dt>Saved</dt>
              <dd className="num text-[22px] font-bold">{s.fee ? inr(s.fee.savedValue) : "—"}</dd>
            </div>
            <div className="report-summary-row">
              <dt>FirsThing&rsquo;s fee{firsthingSharePct !== null ? ` · ${Number(firsthingSharePct.toFixed(2))}%` : ""}</dt>
              <dd className="num text-[15px] font-semibold">{s.fee ? inr(split ? split.baseFee : s.fee.amount) : "—"}</dd>
            </div>
            {charges.map((c) => {
              const l = split?.lines.find((x) => x.label === c.label);
              return (
                <div key={c.label} className="report-summary-row">
                  <dt>
                    {c.label} <span className="text-[var(--text-subtle)]">{c.kind === "shared" ? `· ${inr(c.value)} extra cost, split` : "· to FirsThing"}</span>
                  </dt>
                  <dd className="num text-[15px] font-semibold">{l ? (l.kind === "shared" ? `${inr(l.firsthing)} / ${inr(l.society)}` : inr(l.amount)) : "—"}</dd>
                </div>
              );
            })}
            {charges.length > 0 && (
              <div className="report-summary-row">
                <dt>Payable to FirsThing</dt>
                <dd className="num text-[15px] font-semibold">{s.fee ? inr(s.fee.amount) : "—"}</dd>
              </div>
            )}
            <div className="report-summary-row">
              <dt className="font-semibold text-[var(--text)]">Society keeps</dt>
              <dd className="num text-[19px] font-bold text-[var(--ok-fg)]">
                {s.fee ? inr(split ? s.fee.savedValue - split.baseFee + split.toSociety : s.fee.societyNet) : "—"}
              </dd>
            </div>
          </dl>
          <p className="report-summary-fixed mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
            {!s.fee
              ? "Not billed yet — these are added once this month's bill is released."
              : (thirtyDayNote ?? `${monthLabel(s.month).split(" ")[0]} has ${daysInMonth} days — a standard billing month; FirsThing's fee is always for 30 days.`)}
          </p>
        </div>
      </div>

      <p className={`report-basis report-summary-note ${band && measured !== null && measured < band.low ? "is-warn" : ""}`}>
        {band && measured !== null && measured < band.low ? <SummaryWarn /> : <SummaryTick />}
        <span>
          {basisNote ??
            (s.benchmarkSavingsPct !== null
              ? `No readings counted yet this month — it is billed on the agreed ${benchmarkPct(s.benchmarkSavingsPct)}.`
              : "No agreed saving on record yet.")}
        </span>
      </p>

      {s.working ? (
        <p className="report-summary-foot">
          {monthTitle} averaged <strong className="num">{s.summary.averageKwh?.toFixed(2) ?? "—"} kWh/day</strong> over {countedCount} counted day
          {countedCount === 1 ? "" : "s"}. Taking out the <strong className="num">{s.working.keptNow.toFixed(2)} kWh/day</strong> used by lights that are not
          FirsThing&rsquo;s, our lights used <strong className="num">{s.working.oursAfter.toFixed(2)} kWh/day</strong> against{" "}
          <strong className="num">{s.working.oursBefore.toFixed(2)} kWh/day</strong> before FirsThing — worked out step by step below.
          {s.summary.warn && measured !== null && measured < SAVINGS_WARN_BELOW && (
            <> This month is below the {SAVINGS_WARN_BELOW}% the commercial model is built on.</>
          )}
        </p>
      ) : (
      <p className="report-summary-foot">
        {monthTitle} averaged <strong className="num">{s.summary.averageKwh?.toFixed(2) ?? "—"} kWh/day</strong> against the{" "}
        <strong className="num">{s.baselineKwhPerDay?.toFixed(2) ?? "—"} kWh/day</strong> {against.noun}, over {countedCount} counted day
        {countedCount === 1 ? "" : "s"}.
        {s.summary.warn && measured !== null && measured < SAVINGS_WARN_BELOW && (
          <> This month is below the {SAVINGS_WARN_BELOW}% the commercial model is built on.</>
        )}
      </p>
      )}
    </section>

    {/* The facts that were run together in one sentence under the title. */}
    <section className="report-facts">
      <div>
        <p className="lbl">{s.working ? "Our lights before FirsThing" : against.figureLabel}</p>
        <p className="mt-1.5">
          <span className="num text-[17px] font-bold">
            {s.working ? s.working.oursBefore.toFixed(2) : s.baselineKwhPerDay?.toFixed(2) ?? "—"}
          </span>{" "}
          <span className="text-xs text-[var(--text-subtle)]">kWh/day</span>
        </p>
      </div>
      <div>
        <p className="lbl">Contracted benchmark</p>
        <p className="mt-1.5">
          <span className="num text-[17px] font-bold">
            {s.benchmarkSavingsPct === null ? "—" : benchmarkPct(s.benchmarkSavingsPct)}
          </span>
        </p>
      </div>
      <div>
        <p className="lbl">Days counted</p>
        <p className="mt-1.5">
          <span className="num text-[17px] font-bold">{countedCount}</span>{" "}
          <span className="text-xs text-[var(--text-subtle)]">of {s.days.length} recorded</span>
        </p>
      </div>
      <div>
        <p className="lbl">Excluded</p>
        <p className="mt-1.5">
          <span className="num text-[17px] font-bold">{excludedCount}</span>{" "}
          <span className="text-xs text-[var(--text-subtle)]">
            {excludedCount === 1 ? "day" : "days"}
          </span>
        </p>
      </div>
    </section>

    <section className="px-8 pb-8 pt-7">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Daily consumption &amp; savings</h2>
        <p className="text-xs text-[var(--text-subtle)]">
          Excluded days are shown, never hidden
        </p>
      </div>

      <DaysGrid days={s.days} mode="savings" />

      {/* The month, footed up. With the days in columns there is no one
          tfoot to carry it, and a per-column subtotal would be arithmetic
          nobody asked for. */}
      <div className="report-total">
        <span>
          {countedCount} day{countedCount === 1 ? "" : "s"} counted
        </span>
        <span className="ml-auto flex items-baseline gap-2">
          <span className="text-[var(--text-subtle)]">Average</span>
          <span className="num text-[15px] font-bold">
            {s.summary.averageKwh?.toFixed(2) ?? "—"}
          </span>
          <span className="text-xs text-[var(--text-subtle)]">kWh/day</span>
        </span>
        <span className="flex items-baseline gap-2">
          <span className="text-[var(--text-subtle)]">Savings</span>
          <span
            className={`num report-band text-[15px]${s.summary.band ? ` report-band-${s.summary.band}` : ""}`}
            style={{ background: s.summary.band ? SAVINGS_BAND_META[s.summary.band].bg : undefined }}
          >
            {s.summary.savingsPct === null ? "—" : pct(s.summary.savingsPct)}
          </span>
        </span>
      </div>

      <ReportLegend days={s.days} mode="savings" />

      {s.working ? (
        <div
          className="excl-note break-inside-avoid mt-4 rounded-[var(--r-md)] border px-4 py-3 text-[13.5px] leading-relaxed"
          style={{ borderColor: "var(--info-line, var(--border-subtle))", background: "var(--info-bg, transparent)" }}
        >
          <p className="font-semibold" style={{ color: "var(--text)" }}>
            Lights on this circuit that are not FirsThing&rsquo;s
          </p>
          {s.working.notOurs.map((l, i) => (
            <p key={i} className="mt-1" style={{ color: "var(--text-muted)" }}>
              {l}
            </p>
          ))}
          <p className="mt-2.5 font-semibold" style={{ color: "var(--text)" }}>
            How this month&rsquo;s saving is worked out
          </p>
          <ol className="mt-1 list-decimal space-y-1 pl-5" style={{ color: "var(--text-muted)" }}>
            {s.working.steps.map((l, i) => (
              <li key={i} className={i === s.working!.steps.length - 1 ? "num font-semibold" : ""} style={i === s.working!.steps.length - 1 ? { color: "var(--text)" } : undefined}>
                {l}
              </li>
            ))}
          </ol>
        </div>
      ) : (
        s.exclusion && <ExclusionNote exclusion={s.exclusion} before={s.baselineKwhPerDay} after={s.summary.averageKwh} className="mt-4" />
      )}

      <ExclusionNotes days={s.days} />

      {/* How the figure is sourced — for the reader on screen; the paper copy keeps to the figures. */}
      <p className="no-print mt-4 text-xs leading-relaxed text-[var(--text-subtle)]">
        The rupee figure above is read from the released monthly calculation, never computed on
        this page — extrapolation across the represented lights, the invoice, every other billing
        figure lives there too. This report states the measured circuit, and the two can never
        disagree because both read one store.
      </p>
    </section>

    <footer className="report-footer">
      <span>
        FirsThing · every figure traces to stored daily readings and the {against.noun} in force on
        each day.
      </span>
      {/* Only on paper: a printed page has left the screen that knew
          which circuit it was. */}
      <span className="num report-colophon">
        {s.societyName} · {s.circuitLabel} · {s.month}
      </span>
    </footer>
  </article>
  </Letterhead>
  );
}

/** The agreement's band, the agreed line and this month's dot, on one scale. */
function SummaryBand({ low, high, agreed, measured, tolerance }: { low: number; high: number; agreed: number; measured: number; tolerance: number }) {
  const w = high - low;
  const min = Math.min(low - w / 2, measured - 1);
  const max = Math.max(high + w / 2, measured + 1);
  const at = (v: number) => `${((v - min) / (max - min)) * 100}%`;
  const below = measured < low;
  return (
    <div className="mt-4">
      <div className="relative h-7" aria-hidden="true">
        <div className="absolute inset-x-0 top-3 h-1 rounded-full bg-[var(--border)]" />
        <div className="report-band-zone absolute top-2 h-3 rounded-full" style={{ left: at(low), width: `calc(${at(high)} - ${at(low)})` }} />
        <div className="absolute top-0.5 h-6 w-0.5 -translate-x-1/2 bg-[var(--accent)]" style={{ left: at(agreed) }} />
        <div
          className={`absolute top-[5px] size-[18px] -translate-x-1/2 rounded-full border-[3px] border-white shadow ${below ? "bg-[var(--warn-fg)]" : "bg-[var(--text)]"}`}
          style={{ left: at(measured) }}
        />
      </div>
      <div className="num relative h-4 text-[11px] text-[var(--text-subtle)]">
        <span className="absolute -translate-x-1/2" style={{ left: at(low) }}>{benchmarkPct(low)}</span>
        <span className="absolute -translate-x-1/2 text-[var(--accent)]" style={{ left: at(agreed) }}>agreed {benchmarkPct(agreed)}</span>
        <span className="absolute -translate-x-1/2" style={{ left: at(high) }}>{benchmarkPct(high)}</span>
      </div>
      <p className="mt-1.5 text-xs text-[var(--text-subtle)]">Band: the agreement&rsquo;s ±{tolerance}%. Dot: this month{below ? " — below it" : measured > high ? " — above it" : ""}.</p>
    </div>
  );
}

function SummaryTick() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ok-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="10" />
      <path d="m8 12 3 3 5-6" />
    </svg>
  );
}

function SummaryWarn() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--warn-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 7v6" />
      <path d="M12 17h.01" />
    </svg>
  );
}
