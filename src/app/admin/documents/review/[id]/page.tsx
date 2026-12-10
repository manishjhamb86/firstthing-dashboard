import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/admin-permissions";
import { Card, CardTitle, PageHeader, StatusChip } from "@/components/ui";
import { DOCUMENT_TYPES } from "@/lib/document-catalog";
import { formatDate, formatDateTime, monthLabel } from "@/lib/format-date";
import { publicS3Url } from "@/lib/s3";
import { REVIEWED_DOC_TYPES, docTypeFromKind, needsReview, readingPeriod, reviewFlags, reviewState } from "@/lib/document-naming";
import { ReviewForm } from "./review-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review a document" };

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");

export default async function ReviewDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage();
  const doc = await db.storedDocument.findUnique({
    where: { id },
    include: {
      society: { select: { id: true, name: true } },
      aiReading: true,
      uploadedBy: { select: { name: true, email: true } },
      reviewedBy: { select: { name: true, email: true } },
      reuploadRequestedBy: { select: { name: true, email: true } },
    },
  });
  if (!doc || !needsReview(doc.docType)) notFound();

  // The next document in the list's default order, for "Skip for now".
  const queue = { voidedAt: null, reviewedAt: null, reuploadRequestedAt: null, docType: { in: [...REVIEWED_DOC_TYPES] }, id: { not: doc.id } };
  const [societies, agreementOnRecord, history, laterDoc, firstDoc] = await Promise.all([
    db.society.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, location: true } }),
    doc.docType === "agreement"
      ? db.agreement.findFirst({ where: { pipeline: { societyId: doc.societyId }, signedAt: { not: null } }, orderBy: { signedAt: "desc" }, select: { signedAt: true, pipelineId: true } })
      : null,
    db.changeLog.findMany({ where: { entity: "stored_document", entityId: doc.id }, orderBy: { at: "desc" }, take: 10 }),
    db.storedDocument.findFirst({
      where: { ...queue, OR: [{ uploadedAt: { gt: doc.uploadedAt } }, { uploadedAt: doc.uploadedAt, id: { gt: doc.id } }] },
      orderBy: [{ uploadedAt: "asc" }, { id: "asc" }],
      select: { id: true },
    }),
    db.storedDocument.findFirst({ where: queue, orderBy: [{ uploadedAt: "asc" }, { id: "asc" }], select: { id: true } }),
  ]);
  const nextId = laterDoc?.id ?? firstDoc?.id ?? null;
  const actorIds = [...new Set(history.map((h) => h.actorId).filter((x): x is string => !!x))];
  const actors = new Map((await db.adminUser.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, email: true } })).map((a) => [a.id, a.name ?? a.email]));

  const r = doc.aiReading;
  const state = reviewState(doc, r);
  const flags = reviewFlags(doc, r, agreementOnRecord?.signedAt);
  const type = DOCUMENT_TYPES.find((t) => t.id === doc.docType)?.label ?? doc.docType;
  const matched = r?.matchedSocietyId ? societies.find((s) => s.id === r.matchedSocietyId) ?? null : null;
  const url = publicS3Url(doc.s3Key);
  const ext = (doc.s3Key.split(".").pop() ?? "").toLowerCase();
  const evidence = (r?.evidence ?? {}) as Record<string, string | undefined>;
  const readType = r && r.status === "ok" ? docTypeFromKind(r.documentKind) : null;
  const typeFlag = flags.find((f) => f.kind === "type");
  const startType = state !== "reviewed" && typeFlag && readType ? readType : doc.docType;
  const typeLabel = (t: string) => DOCUMENT_TYPES.find((x) => x.id === t)?.label ?? t;
  const rp = r && r.status === "ok" ? readingPeriod(startType, r) : null;

  // What the form starts on: the record, except where AI found a clear value
  // the record does not match — the reviewer still confirms every field.
  const start = {
    societyId: state !== "reviewed" && matched ? matched.id : doc.societyId,
    period: state !== "reviewed" && rp ? rp : doc.period,
    issuedAt: doc.issuedAt ? doc.issuedAt.toISOString().slice(0, 16) : r?.documentDate ? `${day(r.documentDate)}T00:00` : "",
    documentDate: day(doc.documentDate ?? r?.documentDate),
    preparedOn: day(doc.preparedOn ?? r?.preparedOn),
    signedOn: day(doc.signedOn ?? r?.signedOn ?? agreementOnRecord?.signedAt),
  };
  const societyFlag = flags.find((f) => f.kind === "society");

  return (
    <>
      <PageHeader
        backHref="/admin/documents/review"
        title={doc.fileName}
        subtitle={`${type} · filed ${formatDate(doc.uploadedAt)} by ${doc.uploadedBy.name ?? doc.uploadedBy.email}${doc.originalFileName && doc.originalFileName !== doc.fileName ? ` · uploaded as ${doc.originalFileName}` : ""}${r ? ` · read by AI ${formatDateTime(r.readAt)}` : ""}`}
        action={
          <div className="flex flex-wrap gap-2">
            <StatusChip tone={state === "reviewed" ? "ok" : state === "ready" ? "info" : "neu"}>
              {state === "reviewed" ? "✓ Reviewed" : state === "ready" ? "Ready for review" : "Not read yet"}
            </StatusChip>
            <StatusChip tone={state === "reviewed" ? "ok" : "neu"}>{state === "reviewed" ? `On ${doc.society.name}'s portal` : "Hidden from every society"}</StatusChip>
          </div>
        }
      />

      <div className="flex flex-wrap items-start gap-5">
        <Card className="min-w-0 flex-[1_1_420px] p-5">
          <div className="flex items-baseline justify-between gap-3">
            <CardTitle>The document</CardTitle>
            <a href={url} target="_blank" rel="noreferrer" className="text-[13px]">
              Open the full file
            </a>
          </div>
          <div className="mt-3 overflow-hidden rounded-xl bg-[var(--surface-sunken)]">
            {ext === "pdf" ? (
              <iframe src={url} title={doc.fileName} className="h-[720px] w-full border-0" />
            ) : ["png", "jpg", "jpeg", "webp", "gif"].includes(ext) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={doc.fileName} className="mx-auto max-h-[760px] w-auto" />
            ) : (
              <p className="p-6 text-[var(--text-muted)]">This kind of file can&apos;t be shown here — open it to check.</p>
            )}
          </div>
        </Card>

        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-5">
          {doc.reuploadRequestedAt && (
            <div className="rounded-2xl border border-[var(--bad-line)] bg-[var(--bad-bg)] px-4 py-3 text-[var(--bad-fg)]">
              <b>Marked for re-upload</b> by {doc.reuploadRequestedBy?.name ?? doc.reuploadRequestedBy?.email ?? "—"} on {formatDate(doc.reuploadRequestedAt)}: {doc.reuploadReason}.{" "}
              It is out of the review list and hidden from {doc.society.name}.{" "}
              <Link href={`/admin/documents?type=${doc.docType}&societyId=${doc.societyId}`} className="font-semibold underline">
                Upload the correct copy
              </Link>
            </div>
          )}
          {typeFlag && state !== "reviewed" && (
            <div className="rounded-2xl border border-[var(--warn-line)] bg-[var(--warn-bg)] px-4 py-3 text-[var(--warn-fg)]">
              <b>
                This reads as a {typeLabel(readType ?? "").toLowerCase()}, but it is filed as a {type.toLowerCase()}.
              </b>{" "}
              The form below starts on {typeLabel(readType ?? "").toLowerCase()} — check it against the file and save to re-file it.
            </div>
          )}
          {societyFlag && state !== "reviewed" && (
            <div className="rounded-2xl border border-[var(--bad-line)] bg-[var(--bad-bg)] px-4 py-3 text-[var(--bad-fg)]">
              <b>
                This document is about {matched?.name ?? r?.societyName}, but it is filed under {doc.society.name}.
              </b>{" "}
              {doc.society.name}&apos;s committee would see another society&apos;s document. Move it before marking it reviewed.
            </div>
          )}

          <Card>
            <div className="p-4 sm:px-5">
              <CardTitle>On record and what AI read</CardTitle>
              {!r && <p className="mt-1 text-[12.5px] text-[var(--text-subtle)]">AI hasn&apos;t read this one yet. You can review it by eye now, or have it read first.</p>}
              {r && r.status !== "ok" && <p className="mt-1 text-[12.5px] text-[var(--warn-fg)]">{r.error ?? "AI couldn’t read it."} Check it by eye.</p>}
              {evidence.notes && <p className="mt-1 text-[12.5px] text-[var(--warn-fg)]">AI noted: {evidence.notes}</p>}
            </div>
            <div className="relative overflow-x-auto">
              <table className="tbl min-w-[520px]">
                <thead>
                  <tr>
                    <th>Check</th>
                    <th>On record</th>
                    <th>AI read</th>
                  </tr>
                </thead>
                <tbody>
                  <Row
                    label="Document type"
                    differs={!!typeFlag}
                    onRecord={type}
                    read={r?.status === "ok" ? (readType ? typeLabel(readType) : r.documentKind ?? "") : ""}
                    quote={evidence.documentKind}
                  />
                  <Row
                    label="Society"
                    differs={!!societyFlag}
                    onRecord={doc.society.name}
                    read={r?.status === "ok" ? (matched?.name ?? r.societyName ?? "") : ""}
                    quote={evidence.society}
                  />
                  {doc.docType === "agreement" ? (
                    <>
                      <Row label="Prepared on" onRecord={doc.preparedOn ? formatDate(doc.preparedOn) : "—"} read={r?.preparedOn ? formatDate(r.preparedOn) : ""} quote={evidence.preparedOn} />
                      <Row
                        label="Signed on"
                        differs={flags.some((f) => f.kind === "date")}
                        onRecord={doc.signedOn ? formatDate(doc.signedOn) : agreementOnRecord?.signedAt ? `${formatDate(agreementOnRecord.signedAt)} (the agreement's record)` : "—"}
                        read={r?.signedOn ? formatDate(r.signedOn) : ""}
                        quote={evidence.signedOn}
                      />
                    </>
                  ) : doc.docType === "gatePass" ? (
                    <Row
                      label="Date on the pass"
                      differs={flags.some((f) => f.kind === "date")}
                      onRecord={doc.issuedAt ? formatDateTime(doc.issuedAt) : monthLabel(doc.period)}
                      read={r?.documentDate ? formatDate(r.documentDate) : ""}
                      quote={evidence.documentDate}
                    />
                  ) : (
                    <Row
                      label={doc.docType === "inspectionReport" ? "Visit / month" : "Month it is for"}
                      differs={flags.some((f) => f.kind === "date")}
                      onRecord={monthLabel(doc.period)}
                      read={rp ? `${monthLabel(rp)}${r?.documentDate ? ` · dated ${formatDate(r.documentDate)}` : ""}` : r?.documentDate ? formatDate(r.documentDate) : ""}
                      quote={evidence.reportPeriod || evidence.documentDate}
                    />
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <ReviewForm
            documentId={doc.id}
            docType={doc.docType}
            startType={startType}
            types={REVIEWED_DOC_TYPES.map((t) => ({ id: t, label: typeLabel(t) }))}
            reviewed={state === "reviewed"}
            hasReading={!!r}
            nextId={nextId}
            reupload={doc.reuploadRequestedAt ? { reason: doc.reuploadReason ?? "" } : null}
            current={{ societyId: doc.societyId, period: doc.period }}
            start={start}
            societies={societies.map((s) => ({ id: s.id, label: s.name, sublabel: s.location ?? undefined }))}
            agreementSignedAt={agreementOnRecord?.signedAt ? day(agreementOnRecord.signedAt) : null}
            agreementHref={agreementOnRecord ? `/admin/pipeline/${agreementOnRecord.pipelineId}/agreement` : null}
          />

          {(history.length > 0 || doc.reviewedAt) && (
            <Card className="p-4 sm:px-5">
              <CardTitle>History</CardTitle>
              <ul className="mt-2 flex flex-col gap-1.5 text-[13px] text-[var(--text-muted)]">
                {history.map((h) => (
                  <li key={h.id} className="flex flex-wrap justify-between gap-3">
                    <span>
                      {h.kind === "document_reviewed"
                        ? "Reviewed and shown to the society"
                        : h.kind === "document_unreviewed"
                          ? "Taken off the society's portal"
                          : h.kind === "document_reupload_requested"
                            ? "Marked for re-upload"
                            : h.kind === "document_reupload_cleared"
                              ? "Re-upload marker cleared"
                          : `${h.field === "society" ? "Society" : h.field === "period" ? "Month" : h.field === "docType" ? "Type" : "File name"}: ${String(h.oldValue)} → ${String(h.newValue)}`}
                      {h.actorId && actors.get(h.actorId) ? ` · ${actors.get(h.actorId)}` : ""}
                      {h.reason ? ` · ${h.reason}` : ""}
                    </span>
                    <span>{formatDateTime(h.at)}</span>
                  </li>
                ))}
                <li className="flex flex-wrap justify-between gap-3">
                  <span>
                    Filed under {doc.society.name}, {monthLabel(doc.period)} by {doc.uploadedBy.name ?? doc.uploadedBy.email}
                  </span>
                  <span>{formatDateTime(doc.uploadedAt)}</span>
                </li>
              </ul>
            </Card>
          )}
          <Link href="/admin/documents/review" className="text-[13px]">
            ← Back to the list
          </Link>
        </div>
      </div>
    </>
  );
}

function Row({ label, onRecord, read, quote, differs }: { label: string; onRecord: string; read: string; quote?: string; differs?: boolean }) {
  return (
    <tr style={differs ? { background: "var(--warn-bg)" } : undefined}>
      <td className="align-top">
        <b>{label}</b>
        {read && (differs || onRecord !== "—") && (
          <div className="mt-1">
            <StatusChip tone={differs ? (label === "Society" ? "bad" : "warn") : "ok"}>{differs ? "Different" : "Same"}</StatusChip>
          </div>
        )}
      </td>
      <td className="align-top">{onRecord}</td>
      <td className="align-top">
        {read ? <b>{read}</b> : <span className="text-[var(--text-subtle)]">Not found</span>}
        {quote && <div className="text-[12.5px] text-[var(--text-subtle)]">“{quote}”</div>}
      </td>
    </tr>
  );
}
