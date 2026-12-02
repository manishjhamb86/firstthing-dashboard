import { formatDate } from "@/lib/format-date";
import { describePricing } from "@/lib/offer";
import { dealLabel } from "@/lib/deal-scope";
import { inventoryCountFor } from "@/lib/light-type";
import { RepresentedCountForm } from "@/app/admin/societies/[id]/circuits/[circuitId]/represented-count-form";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { DEMO_LIGHTS_SELECT, demoLightsInstalled } from "@/lib/light-population";
import { requireAdminPage } from "@/lib/admin-permissions";
import { Card, CardTitle, EmptyState, PageHeader, StatusChip } from "@/components/ui";
import { BENCHMARK_SOURCE_LABEL, OFFER_STATUS, statusMeta } from "@/lib/status-maps";
import { termPricedLights, type OfferCircuitTerm } from "@/lib/offer";
import { offerBaseRows, worksheetInputsFromTerms } from "@/lib/offer-base";
import { CounterOfferPanel, OfferForm, type OfferFormDefaults } from "./offer-form";
import { OfferDatesForm } from "./offer-dates-form";
import { CorrectTermsForm } from "./correct-terms-form";
import { isSuperAdmin } from "@/lib/super-admin";
import { ALLOWED_TOLERANCE_PCT } from "@/lib/offer";

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const kwh = (n: number) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })} kWh`;

/** The worksheet's inputs as an offer recorded them — what a draft's form or a counter's form opens on. */
function formDefaults(o: {
  benchmarkSource: "measured" | "negotiated_fixed";
  tolerancePct: number;
  pricingModel: string;
  circuitTerms: unknown;
  unitElectricityRate: number;
  projectedMonthlyFee: number | null;
  revenueSharePct: number | null;
  termMonths: number;
  spareStockCount: number;
  exclusions: unknown;
  amcTerms: unknown;
}): OfferFormDefaults {
  return {
    benchmarkSource: o.benchmarkSource,
    tolerancePct: o.tolerancePct,
    pricingModel: o.pricingModel as OfferFormDefaults["pricingModel"],
    circuits: worksheetInputsFromTerms((o.circuitTerms as OfferCircuitTerm[]) ?? []),
    unitElectricityRate: o.unitElectricityRate,
    monthlyFee: o.projectedMonthlyFee,
    firsthingSharePct: o.revenueSharePct != null ? 100 - o.revenueSharePct : undefined,
    termMonths: o.termMonths,
    spareStockCount: o.spareStockCount,
    exclusions: Array.isArray(o.exclusions) ? (o.exclusions as string[]).join("\n") : "",
    amcTerms: o.amcTerms && typeof o.amcTerms === "object" && "summary" in o.amcTerms ? String((o.amcTerms as { summary: unknown }).summary ?? "") : "",
  };
}
import { IssueOfferButton, RecordOutcomeControls, RegenerateOffer } from "./offer-controls";

function daysSince(d: Date) {
  return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}

export default async function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminPage();
  const canEdit = session.user.adminPermissions?.includes("manage_pipeline") ?? false;
  if (!canEdit) redirect("/admin/pipeline");
  // Correcting the extrapolation base is the same PER-01 act as everywhere
  // else — the action re-checks it regardless.
  const canOverride =
    canEdit && (session.user.adminPermissions?.includes("manage_survey") ?? false);

  const { id } = await params;
  const pipeline = await db.pipeline.findUnique({
    where: { id },
    include: {
      society: true,
      // CON-11's extrapolation base, as this deal's own survey counted it —
      // what the offer's represented figures are checked against.
      siteSurvey: {
        select: {
          areas: { where: { voidedAt: null }, select: { lightType: true, count: true } },
          circuits: {
            where: { voidedAt: null },
            select: { id: true, lightType: true, representedLightCount: true, ...DEMO_LIGHTS_SELECT },
          },
        },
      },
      demoReports: { orderBy: { version: "desc" }, take: 1 },
      offers: {
        orderBy: { version: "desc" },
        include: { issuedBy: true, respondedBy: true },
      },
    },
  });
  if (!pipeline) notFound();

  const { rows: baseRows } = await offerBaseRows(id);
  const current = pipeline.offers[0] ?? null;
  const history = pipeline.offers.slice(1);
  const demoReport = pipeline.demoReports[0] ?? null;
  const status = current ? statusMeta(OFFER_STATUS, current.status) : null;

  // The offer is priced on the represented count, so a circuit representing
  // fewer lights than the survey counted is a wrong PRICE, not just a wrong
  // record — and this is the screen somebody reads the figure on.
  const inventoryTotals = new Map<string, { label: string; lights: number }>();
  for (const a of pipeline.siteSurvey?.areas ?? []) {
    const e = inventoryTotals.get(a.lightType) ?? { label: a.lightType, lights: 0 };
    e.lights += a.count;
    inventoryTotals.set(a.lightType, e);
  }
  const inventory = [...inventoryTotals.values()];
  const liveCircuits = new Map(
    (pipeline.siteSurvey?.circuits ?? []).map((c) => [c.id, { ...c, demoLights: demoLightsInstalled(c) }]),
  );
  // An offer term's count is the full installation (2026-09-27); offers
  // written before that stored full installation + demo lights. Either reading
  // of the same figure matches — only a count that is neither has moved on.
  const termMatches = (term: number, full: number, demo: number) => term === full || term === full + demo;
  // Correcting is refused once an offer has been issued — a counter-offer is
  // what versions a change the society has already been shown — so the control
  // is offered only while this one is still a draft.
  const mayCorrect = canOverride && current?.status === "draft";
  // Whether any circuit has moved on from what this offer was priced on.
  const anyCorrected =
    current != null &&
    (current.circuitTerms as OfferCircuitTerm[]).some((c) => {
      const live = liveCircuits.get(c.circuitId);
      return live != null && !termMatches(c.representedLightCount, live.representedLightCount, live.demoLights);
    });

  return (
    <>
      <PageHeader
        backHref={`/admin/pipeline/${pipeline.id}`}
        title={pipeline.society.name}
        chip={status ? <StatusChip tone={status.tone}>{status.label}</StatusChip> : undefined}
        subtitle={`Offer · ${dealLabel(pipeline.serviceLine, pipeline.dealScope)} · priced from the demo numbers`}
      />

      {!current ? (
        // FEAT-027-AC-2 — a clear "no offer yet" state with a generate action.
        <div className="max-w-none space-y-6">
          <EmptyState title="No offer yet">
            {demoReport
              ? "Generate one from the confirmed demo numbers — the commercial terms stay editable."
              : "There's no demo report yet. You can still issue an offer on the demo-skip path with a negotiated benchmark."}
          </EmptyState>
          <Card className="p-6">
            <CardTitle>Generate an offer</CardTitle>
            <div className="mt-4">
              <OfferForm
                pipelineId={pipeline.id}
                mode="generate"
                baseRows={baseRows}
                hasDemoReport={!!demoReport}
                // The tariff recorded at KYC is where the offer's unit rate starts.
                defaults={pipeline.society.electricityUnitRate != null ? { unitElectricityRate: pipeline.society.electricityUnitRate } : undefined}
              />
            </div>
          </Card>
        </div>
      ) : (
        <div className="max-w-none space-y-6">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <CardTitle>Version {current.version}</CardTitle>
              <StatusChip tone={status!.tone}>{status!.label}</StatusChip>
            </div>

            {current.status === "draft" ? (
              // A draft is edited where it stands (user-asked 2026-09-15:
              // "keep the offer editable"); issuing it is what freezes it.
              <div className="mt-4">
                <OfferForm
                  pipelineId={pipeline.id}
                  mode="edit"
                  offerId={current.id}
                  baseRows={baseRows}
                  hasDemoReport={!!demoReport}
                  defaults={formDefaults(current)}
                  aside={<IssueOfferButton pipelineId={pipeline.id} offerId={current.id} tone="secondary" />}
                />
              </div>
            ) : (
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3 mt-4 text-sm">
                <div>
                  <dt className="lbl">Lights as per agreement</dt>
                  <dd className="num">
                    {(current.circuitTerms as OfferCircuitTerm[]).reduce((n, c) => n + termPricedLights(c), 0).toLocaleString("en-IN")}
                  </dd>
                </div>
                <div>
                  <dt className="lbl">Benchmark source</dt>
                  <dd>
                    {BENCHMARK_SOURCE_LABEL[current.benchmarkSource]}
                    {(current.circuitTerms as OfferCircuitTerm[]).some(
                      (c) => c.demoBenchmarkSavingsPct != null && Math.abs(c.demoBenchmarkSavingsPct - c.benchmarkSavingsPct) > 1e-9,
                    ) && <span className="text-[var(--text-muted)]"> · benchmark negotiated</span>}
                  </dd>
                </div>
                <div>
                  <dt className="lbl">Tolerance band</dt>
                  <dd className="num">±{current.tolerancePct}%</dd>
                </div>
                <div>
                  <dt className="lbl">Projected energy saving</dt>
                  <dd className="num">{current.projectedSavedKwhPerMonth != null ? `${kwh(current.projectedSavedKwhPerMonth)}/month` : "—"}</dd>
                </div>
                <div>
                  <dt className="lbl">Unit rate</dt>
                  <dd className="num">₹{current.unitElectricityRate.toFixed(2)}/kWh</dd>
                </div>
                <div>
                  <dt className="lbl">Total expected saving</dt>
                  <dd className="num">{current.projectedSavedValue != null ? `${inr(current.projectedSavedValue)}/month` : "—"}</dd>
                </div>
                <div>
                  <dt className="lbl">Payable to FirsThing</dt>
                  <dd className="num">
                    {current.projectedMonthlyFee != null ? `${inr(current.projectedMonthlyFee)}/month` : "—"}
                    {current.pricingModel === "lump_sum" && <span className="text-[var(--text-muted)]"> · fixed</span>}
                  </dd>
                </div>
                <div>
                  <dt className="lbl">Society keeps</dt>
                  <dd className="num">
                    {current.projectedSavedValue != null && current.projectedMonthlyFee != null
                      ? `${inr(current.projectedSavedValue - current.projectedMonthlyFee)}/month`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="lbl">{current.pricingModel === "lump_sum" ? "Fee" : "Share of the saving"}</dt>
                  {/* Stated with the party named, deliberately: this exact
                      split has been shipped inverted twice in this project. */}
                  <dd className="num">{describePricing(current)}</dd>
                </div>
                <div>
                  <dt className="lbl">Term</dt>
                  <dd className="num">{current.termMonths} months</dd>
                </div>
                <div>
                  <dt className="lbl">Spare lights as per agreement</dt>
                  <dd className="num">{current.spareStockCount}</dd>
                </div>
                <div>
                  <dt className="lbl">Issued</dt>
                  <dd>
                    {current.issuedAt
                      ? `${formatDate(current.issuedAt)} by ${current.issuedBy?.name ?? current.issuedBy?.email ?? "—"}`
                      : "Not yet issued"}
                  </dd>
                </div>
                {current.respondedAt && (
                  <div>
                    <dt className="lbl">{statusMeta(OFFER_STATUS, current.status).label}</dt>
                    <dd>
                      {formatDate(current.respondedAt)}
                      {current.respondedBy ? ` by ${current.respondedBy.name ?? current.respondedBy.email}` : ""}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {/* A deal typed up long after it happened carries the dates it
                actually happened on (user-asked 2026-09-15). */}
            {current.status !== "draft" && current.issuedAt && canOverride && (
              <div className="mt-4">
                <OfferDatesForm
                  pipelineId={pipeline.id}
                  offerId={current.id}
                  issuedOn={current.issuedAt.toISOString().slice(0, 10)}
                  respondedOn={current.respondedAt ? current.respondedAt.toISOString().slice(0, 10) : null}
                />
              </div>
            )}
            {/* Correct an accepted offer's terms to match the signed agreement
                (2026-12-02) — the main admin account only. */}
            {current.status === "accepted" && isSuperAdmin(session.user.email) && (
              <div className="mt-3">
                <CorrectTermsForm
                  pipelineId={pipeline.id}
                  offerId={current.id}
                  circuits={(current.circuitTerms as OfferCircuitTerm[]).map((t) => ({
                    circuitId: t.circuitId,
                    label: t.location ? `${t.location} · ${t.lightType}` : t.lightType,
                    agreedLightCount: termPricedLights(t),
                    agreedSavingsPct: t.benchmarkSavingsPct,
                    preInstallKwhPerDay: t.preInstallKwhPerDay ?? (t.meteredLightCount > 0 ? ((t.preInstallBaseline ?? 0) / t.meteredLightCount) * termPricedLights(t) : 0),
                    pricedLights: termPricedLights(t),
                  }))}
                  unitRate={current.unitElectricityRate}
                  pricingModel={current.pricingModel === "lump_sum" ? "lump_sum" : "revenue_share"}
                  firsthingSharePct={current.revenueSharePct === null ? null : 100 - current.revenueSharePct}
                  lumpSumMonthlyFee={current.lumpSumMonthlyFee}
                  tolerancePct={current.tolerancePct}
                  termMonths={current.termMonths}
                  spareStockCount={current.spareStockCount}
                  tolerances={[...ALLOWED_TOLERANCE_PCT]}
                />
              </div>
            )}

            {(() => {
              // An offer priced before its demo existed catches up once the
              // demo is done (offer-demo-reconcile.ts, 2026-09-26).
              const terms = (current.circuitTerms as (OfferCircuitTerm & { reconciledFromDemo?: boolean })[]) ?? [];
              const measured = terms.filter((t) => t.reconciledFromDemo && t.demoBenchmarkSavingsPct != null);
              const box = { borderColor: "var(--info-line)", background: "var(--info-bg)", color: "var(--info-fg)" };
              const list = measured
                .map((t) => `${t.location || t.lightType}: measured ${t.demoBenchmarkSavingsPct!.toFixed(2)}%, agreed ${t.benchmarkSavingsPct.toFixed(2)}%`)
                .join(" · ");
              if (current.benchmarkSource === "measured" && measured.length > 0) {
                return (
                  <p className="mt-4 rounded-[var(--r-md)] border p-3 text-sm" style={box}>
                    The demo has measured the agreed figure — {list}. They agree to rounding, so the benchmark is
                    measured. The price and terms are unchanged.
                  </p>
                );
              }
              if (current.benchmarkSource === "negotiated_fixed" && measured.length > 0) {
                return (
                  <p className="mt-4 rounded-[var(--r-md)] border p-3 text-sm" style={{ ...box, borderColor: "var(--warn-line)", background: "var(--warn-bg)", color: "var(--warn-fg)" }}>
                    The demo has run — {list}. They differ by more than rounding, so the agreed figure stands as
                    negotiated. Record an agreed benchmark on the circuit, or correct the demo, if they should match.
                  </p>
                );
              }
              if (current.benchmarkSource === "negotiated_fixed") {
                return (
                  <p className="mt-4 rounded-[var(--r-md)] border p-3 text-sm" style={box}>
                    Demo-skip path: the savings <strong>percentage</strong> is agreement-derived, not measured.
                    Consumption is still metered and monitored against the first post-install month — the narrowed
                    exception, stated on the offer itself. Once a demo is completed and matches the agreed figure,
                    this offer records it as measured.
                  </p>
                );
              }
              return null;
            })()}

            {/* FEAT-028-AC-2 — "awaiting response" with elapsed time, the
                primary stall signal FEAT-031 reads. */}
            {current.status === "issued" && current.issuedAt && (
              <p className="mt-4 text-sm text-[var(--text-muted)]">
                Awaiting the society&apos;s response — {daysSince(current.issuedAt)} day
                {daysSince(current.issuedAt) === 1 ? "" : "s"} since it was issued.
              </p>
            )}

            {current.responseNote && (
              <p className="mt-4 text-sm">
                <span className="lbl">Response</span>
                <br />
                {current.responseNote}
                {current.respondedBy && (
                  <span className="text-[var(--text-muted)]"> — {current.respondedBy.email}</span>
                )}
              </p>
            )}

          </Card>

          {(current.circuitTerms as OfferCircuitTerm[])?.length > 0 && (
            <Card className="p-5 overflow-x-auto">
              <CardTitle>Per-circuit benchmark table</CardTitle>
              <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
                Snapshotted at offer time — a later rescale never changes what this offer was priced on.
              </p>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Light type</th>
                    <th>Metered</th>
                    <th>Lights agreed</th>
                    <th>Pre-install</th>
                    <th>Demo measured</th>
                    <th>Agreed %</th>
                  </tr>
                </thead>
                <tbody>
                  {(current.circuitTerms as OfferCircuitTerm[]).map((c) => (
                    <tr key={c.circuitId}>
                      <td>
                        {c.lightType}
                        {c.location && <span className="text-[var(--text-muted)]"> · {c.location}</span>}
                      </td>
                      <td className="num">{c.meteredLightCount}</td>
                      <td className="num">
                        {termPricedLights(c).toLocaleString("en-IN")}
                        {(() => {
                          // Offers from 2026-09-27 carry their demo lights; an older
                          // one stored the total, which is split here when it is
                          // the circuit's full installation + demo lights.
                          const live = liveCircuits.get(c.circuitId);
                          const demo =
                            c.demoLightCount ??
                            (live && c.representedLightCount === live.representedLightCount + live.demoLights ? live.demoLights : null);
                          if (!demo) return null;
                          const full = c.demoLightCount != null ? c.representedLightCount : c.representedLightCount - demo;
                          return (
                            <span className="block text-xs text-[var(--text-subtle)]">
                              {full.toLocaleString("en-IN")} full installation + {demo.toLocaleString("en-IN")} demo
                            </span>
                          );
                        })()}
                      </td>
                      <td className="num">
                        {c.preInstallKwhPerDay != null ? `${kwh(c.preInstallKwhPerDay)}/day` : "—"}
                        {c.preInstallBasis && (
                          <span className="text-[var(--text-muted)]">
                            {" "}
                            · {c.preInstallBasis === "demo" ? "demo" : c.preInstallBasis === "theoretical" ? `theoretical (${c.wattagePerLight ?? "?"} W × ${c.hoursPerDay ?? "?"} h)` : "custom"}
                          </span>
                        )}
                      </td>
                      <td className="num">{c.demoBenchmarkSavingsPct != null ? `${c.demoBenchmarkSavingsPct.toFixed(2)}%` : "—"}</td>
                      <td className="num">{c.benchmarkSavingsPct.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {(current.circuitTerms as OfferCircuitTerm[]).map((c) => {
                const inv = inventoryCountFor(c.lightType, inventory);
                const live = liveCircuits.get(c.circuitId);
                // Three figures, and the difference between two of them is
                // what a reader needs: what this offer was PRICED on, what the
                // circuit represents NOW, and what the survey counted. The
                // first version compared the snapshot against the inventory
                // only — so a correction changed nothing on this screen and
                // read as a save that had not worked (user-reported
                // 2026-09-08: "Even after updating its not reflecting"). It
                // had worked; the offer is a snapshot by design (INV-02) and
                // has to be regenerated to re-price.
                const corrected =
                  live != null && !termMatches(c.representedLightCount, live.representedLightCount, live.demoLights);
                // The survey counts every light of the type, demo lights included.
                const stale =
                  inv !== null && inv !== c.representedLightCount && inv !== c.representedLightCount + (live?.demoLights ?? 0);
                if (!corrected && !stale) return null;
                return (
                  <div key={`fix-${c.circuitId}`} className="mt-4 space-y-2">
                    {corrected ? (
                      <>
                        <p className="text-sm" style={{ color: "var(--warn-fg)" }}>
                          {c.lightType}&apos;s full installation is now{" "}
                          <span className="num">
                            {live!.representedLightCount.toLocaleString("en-IN")}
                          </span>{" "}
                          lights (plus {live!.demoLights.toLocaleString("en-IN")} demo), but this offer was priced on{" "}
                          <span className="num">
                            {c.representedLightCount.toLocaleString("en-IN")}
                          </span>
                          . An offer keeps saying what it was priced on, so regenerate it to
                          re-price on the corrected figure.
                        </p>
                        {inv !== null && inv !== live!.representedLightCount + live!.demoLights && (
                          <p className="text-sm text-[var(--text-muted)]">
                            The site survey counted{" "}
                            <span className="num">{inv.toLocaleString("en-IN")}</span> of this type
                            — the corrected figure is deliberately different.
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm" style={{ color: "var(--warn-fg)" }}>
                        {c.lightType} is priced on{" "}
                        <span className="num">
                          {c.representedLightCount.toLocaleString("en-IN")}
                        </span>{" "}
                        full-installation lights, but the site survey counted{" "}
                        <span className="num">{inv!.toLocaleString("en-IN")}</span> of this type
                        across the society, demo lights included. The fee is computed on the full
                        installation plus the demo lights.
                      </p>
                    )}
                    {mayCorrect && live && !corrected && (
                      <RepresentedCountForm
                        circuitId={live.id}
                        current={live.representedLightCount}
                        demoLights={live.demoLights}
                        inventoryCount={inv}
                      />
                    )}
                  </div>
                );
              })}
              {/* The act the corrected state actually needs, on the screen it
                  is read from — otherwise the only route is back to the deal
                  page to work out that a report and an offer both have to be
                  regenerated. */}
              {mayCorrect && anyCorrected && (
                <div className="mt-3">
                  <RegenerateOffer pipelineId={pipeline.id} />
                </div>
              )}
            </Card>
          )}

          {current.status === "issued" && (
            <>
              <Card className="p-5">
                <CardTitle>Record the society&apos;s response</CardTitle>
                <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
                  For a decision relayed by phone. The society can also accept in its own portal, where only the
                  office-bearer may do so.
                </p>
                <RecordOutcomeControls pipelineId={pipeline.id} offerId={current.id} />
              </Card>

              <Card className="p-5">
                <CardTitle>Record a counter</CardTitle>
                <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
                  Creates a new version with the requested terms. This one stays retrievable exactly as issued.
                </p>
                <CounterOfferPanel
                  pipelineId={pipeline.id}
                  counterOfId={current.id}
                  baseRows={baseRows}
                  hasDemoReport={!!demoReport}
                  defaults={formDefaults(current)}
                />
              </Card>
            </>
          )}

          {history.length > 0 && (
            <Card className="p-5">
              <CardTitle>Negotiation history</CardTitle>
              <ul className="mt-3 text-sm space-y-2">
                {history.map((o) => {
                  const s = statusMeta(OFFER_STATUS, o.status);
                  return (
                    <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="num">v{o.version}</span>
                      <StatusChip tone={s.tone}>{s.label}</StatusChip>
                      <span className="text-[var(--text-muted)]">
                        {/* Through the shared description: a superseded
                            lump-sum version would otherwise read
                            "null% society" here. */}
                        {describePricing(o)} · ±{o.tolerancePct}% · {o.termMonths} months
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
