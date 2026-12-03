import { describe, expect, it } from "vitest";
import { agreementFileName, buildDocumentKey, titleHyphen } from "@/lib/document-keys";

describe("agreement file names", () => {
  it("writes the society in Title Case with hyphens, keeping acronyms", () => {
    expect(titleHyphen("Gaur Saundaryam")).toBe("Gaur-Saundaryam");
    expect(titleHyphen("ATS Greens Paradiso")).toBe("ATS-Greens-Paradiso");
    expect(titleHyphen("Galaxy North Avenue-II")).toBe("Galaxy-North-Avenue-II");
    expect(titleHyphen("gc 11th avenue")).toBe("Gc-11th-Avenue");
    expect(titleHyphen("Gateway Towers  Apartment  Owners  Society")).toBe("Gateway-Towers-Apartment-Owners-Society");
  });
  it("names the file by the signing date, hyphens throughout", () => {
    expect(agreementFileName("Gaur Saundaryam", "2026-02-21")).toBe("Gaur-Saundaryam-Agreement-2026-02-21.pdf");
    expect(agreementFileName("The Hyde Park", "2025-06-07", 2)).toBe("The-Hyde-Park-Agreement-2025-06-07-v2.pdf");
  });
  it("builds the agreement key with the convention, the first version unsuffixed", () => {
    expect(buildDocumentKey({ society: "Gaur Saundaryam", month: "2026-02", docType: "agreement", dateLabel: "2026-02-21", identifier: "v1", extension: "pdf" })).toBe(
      "Documents/Gaur_Saundaryam/2026-02/Agreements/Gaur-Saundaryam-Agreement-2026-02-21.pdf",
    );
  });
});
