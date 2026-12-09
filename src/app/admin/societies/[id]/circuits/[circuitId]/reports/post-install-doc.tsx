import { describeLights } from "@/lib/light-population";
import { ExclusionNote } from "@/components/exclusion-note";
import { Letterhead } from "@/components/letterhead";
import { formatDate, shortDate } from "@/lib/format-date";
import { replacedLikeLights, SAVINGS_BAND_META, SAVINGS_WARN_BELOW } from "@/lib/circuit-load";
import { BENCHMARK_MIN_PCT, BENCHMARK_MAX_PCT } from "@/lib/commissioning-anomaly";
import { loadCircuitReport, summarize } from "./report-data";
import { PrintButton } from "./report-shared";
import { BackButton } from "@/components/back-button";
import { StatusChip } from "@/components/ui";
import { BAND_TONE, DaysGrid, ExclusionNotes, ReportLegend } from "./report-format";


type Report = NonNullable<Awaited<ReturnType<typeof loadCircuitReport>>>;

/**
 * The post installation report as a document (2026-09-27): the admin page and the
 * society's portal render the same thing, so the two cannot differ. What
 * differs is only around it — where Back goes, and whether the back-office
 * investigate action is offered.
 */
export function PostInstallDoc({ report, backHref, embedded = false }: { report: Report; backHref: string; embedded?: boolean }) {
  const { circuit, society, preDays, demoPostDays: postDays, demoWindows, preAverage, preIncludedCount, demoBaseline: effBaselineNow, inventory, exclusion } = report;
  const replacedOn = report.demo?.lightReplacementDate;
  if (!replacedOn) return null; // no post phase yet — the report doesn't exist

  const summary = summarize(effBaselineNow, postDays, exclusion);
  const excludedPre = preDays.length - preIncludedCount;
  const excludedPost = postDays.filter((d) => d.excluded).length;
  const countedPost = postDays.length - excludedPost;
  const replaced = inventory.filter((l) => l.replacementName || l.excluded);
  const generated = shortDate(new Date());

  // A circuit run as more than one live demo (2026-10-17, user-caught: a
  // report showing 48% as "Well under... below the level the commercial
  // model is built on" directly beside "the confirmed benchmark of 66.7% is
  // fixed" — the demo's own figure was being judged against the single-demo
  // 60-80% band, when it is really one of two whose MEAN produces that
  // confirmed figure (Urban Casa's own 48.28%/85.19% averaging to 66.72%,
  // the rule this codebase has used since 2026-08-27). Judging one
  // contributor against the band a COMBINED figure must land in is the
  // wrong comparison, not a real shortfall.
  const liveSiblings = report.demos.filter((d) => !d.rejected);
  const isCombinedDemo = liveSiblings.length > 1;

  const verdict =
    summary.savingsPct === null
      ? "No savings figure can be computed yet."
      : isCombinedDemo
        ? `This demo is one of ${liveSiblings.length} on this circuit — their mean is what produces the confirmed benchmark of ${
            circuit.benchmarkSavingsPct !== null ? `${circuit.benchmarkSavingsPct.toFixed(2)}%` : "—"
          }, fixed for the contract term. This demo's own figure is not judged against the ${BENCHMARK_MIN_PCT}–${BENCHMARK_MAX_PCT}% band on its own.`
        : circuit.benchmarkSavingsPct !== null
          ? `Inside the ${BENCHMARK_MIN_PCT}–${BENCHMARK_MAX_PCT}% band a valid benchmark must land in. The confirmed benchmark of ${circuit.benchmarkSavingsPct.toFixed(2)}% is fixed for the contract term.`
          : summary.savingsPct >= BENCHMARK_MIN_PCT && summary.savingsPct <= BENCHMARK_MAX_PCT
            ? `Inside the ${BENCHMARK_MIN_PCT}–${BENCHMARK_MAX_PCT}% band a valid benchmark must land in.`
            : `Outside the ${BENCHMARK_MIN_PCT}–${BENCHMARK_MAX_PCT}% band a valid benchmark must land in — routed to review rather than confirmed; no benchmark is written until that review resolves.`;

  return (
    <div className={embedded ? "print-doc" : "print-doc mx-auto max-w-[900px] p-4 sm:p-8"}>
      {!embedded && (
        <div className="no-print mb-5 flex flex-wrap items-center gap-3">
          <BackButton fallbackHref={backHref} />
          <div className="flex-1" />
          <PrintButton />
        </div>
      )}

      <Letterhead>
      <article className="report-sheet">
        <header className="report-masthead">
          <div className="min-w-0 flex-1">
            <p className="lbl" style={{ color: "var(--accent)" }}>
              FirsThing · Post-installation savings report
            </p>
            <h1 className="mt-2 text-[26px] font-extrabold leading-tight tracking-[-0.02em]">
              {society.name}
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
              {society.location}
              <br />
              {circuit.name} circuit ·{" "}
              {(() => {
                // Say how many were REPLACED when some stayed (2026-12-09): "53
                // metered lights of 750 (… + 44 demo)" read as two different counts.
                const onCircuit = report.demo?.meteredLightCount ?? circuit.meteredLightCount;
                const replaced = exclusion ? replacedLikeLights(exclusion) : onCircuit;
                return replaced < onCircuit
                  ? `${replaced.toLocaleString("en-IN")} lights replaced (${onCircuit.toLocaleString("en-IN")} on the circuit, ${(onCircuit - replaced).toLocaleString("en-IN")} kept) · `
                  : `${onCircuit.toLocaleString("en-IN")} metered lights · `;
              })()}
              {describeLights(circuit.representedLightCount, report.demoLights)} across the society
            </p>
          </div>
          <div className="report-period">
            <p className="text-[20px] font-bold tracking-[-0.01em]">After installation</p>
            <p className="mt-1 text-xs text-[var(--text-subtle)]">
              Lights replaced{" "}
              <span className="num">{formatDate(replacedOn)}</span>
              <br />
              Generated <span className="num">{generated}</span>
            </p>
          </div>
        </header>

        <section className="report-result">
          <div className="shrink-0">
            <p className="lbl" style={{ color: "var(--info-fg)" }}>
              Measured savings
            </p>
            <p className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
              <span
                className="num text-[46px] font-bold leading-none tracking-[-0.02em]"
                title={summary.savingsPct !== null ? `${summary.savingsPct.toFixed(2)}%` : undefined}
              >
                {summary.savingsPct === null ? "—" : `${summary.savingsPct.toFixed(2)}%`}
              </span>
              {/* The band chip judges a figure against the 60-80% band a
                  CONFIRMED benchmark must land in — not meaningful for one
                  of several demos whose mean produces that benchmark. */}
              {summary.band && !isCombinedDemo && (
                <StatusChip tone={BAND_TONE[summary.band]}>
                  {SAVINGS_BAND_META[summary.band].label}
                </StatusChip>
              )}
            </p>
          </div>
          <p className="min-w-0 flex-1 basis-64 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
            {countedPost} counted day{countedPost === 1 ? "" : "s"} averaged{" "}
            <strong className="num text-[var(--text)]">{summary.averageKwh?.toFixed(2) ?? "—"}</strong>{" "}
            kWh/day against the{" "}
            <strong className="num text-[var(--text)]">{effBaselineNow?.toFixed(2) ?? "—"}</strong>{" "}
            kWh/day baseline.{" "}
            {verdict}
            {!isCombinedDemo &&
              summary.warn &&
              summary.savingsPct !== null &&
              summary.savingsPct < SAVINGS_WARN_BELOW && (
                <strong className="text-[var(--text)]">
                  {" "}
                  Savings below {SAVINGS_WARN_BELOW}% are below the level the commercial model is
                  built on.
                </strong>
              )}
          </p>
        </section>

        <ExclusionNote exclusion={exclusion} before={effBaselineNow} after={summary.averageKwh} className="mb-5" />

        <section className="report-facts">
          <div>
            <p className="lbl">Baseline in force</p>
            <p className="mt-1.5">
              <span className="num text-[17px] font-bold">{effBaselineNow?.toFixed(2) ?? "—"}</span>{" "}
              <span className="text-xs text-[var(--text-subtle)]">kWh/day</span>
            </p>
          </div>
          <div>
            <p className="lbl">After, average</p>
            <p className="mt-1.5">
              <span className="num text-[17px] font-bold">{summary.averageKwh?.toFixed(2) ?? "—"}</span>{" "}
              <span className="text-xs text-[var(--text-subtle)]">kWh/day</span>
            </p>
          </div>
          <div>
            <p className="lbl">Days counted</p>
            <p className="mt-1.5">
              <span className="num text-[17px] font-bold">{countedPost}</span>{" "}
              <span className="text-xs text-[var(--text-subtle)]">of {postDays.length} recorded</span>
            </p>
          </div>
          <div>
            <p className="lbl">Excluded</p>
            <p className="mt-1.5">
              <span className="num text-[17px] font-bold">{excludedPost}</span>{" "}
              <span className="text-xs text-[var(--text-subtle)]">{excludedPost === 1 ? "day" : "days"}</span>
            </p>
          </div>
        </section>

        <section className="px-8 pb-8 pt-7">
          {(() => {
            // Across the society (2026-12-09): the demo savings report and this
            // report are one document now, so the society-wide figure it
            // carried lives here. The saving measured on the lights REPLACED,
            // scaled to every light of the type (CON-11).
            const onCircuit = report.demo?.meteredLightCount ?? circuit.meteredLightCount;
            const replacedLights = exclusion ? replacedLikeLights(exclusion) : onCircuit;
            const total = circuit.representedLightCount + (report.demoLights ?? 0);
            const saved = effBaselineNow !== null && summary.averageKwh !== null ? effBaselineNow - summary.averageKwh : null;
            if (saved === null || replacedLights <= 0 || total <= 0) return null;
            return (
              <div className="mb-6 flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-4 py-3">
                <span className="lbl">Across the society</span>
                <span>
                  <span className="num text-[17px] font-bold">{((saved / replacedLights) * total).toFixed(2)}</span>{" "}
                  <span className="text-xs text-[var(--text-subtle)]">kWh/day saved</span>
                </span>
                <span className="text-[12.5px] text-[var(--text-muted)]">
                  {saved.toFixed(2)} kWh/day saved on the {replacedLights.toLocaleString("en-IN")} replaced light{replacedLights === 1 ? "" : "s"}, which stand in for{" "}
                  {describeLights(circuit.representedLightCount, report.demoLights)}
                </span>
              </div>
            );
          })()}
          <p className="mb-6 text-[13px] leading-relaxed text-[var(--text-muted)]">
            The baseline: {preIncludedCount} pre-installation day{preIncludedCount === 1 ? "" : "s"}
            {excludedPre > 0 && ` (${excludedPre} excluded, with reasons on the pre-installation report)`}{" "}
            averaged <strong className="num text-[var(--text)]">{preAverage?.toFixed(2) ?? "—"}</strong>{" "}
            kWh/day.
            {effBaselineNow !== null && preAverage !== null && Math.abs(effBaselineNow - preAverage) > 1e-9 && (
              <>
                {" "}
                The accepted baseline is{" "}
                <strong className="num text-[var(--text)]">{effBaselineNow.toFixed(2)}</strong> kWh/day — the
                figure accepted for this demo, and the one each day below is judged against.
              </>
            )}
          </p>

          {replaced.length > 0 && (
            <>
              <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-semibold">What was installed</h2>
              </div>
              <div className="print-table-scroll mb-7 overflow-hidden rounded-[var(--r-sm)] border border-[var(--border-subtle)]">
                <table className="tbl w-full">
                  <thead>
                    <tr>
                      <th>Was</th>
                      <th>Installed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inventory.map((l) => (
                      <tr key={l.id}>
                        <td>
                          {l.count} × {l.name} ({l.wattage}W, {l.hoursPerDay} h/day)
                        </td>
                        <td>
                          {l.excluded
                            ? "Kept — not replaced"
                            : l.replacementName
                              ? `${l.replacementUnitsInstalled ?? l.replacementCount ?? l.count} × ${l.replacementName}${l.replacementWattage ? ` (${l.replacementWattage}W)` : ""}${
                                  l.replacementCount != null && l.replacementCount < l.count ? ` · ${l.count - l.replacementCount} kept, not replaced` : ""
                                }`
                              : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Both demo periods, and only them (2026-09-25, user-specified):
              the days the baseline came from, then the days measured against it. */}
          {preDays.length > 0 && (
            <>
              <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-semibold">Before installation, day by day</h2>
                <p className="text-xs text-[var(--text-subtle)]">
                  {demoWindows.pre ? `Demo period ${formatDate(demoWindows.pre.from)} to ${formatDate(demoWindows.pre.to)}` : "The days the baseline was averaged from"}
                </p>
              </div>
              <DaysGrid days={preDays} mode="variance" />
              <div className="mb-6" />
            </>
          )}
          <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold">After installation — consumption &amp; savings, day by day</h2>
            <p className="text-xs text-[var(--text-subtle)]">
              {demoWindows.post ? `Demo period ${formatDate(demoWindows.post.from)} to ${formatDate(demoWindows.post.to)} · ` : ""}Excluded days are shown, never hidden
            </p>
          </div>
          <DaysGrid days={postDays} mode="savings" />
          <ReportLegend days={postDays} mode="savings" />
          <ExclusionNotes days={postDays} />
        </section>

        <footer className="report-footer">
          <span>
            FirsThing · every figure traces to stored daily readings, the recorded inventory, and
            the baseline in force on each day.
          </span>
          <span className="num report-colophon">
            {society.name} · {circuit.name} · post-installation
          </span>
        </footer>
      </article>
      </Letterhead>
    </div>
  );
}
