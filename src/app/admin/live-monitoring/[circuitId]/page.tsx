import { ExclusionNote } from "@/components/exclusion-note";
import { savingsBaselineAt } from "@/lib/savings-baseline";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { demoLightsInstalled, describeLights } from "@/lib/light-population";
import { requireAdminPage } from "@/lib/admin-permissions";
import { Card, PageHeader, StatusChip } from "@/components/ui";
import { liveMonitoringBlocker } from "@/lib/live-monitoring";
import { formatDate } from "@/lib/format-date";
import {
  EXCLUSION_DEVICE_SELECT, exclusionFromDevices,
  periodSavingsSummary,
  savingsBand,
  savingsPct,
  SAVINGS_BAND_META,
} from "@/lib/circuit-load";
import { deriveBenchmark } from "@/lib/circuit-demos";
import { ReadingsExplorer, type StoredReadingDTO } from "@/components/readings-explorer";
import { scheduleOf } from "@/lib/day-validity";
import { ScheduleSwitch } from "./schedule-switch";
import { circuitMonitoringStart } from "@/lib/monitoring-projection";

// Live monitoring for one circuit — the monthly readings that feed billing.
//
// Deliberately NOT on the circuit page: that page is the commissioning
// sequence, and this only exists once the sequence is finished AND the
// installation is signed off (CON-22). See src/lib/live-monitoring.ts.
export default async function LiveMonitoringCircuitPage({
  params,
}: {
  params: Promise<{ circuitId: string }>;
}) {
  const session = await requireAdminPage();
  const canView =
    session.user.adminPermissions?.includes("manage_survey") ||
    session.user.adminPermissions?.includes("manage_pipeline");
  if (!canView) redirect("/admin");
  // Committing a monthly month is billing ingest — FEAT-043-AC-4's ops-lead
  // action. The actions re-check this for themselves; this only decides
  // whether the panel is offered.
  const canIngest =
    (session.user.adminPermissions?.includes("manage_survey") ?? false) &&
    (session.user.adminPermissions?.includes("manage_pipeline") ?? false);

  const { circuitId } = await params;
  const circuit = await db.circuit.findUnique({
    where: { id: circuitId },
    include: {
      society: { select: { id: true, name: true } },
      siteSurvey: { select: { pipelineId: true } },
      rescaleEvents: true,
      devices: { select: EXCLUSION_DEVICE_SELECT },
      meterReadings: { where: { source: "csv" }, orderBy: { date: "asc" } },
      demos: {
        orderBy: { sequence: "asc" },
        select: { id: true, sequence: true, savingsPct: true, preInstallBaseline: true, rejected: true, voidedAt: true, meteredLightCount: true },
      },
      meterDevice: { select: { id: true, name: true } },
    },
  });

  if (!circuit || circuit.voidedAt) notFound();

  const pipeline = circuit.siteSurvey
    ? await db.pipeline.findUnique({
        where: { id: circuit.siteSurvey.pipelineId },
        select: {
          stage: true,
          contract: { select: { termStart: true, activatedAt: true } },
          installationProject: {
            select: { certificate: { select: { signedAt: true, billingStartDate: true } } },
          },
        },
      })
    : null;
  const installationSignedOff =
    pipeline?.stage === "active_billing" || !!pipeline?.installationProject?.certificate;

  const blocker = liveMonitoringBlocker({
    benchmarkSavingsPct: circuit.benchmarkSavingsPct,
    installationCertificateSigned: installationSignedOff,
  });

  // Hours per day that actually carried a reading, from the bound meter's
  // own hourly store: the export writes 0 for an hour the meter was offline
  // or off, so a 24-row day can still be mostly silence. Backend only — the
  // portal never sees this listing.
  const dataHoursByDay = new Map<string, number>();
  if (circuit.meterDevice) {
    const [covered, nonZero] = await Promise.all([
      db.meterHourlyReading.groupBy({
        by: ["day"],
        where: { meterId: circuit.meterDevice.id },
        _count: { _all: true },
      }),
      db.meterHourlyReading.groupBy({
        by: ["day"],
        where: { meterId: circuit.meterDevice.id, kWh: { gt: 0 } },
        _count: { _all: true },
      }),
    ]);
    // Only days the hourly store actually covers get a figure: a reading
    // that predates the meter store would otherwise read "0h data" — a claim
    // about silence where there is simply no hour-level truth at all.
    const nz = new Map(nonZero.map((g) => [g.day.toISOString().slice(0, 10), g._count._all]));
    for (const g of covered) {
      const key = g.day.toISOString().slice(0, 10);
      dataHoursByDay.set(key, nz.get(key) ?? 0);
    }
  }

  const circuitHref = `/admin/societies/${circuit.societyId}/circuits/${circuit.id}`;
  const baselineNow = savingsBaselineAt(circuit, new Date());
  // What stayed on the circuit unreplaced — off both sides of every saving here.
  const exclusion = exclusionFromDevices(circuit.devices, "monitoring");

  // Monitoring days only, from the billing start (2026-09-26): the demo's
  // days live on the demo itself, and a day between the demo's post period
  // and the billing start feeds nothing.
  const monitoringStart = await circuitMonitoringStart(circuitId);
  // What the detector actually saw, per flagged day (2026-10-06, user-caught:
  // "Flagged" rendered with no reason anywhere on this table) — the newest
  // finding wins when more than one detector fired on the same date.
  const anomalyDetailByDay = new Map<string, string>();
  for (const a of await db.readingAnomaly.findMany({
    where: { circuitId, date: { not: null } },
    orderBy: { detectedAt: "asc" },
    select: { date: true, detail: true },
  })) {
    anomalyDetailByDay.set(a.date!.toISOString().slice(0, 10), a.detail);
  }
  const monitoringDays: StoredReadingDTO[] = circuit.meterReadings
          .filter((r) => monitoringStart === null || r.date.getTime() >= monitoringStart.getTime())
          .map((r) => {
            const b = savingsBaselineAt(circuit, r.date);
            const pct = b === null ? null : savingsPct(b, r.kWh, exclusion);
            return {
              id: r.id,
              date: r.date.toISOString().slice(0, 10),
              kWh: r.kWh,
              intervalCount: r.intervalCount,
              expectedIntervals: r.expectedIntervals,
              phase: "monitoring" as const,
              excluded: r.excludedAt !== null,
              flagged: r.anomalyFlag,
              flaggedReason: r.anomalyFlag ? (anomalyDetailByDay.get(r.date.toISOString().slice(0, 10)) ?? null) : null,
              // Days the meter store never saw (upload-era rows) stay null —
              // absence of hour-level truth is not evidence of silence.
              dataHours: r.dataHours ?? dataHoursByDay.get(r.date.toISOString().slice(0, 10)) ?? null,
              excludedReason: r.excludedReason,
              released: r.usedInCalculationId !== null,
              superseded: r.supersededAt !== null,
              variancePct: null,
              varianceBand: null,
              savingsPct: pct,
              savingsBand: pct === null ? null : savingsBand(pct),
              dayClass: r.dayClass,
              dayClassHoursExpected: r.dayClassHoursExpected,
              dayClassHoursPresent: r.dayClassHoursPresent,
              validOverride: r.validOverrideAt !== null,
              validOverrideReason: r.validOverrideReason,
              hourlyNormalCount: r.hourlyNormalCount,
              hourlySuspectCount: r.hourlySuspectCount,
              hourlyAnomalyCount: r.hourlyAnomalyCount,
            };
          });

  // The demo record behind the agreement: what the demos measured, before
  // any override, and the baseline they measured against.
  const demoDerived = deriveBenchmark(
    circuit.demos.flatMap((d) => (d.savingsPct === null ? [] : [{ id: d.id, sequence: d.sequence, rejected: d.rejected, savingsPct: d.savingsPct }])),
  );
  const demoBaseline = circuit.preInstallBaseline;
  const baselineRescaled = baselineNow !== null && demoBaseline !== null && Math.abs(baselineNow - demoBaseline) > 0.005;

  // Savings by period, each over its own days against the baseline in force.
  const monthOf = (d: string) => d.slice(0, 7);
  const nowIso = new Date().toISOString();
  const thisMonth = monthOf(nowIso);
  const lastMonth = monthOf(new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)).toISOString());
  const thisYear = nowIso.slice(0, 4);
  // Each day against the baseline in force THAT DAY (INV-07 replay), not a
  // single "now" figure spanning periods that may cross a rescale (2026-10-02,
  // user-caught on a printed report whose headline and day rows disagreed).
  const baselineAt = (d: Date) => savingsBaselineAt(circuit, d);
  const periodPct = (days: StoredReadingDTO[]) => {
    const s = periodSavingsSummary(baselineAt, days.map((d) => ({ date: d.date, kWh: d.kWh, excluded: d.excluded })), exclusion);
    return s.savingsPct === null ? null : { pct: s.savingsPct, band: s.band, days: days.filter((d) => !d.excluded).length };
  };
  const savingsRows = [
    { label: "This month", value: periodPct(monitoringDays.filter((d) => monthOf(d.date) === thisMonth)) },
    { label: "Last month", value: periodPct(monitoringDays.filter((d) => monthOf(d.date) === lastMonth)) },
    { label: "This year", value: periodPct(monitoringDays.filter((d) => d.date.startsWith(thisYear))) },
    { label: "Overall", value: periodPct(monitoringDays) },
  ];

  const fmtDate = (d: Date | null | undefined) => (d ? formatDate(d) : null);
  const contractSince = fmtDate(pipeline?.contract?.termStart ?? pipeline?.contract?.activatedAt);
  const billingStarted = fmtDate(pipeline?.installationProject?.certificate?.billingStartDate);

  return (
    <>
      <PageHeader
        backHref="/admin/live-monitoring"
        title={circuit.society.name}
        chip={
          blocker ? (
            <StatusChip tone="warn">Not live yet</StatusChip>
          ) : (
            <StatusChip tone="ok">Live monitoring</StatusChip>
          )
        }
        subtitle={`${circuit.name} · ${circuit.meteredLightCount} metered · ${describeLights(
          circuit.representedLightCount,
          demoLightsInstalled({ meteredLightCount: circuit.meteredLightCount, demos: circuit.demos.filter((d) => !d.voidedAt), devices: circuit.devices }),
        )}`}
        action={
          !blocker && canIngest ? (
            <Link
              href={circuit.meterDevice ? `/admin/meters/${circuit.meterDevice.id}` : "/admin/readings"}
              className="btn-primary"
            >
              {circuit.meterDevice ? "Upload the meter's readings" : "Monthly upload"}
            </Link>
          ) : undefined
        }
      />

      {blocker ? (
        <Card className="p-5 max-w-2xl">
          <p className="text-sm">{blocker}</p>
          <p className="mt-3 text-sm">
            <Link href={circuitHref} className="link-arrow">
              Open the circuit&apos;s commissioning page →
            </Link>
          </p>
        </Card>
      ) : (
        <>
          {/* Grouped, not one tile per figure (the user's call, 2026-08-28):
              the agreement, the demo record it rests on, and the savings by
              period each read as one story rather than eight loose numbers. */}
          <div className="mb-8 grid gap-4 lg:grid-cols-3">
            <Card className="p-5">
              <p className="lbl mb-3">The agreement</p>
              <p className="flex items-baseline gap-2">
                <span className="num text-[28px] font-semibold leading-none">
                  {circuit.benchmarkSavingsPct?.toFixed(1) ?? "—"}%
                </span>
                <span className="text-[13px] text-[var(--text-muted)]">benchmark, fixed for the term</span>
              </p>
              <dl className="mt-4 space-y-2 text-[13px]">
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--text-subtle)]">Contract in force since</dt>
                  <dd className="num">{contractSince ?? <span className="text-[var(--text-subtle)]">not recorded</span>}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--text-subtle)]">Billing started</dt>
                  <dd className="num">{billingStarted ?? <span className="text-[var(--text-subtle)]">not recorded</span>}</dd>
                </div>
              </dl>
            </Card>

            <Card className="flex flex-col p-5">
              <p className="lbl mb-3">The demo behind it</p>
              <dl className="space-y-2 text-[13px]">
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--text-subtle)]">
                    {baselineRescaled ? "Baseline at demo" : "Demo baseline · in force"}
                  </dt>
                  <dd className="num">{demoBaseline !== null ? `${demoBaseline.toFixed(2)} kWh/day` : "—"}</dd>
                </div>
                {baselineRescaled && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[var(--text-subtle)]">
                      {circuit.savingsAgainst === "theoretical" ? "Theoretical consumption in force (rescaled)" : "Baseline in force (rescaled)"}
                    </dt>
                    <dd className="num">{baselineNow?.toFixed(2)} kWh/day</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--text-subtle)]">Demo-measured benchmark</dt>
                  <dd className="num">
                    {demoDerived.raw !== null ? `${demoDerived.raw.toFixed(2)}%` : (
                      <span className="text-[var(--text-subtle)]">no demo on record</span>
                    )}
                  </dd>
                </div>
                {demoDerived.raw !== null &&
                  circuit.benchmarkSavingsPct !== null &&
                  Math.abs(demoDerived.raw - circuit.benchmarkSavingsPct) > 0.05 && (
                    <p className="pt-1 text-[12px] text-[var(--text-muted)]">
                      The agreed figure differs from what the demo measured — the agreement is what
                      billing follows; the measurement stays on record.
                    </p>
                  )}
              </dl>
              {/* Named for what the reader gets, not for the internal phase:
                  "commissioning record" meant nothing to its own audience
                  (user, 2026-08-28). */}
              <div className="-mx-5 -mb-5 mt-auto pt-4">
                <Link
                  href={circuitHref}
                  className="flex items-center justify-between gap-2 px-5 py-3 text-[13.5px] font-semibold"
                  style={{
                    background: "var(--accent-subtle)",
                    borderTop: "1px solid var(--accent-line)",
                    borderRadius: "0 0 var(--r-md) var(--r-md)",
                    color: "var(--accent)",
                  }}
                >
                  Circuit setup &amp; history
                  <svg viewBox="0 0 16 16" style={{ width: 14, height: 14, flexShrink: 0 }} aria-hidden>
                    <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
              </div>
            </Card>

            <Card className="flex flex-col p-5">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <p className="lbl">Savings</p>
                <span className="text-[12px] text-[var(--text-subtle)]">
                  against {baselineNow?.toFixed(2) ?? "—"} kWh/day
                </span>
              </div>
              <dl className="space-y-2 text-[13px]">
                {savingsRows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-4">
                    <dt className="text-[var(--text-subtle)]">{row.label}</dt>
                    <dd>
                      {row.value === null ? (
                        <span className="text-[var(--text-subtle)]">no days</span>
                      ) : (
                        <span
                          className="num inline-block rounded-[var(--r-sm)] px-2 py-0.5 text-[12px] font-semibold"
                          style={{
                            background: row.value.band ? SAVINGS_BAND_META[row.value.band].bg : "var(--neu-bg)",
                          }}
                        >
                          {row.value.pct.toFixed(1)}%
                          <span className="ml-1.5 font-normal text-[var(--text-muted)]">
                            · {row.value.days}d
                          </span>
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t pt-2 text-[12px] text-[var(--text-subtle)]" style={{ borderColor: "var(--border)" }}>
                <span>
                  {monitoringDays.length} days recorded
                  {monitoringDays.filter((d) => d.excluded).length > 0 &&
                    ` · ${monitoringDays.filter((d) => d.excluded).length} excluded`}
                  {monitoringDays.filter((d) => d.flagged).length > 0 &&
                    ` · ${monitoringDays.filter((d) => d.flagged).length} flagged`}
                </span>
              </p>
              {monitoringDays.length > 0 && (
                <div className="-mx-5 -mb-5 mt-auto pt-4">
                  <Link
                    href={`${circuitHref}/reports/monthly`}
                    className="flex items-center justify-between gap-2 px-5 py-3 text-[13.5px] font-semibold"
                    style={{
                      background: "var(--accent-subtle)",
                      borderTop: "1px solid var(--accent-line)",
                      borderRadius: "0 0 var(--r-md) var(--r-md)",
                      color: "var(--accent)",
                    }}
                  >
                    Monthly savings report
                    <svg viewBox="0 0 16 16" style={{ width: 14, height: 14, flexShrink: 0 }} aria-hidden>
                      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </Link>
                </div>
              )}
            </Card>
          </div>

          <ExclusionNote
            exclusion={exclusion}
            before={baselineNow}
            after={null}
            title="Savings here are on the replaced lights"
            className="mb-5"
          />

          <section className="max-w-none">
            {/* The readings are what this screen is FOR — they open at the
                top, latest first, with the recording flow behind the header
                button rather than a card pushing them below the fold. */}
            <ScheduleSwitch circuitId={circuit.id} hours={circuit.workingHours} canEdit={canIngest} />
            <ReadingsExplorer readings={monitoringDays} canEdit={canIngest} halfDay={scheduleOf(circuit.workingHours) === "half_day"} />
          </section>
        </>
      )}
    </>
  );
}
