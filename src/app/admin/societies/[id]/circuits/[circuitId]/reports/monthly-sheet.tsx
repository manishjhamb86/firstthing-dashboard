import { describeLights } from "@/lib/light-population";
import { Letterhead } from "@/components/letterhead";
import { monthLabel, shortDate } from "@/lib/format-date";
import { SAVINGS_BAND_META, SAVINGS_WARN_BELOW } from "@/lib/circuit-load";
import { StatusChip } from "@/components/ui";
import { BAND_TONE, DaysGrid, ExclusionNotes, ReportLegend, benchmarkPct, pct } from "./report-format";
import type { SavingsReportSnapshot } from "./report-data";
import { SAVINGS_AGAINST_META } from "@/lib/savings-baseline";
import { splitBilledAmount, type AdditionalCharge } from "@/lib/additional-charges";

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
  const m = `${measured.toFixed(1)}%`;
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
    <section className="report-result">
      <div className="shrink-0">
        <p className="lbl" style={{ color: "var(--info-fg)" }}>
          Measured this month
        </p>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
          <span className="num text-[46px] font-bold leading-none tracking-[-0.02em]">
            {s.summary.savingsPct === null ? "—" : pct(s.summary.savingsPct)}
          </span>
          {s.summary.band && (
            <StatusChip tone={BAND_TONE[s.summary.band]}>
              {SAVINGS_BAND_META[s.summary.band].label}
            </StatusChip>
          )}
        </p>
      </div>
      {/* Both figures side by side (2026-12-02, user-asked): what the meter
          measured, and the agreed saving the month is billed on. */}
      {s.benchmarkSavingsPct !== null && (
        <div className="shrink-0">
          <p className="lbl" style={{ color: "var(--info-fg)" }}>
            Agreed saving
          </p>
          <p className="mt-1.5 num text-[46px] font-bold leading-none tracking-[-0.02em]">{benchmarkPct(s.benchmarkSavingsPct)}</p>
        </div>
      )}
      {/* Saved value: the demo's own frozen baseline and light count,
          extrapolated to the whole-society total at the latest benchmark
          (2026-10-12, user-specified) — independent of this month's actual
          readings, so it stays the same every month unless the benchmark
          itself is revised. `amount` (FirsThing's fee) still comes ONLY
          from a released calculation's own fee line (INV-02, 2026-09-24) —
          the real invoiced figure, never computed here. Absent a release,
          states what will produce it rather than a blank or an invented rate. */}
      <div className="shrink-0">
        <p className="lbl" style={{ color: "var(--info-fg)" }}>
          Saved this month
        </p>
        {s.fee ? (
          <>
            <p className="mt-1.5 num text-[46px] font-bold leading-none tracking-[-0.02em]">
              {inr(s.fee.savedValue)}
            </p>
            {s.benchmarkSavingsPct !== null && (
              <p className="mt-1 text-xs text-[var(--text-subtle)]">at the agreed {benchmarkPct(s.benchmarkSavingsPct)}</p>
            )}
          </>
        ) : (
          <p className="mt-1.5 max-w-[220px] text-[12.5px] leading-relaxed text-[var(--text-subtle)]">
            Not billed yet — added once this month&rsquo;s bill is released.
          </p>
        )}
      </div>
      <p className="min-w-0 flex-1 basis-64 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
        {monthTitle} averaged{" "}
        <strong className="num text-[var(--text)]">
          {s.summary.averageKwh?.toFixed(2) ?? "—"}
        </strong>{" "}
        kWh/day against the{" "}
        <strong className="num text-[var(--text)]">{s.baselineKwhPerDay?.toFixed(2) ?? "—"}</strong>{" "}
        kWh/day {against.noun}, over{" "}
        <strong className="text-[var(--text)]">
          {countedCount} counted day{countedCount === 1 ? "" : "s"}
        </strong>
        {s.benchmarkSavingsPct !== null && (
          <>
            {" "}
            — against a contracted benchmark of{" "}
            <strong className="num text-[var(--text)]">
              {benchmarkPct(s.benchmarkSavingsPct)}
            </strong>
          </>
        )}
        .{" "}
        {s.fee && (
          <>
            At the agreed {s.benchmarkSavingsPct !== null ? benchmarkPct(s.benchmarkSavingsPct) : "—"} benchmark,{" "}
            {split ? (
              <>
                <strong className="num text-[var(--text)]">{inr(split.baseFee)}</strong> is FirsThing&rsquo;s fee and{" "}
                <strong className="num text-[var(--text)]">{inr(s.fee.savedValue - split.baseFee)}</strong> is kept by the society.{" "}
                {split.lines.map((l) => (
                  <span key={l.label}>
                    {l.kind === "shared" ? (
                      <>
                        {l.label}: <strong className="num text-[var(--text)]">{inr(l.amount)}</strong> extra cost this month, split at the agreement&rsquo;s share —{" "}
                        <strong className="num text-[var(--text)]">{inr(l.firsthing)}</strong> to FirsThing and{" "}
                        <strong className="num text-[var(--text)]">{inr(l.society)}</strong> saved by the society.{" "}
                      </>
                    ) : (
                      <>
                        {l.label}: <strong className="num text-[var(--text)]">{inr(l.amount)}</strong> to FirsThing.{" "}
                      </>
                    )}
                  </span>
                ))}
                In all, <strong className="num text-[var(--text)]">{inr(s.fee.amount)}</strong> is payable to FirsThing
                {split.toSociety > 0 && (
                  <>
                    {" "}and the society keeps <strong className="num text-[var(--text)]">{inr(s.fee.savedValue - split.baseFee + split.toSociety)}</strong>
                  </>
                )}
                .
              </>
            ) : (
              <>
                <strong className="num text-[var(--text)]">{inr(s.fee.amount)}</strong> is FirsThing&rsquo;s fee and{" "}
                <strong className="num text-[var(--text)]">{inr(s.fee.societyNet)}</strong> is kept by the society.
              </>
            )}
          </>
        )}
        {s.summary.warn &&
          s.summary.savingsPct !== null &&
          s.summary.savingsPct < SAVINGS_WARN_BELOW && (
            <>
              {" "}
              <strong className="text-[var(--text)]">
                This month is below the {SAVINGS_WARN_BELOW}% the commercial model is built on.
              </strong>
            </>
          )}
      </p>
      {basisNote && (
        <p className="report-basis basis-full text-[13.5px] font-semibold leading-relaxed text-[var(--text)]">{basisNote}</p>
      )}
    </section>

    {/* The facts that were run together in one sentence under the title. */}
    <section className="report-facts">
      <div>
        <p className="lbl">{against.figureLabel}</p>
        <p className="mt-1.5">
          <span className="num text-[17px] font-bold">
            {s.baselineKwhPerDay?.toFixed(2) ?? "—"}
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
