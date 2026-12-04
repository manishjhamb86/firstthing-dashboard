import Link from "next/link";
import { formatDate } from "@/lib/format-date";
import { addDays } from "@/lib/dues";
import type { SocietyDues } from "@/lib/dues-loader";

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const DAY = 86_400_000;

/**
 * The society's dues, said plainly on every portal page (2026-12-04, the
 * user's rule): how late, how much is due, the late fee already applied and
 * billed next month, the one a missed date will bring, and — on hold — the
 * date services will be terminated. Nothing shows when nothing is owed soon.
 */
export function DuesBanner({ dues, now }: { dues: SocietyDues; now: Date }) {
  const next = dues.nextDue;
  const dueSoon = next && next.dueDate.getTime() - now.getTime() <= 7 * DAY;
  if (dues.phase === "clear" || (dues.phase === "due" && !dueSoon)) return null;
  const hold = dues.phase === "on_hold" || dues.phase === "termination_due";
  const late = dues.phase !== "due";
  const tone = hold ? { bg: "var(--bad-bg)", line: "var(--bad-line)", fg: "var(--bad-fg)" } : late ? { bg: "var(--warn-bg)", line: "var(--warn-line)", fg: "var(--warn-fg)" } : { bg: "var(--accent-subtle)", line: "var(--accent-line)", fg: "var(--text)" };
  const lines: string[] = [];
  if (late) {
    lines.push(`${inr(dues.pastDueAmount)} is overdue${dues.totalDue > dues.pastDueAmount + 1 ? ` (${inr(dues.totalDue)} due in all)` : ""}.`);
    if (dues.unbilledLateFees > 0) lines.push(`A late fee of ${inr(dues.unbilledLateFees)} has been applied and will be billed on your next invoice.`);
  }
  if (next) {
    const by = formatDate(next.dueDate);
    let l = `${late ? "Your next bill" : "Your bill"} ${next.number}, ${inr(next.amount)}, is due by ${by}.`;
    if (next.lateFeeIfMissed !== null) l += ` If it is not paid by then, a late fee of ${inr(next.lateFeeIfMissed)} will be applied.`;
    if (next.holdIfMissed) l += ` If it is not paid by ${by}, your account will be put on hold.`;
    lines.push(l);
  }
  if (hold && dues.terminateOn) {
    lines.push(
      dues.phase === "termination_due"
        ? `The termination date, ${formatDate(dues.terminateOn)}, has passed. Pay ${inr(dues.pastDueAmount)} now to keep your services.`
        : `If ${inr(dues.pastDueAmount)} is not paid by ${formatDate(addDays(dues.terminateOn, -1))}, all services will be terminated on ${formatDate(dues.terminateOn)}.`,
    );
  }
  const title = hold
    ? `Your account is on hold — payment delayed by ${dues.daysLate} day${dues.daysLate === 1 ? "" : "s"}`
    : late
      ? `Your payment is delayed by ${dues.daysLate} day${dues.daysLate === 1 ? "" : "s"}`
      : "A payment is due soon";
  return (
    <section role="alert" aria-live="polite" className="mb-4 rounded-[var(--r-md)] border p-4 text-[13.5px]" style={{ background: tone.bg, borderColor: tone.line, color: tone.fg }}>
      <p className="text-[15px] font-bold">{title}</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      {hold && <p className="mt-1.5">While on hold, only your bills, documents and account are open, and field services are paused. Paying everything overdue lifts the hold.</p>}
      <Link href="/portal/billing" className="mt-2 inline-block font-semibold underline">
        See your bills
      </Link>
    </section>
  );
}
