import { describe, expect, it } from "vitest";
import { conventionalFileName, namingDateLabel, reviewFlags, reviewState, needsReview } from "@/lib/document-naming";

const reading = (r: Partial<Parameters<typeof reviewFlags>[1] & object> = {}) => ({
  status: "ok",
  societyName: null,
  matchedSocietyId: null,
  reportPeriod: null,
  documentDate: null,
  preparedOn: null,
  signedOn: null,
  ...r,
});

describe("conventionalFileName", () => {
  it("names a savings report by society, type and month", () => {
    expect(conventionalFileName({ docType: "savingsReport", society: "The Hyde Park", dateLabel: "2026-06", extension: "PNG" })).toBe(
      "The-Hyde-Park-Savings-Report-2026-06.png",
    );
  });
  it("keeps acronyms and adds the version after the first", () => {
    expect(conventionalFileName({ docType: "agreement", society: "ATS Greens Paradiso", dateLabel: "2025-12-03", version: 2, extension: "pdf" })).toBe(
      "ATS-Greens-Paradiso-Agreement-2025-12-03-v2.pdf",
    );
  });
  it("puts an invoice number after the date", () => {
    expect(conventionalFileName({ docType: "invoiceCopy", society: "Aditya Mega City", dateLabel: "2026-07", reference: "FT/2026-27/055", extension: "pdf" })).toBe(
      "Aditya-Mega-City-Invoice-2026-07-FT-2026-27-055.pdf",
    );
  });
});

describe("namingDateLabel", () => {
  it("an agreement is named by the day it was signed, else prepared", () => {
    expect(namingDateLabel({ docType: "agreement", period: "2025-11", signedOn: new Date("2025-12-03T00:00:00Z") })).toBe("2025-12-03");
    expect(namingDateLabel({ docType: "agreement", period: "2025-11", preparedOn: new Date("2025-11-27T00:00:00Z") })).toBe("2025-11-27");
    expect(namingDateLabel({ docType: "agreement", period: "2025-11" })).toBe("2025-11");
  });
  it("a gate pass by its date and time", () => {
    expect(namingDateLabel({ docType: "gatePass", period: "2026-11", issuedAt: new Date("2026-11-20T10:15:00Z") })).toBe("2026-11-20-1015");
  });
});

describe("review", () => {
  it("invoices are not reviewed here", () => {
    expect(needsReview("savingsReport")).toBe(true);
    expect(needsReview("invoiceCopy")).toBe(false);
  });
  it("state follows the reading and the review", () => {
    expect(reviewState({ reviewedAt: null }, null)).toBe("not_read");
    expect(reviewState({ reviewedAt: null }, reading())).toBe("ready");
    expect(reviewState({ reviewedAt: new Date() }, reading())).toBe("reviewed");
  });
  it("flags a report filed under another society and month (the Hyde Park case)", () => {
    const flags = reviewFlags(
      { docType: "savingsReport", societyId: "arden", period: "2026-09" },
      reading({ societyName: "The Hyde Park", matchedSocietyId: "hyde", reportPeriod: "2026-06" }),
    );
    expect(flags.map((f) => f.kind)).toEqual(["society", "date"]);
  });
  it("nothing read is never a mismatch", () => {
    expect(reviewFlags({ docType: "savingsReport", societyId: "a", period: "2026-09" }, reading())).toEqual([]);
  });
  it("an agreement's signed date is compared with the record", () => {
    const flags = reviewFlags(
      { docType: "agreement", societyId: "a", period: "2025-11" },
      reading({ matchedSocietyId: "a", signedOn: new Date("2025-12-03T00:00:00Z") }),
      new Date("2025-11-27T00:00:00Z"),
    );
    expect(flags).toEqual([{ kind: "date", text: "Signed date differs" }]);
  });
  it("a failed read asks for a look by eye", () => {
    expect(reviewFlags({ docType: "gatePass", societyId: "a", period: "2026-11" }, reading({ status: "failed" }))[0].kind).toBe("unread");
  });
});

import { docTypeFromKind } from "@/lib/document-naming";

describe("document type read by AI (2026-12-10)", () => {
  it("maps the reader's words to a filed type", () => {
    expect(docTypeFromKind("savings report")).toBe("savingsReport");
    expect(docTypeFromKind("gate pass")).toBe("gatePass");
    expect(docTypeFromKind("Post-installation report")).toBe("postDemoReport");
    expect(docTypeFromKind("pre-installation report")).toBe("preDemoReport");
    expect(docTypeFromKind("invoice")).toBeNull();
    expect(docTypeFromKind("")).toBeNull();
  });
  it("flags a savings report filed as a gate pass", () => {
    const reading = { status: "ok", documentKind: "savings report", societyName: null, matchedSocietyId: null, reportPeriod: null, documentDate: null, preparedOn: null, signedOn: null };
    const flags = reviewFlags({ docType: "gatePass", societyId: "s", period: "2026-11" }, reading);
    expect(flags.map((f) => f.kind)).toContain("type");
    expect(reviewFlags({ docType: "savingsReport", societyId: "s", period: "2026-11" }, reading).map((f) => f.kind)).not.toContain("type");
  });
});
