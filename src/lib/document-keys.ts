// S3 key convention, decided 2026-08-05 and carried forward unchanged from
// archive/src/lib/document-keys.ts — see PROJECT_CONTEXT.md:
// Documents/{Society}/{YYYY-MM}/{DocTypeFolder}/{Society}_{DocTypeLabel}_{dateLabel}[_{identifier}].{ext}
//
// The archived list defined 8 types; only the ones MS-05 actually uploads
// are carried over, same "grow it with the milestone that needs it" rule the
// schema follows. The rest come back when their feature does.
export type DocType =
  | "kycGstCertificate"
  | "kycElectricityBill"
  | "agreement"
  // MS-06 — daily installation batch evidence (FEAT-034-AC-3) and the
  // society's dispute evidence (FEAT-035).
  | "installationBatch"
  | "batchDispute"
  // Historical/external documents accepted through the Documents tab
  // (2026-08-26). The 2026-08-05 convention already named these; they come
  // back now that something actually files them.
  | "preDemoReport"
  | "postDemoReport"
  | "savingsReport"
  | "gatePass"
  | "inspectionReport"
  // The monthly inspection's own evidence photo (2026-09-12) — the signed,
  // stamped paper form, photographed once it's finalized.
  | "inspectionEvidence"
  // A second, real bill for the same society-month that is not the
  // recurring energy-savings share (2026-09-24) — devices, installation, a
  // one-off charge. Filed by `fileNonServiceInvoice`, never by the Documents
  // tab directly.
  | "nonServiceInvoice"
  // An invoice filed as a document instead of becoming a month of record
  // (2026-09-25) — e.g. a society with no contract or circuit on record, whose
  // bills are kept and shown but have nothing to derive a savings month from.
  | "invoiceCopy"
  // Photos taken on the site survey (2026-09-29): the entrance, an area, a
  // circuit's panel, a pump-room unit, a logbook page.
  | "surveyPhoto"
  // A task's required proof of completion (2026-10-05) — a gate pass, a
  // photo, any document the assignee uploads before marking it done.
  | "taskProof"
  | "customerVisit";

const DOC_TYPE_FOLDER: Record<DocType, string> = {
  kycGstCertificate: "KYC",
  kycElectricityBill: "KYC",
  agreement: "Agreements",
  installationBatch: "Installation",
  batchDispute: "Installation",
  preDemoReport: "Reports",
  postDemoReport: "Reports",
  savingsReport: "Reports",
  gatePass: "GatePasses",
  inspectionReport: "Reports",
  inspectionEvidence: "Inspections",
  nonServiceInvoice: "Invoices",
  invoiceCopy: "Invoices",
  surveyPhoto: "Surveys",
  taskProof: "TaskProof",
  customerVisit: "Visits",
};

const DOC_TYPE_LABEL: Record<DocType, string> = {
  kycGstCertificate: "GSTCertificate",
  kycElectricityBill: "ElectricityBill",
  agreement: "Agreement",
  installationBatch: "BatchPhoto",
  batchDispute: "DisputeEvidence",
  preDemoReport: "PreDemoReport",
  postDemoReport: "PostDemoReport",
  savingsReport: "SavingsReport",
  gatePass: "GatePass",
  inspectionReport: "InspectionReport",
  inspectionEvidence: "SignedChecklist",
  nonServiceInvoice: "OtherInvoice",
  invoiceCopy: "Invoice",
  surveyPhoto: "SurveyPhoto",
  taskProof: "TaskProof",
  customerVisit: "VisitPhoto",
};

export function slugifySociety(name: string): string {
  return name.trim().replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/**
 * A society's name as one hyphenated word per part, each part starting with a
 * capital: "Gaur Saundaryam" → "Gaur-Saundaryam", "ATS Greens Paradiso" →
 * "ATS-Greens-Paradiso" (the rest of each word kept as written, so an
 * acronym stays an acronym). The agreement file convention (2026-12-04, the
 * user's rule).
 */
export function titleHyphen(name: string): string {
  return name
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("-");
}

/**
 * Every agreement file is named the same way (2026-12-04, the user's rule):
 * "<Society-In-Title-Case>-Agreement-<signing date YYYY-MM-DD>.pdf", hyphens
 * throughout. A second file for the same society and date takes "-v2" so it
 * never overwrites the first; the first takes no suffix.
 */
export function agreementFileName(society: string, date: string, version = 1, extension = "pdf"): string {
  return `${titleHyphen(society)}-Agreement-${date}${version > 1 ? `-v${version}` : ""}.${extension}`;
}

/** The type words of the naming rule; document-naming.ts re-exports the rule. */
export const CONVENTIONAL_LABEL: Partial<Record<DocType, string>> = {
  agreement: "Agreement",
  savingsReport: "Savings-Report",
  preDemoReport: "Pre-Installation-Report",
  postDemoReport: "Post-Installation-Report",
  inspectionReport: "Inspection-Report",
  gatePass: "Gate-Pass",
  invoiceCopy: "Invoice",
  nonServiceInvoice: "Other-Invoice",
  kycGstCertificate: "GST-Certificate",
  kycElectricityBill: "Electricity-Bill",
};

/** <Society-Name>-<Type>-<Date>[-<Reference>][-vN].<ext> */
export function conventionalName(input: {
  docType: string;
  society: string;
  dateLabel: string;
  reference?: string | null;
  version?: number;
  extension: string;
}): string {
  const label = (CONVENTIONAL_LABEL as Record<string, string>)[input.docType] ?? input.docType;
  const ref = input.reference ? `-${input.reference.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}` : "";
  const v = input.version && input.version > 1 ? `-v${input.version}` : "";
  const ext = (input.extension || "bin").replace(/^\./, "").toLowerCase();
  return `${titleHyphen(input.society)}-${label}-${input.dateLabel}${ref}${v}.${ext}`;
}

export function buildDocumentKey(params: {
  society: string;
  // INV-04: always an explicit user selection, never inferred from the file,
  // its contents, or the upload timestamp. The upload forms make this a
  // required <input type="month">, which is the whole point of the invariant.
  month: string; // YYYY-MM
  docType: DocType;
  dateLabel: string; // YYYY-MM-DD or YYYY-MM, used in the filename itself
  identifier?: string;
  extension: string; // no leading dot
}): string {
  const society = slugifySociety(params.society);
  // Filed documents follow one naming rule (2026-12-09, the user's): the
  // society, the type and the date, readable from the name alone. "vN" as
  // the identifier is a version; anything else is a reference (an invoice
  // number, a gate pass number) written after the date.
  if (params.docType in CONVENTIONAL_LABEL) {
    const v = /^v(\d+)$/.exec(params.identifier ?? "");
    const fileName = conventionalName({
      docType: params.docType,
      society: params.society,
      dateLabel: params.dateLabel.replace(/_/g, "-"),
      reference: v ? null : params.identifier ?? null,
      version: v ? Number(v[1]) : 1,
      extension: params.extension,
    });
    return `Documents/${society}/${params.month}/${DOC_TYPE_FOLDER[params.docType]}/${fileName}`;
  }
  const identifier = params.identifier ? `_${params.identifier.replace(/[^a-zA-Z0-9-]+/g, "-")}` : "";
  const fileName = `${society}_${DOC_TYPE_LABEL[params.docType]}_${params.dateLabel}${identifier}.${params.extension}`;
  return `Documents/${society}/${params.month}/${DOC_TYPE_FOLDER[params.docType]}/${fileName}`;
}
