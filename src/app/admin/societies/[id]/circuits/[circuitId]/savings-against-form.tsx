"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setSavingsAgainst } from "./savings-against-actions";
import { ErrorText } from "@/components/ui";
import { SAVINGS_AGAINST_META, type SavingsAgainst } from "@/lib/savings-baseline";

/**
 * Which figure this circuit's savings are measured against, where the
 * figures are shown. Closed by default, like the other billing-affecting
 * controls on this page; changing it asks for a reason (INV-03).
 */
export function SavingsAgainstForm({
  circuitId,
  current,
  benchmarkKwh,
  theoreticalKwh,
  agreementKwh,
  canChange,
}: {
  circuitId: string;
  current: SavingsAgainst;
  benchmarkKwh: number | null;
  theoreticalKwh: number | null;
  agreementKwh: number | null;
  canChange: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<SavingsAgainst>(current);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const fmt = (n: number | null) => (n === null ? "—" : `${n.toFixed(2)} kWh/day`);

  if (!canChange) return null;
  if (!open) {
    return (
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
        Change what savings are measured against
      </button>
    );
  }
  const options: { value: SavingsAgainst; kwh: number | null }[] = [
    { value: "benchmark", kwh: benchmarkKwh },
    { value: "theoretical", kwh: theoreticalKwh },
    { value: "agreement", kwh: agreementKwh },
  ];
  return (
    <div className="space-y-2.5 text-sm max-w-md">
      <fieldset className="space-y-1.5">
        <legend className="lbl">Savings are measured against</legend>
        {options.map((o) => (
          <label key={o.value} className="flex items-start gap-2">
            <input
              type="radio"
              name="savings-against"
              checked={choice === o.value}
              onChange={() => setChoice(o.value)}
              disabled={pending}
              className="mt-1"
            />
            <span>
              {SAVINGS_AGAINST_META[o.value].label} — <span className="num">{fmt(o.kwh)}</span>
              <span className="block text-xs text-[var(--text-muted)]">{SAVINGS_AGAINST_META[o.value].describe}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="block" htmlFor="sa-reason">
        <span className="lbl">Why (recorded with the change)</span>
        <input id="sa-reason" className="field mt-1" value={reason} onChange={(e) => setReason(e.target.value)} disabled={pending} />
      </label>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-primary"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await setSavingsAgainst(circuitId, { next: choice, reason });
              if (r.error) setError(r.error);
              else {
                setError(undefined);
                setOpen(false);
                setReason("");
                router.refresh();
              }
            })
          }
        >
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </button>
      </div>
    </div>
  );
}
