import { existsSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright-core";
import { printToken } from "./print-token";

/**
 * The month's savings report as a PDF, for the monthly-close email
 * (2026-11-30, user's rule: "use the same function that generates the PDF
 * there, otherwise there will always be some difference"). The server's own
 * Chrome opens the published report's page — the one the society prints from
 * the portal — and prints it, exactly as "Print / save as PDF" does. One
 * page per published circuit report, joined into one file.
 */
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter((p): p is string => !!p);

export async function buildSavingsReportPdf(publishedReportIds: string[]): Promise<Uint8Array> {
  const executablePath = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!executablePath) throw new Error("No Chrome found to print the report (set CHROME_PATH).");
  const base = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
  const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const out = await PDFDocument.create();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    for (const id of publishedReportIds) {
      const res = await page.goto(`${base}/print/savings/${id}?t=${encodeURIComponent(printToken(id))}`, { waitUntil: "load", timeout: 45_000 });
      if (!res || !res.ok()) throw new Error(`The report page answered ${res?.status() ?? "nothing"}.`);
      await page.waitForSelector(".letterhead", { timeout: 15_000 });
      await page.evaluate(() => document.fonts.ready);
      // The letterhead's one-page fit runs when print media applies.
      await page.emulateMedia({ media: "print" });
      await page.waitForTimeout(400);
      const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
      const doc = await PDFDocument.load(pdf);
      for (const p of await out.copyPages(doc, doc.getPageIndices())) out.addPage(p);
    }
    return await out.save();
  } finally {
    await browser.close();
  }
}

export function savingsReportFileName(societyName: string, period: string): string {
  const slug = societyName.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  return `${slug}_Savings_Report_${period}.pdf`;
}
