import { PDFDocument, StandardFonts } from "pdf-lib";
import { COMPANY } from "./company";
import { formatDate } from "./format-date";
import { CONTENT_W, INK, LINE, M, MUTED, PAGE_H, PAGE_W, SOFT, footers, header, text, wrap, type Ctx } from "./pdf-kit";

/**
 * The spare-light exchange's delivery challan cum gate pass (2026-12-08). One
 * A4 page, generated on demand from the exchange so it always says what the
 * record says. The lights stay FirsThing's property, so the movement is not a
 * supply: the document is a delivery challan under CGST Rule 55(1)(c) with no
 * tax lines, and doubles as the society's gate pass. Table A is the working
 * lights given, table B the faulty lights received back; the "actual"
 * columns are left blank to be written at the visit, then the society signs
 * and stamps. Research: docs/research/reports/Spare light stock at societies.md.
 */

export type GatePassData = {
  number: string;
  societyName: string;
  societyLocation: string | null;
  carrierName: string | null;
  visitOn: Date | null;
  plannedGive: number;
  plannedCollect: number;
  workingBefore: number;
  faultyBefore: number;
  generatedAt: Date;
};

type Col = { label: string; w: number };

function table(ctx: Ctx, cols: Col[], rows: string[][], rowH = 22) {
  const headH = 18;
  ctx.page.drawRectangle({ x: M, y: ctx.y - headH, width: CONTENT_W, height: headH, color: SOFT, borderColor: INK, borderWidth: 0.6 });
  let x = M;
  for (const c of cols) {
    text(ctx, c.label.toUpperCase(), x + 5, ctx.y - 12, { size: 7, font: ctx.bold, color: MUTED });
    x += c.w;
  }
  ctx.y -= headH;
  for (const r of rows) {
    ctx.page.drawRectangle({ x: M, y: ctx.y - rowH, width: CONTENT_W, height: rowH, borderColor: INK, borderWidth: 0.6 });
    x = M;
    r.forEach((cell, i) => {
      if (i > 0) ctx.page.drawLine({ start: { x, y: ctx.y }, end: { x, y: ctx.y - rowH }, thickness: 0.6, color: INK });
      const line = wrap(cell, ctx.regular, 9, cols[i].w - 10)[0] ?? "";
      text(ctx, line, x + 5, ctx.y - rowH / 2 - 3, { size: 9 });
      x += cols[i].w;
    });
    ctx.y -= rowH;
  }
}

export async function buildGatePassPdf(d: GatePassData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Gate pass ${d.number} — ${d.societyName}`);
  doc.setAuthor(COMPANY.brand);
  doc.setCreator(COMPANY.brand);
  doc.setCreationDate(d.generatedAt);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ctx: Ctx = { doc, page: doc.addPage([PAGE_W, PAGE_H]), y: 0, regular, bold };
  header(ctx);

  text(ctx, "DELIVERY CHALLAN CUM GATE PASS", M, ctx.y - 6, { size: 15, font: bold });
  const copy = "ORIGINAL - for society";
  ctx.page.drawRectangle({ x: PAGE_W - M - 118, y: ctx.y - 12, width: 118, height: 18, borderColor: INK, borderWidth: 0.6 });
  text(ctx, copy, PAGE_W - M - 112, ctx.y - 6, { size: 8, font: bold });
  ctx.y -= 18;
  text(ctx, "Returnable goods - FirsThing's own spare lights - not a supply, no tax payable (CGST Rule 55(1)(c)).", M, ctx.y - 4, { size: 8.5, color: MUTED });
  ctx.y -= 18;

  // Particulars, two label/value columns per row.
  const half = CONTENT_W / 2;
  const pairs: [string, string, string, string][] = [
    ["Gate pass no.", d.number, "Date and time", `${d.visitOn ? formatDate(d.visitOn) : "____________"}, ________`],
    ["From (consignor)", `${COMPANY.legalName}${COMPANY.address ? `, ${COMPANY.address}` : ""}`, "To (consignee)", `${d.societyName}${d.societyLocation ? `, ${d.societyLocation}` : ""}`],
    ["Consignor GSTIN", COMPANY.gstin || "________________", "Vehicle no.", "________________"],
    ["Carried by", d.carrierName ?? "________________", "Signature", ""],
  ];
  for (const [l1, v1, l2, v2] of pairs) {
    const lines1 = wrap(v1, regular, 9, half - 92);
    const lines2 = wrap(v2, regular, 9, half - 92);
    const h = Math.max(lines1.length, lines2.length) * 11 + 10;
    ctx.page.drawRectangle({ x: M, y: ctx.y - h, width: CONTENT_W, height: h, borderColor: INK, borderWidth: 0.6 });
    ctx.page.drawLine({ start: { x: M + half, y: ctx.y }, end: { x: M + half, y: ctx.y - h }, thickness: 0.6, color: INK });
    for (const [x, label, lines] of [[M, l1, lines1], [M + half, l2, lines2]] as const) {
      ctx.page.drawRectangle({ x, y: ctx.y - h, width: 84, height: h, color: SOFT, borderColor: INK, borderWidth: 0.6 });
      text(ctx, label.toUpperCase(), x + 5, ctx.y - 13, { size: 6.5, font: bold, color: MUTED });
      lines.forEach((ln, i) => text(ctx, ln, x + 90, ctx.y - 13 - i * 11, { size: 9, font: label === "Gate pass no." ? bold : regular }));
    }
    ctx.y -= h;
  }
  const purpose = `Replace the society's spare lights used for faulty fittings, and collect the faulty lights. The working lights stay FirsThing's property while held as spares at the society.`;
  const pl = wrap(purpose, regular, 9, CONTENT_W - 96);
  const ph = pl.length * 11 + 10;
  ctx.page.drawRectangle({ x: M, y: ctx.y - ph, width: CONTENT_W, height: ph, borderColor: INK, borderWidth: 0.6 });
  ctx.page.drawRectangle({ x: M, y: ctx.y - ph, width: 84, height: ph, color: SOFT, borderColor: INK, borderWidth: 0.6 });
  text(ctx, "PURPOSE", M + 5, ctx.y - 13, { size: 6.5, font: bold, color: MUTED });
  pl.forEach((ln, i) => text(ctx, ln, M + 90, ctx.y - 13 - i * 11, { size: 9 }));
  ctx.y -= ph + 18;

  const cols: Col[] = [
    { label: "#", w: 24 },
    { label: "Item", w: 191 },
    { label: "HSN", w: 60 },
    { label: "Qty planned", w: 70 },
    { label: "Qty actual", w: 70 },
    { label: "Value (Rs.)", w: CONTENT_W - 24 - 191 - 60 - 70 - 70 },
  ];
  text(ctx, "A - Working lights given to the society", M, ctx.y, { size: 10.5, font: bold });
  ctx.y -= 8;
  table(ctx, cols, [["1", "LED light (spare)", "", String(d.plannedGive), "", ""]], 26);
  ctx.y -= 18;
  text(ctx, "B - Faulty lights received back from the society", M, ctx.y, { size: 10.5, font: bold });
  ctx.y -= 8;
  table(ctx, cols, [["1", "LED light, faulty (replaced by the society)", "", String(d.plannedCollect), "", ""]], 26);
  ctx.y -= 16;
  text(ctx, "If the counts differ, write the reason: ________________________________________________________________", M, ctx.y, { size: 8.5 });
  ctx.y -= 22;

  text(ctx, "Spares with the society", M, ctx.y, { size: 10.5, font: bold });
  ctx.y -= 8;
  const after = { working: d.workingBefore + d.plannedGive, faulty: Math.max(0, d.faultyBefore - d.plannedCollect) };
  table(
    ctx,
    [
      { label: "", w: 175 },
      { label: "Before visit", w: 110 },
      { label: "After visit (planned)", w: 120 },
      { label: "After visit (actual)", w: CONTENT_W - 175 - 110 - 120 },
    ],
    [
      ["Working spares", String(d.workingBefore), String(after.working), ""],
      ["Faulty, waiting to be collected", String(d.faultyBefore), String(after.faulty), ""],
    ],
  );
  ctx.y -= 22;

  // Signatures — three boxes.
  const boxW = (CONTENT_W - 16) / 3;
  const boxH = 104;
  const titles = ["Issued by - FirsThing", "Received and returned by - society", "Security / gate"];
  const hints = ["Name, signature", "Name, position, signature, stamp", "Name, signature, time in / out"];
  titles.forEach((t, i) => {
    const x = M + i * (boxW + 8);
    ctx.page.drawRectangle({ x, y: ctx.y - boxH, width: boxW, height: boxH, borderColor: INK, borderWidth: 0.6 });
    text(ctx, t.toUpperCase(), x + 6, ctx.y - 13, { size: 6.5, font: bold, color: MUTED });
    ctx.page.drawLine({ start: { x: x + 6, y: ctx.y - boxH + 18 }, end: { x: x + boxW - 6, y: ctx.y - boxH + 18 }, thickness: 0.6, color: LINE });
    text(ctx, hints[i], x + 6, ctx.y - boxH + 7, { size: 7, color: MUTED });
  });
  ctx.y -= boxH + 14;
  wrap(
    "Three copies: original for the society, duplicate for the person carrying the goods, triplicate for FirsThing. The signed copy is uploaded to the FirsThing app against this number and is available to the society under Documents.",
    regular,
    8,
    CONTENT_W,
  ).forEach((ln) => {
    text(ctx, ln, M, ctx.y, { size: 8, color: MUTED });
    ctx.y -= 10;
  });

  footers(ctx);
  return doc.save();
}

export function gatePassFileName(societyName: string, number: string): string {
  const slug = societyName.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  return `${slug}_GatePass_${number.replace(/[^a-zA-Z0-9]+/g, "-")}.pdf`;
}
