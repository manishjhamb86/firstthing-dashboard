/**
 * Everything a society can see and download, in ONE place (2026-09-26,
 * user-asked). The portal's Documents page lists it for the society; the
 * back office's society page lists the same set, so what FirsThing sees as
 * "shared with the society" and what the society actually sees cannot drift.
 *
 * Five sources:
 *   - filed documents (StoredDocument) of the resident-facing types — the
 *     internal ones (meter exports, KYC files) are deliberately absent, and
 *     filed invoices appear only once released to the society;
 *   - monthly savings reports FirsThing has published (latest version of each
 *     circuit-month);
 *   - demo savings reports shared with the society (latest version per deal);
 *   - finalised inspections;
 *   - installation batch photos (2026-11-04, user-caught: "the approval
 *     sheet that was uploaded should be visible" — a batch's own photo
 *     evidence, recorded when a day's installation work is submitted, had
 *     no path into this list at all; it only ever lived on
 *     InstallationBatch.photoKeys, read solely by the installation page
 *     itself). Only a SUBMITTED batch's (state != draft) photos count — a
 *     draft is still being worked on, nothing to show yet.
 */
import { db } from "@/lib/db";
import { formatDate, formatDateTime, monthLabel } from "@/lib/format-date";
import { publicS3Url } from "@/lib/s3";
import { dealLabel } from "@/lib/deal-scope";
import { needsReview } from "@/lib/document-naming";
import type { ChipTone } from "@/components/ui";

export const SOCIETY_DOC_TYPES: Record<string, { label: string; tone: ChipTone }> = {
  agreement: { label: "Agreement", tone: "info" },
  demoReport: { label: "Demo savings report", tone: "info" },
  savingsReport: { label: "Savings report", tone: "info" },
  preDemoReport: { label: "Demo report (before)", tone: "neu" },
  postDemoReport: { label: "Demo report (after)", tone: "neu" },
  inspectionReport: { label: "Inspection report", tone: "ok" },
  gatePass: { label: "Gate pass", tone: "neu" },
  installationPhoto: { label: "Installation photo", tone: "neu" },
  invoiceCopy: { label: "Invoice copy", tone: "warn" },
  nonServiceInvoice: { label: "Invoice copy (other charges)", tone: "warn" },
};
/** Types that reach the society only once FirsThing has released them. */
const RELEASE_GATED = ["invoiceCopy", "nonServiceInvoice"];

export type SocietyDocRow = {
  id: string;
  docType: string;
  /** YYYY-MM */
  period: string;
  /** The document's own date (ISO): a gate pass's printed date and time, or
   *  when it was filed, published, shared or inspected. */
  date: string | null;
  title: string;
  detail: string;
  /** Where the society opens it. */
  portalHref: string;
  /** Where the back office opens it. */
  adminHref: string;
  /** A file download (opens in a new tab) rather than a page in the app. */
  external: boolean;
  /** Set only for a genuine StoredDocument row (external === true, and `id`
   *  is that document's own id) — the thing a mistaken upload can be
   *  withdrawn by, via voidDocumentVersion. A generated record (a published
   *  report, a finalised inspection) has no version here and is corrected
   *  on its own screen instead. */
  version?: number;
};

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const month = (d: Date) => d.toISOString().slice(0, 7);

/** Whether an operator has filed a real historical savings report for this
 *  society (StoredDocument, docType "savingsReport") — when one exists, the
 *  system's own generated reports (the monthly PublishedSavingsReport and
 *  the demo DemoReport) are suppressed from the resident-facing surfaces
 *  only, so a committee is never shown two competing "savings report"
 *  artefacts (2026-10-17, user-asked). The back office keeps seeing both —
 *  `societyDocuments` below only suppresses when explicitly told to. */
export async function hasManualSavingsReport(societyId: string): Promise<boolean> {
  // Only a REVIEWED filed report stands in for the generated one: an
  // unreviewed one is hidden from the society (2026-12-09), and must not
  // hide the report the system made in its place.
  const count = await db.storedDocument.count({ where: { societyId, docType: "savingsReport", voidedAt: null, reviewedAt: { not: null } } });
  return count > 0;
}

export async function societyDocuments(
  societyId: string,
  opts: {
    hideGeneratedReportsIfManualExists?: boolean;
    /** The society's own view: a filed document shows only once reviewed
     *  (2026-12-09). The back office sees everything, marked. */
    forSociety?: boolean;
  } = {},
): Promise<{ agreement: SocietyDocRow | null; rows: SocietyDocRow[] }> {
  const [docs, published, demoReports, inspections, installBatches] = await Promise.all([
    db.storedDocument.findMany({
      where: {
        societyId,
        voidedAt: null,
        OR: [
          {
            docType: { in: Object.keys(SOCIETY_DOC_TYPES).filter((t) => !RELEASE_GATED.includes(t)) },
            ...(opts.forSociety ? { reviewedAt: { not: null } } : {}),
          },
          { docType: { in: RELEASE_GATED }, releasedToSocietyAt: { not: null } },
        ],
      },
      orderBy: [{ period: "desc" }, { issuedAt: { sort: "desc", nulls: "last" } }, { uploadedAt: "desc" }],
      select: {
        id: true,
        docType: true,
        period: true,
        issuedAt: true,
        version: true,
        fileName: true,
        byteSize: true,
        s3Key: true,
        uploadedAt: true,
        reviewedAt: true,
        documentDate: true,
        signedOn: true,
        aiReading: { select: { status: true, documentDate: true, signedOn: true } },
      },
    }),
    db.publishedSavingsReport.findMany({
      where: { societyId, voidedAt: null },
      orderBy: [{ period: "desc" }, { version: "desc" }],
      select: { id: true, circuitId: true, period: true, version: true, publishedAt: true, snapshot: true },
    }),
    db.demoReport.findMany({
      where: { status: "shared", pipeline: { societyId } },
      orderBy: { version: "desc" },
      select: {
        id: true,
        version: true,
        sharedAt: true,
        generatedAt: true,
        measuredSavingsPct: true,
        pipelineId: true,
        pipeline: { select: { serviceLine: true, dealScope: true } },
      },
    }),
    db.inspection.findMany({
      where: { societyId, voidedAt: null, totalLightsChecked: { not: null } },
      orderBy: { inspectedAt: "desc" },
      select: { id: true, period: true, area: true, inspectedAt: true, inspectorName: true },
    }),
    db.installationBatch.findMany({
      where: { state: { not: "draft" }, project: { pipeline: { societyId } } },
      orderBy: { submittedAt: "desc" },
      select: {
        id: true,
        day: true,
        areaKey: true,
        submittedAt: true,
        photoKeys: true,
        project: { select: { pipeline: { select: { id: true, serviceLine: true, dealScope: true } } } },
      },
    }),
  ]);

  // Only the LATEST version of each slot: superseded versions are the back
  // office's own history, not the society's downloads list.
  // A gate pass's slot is its own date and time, not its month (2026-11-21):
  // several in a month are each their own document, so each is listed
  // (2026-11-27, user-caught — the list kept only one per month).
  const latestDoc = new Map<string, (typeof docs)[number]>();
  for (const d of docs) {
    const slot = `${d.docType}|${d.issuedAt ? d.issuedAt.toISOString() : d.period}`;
    if (!latestDoc.has(slot)) latestDoc.set(slot, d);
  }
  const latestPublished = new Map<string, (typeof published)[number]>();
  for (const r of published) if (!latestPublished.has(`${r.circuitId}|${r.period}`)) latestPublished.set(`${r.circuitId}|${r.period}`, r);
  const latestDemo = new Map<string, (typeof demoReports)[number]>();
  for (const r of demoReports) if (!latestDemo.has(r.pipelineId)) latestDemo.set(r.pipelineId, r);
  const deals = new Set(demoReports.map((r) => r.pipelineId)).size;
  const installDeals = new Set(installBatches.map((b) => b.project.pipeline.id)).size;

  const stored = [...latestDoc.values()].map(
    (d): SocietyDocRow => ({
      id: d.id,
      docType: d.docType,
      period: d.period,
      // The date the document itself carries, not when it was uploaded
      // (2026-12-10, user-caught: every old record read its bulk-upload day).
      date: documentOwnDate(d)?.toISOString() ?? null,
      title: d.fileName,
      detail: `${d.issuedAt ? `dated ${formatDateTime(d.issuedAt)} · ` : ""}uploaded ${formatDate(d.uploadedAt)} · ${kb(d.byteSize)}${d.version > 1 ? ` · v${d.version}` : ""}${
        !opts.forSociety && needsReview(d.docType) && !d.reviewedAt ? " · not reviewed — hidden from the society" : ""
      }`,
      portalHref: publicS3Url(d.s3Key),
      adminHref: publicS3Url(d.s3Key),
      external: true,
      version: d.version,
    }),
  );
  const agreement = stored.find((d) => d.docType === "agreement") ?? null;
  // A hand-filed savings report stands in for the system's published one
  // FOR ITS OWN MONTH only (2026-11-18, user-caught). This was every month:
  // one filed July report hid every month published after it, so a
  // society's newly published October report never reached its portal.
  const manualPeriods = new Set(stored.filter((d) => d.docType === "savingsReport").map((d) => d.period));
  const shownPublished = [...latestPublished.values()].filter(
    (r) => !(opts.hideGeneratedReportsIfManualExists && manualPeriods.has(r.period)),
  );

  const rows: SocietyDocRow[] = [
    ...stored.filter((d) => d.id !== agreement?.id),
    ...shownPublished.map((r): SocietyDocRow => {
      const snap = r.snapshot as { circuitLabel?: string };
      return {
        id: r.id,
        docType: "savingsReport",
        period: r.period,
        date: r.publishedAt.toISOString(),
        title: `Monthly savings report — ${monthLabel(r.period)} · ${snap.circuitLabel ?? "circuit"}`,
        detail: `published ${formatDate(r.publishedAt)}${r.version > 1 ? ` · v${r.version}` : ""}`,
        portalHref: `/portal/reports/savings/${r.id}`,
        adminHref: `/admin/societies/${societyId}/circuits/${r.circuitId}/reports/monthly?month=${r.period}`,
        external: false,
      };
    }),
    ...(opts.hideGeneratedReportsIfManualExists && manualPeriods.size > 0 ? [] : [...latestDemo.values()]).map(
      (r): SocietyDocRow => ({
        id: r.id,
        docType: "demoReport",
        period: month(r.sharedAt ?? r.generatedAt),
        date: (r.sharedAt ?? r.generatedAt).toISOString(),
        title: `Demo savings report${deals > 1 ? ` — ${dealLabel(r.pipeline.serviceLine, r.pipeline.dealScope)}` : ""}`,
        detail: `shared ${formatDate(r.sharedAt ?? r.generatedAt)} · ${r.measuredSavingsPct.toFixed(2)}% saving${r.version > 1 ? ` · v${r.version}` : ""}`,
        portalHref: `/portal/reports/demo/${r.id}`,
        adminHref: `/admin/pipeline/${r.pipelineId}/report`,
        external: false,
      }),
    ),
    ...inspections.map(
      (i): SocietyDocRow => ({
        id: i.id,
        docType: "inspectionReport",
        period: i.period,
        date: i.inspectedAt.toISOString(),
        title: `Inspection report — ${i.area || "whole society"}`,
        detail: `inspected ${formatDate(i.inspectedAt)} by ${i.inspectorName}`,
        portalHref: `/portal/inspection/${i.id}`,
        adminHref: `/admin/inspections/${i.id}`,
        external: false,
      }),
    ),
    ...installBatches.flatMap((b): SocietyDocRow[] => {
      const keys = (b.photoKeys as string[] | null) ?? [];
      const dealSuffix = installDeals > 1 ? ` — ${dealLabel(b.project.pipeline.serviceLine, b.project.pipeline.dealScope)}` : "";
      return keys.map(
        (key, i): SocietyDocRow => ({
          id: `${b.id}-${i}`,
          docType: "installationPhoto",
          period: month(b.submittedAt ?? new Date()),
          date: b.submittedAt?.toISOString() ?? null,
          title: `Installation photo — Day ${b.day}, ${b.areaKey}${keys.length > 1 ? ` (${i + 1} of ${keys.length})` : ""}${dealSuffix}`,
          detail: b.submittedAt ? `filed ${formatDate(b.submittedAt)}` : "filed",
          portalHref: publicS3Url(key),
          adminHref: publicS3Url(key),
          external: true,
        }),
      );
    }),
  ].sort((a, b) =>
    a.period !== b.period ? (a.period < b.period ? 1 : -1) : (b.date ?? "").localeCompare(a.date ?? ""),
  );

  return { agreement, rows };
}

/**
 * The date a filed document carries (2026-12-10, user-caught: every old record
 * showed its bulk-upload day). In order: the date confirmed on review, the
 * signing date of an agreement, a gate pass's own date and time, and what AI
 * read from the document. Null when none is known: the document is then placed
 * by the month it is filed for (its period), never by its upload day.
 */
export function documentOwnDate(d: {
  docType: string;
  documentDate: Date | null;
  signedOn: Date | null;
  issuedAt: Date | null;
  uploadedAt: Date;
  aiReading?: { status: string; documentDate: Date | null; signedOn: Date | null } | null;
}): Date | null {
  const ai = d.aiReading?.status === "ok" ? d.aiReading : null;
  const agreement = d.docType === "agreement";
  return (
    (agreement ? d.signedOn : null) ??
    d.documentDate ??
    d.issuedAt ??
    (agreement ? ai?.signedOn : null) ??
    ai?.documentDate ??
    null
  );
}
