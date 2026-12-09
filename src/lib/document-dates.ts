// Settling an agreement's dates when they are written as numbers (2026-12-10,
// user-caught on Ace City: the signature line reads "11/10/25", the stamp paper
// "10/11/2025" and the notary stamp "10 NOV 2025"; the reader took 11/10/25 as
// 11 October, which put the signature before the agreement was even prepared).
//
// The user's rules:
//   1. A date written with the month as a word ("10 NOV 2025") is certain, and
//      it settles how the numeric dates on the same document are to be read.
//   2. A document can never be signed before it was prepared — nor before the
//      stamp paper it is printed on was bought.
// A numeric date whose two parts are both 12 or under can be read two ways; the
// reading these rules leave standing wins, and the reason is stated. Pure.

export type DatedText = { label: string; sourceText: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAY = 86_400_000;

const utc = (y: number, m: number, d: number): Date | null => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t : null;
};
const year = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

/** A date written with its month as a word — certain. */
export function wordDate(text: string): Date | null {
  const a = text.match(/(\d{1,2})(?:st|nd|rd|th)?[\s.,-]*(?:of\s+)?([A-Za-z]{3,9})[\s.,-]*(\d{4}|\d{2})\b/);
  if (a) {
    const m = MONTHS.indexOf(a[2].slice(0, 3).toLowerCase());
    if (m >= 0) return utc(year(a[3]), m + 1, Number(a[1]));
  }
  const b = text.match(/([A-Za-z]{3,9})[\s.,-]+(\d{1,2})(?:st|nd|rd|th)?[\s.,-]+(\d{4})\b/);
  if (b) {
    const m = MONTHS.indexOf(b[1].slice(0, 3).toLowerCase());
    if (m >= 0) return utc(Number(b[3]), m + 1, Number(b[2]));
  }
  return null;
}

/** Every way a numeric date in the text can be read: day-first first, then month-first when that is also a real date. */
export function numericReadings(text: string): Date[] {
  const n = text.match(/\b(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4}|\d{2})\b/);
  if (!n) return [];
  const [p, q, y] = [Number(n[1]), Number(n[2]), year(n[3])];
  const out: Date[] = [];
  const dayFirst = utc(y, q, p);
  if (dayFirst) out.push(dayFirst);
  const monthFirst = p !== q ? utc(y, p, q) : null;
  if (monthFirst) out.push(monthFirst);
  return out;
}

/** What a piece of text can mean as a date: certain when the month is a word. */
export function readingsOf(text: string): { dates: Date[]; certain: boolean } {
  const w = wordDate(text);
  if (w) return { dates: [w], certain: true };
  return { dates: numericReadings(text), certain: false };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Settle an agreement's prepared and signed dates from what was read.
 * `others` are every other date printed on the document (stamp paper, notary,
 * attestation), used as evidence. Returns the settled dates and why.
 */
export function settleAgreementDates(input: {
  preparedText: string;
  signedText: string;
  others: DatedText[];
}): { preparedOn: Date | null; signedOn: Date | null; reasons: string[] } {
  const reasons: string[] = [];
  const prep = readingsOf(input.preparedText);
  const sign = readingsOf(input.signedText);
  const certainOthers = input.others.map((o) => ({ ...o, d: wordDate(o.sourceText) })).filter((o) => o.d) as (DatedText & { d: Date })[];
  // Stamp paper: the agreement is printed on it, so it is bought on or before signing.
  const stamp = input.others.find((o) => /stamp/i.test(o.label));
  const stampReadings = stamp ? readingsOf(stamp.sourceText) : null;

  const nearestCertain = (cands: Date[]) =>
    certainOthers.length === 0
      ? null
      : cands
          .map((c) => ({ c, gap: Math.min(...certainOthers.map((o) => Math.abs(o.d.getTime() - c.getTime()))) }))
          .sort((a, b) => a.gap - b.gap)[0];

  // Prepared: certain when written with a word; otherwise the reading nearest a certain date.
  let preparedOn: Date | null = prep.dates[0] ?? null;
  if (!prep.certain && prep.dates.length === 2) {
    const n = nearestCertain(prep.dates);
    if (n) {
      preparedOn = n.c;
      reasons.push(`Prepared on: "${input.preparedText.trim()}" read as ${iso(n.c)}, the reading nearest the certain date on the document.`);
    }
  }

  let signedOn: Date | null = sign.dates[0] ?? null;
  if (!sign.certain && sign.dates.length === 2) {
    let cands = sign.dates;
    // The stamp paper's own date, settled the same way (nearest a certain date when ambiguous).
    const stampDate = !stampReadings || stampReadings.dates.length === 0
      ? null
      : stampReadings.certain || stampReadings.dates.length === 1
        ? stampReadings.dates[0]
        : (nearestCertain(stampReadings.dates)?.c ?? stampReadings.dates[0]);
    const floor = [preparedOn, stampDate].filter((d): d is Date => d !== null);
    const allowed = cands.filter((c) => floor.every((f) => c.getTime() >= f.getTime()));
    if (allowed.length === 1 && allowed[0] !== cands[0]) {
      reasons.push(`Signed on: "${input.signedText.trim()}" read as ${iso(allowed[0])} — read day-first (${iso(cands[0])}) it would be before the agreement was prepared${stamp ? " or its stamp paper was bought" : ""}, which cannot happen.`);
    }
    if (allowed.length >= 1) cands = allowed;
    if (cands.length === 2) {
      const n = nearestCertain(cands);
      if (n && n.c !== cands[0]) reasons.push(`Signed on: "${input.signedText.trim()}" read as ${iso(n.c)}, the reading nearest the certain date on the document.`);
      signedOn = n ? n.c : cands[0];
    } else {
      signedOn = cands[0];
    }
  }
  if (preparedOn && signedOn && signedOn.getTime() < preparedOn.getTime() - DAY / 2) {
    reasons.push(`Signed on ${iso(signedOn)} is before prepared on ${iso(preparedOn)} — check both by eye.`);
  }
  return { preparedOn, signedOn, reasons };
}
