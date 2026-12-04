import { isSuperAdmin } from "@/lib/super-admin";
import Link from "next/link";
import { formatDate, formatInstant, monthLabel } from "@/lib/format-date";
import { settledTotal } from "@/lib/payment";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { Card, CardTitle, PageHeader, PageRibbon, Stat, StatRow, StatusChip } from "@/components/ui";
import { CALCULATION_STATUS, SERVICE_LINE_LABEL } from "@/lib/status-maps";
import { canRelease, isOps, requireBillingReader } from "../access";
import { refuseRelease } from "@/lib/invoice-reconciliation";
import { loadSocietyDues } from "@/lib/dues-loader";
import { monitoringStart } from "@/lib/monitoring";
import { InvoicePanel } from "./invoice-panel";
import { ZohoChangedReprocess } from "./zoho-changed-reprocess";

// MS-08 / FEAT-048 — one month's run, line by line.
//
// INV-02 is the whole point of this screen: every figure a society is billed
// on has to trace back to the readings and the benchmark version that
// produced it. So the table shows the CON-11 chain in the order it is
// computed — metered kWh, extrapolated to the represented count, measured
// savings against the baseline in force, deviation from the benchmark, the
// pricing basis that follows, and only then the money.
export const dynamic = "force-dynamic";

const rupees = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function CalculationPage({
  params,
  searchParams,
}: {
  params: Promise<{ calculationId: string }>;
  searchParams: Promise<{ history?: string; from?: string }>;
}) {
  const gate = await requireBillingReader();
  if (!gate.ok) redirect("/admin");
  const { calculationId } = await params;
  const sp = await searchParams;

  // An old link to a superseded version opens the version that bills now
  // (2026-12-03, user-caught: an old October page still showed the figures it
  // was replaced for). The old one stays readable with ?history=1.
  if (sp.history !== "1") {
    let latest = calculationId;
    for (let i = 0; i < 50; i++) {
      const row = await db.monthlyCalculation.findUnique({ where: { id: latest }, select: { status: true, supersededById: true } });
      if (!row || row.status !== "superseded" || !row.supersededById) break;
      latest = row.supersededById;
    }
    if (latest !== calculationId) redirect(`/admin/billing/${latest}?from=${calculationId}`);
  }

  const calc = await db.monthlyCalculation.findUnique({
    where: { id: calculationId },
    include: {
      society: true,
      contractTermVersion: true,
      supersededBy: { select: { id: true, version: true } },
      feeLines: {
        orderBy: { amount: "desc" },
        include: {
          circuit: { select: { id: true, lightType: true, name: true, location: true, societyId: true } },
          deviationReview: { include: { owner: { select: { name: true, email: true } } } },
        },
      },
      invoices: {
        include: {
          // A service line billed to a pump room (2026-11-19) is part of the
          // bill but makes no lighting fee line — listed beside them below.
          lines: { where: { pumpMeterId: { not: null } }, orderBy: { lineNo: "asc" }, include: { pumpMeter: { select: { id: true, roomType: true, vendorSubjectLabel: true } } } },
          payments: true,
          extensions: { select: { days: true } },
          voidedBy: { select: { name: true, email: true } },
        },
        orderBy: { uploadedAt: "desc" },
      },
    },
  });
  if (!calc) notFound();

  // Whether the invoice behind this month came from Zoho and has since
  // changed there (2026-10-06) — the intake review page redirects straight
  // here for a submitted row, so this is the only screen that can ever
  // offer the correction. invoice-rederive.ts re-points the intake row
  // forward on every re-derivation, so it always names the live version.
  const sourceIntake = await db.invoiceIntake.findFirst({
    where: { monthlyCalculationId: calc.id },
    select: { id: true, zohoChangedAt: true, extraction: true, review: true, zohoInvoiceId: true },
  });
  // The month went through with figures that are not the invoice's own
  // reading (2026-12-02, user-caught): offered for reprocessing too.
  const readTotal = (sourceIntake?.extraction as { total?: { value?: number } } | null)?.total?.value ?? null;
  const submittedTotal = (sourceIntake?.review as { total?: number } | null)?.total ?? null;
  const figuresDiffer = !!sourceIntake?.zohoInvoiceId && readTotal !== null && submittedTotal !== null && Math.abs(readTotal - submittedTotal) >= 0.01;

  // At most one is ever live (a partial unique index guarantees it) — the
  // rest are void, kept as history rather than hidden (2026-09-12).
  const liveInvoice = calc.invoices.find((i) => !i.voidedAt) ?? null;
  // Where an extra or a shortfall would be carried: the society's next invoice (2026-11-30).
  const nextInvoice = await db.billingInvoice.findFirst({
    where: { voidedAt: null, calculation: { societyId: calc.societyId, serviceLine: calc.serviceLine, period: { gt: calc.period }, status: { not: "superseded" } } },
    orderBy: { calculation: { period: "asc" } },
    select: { number: true },
  });
  const voidedInvoices = calc.invoices.filter((i) => i.voidedAt);

  // The society's dues (2026-12-04): late fees and the hold, as the sweep reads them.
  const dues = liveInvoice && liveInvoice.releasedAt ? await loadSocietyDues(calc.societyId) : null;
  const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const arrears = dues
    ? {
        hold: dues.holdSince !== null,
        lines: [
          dues.pastDueAmount > 1 ? `${inr(dues.pastDueAmount)} overdue for this society, ${dues.daysLate} day${dues.daysLate === 1 ? "" : "s"} late · ${dues.consecutiveUnpaid} of ${dues.settings.monthsBeforeHold} bills in a row before a hold.` : "",
          dues.unbilledLateFees > 0 ? `Late fee ${inr(dues.unbilledLateFees)} to add to the next invoice.` : "",
          dues.holdSince ? `On hold since ${formatDate(dues.holdSince)} — services terminate ${formatDate(dues.terminateOn)} if unpaid; the portal is limited to bills and documents.` : "",
        ].filter(Boolean),
      }
    : null;

  // The per-part terms a multi-deal month billed under, from the frozen
  // snapshot (GATE-01) — the single pointer above is null in that case.
  // CON-47 — an invoice-first month's per-line notes: how its readings
  // classified (complete / partial / offline) and which basis it rests on.
  const snapshotLines = (
    ((calc.inputVersionSnapshot as { lines?: unknown[] } | null)?.lines ?? []) as Array<{
      circuitId: string;
      basis?: string;
      readingsNote?: string | null;
      societyNet?: number;
    }>
  );
  const noteFor = (circuitId: string) => snapshotLines.find((x) => x.circuitId === circuitId) ?? null;
  const snapshotParts = (
    ((calc.inputVersionSnapshot as { parts?: unknown[] } | null)?.parts ?? []) as Array<{
      contractId: string;
      deal: string;
      contractTermVersion: number;
      unitElectricityRate: number;
      revenueSharePct: number;
    }>
  ).filter((pt) => pt && typeof pt.deal === "string");

  // Billing start (2026-09-30, user-asked): "there is no billing start date
  // mentioned anywhere". Resolved the one way this whole codebase resolves it
  // — the completion certificate's own date, else the contract's term start
  // (monitoringStart(), the same function the societies list and invoice-
  // month-loader both read) — for every contract this month billed under.
  const contractIds = Array.from(
    new Set(
      [calc.contractTermVersion?.contractId, ...snapshotParts.map((p) => p.contractId)].filter(
        (x): x is string => !!x,
      ),
    ),
  );
  const contracts = contractIds.length
    ? await db.contract.findMany({
        where: { id: { in: contractIds } },
        select: {
          id: true,
          termStart: true,
          termEnd: true,
          pipeline: { select: { installationProject: { select: { certificate: { select: { billingStartDate: true } } } } } },
        },
      })
    : [];
  const billingFacts = contracts.map((c) => ({
    contractId: c.id,
    termStart: c.termStart,
    termEnd: c.termEnd,
    billingStart: monitoringStart({
      certificateBillingStart: c.pipeline.installationProject?.certificate?.billingStartDate ?? null,
      contractTermStart: c.termStart,
    }),
  }));
  // Whether this circuit-owning contract's very first invoice is THIS
  // calculation, so the page can say "first invoice" rather than leave the
  // reader to work it out from the period alone.
  const earliestReleasedPeriod = contractIds.length
    ? await db.monthlyCalculation.findFirst({
        where: { societyId: calc.societyId, serviceLine: calc.serviceLine, releasedAt: { not: null } },
        orderBy: { period: "asc" },
        select: { period: true },
      })
    : null;
  const isFirstInvoice = earliestReleasedPeriod?.period === calc.period;

  const meta = CALCULATION_STATUS[calc.status];
  const outOfBand = calc.feeLines.filter((l) => l.complianceResult === "out_of_band");
  const approaching = calc.feeLines.filter((l) => l.approaching && l.complianceResult === "in_band");
  // FEAT-048-AC-1: the society total is the SUM of the fee lines, never a
  // separately-computed figure. Recomputing it here is the cheapest possible
  // assertion of that, and it is shown rather than assumed.
  const lineSum = calc.feeLines.reduce((n, l) => n + l.amount, 0);
  const sumMatches = Math.abs(lineSum - calc.subtotal) < 0.005;
  const pumpLines = calc.invoices.find((i) => !i.voidedAt)?.lines ?? [];
  const pumpSum = pumpLines.reduce((n, l) => n + l.amount, 0);
  const ROOM_KIND: Record<string, string> = { domestic: "Domestic", stp: "STP", fire: "Fire" };

  const unresolvedDeviationCount = calc.feeLines.filter(
    (l) => l.deviationReview && !["decided", "closed"].includes(l.deviationReview.state),
  ).length;
  const releaseBlockedReason = refuseRelease({
    calculation: { status: calc.status },
    invoice: liveInvoice ? { reconciliationStatus: liveInvoice.reconciliationStatus } : null,
    unresolvedDeviationCount,
  });

  return (
    <>
      {/* A superseded version is still readable — it is what a society may
          have been shown — but it must never read as the live figure. */}
      {sp.from && (
        <PageRibbon tone="neutral">
          The link you followed was to an earlier version of this month; this is the version that bills now.{" "}
          <Link href={`/admin/billing/${sp.from}?history=1`} className="underline font-medium">
            Open the earlier version
          </Link>
        </PageRibbon>
      )}
      {calc.status === "superseded" && calc.supersededBy && (
        <PageRibbon tone="neutral">
          This is version {calc.version}, superseded by{" "}
          <Link href={`/admin/billing/${calc.supersededBy.id}?history=1`} className="underline font-medium">
            version {calc.supersededBy.version}
          </Link>
          . It is kept as the record of what this month once computed to; the newer
          version is the one that bills.
        </PageRibbon>
      )}
      {calc.status === "held" && (
        <PageRibbon tone="warn">
          <strong>Held — this month is not billable.</strong> {calc.heldReason}
        </PageRibbon>
      )}

      <PageHeader
        backHref={`/admin/billing/close/${calc.societyId}?period=${calc.period}`}
        title={calc.society.name}
        subtitle={`${calc.period} · ${SERVICE_LINE_LABEL[calc.serviceLine] ?? calc.serviceLine} · version ${calc.version}`}
        chip={<StatusChip tone={meta.tone}>{meta.label}</StatusChip>}
      />

      <StatRow>
        <Stat
          label="Society total"
          value={calc.status === "held" ? "—" : rupees(calc.total)}
          tone="accent"
          detail={calc.status === "held" ? "nothing computed" : `${calc.feeLines.length} circuit fee line${calc.feeLines.length === 1 ? "" : "s"}`}
        />
        <Stat
          label="Saved this month"
          value={calc.status === "held" ? "—" : `${calc.totalSavedKwh.toFixed(1)} kWh`}
          detail={calc.status === "held" ? "—" : `worth ${rupees(calc.totalSavedValue)}`}
        />
        <Stat
          label="Reading coverage"
          value={calc.status === "held" ? "—" : `${calc.coverageDays}/${calc.coverageOfDays}`}
          tone={calc.coverageDays < calc.coverageOfDays ? "warn" : "ok"}
          detail={
            calc.coverageDays < calc.coverageOfDays
              ? "carried through every derived figure"
              : "every day reported"
          }
        />
        <Stat
          label="Out of band"
          value={outOfBand.length}
          tone={outOfBand.length > 0 ? "warn" : "ok"}
          detail={
            outOfBand.length > 0
              ? `${outOfBand.length} deviation review${outOfBand.length === 1 ? "" : "s"} raised`
              : approaching.length > 0
                ? `${approaching.length} approaching the band`
                : "every circuit inside its band"
          }
        />
      </StatRow>

      {/* CON-22 / FEAT-051 — a partial month says so in words, not just by
          being a smaller number than last month's, and the period + when
          billing started are always stated — not just implied by the page's
          own subtitle (user-caught 2026-09-30: "there is no invoice period
          mentioned... there is no billing start date mentioned anywhere"). */}
      <Card className="mb-6 p-6">
        <CardTitle>Billing period</CardTitle>
        <p className="text-sm text-[var(--text-muted)]">
          <strong>{monthLabel(calc.period)}</strong>
          {isFirstInvoice && " — the first invoice released for this deal"}
          {calc.proratedDays !== null && calc.daysInMonth !== null && (
            <>
              {" · bills "}
              <strong className="num">{calc.proratedDays}</strong> of{" "}
              <strong className="num">{calc.daysInMonth}</strong> day
              {calc.daysInMonth === 1 ? "" : "s"}
              {calc.proratedDays !== calc.daysInMonth
                ? // A genuine partial month — worth naming that it is one, and
                  // that the figure below is computed, never typed in.
                  ` — a partial month; every fee line is scaled by ${calc.proratedDays}/${calc.daysInMonth}, the figure computed, never entered.`
                : "."}
            </>
          )}
        </p>
        {billingFacts.length > 0 && (
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {billingFacts.length === 1
              ? "Billing on this contract started "
              : "Billing started "}
            {billingFacts.map((f, i) => (
              <span key={f.contractId}>
                {i > 0 && "; "}
                {billingFacts.length > 1 && `contract ${i + 1}: `}
                <strong>{f.billingStart ? formatDate(f.billingStart) : "not recorded"}</strong>
              </span>
            ))}
            {calc.proratedDays !== null &&
              calc.daysInMonth !== null &&
              calc.proratedDays === calc.daysInMonth &&
              !isFirstInvoice &&
              " — this is a later, full calendar month, not this contract's first."}
          </p>
        )}
      </Card>

      {sourceIntake && (sourceIntake.zohoChangedAt || figuresDiffer) && canRelease(gate.actor) && (
        <ZohoChangedReprocess
          intakeId={sourceIntake.id}
          changedAt={sourceIntake.zohoChangedAt ? formatInstant(sourceIntake.zohoChangedAt) : null}
          figuresNote={figuresDiffer ? `The invoice reads ₹${readTotal!.toLocaleString("en-IN", { minimumFractionDigits: 2 })}, but this month was submitted with ₹${submittedTotal!.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.` : null}
          wasReleased={calc.status === "released"}
        />
      )}

      {calc.status !== "held" && (
        <InvoicePanel
          calculationId={calc.id}
          calculationStatus={calc.status}
          periodLabel={monthLabel(calc.period)}
          isFirstInvoice={isFirstInvoice}
          proratedDays={calc.proratedDays}
          daysInMonth={calc.daysInMonth}
          canRelease={canRelease(gate.actor)}
          isOps={isOps(gate.actor)}
          canEditPayments={isSuperAdmin(gate.actor.email)}
          nextInvoiceNumber={nextInvoice?.number ?? null}
          releaseBlockedReason={releaseBlockedReason}
          voidedInvoices={voidedInvoices.map((i) => ({
            id: i.id,
            number: i.number,
            amount: i.amount,
            voidedAt: i.voidedAt!.toISOString(),
            voidedBy: i.voidedBy?.name ?? i.voidedBy?.email ?? "—",
            voidReason: i.voidReason ?? "",
          }))}
          invoice={
            liveInvoice
              ? {
                  id: liveInvoice.id,
                  number: liveInvoice.number,
                  issueDate: liveInvoice.issueDate.toISOString(),
                  dueDate: liveInvoice.dueDate.toISOString(),
                  amount: liveInvoice.amount,
                  computedAmount: liveInvoice.computedAmount,
                  reconciliationStatus: liveInvoice.reconciliationStatus,
                  status: liveInvoice.status,
                  fileName: liveInvoice.fileName,
                  paidTotal: settledTotal(liveInvoice.payments),
                  subtotal: liveInvoice.subtotal ?? null,
                  payments: liveInvoice.payments.map((p) => ({
                    id: p.id,
                    amount: p.amount,
                    tdsAmount: p.tdsAmount,
                    method: p.method,
                    utrNumber: p.utrNumber,
                    chequeNumber: p.chequeNumber,
                    chequeDate: p.chequeDate?.toISOString() ?? null,
                    chequeBank: p.chequeBank,
                    confirmedAsOf: p.confirmedAsOf.toISOString(),
                    reference: p.reference,
                    attachments: (p.attachments as { key: string; name: string; kind: string }[] | null) ?? [],
                  })),
                  paymentStatusConfirmedAt: liveInvoice.paymentStatusConfirmedAt?.toISOString() ?? null,
                }
              : null
          }
          arrears={arrears}
        />
      )}

      {calc.status === "held" ? (
        <Card className="p-6">
          <CardTitle>Why it is held</CardTitle>
          <p className="text-sm">{calc.heldReason}</p>
          <p className="text-sm text-[var(--text-muted)] mt-2">
            Fix the inputs — resolve the reading flags, accept the coverage, or record the missing
            readings — then run the month again. Figures are never hand-corrected.
          </p>
        </Card>
      ) : (
        <>
          {/* The title keeps the card's padding; the table runs edge to edge in its own scroll box. */}
          <Card className="mb-6 overflow-hidden">
            <div className="px-6 pb-2 pt-6">
              <CardTitle className="mb-0 flex flex-wrap items-center gap-2">
                {pumpLines.length > 0 ? "Fee lines, per circuit and pump room" : "Fee lines, per circuit"}
                {!sumMatches && (
                  <StatusChip tone="bad">Lines do not sum to the subtotal</StatusChip>
                )}
              </CardTitle>
            </div>
            <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Circuit</th>
                  <th className="text-right">Metered kWh</th>
                  <th className="text-right">Extrapolated</th>
                  <th className="text-right">Measured</th>
                  <th className="text-right">Benchmark</th>
                  <th className="text-right">Deviation</th>
                  <th>Basis</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {calc.feeLines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <Link
                        href={`/admin/societies/${l.circuit.societyId}/circuits/${l.circuit.id}`}
                        className="font-medium hover:underline"
                      >
                        {l.circuit.name}
                      </Link>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        {l.meteredLightCount} metered of {l.representedLightCount} represented ·{" "}
                        {l.coverageDays} complete day{l.coverageDays === 1 ? "" : "s"}
                        {calc.source === "invoice" && (
                          <>
                            {" · "}
                            <span style={{ color: l.basis === "measured" ? "var(--ok-fg)" : "var(--info-fg)" }}>
                              {l.basis === "measured" ? "measured" : "agreed basis"}
                            </span>
                          </>
                        )}
                      </p>
                      {noteFor(l.circuitId)?.readingsNote && (
                        <p className="mt-1 text-[12.5px]" style={{ color: "var(--warn-fg)" }}>
                          {noteFor(l.circuitId)!.readingsNote}
                        </p>
                      )}
                    </td>
                    <td className="num text-right">{l.meteredKwh.toFixed(2)}</td>
                    <td className="num text-right">{l.extrapolatedConsumption.toFixed(2)}</td>
                    <td className="num text-right">{l.measuredSavingsPct.toFixed(2)}%</td>
                    <td className="num text-right">{l.benchmarkSavingsPct.toFixed(2)}%</td>
                    <td className="num text-right">
                      {l.deviationPct > 0 ? "+" : ""}
                      {l.deviationPct.toFixed(2)}%
                    </td>
                    <td>
                      {l.complianceResult === "out_of_band" ? (
                        <StatusChip tone="warn">
                          {l.pricingBasis === "actual_metered" ? "Actual metered" : "Out of band"}
                        </StatusChip>
                      ) : l.approaching ? (
                        <StatusChip tone="info">Approaching</StatusChip>
                      ) : (
                        <StatusChip tone="ok">Fixed</StatusChip>
                      )}
                      {l.consecutiveBreachCount > 1 && (
                        <p className="text-[11px] text-[var(--warn-fg)] mt-1">
                          {l.consecutiveBreachCount} months consecutive
                        </p>
                      )}
                    </td>
                    <td className="num text-right font-semibold">{rupees(l.amount)}</td>
                  </tr>
                ))}
                {pumpLines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <Link href={`/admin/pump-rooms/${l.pumpMeter!.id}`} className="font-medium hover:underline">
                        Pump room{l.pumpMeter!.roomType ? ` · ${ROOM_KIND[l.pumpMeter!.roomType] ?? l.pumpMeter!.roomType}` : ""}
                      </Link>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        Invoice line {l.lineNo} · billed to the pump room — its savings come from the pump room&apos;s own baseline, not this line
                      </p>
                    </td>
                    <td className="num text-right">—</td>
                    <td className="num text-right">—</td>
                    <td className="num text-right">—</td>
                    <td className="num text-right">—</td>
                    <td className="num text-right">—</td>
                    <td>
                      <StatusChip tone="neu">Pump room</StatusChip>
                    </td>
                    <td className="num text-right font-semibold">{rupees(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={7} className="font-medium text-right">
                    {pumpLines.length > 0
                      ? "Lighting subtotal — the sum of the circuit lines, the figure the savings are worked from"
                      : "Subtotal — the sum of the lines above, not a separate figure"}
                  </td>
                  <td className="num text-right font-semibold">{rupees(calc.subtotal)}</td>
                </tr>
                {pumpLines.length > 0 && (
                  <tr>
                    <td colSpan={7} className="font-medium text-right">
                      With the pump room — the invoice&apos;s subtotal
                    </td>
                    <td className="num text-right font-semibold">{rupees(calc.subtotal + pumpSum)}</td>
                  </tr>
                )}
                {calc.total !== calc.subtotal && (
                  <tr>
                    <td colSpan={7} className="font-medium text-right">
                      {/* Name the reason the two differ. "Total after
                          adjustments" on a month whose only difference is
                          proration is the same unnamed-figure problem as the
                          baseline pair fixed on 2026-08-21. */}
                      {calc.proratedDays !== null && calc.daysInMonth !== null
                        ? `Total — prorated ${calc.proratedDays}/${calc.daysInMonth} of the month`
                        : "Total after adjustments"}
                    </td>
                    <td className="num text-right font-semibold">{rupees(calc.total)}</td>
                  </tr>
                )}
              </tfoot>
            </table>
            </div>
          </Card>

          {outOfBand.length > 0 && (
            <Card className="mb-6 p-6">
              <CardTitle>Deviations raised</CardTitle>
              <p className="text-sm text-[var(--text-muted)] mb-3">
                A circuit measuring outside its contracted band raises exactly one review, and only
                that circuit&apos;s fee line is at risk. A review needs an owner and
                a root cause before it can close.
              </p>
              <ul className="space-y-2">
                {outOfBand.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <span>
                      <span className="font-medium">{l.circuit.name}</span>{" "}
                      <span className="num text-[var(--text-muted)]">
                        {l.measuredSavingsPct.toFixed(2)}% against {l.benchmarkSavingsPct.toFixed(2)}%
                      </span>
                    </span>
                    {l.deviationReview ? (
                      <Link href={`/admin/billing/deviations/${l.deviationReview.id}`}>
                        <StatusChip tone={l.deviationReview.state === "closed" ? "ok" : "warn"}>
                          {l.deviationReview.state === "closed"
                            ? `Closed · ${l.deviationReview.rootCause?.replace(/_/g, " ") ?? "no root cause"}`
                            : `Review it →`}
                        </StatusChip>
                      </Link>
                    ) : (
                      <StatusChip tone="neu">No review raised</StatusChip>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {/* GATE-01 — provenance. Not decoration: it is the only thing that makes
          a disputed figure answerable. */}
      <Card className="p-6">
        <CardTitle>What produced these figures</CardTitle>
        <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2 text-sm">
          <div>
            <dt className="lbl">Calculated</dt>
            <dd className="num">{calc.calculatedAt.toISOString().slice(0, 19).replace("T", " ")} UTC</dd>
          </div>
          <div>
            <dt className="lbl">Contract terms in force</dt>
            <dd>
              {calc.contractTermVersion ? (
                `v${calc.contractTermVersion.version} · ₹${calc.contractTermVersion.unitElectricityRate}/kWh · ${calc.contractTermVersion.revenueSharePct}% society`
              ) : snapshotParts.length > 0 ? (
                // A month combining several parts has no single set of terms
                // — each deal's are stated (CON-24 as amended).
                <span className="flex flex-col gap-0.5">
                  {snapshotParts.map((pt) => (
                    <span key={pt.contractId}>
                      {pt.deal}: v{pt.contractTermVersion} · ₹{pt.unitElectricityRate}/kWh ·{" "}
                      {pt.revenueSharePct}% society
                    </span>
                  ))}
                </span>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="lbl">Released</dt>
            <dd>{calc.releasedAt ? formatDate(calc.releasedAt) : "Not released"}</dd>
          </div>
          <div>
            <dt className="lbl">Version</dt>
            <dd className="num">{calc.version}</dd>
          </div>
        </dl>
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-medium">
            Input snapshot — every reading id and version behind these numbers
          </summary>
          <pre className="mt-2 overflow-x-auto rounded-[var(--r-sm)] p-3 text-[11px]" style={{ background: "var(--surface-active)" }}>
            {JSON.stringify(calc.inputVersionSnapshot, null, 2)}
          </pre>
        </details>
      </Card>
    </>
  );
}
