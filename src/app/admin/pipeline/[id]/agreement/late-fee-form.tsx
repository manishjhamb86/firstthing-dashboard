"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Modal } from "@/components/modal";
import { Field } from "@/components/ui";
import { setLateFeeTerms } from "./actions";

/** The contract's late-fee terms, from its agreement (2026-12-04). */
export function LateFeeForm({ pipelineId, pct, afterMonths }: { pipelineId: string; pct: number | null; afterMonths: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rate, setRate] = useState(pct === null ? "" : String(pct));
  const [months, setMonths] = useState(String(afterMonths));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(true)}>
        {pct === null ? "Set the late fee" : "Change the late fee"}
      </button>
      <Modal open={open} onClose={() => { setOpen(false); setError(undefined); }} title="Late fee">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            start(async () => {
              const r = await setLateFeeTerms(pipelineId, { pct: rate.trim() === "" ? null : Number(rate), afterMonths: Number(months), reason });
              if (r.error) return setError(r.error);
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <p className="text-[13.5px] text-[var(--text-muted)]">
            Charged once each time a bill&rsquo;s due date passes unpaid: this % of everything then unpaid past due, added to the next invoice. It applies only to bills falling due after it is recorded. Leave it empty if the agreement has no late fee.
          </p>
          <Field label="Late fee, % of the unpaid amount per month" htmlFor="lf-pct" hint="As written in the agreement, e.g. 2">
            <input id="lf-pct" className="field" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="No late fee" />
          </Field>
          <Field label="Starts after this many late bills in a row" htmlFor="lf-months" hint="1 = from the first bill paid late">
            <input id="lf-months" className="field" type="number" min={1} max={12} value={months} onChange={(e) => setMonths(e.target.value)} />
          </Field>
          <Field label="Where it comes from" htmlFor="lf-reason" hint="The agreement's clause, or why it changed">
            <input id="lf-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {error && <p className="text-[13px]" style={{ color: "var(--bad-fg)" }}>{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
            <button type="button" className="btn-neutral" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
