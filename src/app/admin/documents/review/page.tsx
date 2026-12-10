import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/admin-permissions";
import { Card, PageHeader } from "@/components/ui";
import { DOCUMENT_TYPES } from "@/lib/document-catalog";
import { formatDate, monthLabel } from "@/lib/format-date";
import { REVIEWED_DOC_TYPES, readingPeriod, reviewFlags, reviewState } from "@/lib/document-naming";
import { ReviewListClient, type ReviewRow } from "./review-list-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Document review" };

/**
 * Document review (2026-12-09, user-asked, after a Hyde Park savings report
 * was filed under Arihant Arden and shown to Arihant Arden's committee).
 * Every filed document a society sees is read by AI — the society printed on
 * it and its dates — and reaches the portal only once a person here confirms
 * or corrects them. Opens on what still needs a person.
 */
export default async function DocumentReviewPage() {
  await requireAdminPage();
  const [docs, societies] = await Promise.all([
    db.storedDocument.findMany({
      where: { voidedAt: null, docType: { in: [...REVIEWED_DOC_TYPES] } },
      orderBy: { uploadedAt: "asc" },
      include: {
        society: { select: { name: true } },
        aiReading: true,
        reviewedBy: { select: { name: true, email: true } },
        reuploadRequestedBy: { select: { name: true, email: true } },
      },
    }),
    db.society.findMany({ select: { id: true, name: true } }),
  ]);
  const societyName = new Map(societies.map((s) => [s.id, s.name]));
  const label = (id: string) => DOCUMENT_TYPES.find((t) => t.id === id)?.label ?? id;

  const rows: ReviewRow[] = docs.map((d) => {
    const reading = d.aiReading;
    const state = reviewState(d, reading);
    const flags = state === "reviewed" ? [] : reviewFlags(d, reading);
    const read =
      !reading
        ? null
        : reading.status !== "ok"
          ? { society: "AI couldn’t read it", detail: reading.error ?? "Check it by eye.", failed: true }
          : {
              society: reading.matchedSocietyId ? societyName.get(reading.matchedSocietyId) ?? reading.societyName ?? "—" : reading.societyName ?? "No society named",
              detail:
                d.docType === "agreement"
                  ? [reading.preparedOn && `Prepared ${formatDate(reading.preparedOn)}`, reading.signedOn && `Signed ${formatDate(reading.signedOn)}`].filter(Boolean).join(" · ") || "No dates found"
                  : (() => {
                      const p = readingPeriod(d.docType, reading);
                      if (reading.documentDate) return `Dated ${formatDate(reading.documentDate)}${p && d.docType === "savingsReport" ? ` · for ${monthLabel(p)}` : ""}`;
                      return p ? `For ${monthLabel(p)}` : "No date found";
                    })(),
              failed: false,
            };
    return {
      id: d.id,
      fileName: d.fileName,
      originalFileName: d.originalFileName,
      type: label(d.docType),
      filedOn: formatDate(d.uploadedAt),
      society: d.society.name,
      filedFor: d.issuedAt ? formatDate(d.issuedAt) : monthLabel(d.period),
      state,
      read,
      flags,
      reupload: d.reuploadRequestedAt
        ? { reason: d.reuploadReason ?? "", by: `${d.reuploadRequestedBy?.name ?? d.reuploadRequestedBy?.email ?? "—"}, ${formatDate(d.reuploadRequestedAt)}` }
        : null,
      reviewedBy: d.reviewedAt ? `by ${d.reviewedBy?.name ?? d.reviewedBy?.email ?? "—"}, ${formatDate(d.reviewedAt)}` : null,
    };
  });

  const notRead = rows.filter((r) => r.state === "not_read" && !r.reupload).length;
  const ready = rows.filter((r) => r.state === "ready" && !r.reupload).length;
  const mismatched = rows.filter((r) => r.state === "ready" && !r.reupload && r.flags.some((f) => f.kind === "society" || f.kind === "date")).length;
  const reviewed = rows.filter((r) => r.state === "reviewed").length;
  const total = rows.length;
  const hoursLeft = Math.ceil(notRead / 2);

  return (
    <>
      <PageHeader
        backHref="/admin/documents"
        title="Document review"
        subtitle="A filed document reaches its society's portal only after someone here checks the society and dates it is filed under. AI reads each one first and says what it found."
      />
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-semibold">Reading the documents on file</h2>
          <span className="text-[12.5px] text-[var(--text-subtle)]">
            AI reads one document every 30 minutes{notRead > 0 ? ` · about ${hoursLeft} hour${hoursLeft === 1 ? "" : "s"} to read the rest` : " · all read"}
          </span>
        </div>
        <div
          role="img"
          aria-label={`${total - notRead} of ${total} read, ${reviewed} reviewed`}
          className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-[var(--neu-bg)]"
        >
          <div style={{ width: `${total ? (reviewed / total) * 100 : 0}%`, background: "var(--ok-fg)" }} />
          <div style={{ width: `${total ? (ready / total) * 100 : 0}%`, background: "var(--accent)" }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Figure label="Not read yet" value={notRead} note="waiting for AI, oldest first" />
          <Figure label="Ready for review" value={ready} note="read by AI, waiting for a person" tone="var(--accent)" />
          <Figure label="Don't match the record" value={mismatched} note="society or date differs" tone="var(--bad-fg)" />
          <Figure label="Reviewed" value={reviewed} note="shown on the society's portal" tone="var(--ok-fg)" />
        </div>
        {total - reviewed > 0 && (
          <p className="mt-4 rounded-xl border border-[var(--warn-line)] bg-[var(--warn-bg)] px-3 py-2 text-[12.5px] text-[var(--warn-fg)]">
            {total - reviewed} filed document{total - reviewed === 1 ? " is" : "s are"} hidden from {total - reviewed === 1 ? "its society" : "their societies"} until reviewed. Reports the system makes itself
            (monthly savings reports, demo reports, inspections, invoices once released) are built from the records and don&apos;t need this check.
          </p>
        )}
      </Card>
      <ReviewListClient rows={rows} />
    </>
  );
}

function Figure({ label, value, note, tone }: { label: string; value: number; note: string; tone?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="lbl">{label}</span>
      <span className="num text-[22px]" style={tone ? { color: tone } : undefined}>
        {value.toLocaleString("en-IN")}
      </span>
      <span className="text-[12.5px] text-[var(--text-subtle)]">{note}</span>
    </div>
  );
}
