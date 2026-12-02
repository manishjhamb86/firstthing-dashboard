import { SAVINGS_AGAINST_META } from "@/lib/savings-baseline";
import type { SavingsTrace } from "@/lib/savings-trace";
import { StatusChip } from "@/components/ui";

/**
 * How every number on the report below was arrived at (2026-12-02,
 * user-asked): the figures in order, the arithmetic linking each to the next,
 * and checks that the trace and the report agree. For the team, never the
 * society — it is `no-print`, and is not part of a published snapshot.
 *
 * Collapsed to its checks by default so the report stays the first thing on
 * the page; one click opens every step.
 */
export function CalculationTrace({ trace }: { trace: SavingsTrace }) {
  const failing = trace.checks.filter((c) => !c.ok);
  const meta = SAVINGS_AGAINST_META[trace.basis];
  return (
    <details className="no-print card mb-5" open={failing.length > 0}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-3 p-4">
        <span className="text-[15px] font-semibold">How this report was calculated</span>
        <StatusChip tone="info">Measured against {trace.basis === "theoretical" ? "theoretical consumption" : "benchmark consumption"}</StatusChip>
        {trace.checks.length > 0 &&
          (failing.length === 0 ? (
            <StatusChip tone="ok">All {trace.checks.length} checks agree</StatusChip>
          ) : (
            <StatusChip tone="warn">
              {failing.length} check{failing.length === 1 ? "" : "s"} to look at
            </StatusChip>
          ))}
      </summary>

      <div className="space-y-5 px-4 pb-5">
        <p className="text-xs text-[var(--text-muted)]">
          Every figure below is the one the report uses, in the order it was arrived at. {meta.describe}
        </p>

        {trace.steps.map((step) => (
          <section key={step.id} aria-label={step.title}>
            <h3 className="text-[13.5px] font-semibold">{step.title}</h3>
            <p className="mb-2 text-xs text-[var(--text-muted)]">{step.summary}</p>
            <table className="tbl">
              <tbody>
                {step.rows.map((r, n) => (
                  <tr key={`${step.id}-${n}`}>
                    <td className={r.key ? "font-semibold" : undefined}>{r.label}</td>
                    <td className={`num text-right ${r.key ? "font-bold" : ""}`}>{r.value}</td>
                    <td className="text-xs text-[var(--text-muted)]">{r.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {step.formula && <p className="num mt-1.5 text-xs text-[var(--text-muted)]">{step.formula}</p>}
          </section>
        ))}

        {trace.checks.length > 0 && (
          <section aria-label="Checks">
            <h3 className="mb-2 text-[13.5px] font-semibold">Checks</h3>
            <table className="tbl">
              <tbody>
                {trace.checks.map((c, n) => (
                  <tr key={n}>
                    <td className="w-8">
                      <StatusChip tone={c.ok ? "ok" : "warn"}>{c.ok ? "OK" : "Look"}</StatusChip>
                    </td>
                    <td>{c.label}</td>
                    <td className="text-xs text-[var(--text-muted)]">{c.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </details>
  );
}
