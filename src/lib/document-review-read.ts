/**
 * AI reads a filed document for review (2026-12-09, user-asked): the society
 * printed on it and the dates it states — a report's month, a gate pass's or
 * inspection's date, an agreement's prepared-on (page 1) and signed-on (by the
 * signatures). The reading is stored beside the document and never applied:
 * a person confirms or corrects it in review. One document every 30 minutes
 * (the `document_review_read` job), or on request from the review page.
 */
import { GoogleGenAI } from "@google/genai";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { db } from "@/lib/db";
import { settleAgreementDates } from "@/lib/document-dates";
import { s3, S3_BUCKET } from "@/lib/s3";
import { logger } from "@/lib/logger";
import { proposeSociety } from "@/lib/invoice-intake";
import { REVIEWED_DOC_TYPES, docTypeFromKind } from "@/lib/document-naming";
import { readWithOneRetry, withModelFallback } from "@/lib/gemini-models";

let client: GoogleGenAI | null = null;
function gemini(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set.");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const TEXT = { type: "object", properties: { value: { type: "string" }, sourceText: { type: "string" } }, required: ["value", "sourceText"] };
const SCHEMA = {
  type: "object",
  properties: {
    societyName: TEXT,
    documentKind: { type: "string" },
    documentDate: TEXT,
    reportMonth: TEXT,
    preparedOn: TEXT,
    signedOn: TEXT,
    otherDates: {
      type: "array",
      items: { type: "object", properties: { label: { type: "string" }, sourceText: { type: "string" } }, required: ["label", "sourceText"] },
    },
    notes: { type: "string" },
  },
  required: ["societyName", "documentKind", "documentDate", "reportMonth", "preparedOn", "signedOn", "otherDates", "notes"],
};

type Field = { value: string; sourceText: string };
type Read = {
  societyName: Field;
  documentKind: string;
  documentDate: Field;
  reportMonth: Field;
  preparedOn: Field;
  signedOn: Field;
  otherDates?: { label: string; sourceText: string }[];
  notes: string;
};

const KIND_HINT: Record<string, string> = {
  agreement: "an AGREEMENT between FirsThing (BlueStonez Trailblazzer Pvt. Ltd.) and a residential society",
  savingsReport: "a monthly SAVINGS REPORT for a residential society",
  preDemoReport: "a PRE-INSTALLATION (demo) report for a residential society",
  postDemoReport: "a POST-INSTALLATION (demo) report for a residential society",
  inspectionReport: "an INSPECTION REPORT of a residential society's lights",
  gatePass: "a GATE PASS letting a crew onto a residential society's premises",
};

function prompt(docType: string): string {
  return `It was filed as ${KIND_HINT[docType] ?? "a document about a residential society"} in India — but files are
sometimes filed under the wrong type, so judge what it ACTUALLY is from the page itself.
Read only these things, each with "sourceText": the words on the page it was read from, verbatim
(with the page, e.g. "Date: 03/12/2025 (page 14)"). If you cannot point to text, the value is "".

1. societyName — the residential society / apartment complex the document is ABOUT, as written.
   Never FirsThing, BlueStonez or EnergiTrack; never a facility-management company.
2. documentKind — what the page actually is, one of: agreement, savings report, pre-installation report,
   post-installation report, inspection report, gate pass, invoice, other.
   A savings report shows energy / kWh consumption and a savings percentage for a month or period;
   a gate pass is a short permit or challan listing items or people going in or out of the premises, with signatures;
   a pre-/post-installation report shows daily readings before / after the lights were replaced.
3. documentDate — the date the document itself carries (a report's date, a pass's date, a visit's date), YYYY-MM-DD.
4. reportMonth — the month a report is FOR (e.g. "Savings for June 2026" → 2026-06), YYYY-MM; "" when not a monthly report.
5. preparedOn — agreements only: the date the agreement is made / prepared, usually on the FIRST page ("made on 27th November 2025"), YYYY-MM-DD.
6. signedOn — agreements only: the date written at the END beside the signatures, YYYY-MM-DD.

7. otherDates — agreements only: EVERY other date printed anywhere on the document, each with a label saying what it
   is ("stamp paper", "notary", "attested", "effective date", "witness") and its sourceText verbatim. "" none → [].

Dates: a date written with the month as a WORD ("10 NOV 2025") is certain. A date written only in numbers
(10/11/2025, 11/10/25) can be day-first or month-first — copy its sourceText exactly as written; never re-order it.
An agreement can never be signed before it was prepared, nor before the stamp paper it is printed on was bought.
If a date's year is missing, leave it "".
notes: one short sentence on anything uncertain (two different society names, a blurred date), else "".`;
}

const isoDay = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? new Date(`${v}T00:00:00Z`) : null);

/** Read one document now and store the reading (replacing any earlier one). */
export async function readDocumentForReview(documentId: string): Promise<{ ok: boolean; error?: string }> {
  const doc = await db.storedDocument.findUnique({
    where: { id: documentId },
    select: { id: true, docType: true, s3Key: true, fileName: true, aiReading: { select: { attempts: true } } },
  });
  if (!doc) return { ok: false, error: "That document is not on record." };
  const attempts = (doc.aiReading?.attempts ?? 0) + 1;
  const ext = (doc.s3Key.split(".").pop() ?? "").toLowerCase();
  const mime = MIME[ext];

  const fail = async (error: string) => {
    await db.documentAiReading.upsert({
      where: { storedDocumentId: doc.id },
      create: { storedDocumentId: doc.id, status: "failed", attempts, error },
      update: { status: "failed", attempts, error, readAt: new Date(), societyName: null, matchedSocietyId: null, documentKind: null, documentDate: null, reportPeriod: null, preparedOn: null, signedOn: null, evidence: undefined },
    });
    logger.warn("document_review.read_failed", { documentId: doc.id, error: error.slice(0, 200) });
    return { ok: false, error };
  };

  if (!mime) return fail(`A .${ext || "?"} file can't be read automatically — check it by eye.`);

  let bytes: Uint8Array;
  try {
    const obj = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: doc.s3Key }));
    bytes = await obj.Body!.transformToByteArray();
  } catch {
    return fail("The file could not be read back from storage.");
  }

  let used = "";
  let read: Read;
  try {
    const base64 = Buffer.from(bytes).toString("base64");
    read = await readWithOneRetry(() =>
      withModelFallback(async (model) => {
        used = model;
        const r = await gemini().interactions.create({
          model,
          input: [
            { type: "text", text: prompt(doc.docType) },
            { type: "document", data: base64, mime_type: mime },
          ],
          response_format: { type: "text", mime_type: "application/json", schema: SCHEMA },
        });
        if (!r.output_text) throw new Error("No answer from the reader.");
        return JSON.parse(r.output_text) as Read;
      }),
    );
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    // A busy or rate-limited reader is not a verdict on the document: leave
    // no reading, so the next pass tries it again.
    if (/429|quota|RESOURCE_EXHAUSTED|503|UNAVAILABLE|high demand/i.test(raw) && attempts < 4) {
      logger.warn("document_review.read_deferred", { documentId: doc.id, error: raw.slice(0, 200) });
      return { ok: false, error: "The document reader is busy — it will try again on the next pass." };
    }
    return fail("AI couldn’t read it — check it by eye.");
  }

  const societies = await db.society.findMany({ select: { id: true, name: true } });
  const matched = read.societyName.value ? proposeSociety(read.societyName.value, societies) : null;
  const month = /^\d{4}-\d{2}$/.test(read.reportMonth.value) ? read.reportMonth.value : null;
  // An agreement's numeric dates are settled by the document's own certain
  // dates and its order (prepared ≤ stamp paper ≤ signed) — document-dates.ts.
  const isAgreement = (docTypeFromKind(read.documentKind) ?? doc.docType) === "agreement";
  const settled =
    isAgreement
      ? settleAgreementDates({ preparedText: read.preparedOn.sourceText || read.preparedOn.value, signedText: read.signedOn.sourceText || read.signedOn.value, others: read.otherDates ?? [] })
      : null;
  const data = {
    status: "ok",
    attempts,
    readAt: new Date(),
    model: used,
    error: null,
    societyName: read.societyName.value || null,
    matchedSocietyId: matched?.id ?? null,
    documentKind: read.documentKind || null,
    documentDate: isoDay(read.documentDate.value),
    reportPeriod: month,
    preparedOn: settled ? (settled.preparedOn ?? isoDay(read.preparedOn.value)) : null,
    signedOn: settled ? (settled.signedOn ?? isoDay(read.signedOn.value)) : null,
    evidence: {
      society: read.societyName.sourceText,
      documentDate: read.documentDate.sourceText,
      reportPeriod: read.reportMonth.sourceText,
      preparedOn: read.preparedOn.sourceText,
      signedOn: read.signedOn.sourceText,
      otherDates: read.otherDates ?? [],
      notes: [read.notes, ...(settled?.reasons ?? [])].filter(Boolean).join(" "),
    },
  };
  await db.documentAiReading.upsert({ where: { storedDocumentId: doc.id }, create: { storedDocumentId: doc.id, ...data }, update: data });
  logger.info("document_review.read", { documentId: doc.id, model: used, matchedSocietyId: data.matchedSocietyId });
  return { ok: true };
}

/** The next document waiting for its first reading: oldest filed first. */
export async function nextDocumentToRead(): Promise<string | null> {
  const d = await db.storedDocument.findFirst({
    where: { voidedAt: null, reviewedAt: null, reuploadRequestedAt: null, aiReading: null, docType: { in: [...REVIEWED_DOC_TYPES] } },
    orderBy: { uploadedAt: "asc" },
    select: { id: true },
  });
  return d?.id ?? null;
}
