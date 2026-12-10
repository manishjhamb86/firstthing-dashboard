/**
 * How filed documents are named, and what review has left to check
 * (2026-12-09, user-asked: "by name only it's clear which society it belongs
 * to, what this document is and which date it belongs to").
 *
 *   <Society-Name>-<Document-Type>-<Date>[-<Reference>][-vN].<ext>
 *
 * The society as on record (titleHyphen: words joined by hyphens, acronyms
 * kept); the date as YYYY-MM-DD, or YYYY-MM for a document about a month, so
 * names sort by date; a second file in the same slot takes -v2. It extends
 * the agreement rule of 2026-12-04. Pure, so it is tested once.
 */
import { CONVENTIONAL_LABEL, conventionalName } from "@/lib/document-keys";

/** The filed types a society sees, and so the ones a person reviews before
 *  they do. Invoices are not here: they reach the society only once
 *  released, after intake has already confirmed their society and month. */
export const REVIEWED_DOC_TYPES = [
  "agreement",
  "savingsReport",
  "preDemoReport",
  "postDemoReport",
  "inspectionReport",
  "gatePass",
] as const;

export function needsReview(docType: string): boolean {
  return (REVIEWED_DOC_TYPES as readonly string[]).includes(docType);
}

export function isConventionallyNamed(docType: string): boolean {
  return docType in CONVENTIONAL_LABEL;
}

/** <Society-Name>-<Document-Type>-<Date>[-<Reference>][-vN].<ext> */
export const conventionalFileName = conventionalName;

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The date a filed document is named by. An agreement: the day it was signed
 * (else prepared, else its month). A gate pass: the date and time printed on
 * it. An inspection report: the day of the visit when known. Everything else
 * is about a month and is named by it.
 */
export function namingDateLabel(doc: {
  docType: string;
  period: string;
  issuedAt?: Date | null;
  documentDate?: Date | null;
  preparedOn?: Date | null;
  signedOn?: Date | null;
}): string {
  if (doc.docType === "agreement") {
    const d = doc.signedOn ?? doc.preparedOn;
    return d ? day(d) : doc.period;
  }
  if (doc.docType === "gatePass" && doc.issuedAt) {
    const iso = doc.issuedAt.toISOString();
    return `${iso.slice(0, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}`;
  }
  if (doc.docType === "inspectionReport" && doc.documentDate) return day(doc.documentDate);
  return doc.period;
}

export type ReviewState = "not_read" | "ready" | "reviewed";

export type ReviewFlag = { kind: "society" | "date" | "unread" | "unknown_society" | "type"; text: string };

/** The filed type a reading's "documentKind" names, or null when it names
 *  none of the reviewed types (an invoice, "other", nothing). */
export function docTypeFromKind(kind: string | null | undefined): (typeof REVIEWED_DOC_TYPES)[number] | null {
  const k = (kind ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (!k) return null;
  if (k.startsWith("agreement")) return "agreement";
  if (k.startsWith("savingsreport") || k === "savings") return "savingsReport";
  if (k.startsWith("preinstallation") || k.startsWith("predemo")) return "preDemoReport";
  if (k.startsWith("postinstallation") || k.startsWith("postdemo")) return "postDemoReport";
  if (k.startsWith("inspection")) return "inspectionReport";
  if (k.startsWith("gatepass")) return "gatePass";
  return null;
}

type ReadingLike = {
  status: string;
  documentKind?: string | null;
  societyName: string | null;
  matchedSocietyId: string | null;
  reportPeriod: string | null;
  documentDate: Date | null;
  preparedOn: Date | null;
  signedOn: Date | null;
} | null;

export function reviewState(doc: { reviewedAt: Date | null }, reading: ReadingLike): ReviewState {
  if (doc.reviewedAt) return "reviewed";
  return reading ? "ready" : "not_read";
}

/** The month a reading places the document in, if it says. */
export function readingPeriod(docType: string, r: NonNullable<ReadingLike>): string | null {
  if (docType === "agreement") {
    const d = r.signedOn ?? r.preparedOn;
    return d ? d.toISOString().slice(0, 7) : null;
  }
  if (r.reportPeriod && /^\d{4}-\d{2}$/.test(r.reportPeriod)) return r.reportPeriod;
  return r.documentDate ? r.documentDate.toISOString().slice(0, 7) : null;
}

/**
 * What a reading says that disagrees with how the document is filed. A value
 * the reading could not find is never itself a mismatch — "the document did
 * not say" is not evidence the filing is wrong.
 */
export function reviewFlags(
  doc: { docType: string; societyId: string; period: string; issuedAt?: Date | null; signedOn?: Date | null },
  reading: ReadingLike,
  recordSignedOn?: Date | null,
): ReviewFlag[] {
  if (!reading) return [];
  if (reading.status !== "ok") return [{ kind: "unread", text: "AI couldn’t read it — check it by eye" }];
  const flags: ReviewFlag[] = [];
  const readType = docTypeFromKind(reading.documentKind);
  if (readType && readType !== doc.docType) flags.push({ kind: "type", text: "Different kind of document" });
  if (reading.matchedSocietyId && reading.matchedSocietyId !== doc.societyId) {
    flags.push({ kind: "society", text: "Different society" });
  } else if (!reading.matchedSocietyId && reading.societyName) {
    flags.push({ kind: "unknown_society", text: "Names a society not on record" });
  }
  if (doc.docType === "gatePass" && doc.issuedAt && reading.documentDate) {
    if (day(reading.documentDate) !== day(doc.issuedAt)) flags.push({ kind: "date", text: "Date differs" });
  } else if (doc.docType === "agreement") {
    const onRecord = doc.signedOn ?? recordSignedOn ?? null;
    if (reading.signedOn && onRecord && day(reading.signedOn) !== day(onRecord)) flags.push({ kind: "date", text: "Signed date differs" });
    else if (!onRecord) {
      const p = readingPeriod(doc.docType, reading);
      if (p && p !== doc.period) flags.push({ kind: "date", text: "Month differs" });
    }
  } else {
    const p = readingPeriod(doc.docType, reading);
    if (p && p !== doc.period) flags.push({ kind: "date", text: "Month differs" });
  }
  return flags;
}
