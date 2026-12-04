import { bestKycAcross, kycCounts } from "@/lib/kyc-society";
import { formatDate } from "@/lib/format-date";
import { describePricing } from "@/lib/offer";
import { dealLabel } from "@/lib/deal-scope";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { isDemoMode } from "@/lib/demo-mode";
import { requireAdminPage } from "@/lib/admin-permissions";
import { isSuperAdmin } from "@/lib/super-admin";
import { parseAdditionalCharges } from "@/lib/additional-charges";
import { AdditionalChargesForm } from "./additional-charges-form";
import { LateFeeForm } from "./late-fee-form";
import { AgreementReading, AgreementReadPanel, ReadAgreementButton } from "./agreement-read-panel";
import { proposeTerms } from "@/lib/agreement-terms";
import type { ExtractedAgreement } from "@/lib/agreement-extract";
import { ALLOWED_TOLERANCE_PCT, termPricedLights, type OfferCircuitTerm } from "@/lib/offer";
import { CorrectTermsForm } from "../offer/correct-terms-form";
import { Card, CardTitle, EmptyState, PageHeader, StatusChip } from "@/components/ui";
import { CONTRACT_STATUS, statusMeta } from "@/lib/status-maps";
import { publicS3Url, s3ObjectExists } from "@/lib/s3";
import { monitoringStart } from "@/lib/monitoring";
import {
  ActivateContractForm,
  AgreementDatesControl,
  ExecutedUploadForm,
  PrepareAgreementButton,
  RegenerateReportsButton,
  StepButton,
  UnitRateCorrectionControl,
} from "./agreement-controls";

function stepChip(done: Date | null) {
  return done ? (
    <StatusChip tone="ok">{formatDate(done)}</StatusChip>
  ) : (
    <StatusChip tone="warn">Outstanding</StatusChip>
  );
}

export default async function AgreementPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminPage();
  if (!session.user.adminPermissions?.includes("manage_pipeline")) redirect("/admin/pipeline");
  const canEdit =
    session.user.adminPermissions.includes("manage_survey") &&
    session.user.adminPermissions.includes("manage_pipeline");

  const { id } = await params;
  // Correcting a recorded date (2026-09-27): free before go-live, operations
  // with a reason after — the action re-checks either way.
  const demoMode = await isDemoMode();
  const canCorrectDates = demoMode ? session.user.adminPermissions.includes("manage_pipeline") : canEdit;
  const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  const pipeline = await db.pipeline.findUnique({
    where: { id },
    include: {
      agreement: { include: { offer: true, preparedBy: true, uploadedBy: true } },
      contract: { include: { versions: { orderBy: { version: "desc" } }, activatedBy: true } },
      installationProject: { select: { certificate: { select: { billingStartDate: true } } } },
      // GATE-01's two preconditions, so the empty state can say which one is
      // missing instead of describing both as prose.
      offers: { orderBy: { version: "desc" }, take: 1, select: { status: true } },
      society: { include: { pipelines: { select: { kycRequirements: { select: { pipelineId: true, type: true, status: true, updatedAt: true } } } } } },
    },
  });
  if (!pipeline) notFound();

  const agreement = pipeline.agreement;
  const contract = pipeline.contract;
  // A recorded file that is not in the bucket (the data import's agreements)
  // gets a plain statement and an upload, never a link that fails.
  const scanMissing = agreement?.executedS3Key ? (await s3ObjectExists(agreement.executedS3Key)) === false : false;
  // The AI reading of the signed agreement, waiting to be confirmed (2026-12-04).
  const readState = ((): { kind: "none" } | { kind: "reading"; startedAt: string } | { kind: "failed"; error: string } | { kind: "read" } => {
    const x = agreement?.termsExtraction as { status?: string; startedAt?: string; error?: string; areas?: unknown } | null | undefined;
    if (!x) return { kind: "none" };
    if (x.status === "reading" && x.startedAt) {
      // A read the server never finished (a restart) is offered again after 10 minutes.
      return new Date().getTime() - new Date(x.startedAt).getTime() < 10 * 60_000 ? { kind: "reading", startedAt: x.startedAt } : { kind: "failed", error: "The last reading did not finish — read it again." };
    }
    if (x.status === "failed") return { kind: "failed", error: x.error ?? "The agreement could not be read." };
    return Array.isArray(x.areas) ? { kind: "read" } : { kind: "none" };
  })();
  const contractStatus = contract ? statusMeta(CONTRACT_STATUS, contract.status) : null;
  const currentTerms = contract?.versions[0] ?? null;
  // Billing start (2026-09-30, user-asked) — the completion certificate's
  // own date once one exists, else the contract's term start; the two can
  // differ, so both are worth stating rather than only the term.
  const billingStart = contract
    ? monitoringStart({
        certificateBillingStart: pipeline.installationProject?.certificate?.billingStartDate ?? null,
        contractTermStart: contract.termStart,
      })
    : null;
  const offerAccepted = pipeline.offers[0]?.status === "accepted";
  // Across every deal of the society — KYC is a society fact (kyc-society.ts).
  const { total: kycTotal, resolved: kycSettled } = kycCounts(
    bestKycAcross(pipeline.society.pipelines.flatMap((p) => p.kycRequirements), pipeline.id),
    { gstNumber: pipeline.society.gstNumber, electricityUnitRate: pipeline.society.electricityUnitRate },
  );
  const kycDone = kycTotal > 0 && kycSettled >= kycTotal;
  const canPrepare = offerAccepted && kycDone;

  return (
    <>
      <PageHeader
        backHref={`/admin/pipeline/${pipeline.id}`}
        title={pipeline.society.name}
        chip={contractStatus ? <StatusChip tone={contractStatus.tone}>{contractStatus.label}</StatusChip> : undefined}
        subtitle={`Agreement & contract · ${dealLabel(pipeline.serviceLine, pipeline.dealScope)} · prepared from the accepted offer`}
        // Top right, and only once there is an agreement to print — it was
        // buried under the execution table, where a document you may need at
        // any point in the flow is the hardest thing to find.
        action={
          agreement ? (
            <Link href={`/admin/pipeline/${pipeline.id}/agreement/print`} className="btn-secondary btn-sm">
              Open the printable agreement
            </Link>
          ) : undefined
        }
      />

      {!agreement ? (
        <div className="max-w-none space-y-4">
          {/* FEAT-029-AC-2 — what's outstanding, as discrete steps. */}
          {/* Which precondition is missing, and where it is met — the prose
              version named both and pointed at neither, so the only way to
              find out was to press the button and read a refusal. */}
          <EmptyState title="No agreement prepared yet">
            <p>
              It is prepared from exactly the terms the society accepted, then printed, notarized,
              signed and scanned back in. Two things have to be true first:
            </p>
            <ul className="mt-3 text-left inline-block space-y-1.5">
              <li>
                {offerAccepted ? "✓" : "•"} The society has accepted an offer
                {!offerAccepted && (
                  <>
                    {" — "}
                    <Link href={`/admin/pipeline/${pipeline.id}/offer`} className="link-arrow">
                      Open the offer →
                    </Link>
                  </>
                )}
              </li>
              <li>
                {kycDone ? "✓" : "•"} KYC is settled
                {!kycDone && (
                  <>
                    {kycTotal > 0 ? ` — ${kycSettled} of ${kycTotal} settled. ` : " — nothing collected yet. "}
                    <Link href={`/admin/pipeline/${pipeline.id}/kyc`} className="link-arrow">
                      Open KYC →
                    </Link>
                  </>
                )}
              </li>
            </ul>
          </EmptyState>
          {canEdit && canPrepare && <PrepareAgreementButton pipelineId={pipeline.id} />}
          {canEdit && !canPrepare && (
            <p className="text-sm text-[var(--text-muted)]">
              Preparing the agreement unlocks once both are done.
            </p>
          )}
        </div>
      ) : (
        <div className="max-w-none space-y-6">
          {/* The upload IS the last execution step, so it sits beside the
              list rather than below it — user-asked 2026-08-20. Stacks back
              to one column under lg, where side-by-side would only squeeze
              both. */}
          <div className="grid gap-6 lg:grid-cols-2 items-start [&>*]:min-w-0">
          <Card className="p-5">
            <CardTitle>Execution steps</CardTitle>
            <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
              Prepared {formatDate(agreement.preparedAt)} by{" "}
              {agreement.preparedBy.name ?? agreement.preparedBy.email}.
            </p>
            {canCorrectDates && (
              <div className="mb-4">
                <AgreementDatesControl
                  pipelineId={pipeline.id}
                  today={new Date().toISOString().slice(0, 10)}
                  live={!demoMode}
                  dates={{
                    prepared: iso(agreement.preparedAt),
                    printed: iso(agreement.printedAt),
                    notarized: iso(agreement.notarizedAt),
                    signed: iso(agreement.signedAt),
                    uploaded: iso(agreement.uploadedAt),
                    activated: iso(contract?.activatedAt ?? null),
                    termStart: iso(contract?.termStart ?? null),
                    termEnd: iso(contract?.termEnd ?? null),
                  }}
                />
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="tbl">
                <tbody>
                  <tr>
                    <td>Printed</td>
                    <td>{stepChip(agreement.printedAt)}</td>
                    <td>
                      {canEdit && !agreement.printedAt && (
                        <StepButton pipelineId={pipeline.id} step="printed" label="Mark printed" />
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td>Notarized</td>
                    <td>{stepChip(agreement.notarizedAt)}</td>
                    <td>
                      {canEdit && !agreement.notarizedAt && (
                        <StepButton
                          pipelineId={pipeline.id}
                          step="notarized"
                          label="Mark notarized"
                          disabled={!agreement.printedAt}
                        />
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td>Signed</td>
                    <td>{stepChip(agreement.signedAt)}</td>
                    <td>
                      {canEdit && !agreement.signedAt && (
                        <StepButton
                          pipelineId={pipeline.id}
                          step="signed"
                          label="Mark signed"
                          disabled={!agreement.notarizedAt}
                        />
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td>Executed scan uploaded</td>
                    <td>{stepChip(agreement.uploadedAt)}</td>
                    <td>
                      {agreement.executedS3Key && scanMissing && (
                        <span className="text-sm" style={{ color: "var(--bad-fg)" }}>
                          {agreement.executedFileName} — the file was never uploaded to storage. Upload the signed copy below.
                        </span>
                      )}
                      {agreement.executedS3Key && !scanMissing && (
                        <a
                          href={publicS3Url(agreement.executedS3Key)}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline text-sm"
                        >
                          {agreement.executedFileName}
                        </a>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

          </Card>

          {/* One column, one act: whatever the execution steps are waiting
              for. The upload while the scan is outstanding, then activation
              takes its place rather than reappearing at the foot of the page
              (user-asked 2026-08-20). */}
          {canEdit && scanMissing && (
            <Card className="p-5">
              <CardTitle>Upload the signed agreement</CardTitle>
              <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
                This agreement was recorded with a file name, but the PDF itself never reached storage, so its link
                cannot open. Upload the signed copy — it is filed under the society&apos;s documents too.
              </p>
              <ExecutedUploadForm pipelineId={pipeline.id} societyName={pipeline.society.name} signedOn={agreement.signedAt ? agreement.signedAt.toISOString().slice(0, 10) : null} />
            </Card>
          )}
          {canEdit && !agreement.executedS3Key ? (
            <Card className="p-5">
              <CardTitle>Upload the executed agreement</CardTitle>
              <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
                A hard gate — the deal cannot advance to installation without it, because installation
                commits FirsThing&apos;s own capital.
              </p>
              <ExecutedUploadForm pipelineId={pipeline.id} societyName={pipeline.society.name} signedOn={agreement.signedAt ? agreement.signedAt.toISOString().slice(0, 10) : null} />
            </Card>
          ) : canEdit && !contract ? (
            <Card className="p-5">
              <CardTitle>Activate the contract</CardTitle>
              <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
                Carries the accepted offer&apos;s terms — tolerance, revenue share, unit rate,
                exclusions, spare stock and the per-circuit benchmark table — as version 1.
              </p>
              <ActivateContractForm pipelineId={pipeline.id} />
            </Card>
          ) : contract ? (
            // The column carries whatever this stage is about: the upload,
            // then the activation, then the contract it produced. Dropping
            // the contract below left the right-hand space empty beside it.

            <Card className="p-5">
              <CardTitle>Contract</CardTitle>
              <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
                Activated {formatDate(contract.activatedAt)} by{" "}
                {contract.activatedBy?.name ?? contract.activatedBy?.email ?? "—"} · term{" "}
                {formatDate(contract.termStart)} → {formatDate(contract.termEnd)}
                {billingStart && billingStart.getTime() !== contract.termStart.getTime() && (
                  <>
                    {" · billing actually starts "}
                    {formatDate(billingStart)}
                    {" (the completion certificate's date, not the term's)"}
                  </>
                )}
              </p>
              {currentTerms && (
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 text-sm">
                  <div>
                    <dt className="lbl">Fee basis</dt>
                    <dd className="num">{describePricing(currentTerms)}</dd>
                  </div>
                  <div>
                    <dt className="lbl">Tolerance band</dt>
                    <dd className="num">±{currentTerms.tolerancePct}%</dd>
                  </div>
                  <div>
                    <dt className="lbl">Unit rate</dt>
                    <dd className="num">₹{currentTerms.unitElectricityRate.toFixed(2)}/kWh</dd>
                  </div>
                  <div>
                    <dt className="lbl">Spare stock</dt>
                    <dd className="num">{currentTerms.spareStockCount}</dd>
                  </div>
                  {parseAdditionalCharges(currentTerms.additionalCharges).length > 0 && (
                    <div>
                      <dt className="lbl">Additional charges</dt>
                      <dd className="num">
                        {parseAdditionalCharges(currentTerms.additionalCharges)
                          .map((c) => {
                            const amt = `₹${c.value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                            return `${c.label}: ${c.kind === "shared" ? `${amt}/month extra cost, split at the share` : c.kind === "fixed" ? `${amt}/month to FirsThing` : `${c.value}% of FirsThing's fee`}`;
                          })
                          .join(" · ")}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="lbl">Late fee</dt>
                    <dd className="num">
                      {contract?.lateFeePct == null
                        ? "None recorded"
                        : `${contract.lateFeePct}% of the unpaid amount per month${contract.lateFeeAfterMonths > 1 ? `, after ${contract.lateFeeAfterMonths} late bills in a row` : ""}${contract.lateFeeSetAt ? ` · from bills due after ${formatDate(contract.lateFeeSetAt)}` : ""}`}
                    </dd>
                  </div>
                  <div>
                    <dt className="lbl">Terms version</dt>
                    <dd className="num">
                      v{currentTerms.version}, effective {formatDate(currentTerms.effectiveFrom)}
                    </dd>
                  </div>
                </dl>
              )}
              <p className="text-sm text-[var(--text-muted)] mt-4">
                Terms are versioned and effective-dated: an amendment applies forward only, and a prior month
                stays computed against the version in force at the time.
              </p>
              {canCorrectDates && currentTerms && (
                <UnitRateCorrectionControl pipelineId={pipeline.id} rate={currentTerms.unitElectricityRate} live={!demoMode} />
              )}
              {/* Read the signed agreement with AI, check it, confirm it
                  (2026-12-04) — the main admin account only, as the
                  correction it feeds. */}
              {isSuperAdmin(session.user.email) && agreement?.executedS3Key && !scanMissing && agreement.offer?.status === "accepted" && (
                readState.kind === "reading" ? (
                  <AgreementReading startedAt={readState.startedAt} />
                ) : readState.kind === "read" && agreement.termsExtractedAt ? (
                  <div className="mt-4">
                    <AgreementReadPanel
                      pipelineId={pipeline.id}
                      readAt={agreement.termsExtractedAt.toISOString()}
                      tolerances={[...ALLOWED_TOLERANCE_PCT]}
                      proposal={proposeTerms(agreement.termsExtraction as unknown as ExtractedAgreement, {
                        circuits: ((agreement.offer.circuitTerms as OfferCircuitTerm[]) ?? []).map((t) => {
                          const lights = termPricedLights(t);
                          const perDay = t.preInstallKwhPerDay ?? (t.meteredLightCount > 0 ? ((t.preInstallBaseline ?? 0) / t.meteredLightCount) * lights : null);
                          return {
                            circuitId: t.circuitId,
                            label: t.location ? `${t.location} · ${t.lightType}` : t.lightType,
                            lights,
                            kwhPerMonth: perDay === null ? null : Math.round(perDay * 30 * 100) / 100,
                            savingsPct: t.benchmarkSavingsPct,
                          };
                        }),
                        pricingModel: agreement.offer.pricingModel === "lump_sum" ? "lump_sum" : "revenue_share",
                        firsthingSharePct: agreement.offer.revenueSharePct === null ? null : 100 - agreement.offer.revenueSharePct,
                        lumpSumMonthlyFee: agreement.offer.lumpSumMonthlyFee,
                        unitElectricityRate: agreement.offer.unitElectricityRate,
                        tolerancePct: agreement.offer.tolerancePct,
                        termMonths: agreement.offer.termMonths,
                        spareStockCount: agreement.offer.spareStockCount,
                        lateFeePct: contract?.lateFeePct ?? null,
                        lateFeeAfterMonths: contract?.lateFeeAfterMonths ?? 1,
                      })}
                    />
                  </div>
                ) : (
                  <ReadAgreementButton pipelineId={pipeline.id} failed={readState.kind === "failed" ? readState.error : null} />
                )
              )}
              {/* Correct the agreed terms to match the signed agreement
                  (2026-12-02) — the main admin account only; the same
                  correction as on the offer page. */}
              {isSuperAdmin(session.user.email) && agreement?.offer && agreement.offer.status === "accepted" && (
                <div className="mt-3">
                  <CorrectTermsForm
                    pipelineId={pipeline.id}
                    offerId={agreement.offer.id}
                    circuits={((agreement.offer.circuitTerms as OfferCircuitTerm[]) ?? []).map((t) => ({
                      circuitId: t.circuitId,
                      label: t.location ? `${t.location} · ${t.lightType}` : t.lightType,
                      agreedLightCount: termPricedLights(t),
                      agreedSavingsPct: t.benchmarkSavingsPct,
                      preInstallKwhPerDay: t.preInstallKwhPerDay ?? (t.meteredLightCount > 0 ? ((t.preInstallBaseline ?? 0) / t.meteredLightCount) * termPricedLights(t) : 0),
                      pricedLights: termPricedLights(t),
                    }))}
                    unitRate={agreement.offer.unitElectricityRate}
                    pricingModel={agreement.offer.pricingModel === "lump_sum" ? "lump_sum" : "revenue_share"}
                    firsthingSharePct={agreement.offer.revenueSharePct === null ? null : 100 - agreement.offer.revenueSharePct}
                    lumpSumMonthlyFee={agreement.offer.lumpSumMonthlyFee}
                    tolerancePct={agreement.offer.tolerancePct}
                    termMonths={agreement.offer.termMonths}
                    spareStockCount={agreement.offer.spareStockCount}
                    tolerances={[...ALLOWED_TOLERANCE_PCT]}
                  />
                </div>
              )}
              {isSuperAdmin(session.user.email) && currentTerms && (
                <div className="mt-3">
                  <AdditionalChargesForm pipelineId={pipeline.id} charges={parseAdditionalCharges(currentTerms.additionalCharges)} />
                </div>
              )}
              {contract && session.user.adminPermissions.includes("manage_pipeline") && session.user.adminPermissions.includes("manage_survey") && (
                <div className="mt-3">
                  <LateFeeForm pipelineId={pipeline.id} pct={contract.lateFeePct} afterMonths={contract.lateFeeAfterMonths} />
                </div>
              )}
              {canEdit && <RegenerateReportsButton pipelineId={pipeline.id} />}
            </Card>
          ) : null}
          </div>

          {/* Two different meanings share this field, and they must not read as
              one. hasDeviation means the signed paper differs from the offer
              that was accepted. Without it, the note is how a pre-system
              deal's figures were arrived at — recorded because these
              societies predate the standard and share no single method. */}
          {!agreement.hasDeviation && agreement.deviationNote && (
            <div className="rounded-[var(--r-md)] border p-4 text-sm"
              style={{ borderColor: "var(--hairline)", background: "var(--surface-sunken)" }}>
              <strong>How this deal&apos;s figures were arrived at</strong>
              <p className="mt-1 text-[var(--text-muted)]">{agreement.deviationNote}</p>
              <p className="mt-1 text-[var(--text-subtle)]">
                None of this can be corrected — it is what was signed and what this society has been
                billed on. It is recorded so the basis of a figure is available when the figure is
                questioned.
              </p>
            </div>
          )}

          {agreement.hasDeviation && (
            <div
              className="rounded-[var(--r-md)] border p-4 text-sm"
              style={{ borderColor: "var(--warn-line)", background: "var(--warn-bg)", color: "var(--warn-fg)" }}
            >
              <strong>The signed document differs from the accepted offer.</strong>
              <p className="mt-1">{agreement.deviationNote}</p>
              <p className="mt-1">
                The executed document is authoritative; this note exists so the difference is visible rather than
                silently reconciled.
              </p>
            </div>
          )}


        </div>
      )}
    </>
  );
}
