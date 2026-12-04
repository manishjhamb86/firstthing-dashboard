import { formatDate, monthLabel } from "@/lib/format-date";
import type { SocietyDues } from "@/lib/dues-loader";

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** What is owed and why, bill by bill, with every late fee and where it was billed (2026-12-04). */
export function DuesDetail({ dues }: { dues: SocietyDues }) {
  const charges = dues.charges.filter((c) => !c.voided);
  if (dues.bills.length === 0 && charges.length === 0) return null;
  return (
    <section className="card mb-5 p-0" aria-label="What is due">
      <div className="border-b px-4 py-3" style={{ borderColor: "var(--border)" }}>
        <h2 className="text-[15px] font-bold">What is due</h2>
        <p className="text-[12.5px] text-[var(--text-muted)]">
          {dues.lateFeePct !== null
            ? `A late fee of ${dues.lateFeePct}% of the amount unpaid past its due date is charged each time a bill's due date passes unpaid, and added to your next invoice.`
            : "Bills not yet paid, oldest first."}{" "}
          {dues.settings.monthsBeforeHold} bills in a row unpaid past their due date put the account on hold; services are terminated {dues.settings.daysToTerminate} days after a hold if still unpaid.
        </p>
      </div>
      {dues.bills.length > 0 && (
        <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
          {dues.bills.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[13.5px]">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{b.number}</span> · {monthLabel(b.period)}
                <span className="block text-[12.5px]" style={{ color: b.late ? "var(--bad-fg)" : "var(--text-muted)" }}>
                  {b.late ? `Overdue since ${formatDate(b.dueDate)}` : `Due by ${formatDate(b.dueDate)}`}
                </span>
              </span>
              <span className="num font-semibold">{inr(b.outstanding)}</span>
            </li>
          ))}
        </ul>
      )}
      {charges.length > 0 && (
        <div className="border-t px-4 py-3" style={{ borderColor: "var(--border)" }}>
          <h3 className="lbl mb-2">Late fees</h3>
          <ul className="flex flex-col gap-1.5 text-[13px]">
            {charges.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {c.triggerNumber} unpaid after {formatDate(c.dueDate)} — {c.ratePct}% of {inr(c.basisAmount)}
                  <span className="text-[var(--text-muted)]"> · {c.billedOn ? `billed on ${c.billedOn}` : "to be billed on your next invoice"}</span>
                </span>
                <span className="num font-semibold">{inr(c.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
