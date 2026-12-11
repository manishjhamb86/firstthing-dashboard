import { Fragment } from "react";
import { notFound } from "next/navigation";
import { SocietyFmCard } from "./fm-card";
import { PublicPageCard } from "./public-page-card";
import { publicPageBase } from "@/lib/public-page-base";
import { CloseDealDialog, ReopenButton } from "@/components/close-deal-dialog";
import { MarkDefaulterDialog, UnmarkDefaulterButton } from "@/components/mark-defaulter-dialog";
import { closePreview, societyReopenBlocker } from "@/lib/deal-close-loader";
import { dealLabel } from "@/lib/deal-scope";
import Link from "next/link";
import { db } from "@/lib/db";
import { Card, CardTitle, EmptyState, PageHeader, Stat, StatRow, StatusChip } from "@/components/ui";
import {
  ENGAGEMENT_STATUS,
  PIPELINE_STAGE,
  PORTAL_AUTHORITY_LABEL,
  SERVICE_LINE_LABEL,
  statusMeta,
} from "@/lib/status-maps";
import { StatusControl } from "./status-control";
import { AddPortalAccountButton } from "./add-portal-account-button";
import { DeactivatePortalButton } from "./deactivate-portal-button";
import { PortalTypeButton } from "./portal-type-button";
import { ResetPortalPasswordButton } from "./reset-portal-password-button";
import { EnrollServiceLineButton } from "./enroll-service-line-form";
import { requireAdminPage, resolveAdmin } from "@/lib/admin-permissions";
import { isOperations } from "@/lib/admin-teams";
import { formatDate, formatDateTime, formatInstant, monthLabel } from "@/lib/format-date";
import { monitoringStart } from "@/lib/monitoring";
import { TankLevelBar } from "@/components/tank-visual";
import { EditSocietyForm } from "./edit-society-form";
import { loadDealProgress } from "@/lib/pipeline-facts";
import { NextStepCallout } from "@/components/deal-stepper";
import type { NextAction } from "@/lib/deal-progress";
import { bestKycAcross, kycDocumentsWanted } from "@/lib/kyc-society";
import { SOCIETY_DOC_TYPES, societyDocuments } from "@/lib/society-documents";
import { SharedDocuments, type SharedDocItem } from "./shared-documents";
import type { SocietyDocRow } from "@/lib/society-documents";
import { SocietyTabs } from "./society-tabs";
import { loadSocietyDues } from "@/lib/dues-loader";

const ALL_SERVICE_LINES = ["lighting", "pumps", "solar", "wastewater"];

// Independently checks auth() rather than relying solely on proxy.ts's
// optimistic matcher — see societies/page.tsx's comment for the full
// reasoning.
export default async function SocietyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  // Correcting a recorded fact is an operations act — "make sure all these
  // edit options are for admin only" (the user, 2026-08-25).
  const viewer = await resolveAdmin();
  const canCorrect =
    viewer !== null && isOperations(viewer.team) && viewer.permissions.includes("manage_pipeline");

  const { id } = await params;
  const isOps = !!viewer && viewer.permissions.includes("manage_pipeline") && viewer.permissions.includes("manage_survey");
  const todayIso = new Date().toISOString().slice(0, 10);
  const closeDialog = isOps ? await closePreview({ societyId: id }, new Date(`${todayIso}T00:00:00Z`)) : null;
  const society = await db.society.findUnique({
    where: { id },
    include: { pipelines: { select: { kycRequirements: { select: { pipelineId: true, type: true, status: true, updatedAt: true } } } } },
  });
  if (!society) notFound();
  const publicBase = await publicPageBase();

  // Read before rendering, not after a click — reopenBlockers can only ever
  // refuse once a rejection's own deal has a month billed and released past
  // its termination, and offering Reopen anyway is exactly the dead end
  // reported on this screen (screenshot, 2026-09-30).
  const reopenBlocker = isOps ? await societyReopenBlocker(society.id, society.closedAt) : null;

  // Facility management (2026-09-25): who runs it now and before.
  const [fmSpans, fmCompanies] = await Promise.all([
    db.societyFmEngagement.findMany({ where: { societyId: id }, orderBy: { startedOn: "desc" }, include: { company: { select: { name: true } } } }),
    db.facilityManagementCompany.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const fmCanEdit = !!viewer && (viewer.permissions.includes("manage_users") || viewer.permissions.includes("manage_pipeline"));

  const [allAccounts, engagements, pipelines, circuitCount, contracts, waterTanks] = await Promise.all([
    // Deactivated accounts too (2026-11-19): kept on record and listed apart, so they can be reactivated.
    db.profile.findMany({ where: { societyId: id }, orderBy: { name: "asc" } }),
    db.engagement.findMany({ where: { societyId: id }, orderBy: { createdAt: "asc" } }),
    // An engagement records that the society is engaged on a service line;
    // the deal that actually moves it (survey → circuits → contract) is the
    // Pipeline, one per (society, serviceLine) under CON-24. Without this
    // the panel showed "Active" with no route onward, which reads as though
    // enrolling were the whole step.
    db.pipeline.findMany({
      where: { societyId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        serviceLine: true,
        dealScope: true,
        stage: true,
        contactName: true,
        createdAt: true,
        authoritative: true,
        // The deal is named here by its circuits (2026-11-23, user-caught: the
        // card said "Lift Lobby Tower D" while the demo circuit was "Lift
        // Lobby Tower G") — the same name the survey's demo-circuit step shows.
        siteSurvey: { select: { circuits: { where: { voidedAt: null }, orderBy: { createdAt: "asc" }, select: { name: true } } } },
      },
    }),
    db.circuit.count({ where: { societyId: id, voidedAt: null } }),
    // Billing start, per deal (2026-09-30, user-asked: "there is no billing
    // start date mentioned anywhere on society dashboard and contract
    // starting period"). One contract per pipeline (unique), so a plain
    // findMany keyed by pipelineId is a direct lookup.
    db.contract.findMany({
      where: { societyId: id },
      select: {
        pipelineId: true,
        termStart: true,
        termEnd: true,
        pipeline: { select: { installationProject: { select: { certificate: { select: { billingStartDate: true } } } } } },
      },
    }),
    // Water tank monitoring (2026-08-25): the tanks assigned to this society,
    // the same rows its portal renders.
    db.waterTank.findMany({
      where: { societyId: id, hasLevelSignal: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const accounts = allAccounts.filter((a) => a.isActive);
  const inactiveAccounts = allAccounts.filter((a) => !a.isActive);
  // CON-24 as amended (2026-08-31): a line is delivered in PARTS, each part
  // its own deal — so a line maps to a LIST of deals now, never to one.
  // A deal's name: its own (one name everywhere — the user's call,
  // 2026-11-23); its circuits' names only for a deal that has none yet.
  const dealName = (d: (typeof pipelines)[number]): string | null => {
    if (d.dealScope?.trim()) return d.dealScope.trim();
    const names = [...new Set((d.siteSurvey?.circuits ?? []).map((c) => c.name.trim()).filter(Boolean))];
    return names.length ? names.join(" · ") : null;
  };
  const dealsFor = (line: string) => pipelines.filter((p) => (p.serviceLine as string) === line);

  // Billing start per deal — one contract per pipeline (unique).
  const billingByPipeline = new Map(
    contracts.map((c) => [
      c.pipelineId,
      {
        termStart: c.termStart,
        termEnd: c.termEnd,
        billingStart: monitoringStart({
          certificateBillingStart: c.pipeline.installationProject?.certificate?.billingStartDate ?? null,
          contractTermStart: c.termStart,
        }),
      },
    ]),
  );

  // What to actually do next, per open deal — resolved from the same
  // sequencing module every other screen uses.
  //
  // This page showed four counts, three cards and no instruction at all
  // ("I genuinely can't figure out what's the next step ... every state
  // should be clear enough to point the user in the right direction" —
  // user-reported 2026-08-20). A society is where someone lands from the
  // list, so it has to say where the work is, not just what exists.
  const openDeals = pipelines.filter((p) => p.stage !== "closed_lost" && p.stage !== "active_billing");
  const nextSteps = (
    await Promise.all(
      openDeals.map(async (p) => {
        const progress = await loadDealProgress(p.id);
        return progress?.next
          ? { serviceLine: p.serviceLine as string, dealScope: p.dealScope, next: progress.next }
          : null;
      }),
    )
  ).filter(
    (x): x is { serviceLine: string; dealScope: string | null; next: NextAction } => x !== null,
  );

  // Nothing is running yet — the first move depends on which piece is
  // missing, and saying which beats a page of empty cards.
  const coldStart =
    pipelines.length === 0
      ? accounts.length === 0
        ? {
            label: "Log the first lead",
            detail:
              "A deal is what produces a survey, circuits and a contract. Enrolling a service line on its own does not start one.",
            href: `/admin/pipeline/new?societyId=${society.id}`,
            owner: "sales" as const,
          }
        : {
            label: "Log the first lead",
            detail: "Portal access exists, but no deal has been logged for this society yet.",
            href: `/admin/pipeline/new?societyId=${society.id}`,
            owner: "sales" as const,
          }
      : null;

  const sharedDocs = await societyDocuments(society.id);
  // Released invoices, shown beside the shared documents (2026-12-11,
  // user-asked) — the same set the society sees on its Bills & payments page.
  const sharedInvoices = await db.billingInvoice.findMany({
    where: { calculation: { societyId: society.id, releasedAt: { not: null } }, voidedAt: null },
    select: { id: true, number: true, amount: true, status: true, dueDate: true, calculation: { select: { id: true, period: true } } },
    orderBy: [{ calculation: { period: "desc" } }, { issueDate: "desc" }],
  });
  const docCount = sharedDocs.rows.length + (sharedDocs.agreement ? 1 : 0);
  // The society's dues (2026-12-04): late, on hold, or due for termination.
  const dues = await loadSocietyDues(society.id);
  const kycWanted = kycDocumentsWanted(bestKycAcross(society.pipelines.flatMap((p) => p.kycRequirements), ""), {
    gstNumber: society.gstNumber,
    electricityUnitRate: society.electricityUnitRate,
  });

  return (
    <>
      <PageHeader
        backHref="/admin/societies"
        title={society.name}
        subtitle={`${society.location}${society.flatCount === null ? "" : ` · ${society.flatCount} flats`}`}
        action={
          // One action and the status control, like every other page's
          // header. "Log a lead" and "Add portal account" both lived here AND
          // in the card that owns them — the same duplication reported on the
          // catalog (2026-08-21) — so they stay with their own cards, where
          // the thing they act on actually is.
          <div className="flex flex-wrap items-center gap-2">
            <EditSocietyForm
              id={society.id}
              name={society.name}
              location={society.location}
              flatCount={society.flatCount}
            />
            {/* Terminated is set only by the recorded Reject action (with a
                reason and a date), never by picking it in a list. */}
            {!society.closedAt && <StatusControl societyId={society.id} status={society.status} />}
            {isOps && !society.closedAt && closeDialog && (
              <CloseDealDialog mode="society" id={society.id} today={todayIso} {...closeDialog} />
            )}
            {/* Independent of Reject/terminate — a society can still have a
                running deal and simply have stopped paying (2026-10-21). */}
            {isOps &&
              (society.markedDefaulterAt ? (
                <UnmarkDefaulterButton societyId={society.id} />
              ) : (
                <MarkDefaulterDialog societyId={society.id} />
              ))}
          </div>
        }
      />
      <SocietyTabs societyId={society.id} active="overview" />

      {society.markedDefaulterAt && (
        <div
          className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-[var(--r-md)] border p-4 text-[13.5px]"
          style={{ background: "var(--bad-bg)", borderColor: "var(--bad-line)", color: "var(--bad-fg)" }}
        >
          <div>
            <p className="font-bold">Marked a defaulter {formatDate(society.markedDefaulterAt)}</p>
            {society.markedDefaulterReason && <p className="mt-0.5">{society.markedDefaulterReason}</p>}
            <p className="mt-0.5">
              Billing is unchanged — invoices it owes stay owed and keep being followed up. Its notifications have
              moved out of the main window into the{" "}
              <Link href="/admin/defaulters" className="underline">
                Defaulters
              </Link>{" "}
              section.
            </p>
          </div>
        </div>
      )}

      {(() => {
        if (dues.phase !== "overdue" && dues.phase !== "on_hold" && dues.phase !== "termination_due") return null;
        const hold = dues.phase !== "overdue";
        const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        return (
          <div
            className="mb-5 rounded-[var(--r-md)] border p-4 text-[13.5px]"
            style={hold ? { background: "var(--bad-bg)", borderColor: "var(--bad-line)", color: "var(--bad-fg)" } : { background: "var(--warn-bg)", borderColor: "var(--warn-line)", color: "var(--warn-fg)" }}
          >
            <p className="font-bold">
              {dues.phase === "termination_due"
                ? `On hold — termination date ${formatDate(dues.terminateOn)} has passed unpaid`
                : hold
                  ? `On hold since ${formatDate(dues.holdSince)} — terminates ${formatDate(dues.terminateOn)} if unpaid`
                  : `Payment delayed by ${dues.daysLate} day${dues.daysLate === 1 ? "" : "s"}`}
            </p>
            <p className="mt-0.5">
              {inr(dues.pastDueAmount)} overdue · {dues.consecutiveUnpaid} bill{dues.consecutiveUnpaid === 1 ? "" : "s"} in a row unpaid
              {dues.unbilledLateFees > 0 ? ` · late fee ${inr(dues.unbilledLateFees)} to add to the next invoice` : ""}
              {hold ? " · its portal is limited to bills and documents, and field services are paused." : ""}
            </p>
            {dues.phase === "termination_due" && isOps && <p className="mt-0.5">Terminate it with Reject / terminate above, or record the payment.</p>}
          </div>
        );
      })()}

      {society.closedAt && (
        <div
          className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-[var(--r-md)] border p-4 text-[13.5px]"
          style={{ background: "var(--bad-bg)", borderColor: "var(--bad-line)", color: "var(--bad-fg)" }}
        >
          <div>
            <p className="font-bold">Rejected / terminated {formatDate(society.closedAt)}</p>
            {society.closedReason && <p className="mt-0.5">{society.closedReason}</p>}
            <p className="mt-0.5">
              Its deals are closed and any contract terminated. Invoices it still owes stay on record and are followed up;
              its portal accounts keep read access.
            </p>
          </div>
          {isOps &&
            (reopenBlocker ? (
              <p className="max-w-xs text-right text-[13px]">{reopenBlocker}</p>
            ) : (
              <ReopenButton mode="society" id={society.id} />
            ))}
        </div>
      )}

      {/* KYC documents the society still owes (kyc-society.ts): the number is
          on record so the deal moved on, but the paper has not been filed —
          said here, where the society is, with the route to file it. */}
      {kycWanted.length > 0 && (
        // One slim strip, not a banner per document (2026-11-28, user-asked).
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--r-sm)] border py-2 pl-3.5 pr-2.5 text-[13px]"
          style={{ borderColor: "var(--warn-line)", background: "var(--warn-bg)", color: "var(--warn-fg)" }}
        >
          <span className="font-bold">
            {kycWanted.length === 1
              ? `${kycWanted[0] === "gst_certificate" ? "GST certificate" : "Electricity bill"} to upload`
              : `${kycWanted.length} KYC documents to upload`}
          </span>
          {kycWanted.map((type) => (
            <span key={type} className="inline-flex flex-wrap items-center gap-2">
              <span>
                <span className="font-semibold">{type === "gst_certificate" ? "GST certificate" : "Electricity bill"}</span>
                <span className="opacity-80">
                  {type === "gst_certificate" ? ` · GSTIN ${society.gstNumber} on record` : ` · ₹${society.electricityUnitRate}/kWh on record`}
                </span>
              </span>
              <Link
                href={`/admin/documents?type=${type === "gst_certificate" ? "kycGstCertificate" : "kycElectricityBill"}&societyId=${society.id}`}
                className="rounded-full border bg-[var(--surface)] px-2.5 py-0.5 text-[12.5px] font-semibold text-[var(--accent)]"
                style={{ borderColor: "var(--warn-line)" }}
              >
                Upload
              </Link>
            </span>
          ))}
        </div>
      )}

      {/* The one thing this page was missing: where the work is. One
          callout per open deal, so a society running two service lines does
          not have to guess which is being described. */}
      {coldStart && <NextStepCallout next={coldStart} />}
      {nextSteps.map((s) => (
        // Keyed and titled by the DEAL, not the line: two lighting parts can
        // each carry a next step, and the eyebrow is what says which is which.
        <NextStepCallout
          key={`${s.serviceLine}:${s.dealScope ?? ""}`}
          next={s.next}
          eyebrow={dealLabel(s.serviceLine, s.dealScope)}
        />
      ))}

      <StatRow>
        <Stat
          label="Flats"
          value={society.flatCount === null ? "—" : society.flatCount.toLocaleString("en-IN")}
        />
        <Stat
          label="Service lines"
          value={engagements.filter((e) => e.status === "active").length}
          detail={engagements.length > 0 ? `${engagements.length} enrolled` : "None enrolled"}
        />
        <Stat
          label="Circuits"
          value={circuitCount}
          detail={circuitCount === 0 ? "None registered" : "Registered, not removed"}
        />
        <Stat
          label="Portal accounts"
          value={accounts.length}
          detail={accounts.length === 0 ? "Nobody can sign in" : "Active"}
          tone={accounts.length === 0 ? "bad" : "ok"}
        />
      </StatRow>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr] items-start [&>*]:min-w-0">
        {/* Everything about the ENGAGEMENT: what the society is signed up
            for, and every deal that has run on it. */}
        <div className="space-y-6 min-w-0">
          <Card className="p-6 min-w-0">
            <CardTitle>Service lines</CardTitle>

            {/* A real grid, not flowing text (2026-10-20, user-caught: "i
                like things if everything have its designated location and
                space... the name, the status, the info") — every row, a
                service line's own or one of its deals, lands in the same
                four columns, so a status chip is always in the same place
                whether it is reading "Active" for the line or "Closed /
                lost" for one of its parts. Single-column below `sm` so
                nothing overflows a phone; the grid only applies from there. */}
            <div
              className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[minmax(150px,auto)_minmax(110px,auto)_1fr_auto] sm:items-center"
            >
              {ALL_SERVICE_LINES.map((line, lineIndex) => {
                const engagement = engagements.find((e) => e.serviceLine === line);
                // Closed/rejected parts sink to the bottom (2026-10-20,
                // user-asked) — a line's own "Active" chip only ever spoke
                // for the engagement as a whole, so a part closed months ago
                // sat indistinguishably among live ones with nothing saying
                // so. Stable: deals keep their existing newest-first order
                // within each group.
                const lineDeals = [...dealsFor(line)].sort(
                  (a, b) => Number(a.stage === "closed_lost") - Number(b.stage === "closed_lost"),
                );
                const status = engagement ? statusMeta(ENGAGEMENT_STATUS, engagement.status) : null;
                const canEnrol = pipelines.length > 0;
                // Enrolment comes AFTER a lead, not before it: a society is
                // engaged on a line because a deal was opened and a meeting
                // happened. Without one on record the row says so instead of
                // offering the control.
                const showEnroll = canEnrol && (!engagement || engagement.status !== "active");
                return (
                  <Fragment key={line}>
                    {lineIndex > 0 && <div className="sm:col-span-4 border-t border-[var(--border-subtle)] pt-2" />}

                    <span className={engagement ? "font-medium" : "font-medium text-[var(--text-muted)]"}>
                      {SERVICE_LINE_LABEL[line] ?? line}
                    </span>
                    <span>{status && <StatusChip tone={status.tone}>{status.label}</StatusChip>}</span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {!engagement && (canEnrol ? "Not enrolled" : "Not enrolled — enrolment follows a lead")}
                    </span>
                    <span className="sm:justify-self-end">
                      {showEnroll && (
                        <EnrollServiceLineButton
                          societyId={society.id}
                          serviceLine={line}
                          label={engagement ? "Enroll again" : "Enroll"}
                        />
                      )}
                    </span>

                    {/* Each part is its own deal; the scope is what tells
                        them apart once there is more than one. */}
                    {lineDeals.map((d) => {
                      const billing = billingByPipeline.get(d.id);
                      const meta = statusMeta(PIPELINE_STAGE, d.stage);
                      return (
                        <Fragment key={d.id}>
                          <span className="sm:pl-4 text-sm min-w-0">
                            <Link href={`/admin/pipeline/${d.id}`} className="link-arrow">
                              {dealName(d) ?? (lineDeals.length > 1 ? "Unnamed part" : "Open the deal")} →
                            </Link>
                          </span>
                          <span>
                            <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                          </span>
                          <span className="text-xs text-[var(--text-muted)]">
                            {billing?.billingStart ? `Billing since ${formatDate(billing.billingStart)}` : null}
                          </span>
                          <span />
                        </Fragment>
                      );
                    })}

                    {engagement && lineDeals.length === 0 && (
                      <>
                        <span className="sm:pl-4 text-xs text-[var(--text-muted)]">—</span>
                        <span />
                        <span className="text-xs text-[var(--text-muted)]">
                          Enrolled, but no deal running.{" "}
                          <Link href={`/admin/pipeline/new?societyId=${society.id}`} className="underline">
                            Log a lead
                          </Link>
                          .
                        </span>
                        <span />
                      </>
                    )}
                  </Fragment>
                );
              })}
            </div>

            {pipelines.length === 0 && (
              <p className="mt-4 pt-4 border-t border-[var(--border-subtle)] text-sm text-[var(--text-muted)]">
                Enrolling a service line comes after a lead — log one and hold the meeting first, and
                logging it enrols the society on that line automatically.
              </p>
            )}
          </Card>

          <Card className="p-6 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <CardTitle className="mb-0">Leads</CardTitle>
              <Link href={`/admin/pipeline/new?societyId=${society.id}`} className="btn-ghost btn-sm">
                Log a lead
              </Link>
            </div>

            {pipelines.length === 0 ? (
              <EmptyState title="No leads logged">
                A lead is the deal record — it is what produces the survey, and the survey is what
                produces circuits.
              </EmptyState>
            ) : (
              <ul className="space-y-3">
                {pipelines.map((p) => {
                  const st = statusMeta(PIPELINE_STAGE, p.stage);
                  return (
                    <li
                      key={p.id}
                      className="border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:pt-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                        <Link href={`/admin/pipeline/${p.id}`} className="font-medium hover:underline">
                          {dealLabel(p.serviceLine, p.dealScope)}
                        </Link>
                        <span className="flex items-center gap-2">
                          {!p.authoritative && <StatusChip tone="warn">Pending approval</StatusChip>}
                          <StatusChip tone={st.tone}>{st.label}</StatusChip>
                        </span>
                      </div>
                      {/* The logged date is correctable, by operations, on
                          the deal itself — the link goes straight to the
                          form rather than leaving the reader to find it
                          (user-asked 2026-08-25). */}
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        {p.contactName} · logged {formatDate(p.createdAt)}
                        {canCorrect && (
                          <>
                            {" · "}
                            <Link
                              href={`/admin/pipeline/${p.id}?edit=lead`}
                              className="font-medium"
                              style={{ color: "var(--accent)" }}
                            >
                              Edit
                            </Link>
                          </>
                        )}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Water tank monitoring (user-specified 2026-08-25): the sensors
              assigned to this society — the exact set its portal renders
              (INV-05's scoping key is the assignment made on these rows). */}
          {waterTanks.length > 0 && (
            <Card className="p-6 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <CardTitle className="mb-0">Water tanks</CardTitle>
                <Link href="/admin/water-tanks" className="btn-ghost btn-sm">
                  Open tank monitoring
                </Link>
              </div>
              <ul className="space-y-3">
                {waterTanks.map((t) => (
                  <li
                    key={t.id}
                    className="border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:pt-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      <Link href={`/admin/water-tanks/${t.id}`} className="font-medium hover:underline">
                        {t.name}
                      </Link>
                      <span className="flex items-center gap-3">
                        <TankLevelBar pct={t.lastLevelPercent ?? 0} />
                        {t.lastOnline ? (
                          <StatusChip tone="ok">Online</StatusChip>
                        ) : (
                          <StatusChip tone="warn">Offline</StatusChip>
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Last report{" "}
                      <span className="num">
                        {t.lastReportedAt ? formatInstant(t.lastReportedAt) : "—"}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {/* WHO at the society can sign in, and its public face — beside the
            deal cards, so the two columns run to a similar length
            (2026-11-28, user-caught). */}
        <div className="space-y-6 min-w-0">
        <Card className="p-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <CardTitle className="mb-0">Portal accounts</CardTitle>
            <AddPortalAccountButton societyId={society.id} variant="secondary" />
          </div>

          {accounts.length === 0 ? (
            // FEAT-108-AC-8: empty state explains the consequence and offers
            // to create the first one.
            <EmptyState title="No portal accounts yet">
              This society has no one who can sign in, view its data, or accept binding acts.
              Add the first account — usually the office-bearer.
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {accounts.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:ptate-0"
                >
                  <div>
                    <p className="font-medium">{a.name ?? a.email}</p>
                    <p className="text-sm text-[var(--text-muted)]">
                      {a.portalAuthority ? PORTAL_AUTHORITY_LABEL[a.portalAuthority] : "—"} · {a.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <PortalTypeButton
                      mode="change"
                      profileId={a.id}
                      societyId={society.id}
                      label={a.name ?? a.email}
                      current={a.portalAuthority}
                      grants={a.grants}
                    />
                    <ResetPortalPasswordButton profileId={a.id} societyId={society.id} label={a.name ?? a.email} />
                    <DeactivatePortalButton profileId={a.id} societyId={society.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {inactiveAccounts.length > 0 && (
            <details className="mt-4 border-t border-[var(--border-subtle)] pt-3">
              <summary className="cursor-pointer text-sm font-semibold text-[var(--text-muted)]">
                {inactiveAccounts.length} deactivated account{inactiveAccounts.length === 1 ? "" : "s"} — cannot sign in, hidden from the society
              </summary>
              <ul className="mt-3 space-y-3">
                {inactiveAccounts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text-muted)]">
                        {a.name ?? a.email} <StatusChip tone="neu">Deactivated</StatusChip>
                      </p>
                      <p className="text-sm text-[var(--text-muted)]">
                        {a.portalAuthority ? PORTAL_AUTHORITY_LABEL[a.portalAuthority] : "—"} · {a.email}
                      </p>
                    </div>
                    <PortalTypeButton
                      mode="reactivate"
                      profileId={a.id}
                      societyId={society.id}
                      label={a.name ?? a.email}
                      current={a.portalAuthority}
                      grants={a.grants}
                    />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>
          {society.publicSlug && (
            <PublicPageCard
              societyId={society.id}
              base={publicBase}
              slug={society.publicSlug}
              enabled={society.publicPageEnabled}
              hiddenCount={society.publicHiddenSections.length + (society.publicShowLeadership ? 0 : 1)}
            />
          )}
          <SocietyFmCard
            societyId={society.id}
            spans={fmSpans.map((e) => ({
              id: e.id,
              companyId: e.companyId,
              companyName: e.company.name,
              startedOn: e.startedOn.toISOString(),
              endedOn: e.endedOn?.toISOString() ?? null,
              endReason: e.endReason,
            }))}
            companies={fmCompanies}
            canEdit={fmCanEdit}
            today={new Date().toISOString().slice(0, 10)}
          />
        </div>
      </div>

      {/* What the society sees under Documents in its portal — the same set,
          from the same loader, so "shared with the society" means the same
          thing on both sides (2026-09-26, user-asked). */}
      <Card className="mt-6 p-6 min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-1">
          <CardTitle className="mb-0">Documents shared with the society</CardTitle>
          <span className="text-xs text-[var(--text-subtle)]">
            {docCount} document{docCount === 1 ? "" : "s"} · what the society sees under Documents
          </span>
        </div>
        {docCount === 0 ? (
          <EmptyState title="Nothing shared yet">
            Shared demo reports, published savings reports, finalised inspections, the signed agreement and released
            invoices appear here, exactly as the society sees them.
          </EmptyState>
        ) : (
          <SharedDocuments
            pinned={[...(sharedDocs.agreement ? [sharedDocs.agreement] : []), ...sharedDocs.rows.filter((d) => d.docType === "agreement")].map(toSharedItem)}
            rows={sharedDocs.rows.filter((d) => d.docType !== "agreement").map(toSharedItem)}
            canWithdraw={!!viewer?.permissions.includes("manage_pipeline")}
          />
        )}
        <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--border)" }}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-bold">Invoices</p>
            <Link href={`/admin/societies/${society.id}/billing`} className="text-xs underline">
              Billing tab →
            </Link>
          </div>
          {sharedInvoices.length === 0 ? (
            <p className="text-xs text-[var(--text-subtle)]">No invoice released to the society yet.</p>
          ) : (
            <div className="overflow-x-auto relative">
              <table className="tbl w-full">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Invoice</th>
                    <th className="text-right">Amount</th>
                    <th>Due</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sharedInvoices.map((inv) => {
                    const paid = inv.status === "paid";
                    const overdue = !paid && ["overdue", "warning", "suspended"].includes(inv.status);
                    return (
                      <tr key={inv.id}>
                        <td>{monthLabel(inv.calculation.period)}</td>
                        <td>
                          <Link href={`/admin/billing/${inv.calculation.id}`} className="num underline">
                            {inv.number}
                          </Link>
                        </td>
                        <td className="num text-right">₹{inv.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td>{formatDate(inv.dueDate)}</td>
                        <td>
                          <StatusChip tone={paid ? "ok" : overdue ? "bad" : "warn"}>{paid ? "Paid" : overdue ? "Overdue" : "Unpaid"}</StatusChip>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}

/** A shared-document row as the society page's tabbed card shows it: the
 *  gate pass with its printed time, everything else by its date. */
function toSharedItem(d: SocietyDocRow): SharedDocItem {
  return {
    key: `${d.docType}-${d.id}`,
    id: d.id,
    // The tab is the month of the date shown, so a row never sits under a
    // month its own date contradicts (2026-11-28, user-caught).
    period: (d.date ?? d.period).slice(0, 7),
    // A document with no date of its own shows the month it is for (2026-12-10).
    dateLabel: !d.date ? monthLabel(d.period) : d.docType === "gatePass" ? formatDateTime(d.date) : formatDate(d.date),
    sortKey: d.date ?? `${d.period}-00`,
    title: d.title,
    detail: d.detail,
    typeLabel: SOCIETY_DOC_TYPES[d.docType]?.label ?? d.docType,
    tone: SOCIETY_DOC_TYPES[d.docType]?.tone ?? "neu",
    href: d.adminHref,
    external: d.external,
    version: d.version,
  };
}
