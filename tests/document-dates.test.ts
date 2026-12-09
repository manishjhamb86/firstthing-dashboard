import { describe, expect, it } from "vitest";
import { numericReadings, settleAgreementDates, wordDate } from "@/lib/document-dates";

const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

describe("document dates", () => {
  it("reads a date with a word month as certain", () => {
    expect(iso(wordDate("ATTESTED 10 NOV 2025"))).toBe("2025-11-10");
    expect(iso(wordDate("made on 27th November 2025"))).toBe("2025-11-27");
    expect(iso(wordDate("Effective Date: 23 Oct 2025 (page 1)"))).toBe("2025-10-23");
  });
  it("reads an ambiguous numeric date both ways", () => {
    expect(numericReadings("Date - 11/10/25").map(iso)).toEqual(["2025-10-11", "2025-11-10"]);
    expect(numericReadings("25/10/2025").map(iso)).toEqual(["2025-10-25"]);
  });
  it("Ace City: 11/10/25 is 10 Nov — signed cannot be before prepared or the stamp paper", () => {
    const r = settleAgreementDates({
      preparedText: "Effective Date: 23 Oct 2025 (page 1)",
      signedText: "Date - 11/10/25 (page 5)",
      others: [
        { label: "stamp paper", sourceText: "Date : 10/11/2025 (page 1)" },
        { label: "notary", sourceText: "10 NOV 2025 (page 5)" },
      ],
    });
    expect(iso(r.preparedOn)).toBe("2025-10-23");
    expect(iso(r.signedOn)).toBe("2025-11-10");
    expect(r.reasons.join(" ")).toMatch(/before the agreement was prepared/);
  });
  it("uses the certain date on the document when the order alone does not decide", () => {
    const r = settleAgreementDates({
      preparedText: "",
      signedText: "Date: 04/05/2026",
      others: [{ label: "notary", sourceText: "5 APR 2026" }],
    });
    expect(iso(r.signedOn)).toBe("2026-04-05");
  });
  it("keeps day-first when nothing says otherwise", () => {
    const r = settleAgreementDates({ preparedText: "", signedText: "03/12/2025", others: [] });
    expect(iso(r.signedOn)).toBe("2025-12-03");
  });
});
