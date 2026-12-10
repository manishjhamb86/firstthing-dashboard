"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Card, CardTitle, Field } from "@/components/ui";
import { SearchSelect, type SearchSelectOption } from "@/components/search-select";
import { monthLabel } from "@/lib/format-date";
import { clearReupload, markForReupload, readDocumentNow, reviewDocument, unreviewDocument } from "../actions";

type Start = { societyId: string; period: string; issuedAt: string; documentDate: string; preparedOn: string; signedOn: string };

const monthName = (p: string) => (/^\d{4}-\d{2}$/.test(p) ? monthLabel(p) : p);

export function ReviewForm(props: {
  documentId: string;
  docType: string;
  startType: string;
  types: { id: string; label: string }[];
  reviewed: boolean;
  hasReading: boolean;
  nextId: string | null;
  reupload: { reason: string } | null;
  current: { societyId: string; period: string };
  start: Start;
  societies: SearchSelectOption[];
  agreementSignedAt: string | null;
  agreementHref: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [docType, setDocType] = useState(props.startType);
  const [societyId, setSocietyId] = useState<string | null>(props.start.societyId);
  const [period, setPeriod] = useState(props.start.period);
  const [issuedAt, setIssuedAt] = useState(props.start.issuedAt);
  const [documentDate, setDocumentDate] = useState(props.start.documentDate);
  const [preparedOn, setPreparedOn] = useState(props.start.preparedOn);
  const [signedOn, setSignedOn] = useState(props.start.signedOn);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [unreviewing, setUnreviewing] = useState(false);
  const [reason, setReason] = useState("");
  const [marking, setMarking] = useState(false);
  const [reuploadReason, setReuploadReason] = useState("");

  const societyName = props.societies.find((s) => s.id === societyId)?.label ?? "";
  const targetPeriod =
    docType === "gatePass" ? issuedAt.slice(0, 7) : docType === "agreement" ? (signedOn || preparedOn || period).slice(0, 7) : period;
  const moves = societyId !== props.current.societyId;
  const typeMoves = docType !== props.docType;
  const typeName = props.types.find((t) => t.id === docType)?.label ?? docType;
  const monthMoves = targetPeriod !== props.current.period;
  const agreementDiffers = docType === "agreement" && props.agreementSignedAt && signedOn && signedOn !== props.agreementSignedAt;

  function save() {
    setError(null);
    setMessage(null);
    if (!societyId) return setError("Choose the society this document belongs to.");
    start(async () => {
      try {
        const r = await reviewDocument({ documentId: props.documentId, societyId, docType, period, issuedAt, documentDate, preparedOn, signedOn, note });
        if (r.error) return setError(r.error);
        setMessage(r.message ?? "Reviewed.");
        if (r.href) router.push(r.href);
        else router.refresh();
      } catch {
        setError("Something went wrong saving the review — nothing may have been saved. Reload and try again.");
      }
    });
  }

  function readAgain() {
    setError(null);
    start(async () => {
      const r = await readDocumentNow(props.documentId);
      if (r.error) return setError(r.error);
      setMessage(r.message ?? null);
      setTimeout(() => router.refresh(), 45_000);
    });
  }

  function markReupload() {
    setError(null);
    start(async () => {
      const r = await markForReupload(props.documentId, reuploadReason);
      if (r.error) return setError(r.error);
      setMessage(r.message ?? null);
      if (r.href) router.push(r.href);
      else router.refresh();
    });
  }

  function clearMarker() {
    setError(null);
    start(async () => {
      const r = await clearReupload(props.documentId);
      if (r.error) return setError(r.error);
      setMessage(r.message ?? null);
      router.refresh();
    });
  }

  function takeOff() {
    setError(null);
    start(async () => {
      const r = await unreviewDocument(props.documentId, reason);
      if (r.error) return setError(r.error);
      setUnreviewing(false);
      setMessage(r.message ?? null);
      router.refresh();
    });
  }

  return (
    <Card className="flex flex-col gap-4 p-5">
      <CardTitle>{props.reviewed ? "Reviewed — correct it if needed" : "Confirm the society and dates"}</CardTitle>

      <Field label="Document type" htmlFor="rv-type">
        <select id="rv-type" className="field" value={docType} onChange={(e) => setDocType(e.target.value)}>
          {props.types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Society" htmlFor="rv-society">
        <SearchSelect id="rv-society" options={props.societies} value={societyId} onCommit={setSocietyId} placeholder="Type a society's name" />
      </Field>

      {docType === "gatePass" ? (
        <Field label="Date and time on the pass" htmlFor="rv-issued">
          <input id="rv-issued" type="datetime-local" className="field field-auto" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} />
        </Field>
      ) : docType === "agreement" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Prepared on (page 1)" htmlFor="rv-prepared">
            <input id="rv-prepared" type="date" className="field" value={preparedOn} onChange={(e) => setPreparedOn(e.target.value)} />
          </Field>
          <Field label="Signed on (by the signatures)" htmlFor="rv-signed">
            <input id="rv-signed" type="date" className="field" value={signedOn} onChange={(e) => setSignedOn(e.target.value)} />
          </Field>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={docType === "inspectionReport" ? "Month of the visit" : "Month it is for"} htmlFor="rv-period">
            <input id="rv-period" type="month" className="field" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </Field>
          <Field label="Date on the document (if any)" htmlFor="rv-date">
            <input id="rv-date" type="date" className="field" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} />
          </Field>
        </div>
      )}

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 py-3 text-[13.5px]">
        <b>When you mark it reviewed</b>
        <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">
          {typeMoves && <li>It is re-filed as a {typeName.toLowerCase()}.</li>}
          {moves && <li>It moves to {societyName}&apos;s documents{monthMoves ? `, under ${monthName(targetPeriod)}` : ""}.</li>}
          {!moves && monthMoves && <li>It moves to {monthName(targetPeriod)}.</li>}
          <li>It is renamed by the naming rule: society, type and date.</li>
          <li>{societyName || "The society"}&apos;s committee can see and download it on their portal.</li>
          {moves && <li>It is no longer listed under the society it was filed under. The change is kept in its history with your name.</li>}
        </ul>
      </div>

      {agreementDiffers && (
        <p className="rounded-xl border border-[var(--warn-line)] bg-[var(--warn-bg)] px-3 py-2 text-[12.5px] text-[var(--warn-fg)]">
          The agreement record says it was signed on {props.agreementSignedAt}. Saving here records the document&apos;s own dates; to change the agreement
          record itself, correct it on{" "}
          {props.agreementHref ? (
            <Link href={props.agreementHref} className="underline">
              the agreement page
            </Link>
          ) : (
            "the agreement page"
          )}
          .
        </p>
      )}

      <Field label="Note (optional)" htmlFor="rv-note">
        <textarea id="rv-note" rows={2} className="field" placeholder="e.g. Filed under the wrong society when uploading" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>

      {error && <p className="text-[13px] text-[var(--bad-fg)]">{error}</p>}
      {message && <p className="text-[13px] text-[var(--ok-fg)]">{message}</p>}

      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" className="btn-tone-ok" disabled={pending || !societyId} onClick={save}>
          {pending ? "Saving…" : typeMoves ? `Re-file as ${typeName.toLowerCase()}` : moves ? `Move and show to ${societyName}` : props.reviewed ? "Save the correction" : `Mark reviewed — show to ${societyName}`}
        </button>
        <button type="button" className="btn-neutral" disabled={pending} onClick={readAgain}>
          {props.hasReading ? "Read again with AI" : "Read it with AI now"}
        </button>
        {props.reupload ? (
          <button type="button" className="btn-ghost" disabled={pending} onClick={clearMarker}>
            This copy is fine — clear the marker
          </button>
        ) : (
          !marking && (
            <button type="button" className="btn-ghost" onClick={() => setMarking(true)}>
              Mark for re-upload
            </button>
          )
        )}
        {props.reviewed && !unreviewing && (
          <button type="button" className="btn-ghost" onClick={() => setUnreviewing(true)}>
            Take off the portal
          </button>
        )}
        <Link href={props.nextId ? `/admin/documents/review/${props.nextId}` : "/admin/documents/review"} className="ml-auto text-[13px] font-semibold">
          {props.nextId ? "Skip — next document" : "Skip for now"}
        </Link>
      </div>

      {marking && (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="What is wrong with this copy?" htmlFor="rv-reupload">
            <input
              id="rv-reupload"
              className="field"
              placeholder="e.g. Only page 1 scanned · unreadable · wrong file"
              value={reuploadReason}
              onChange={(e) => setReuploadReason(e.target.value)}
            />
          </Field>
          <button type="button" className="btn-tone-bad" disabled={pending || !reuploadReason.trim()} onClick={markReupload}>
            Mark for re-upload
          </button>
          <button type="button" className="btn-ghost" onClick={() => setMarking(false)}>
            Cancel
          </button>
        </div>
      )}

      {unreviewing && (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Why take it off the portal?" htmlFor="rv-reason">
            <input id="rv-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <button type="button" className="btn-tone-bad" disabled={pending || !reason.trim()} onClick={takeOff}>
            Take it off
          </button>
          <button type="button" className="btn-ghost" onClick={() => setUnreviewing(false)}>
            Cancel
          </button>
        </div>
      )}
    </Card>
  );
}
