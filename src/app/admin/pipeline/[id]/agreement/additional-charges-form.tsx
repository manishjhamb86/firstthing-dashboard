"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ErrorText, Field } from "@/components/ui";
import { Modal } from "@/components/modal";
import type { AdditionalCharge } from "@/lib/additional-charges";
import { setAdditionalCharges } from "./actions";

type Row = { label: string; kind: AdditionalCharge["kind"]; value: string };

/** Add, change or remove the contract's additional charges (main admin account only). */
export function AdditionalChargesForm({ pipelineId, charges }: { pipelineId: string; charges: AdditionalCharge[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>(charges.map((c) => ({ label: c.label, kind: c.kind, value: String(c.value) })));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <>
      <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(true)}>
        {charges.length > 0 ? "Change the additional charges" : "Add an additional charge"}
      </button>
      <Modal open={open} onClose={() => { setOpen(false); setError(undefined); }} title="Additional charges" size="wide">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            start(async () => {
              const r = await setAdditionalCharges(
                pipelineId,
                rows.map((x) => ({ label: x.label, kind: x.kind, value: Number(x.value) })),
                reason,
              );
              if (r.error) setError(r.error);
              else { setOpen(false); setReason(""); router.refresh(); }
            });
          }}
        >
          <p className="text-[13px] text-[var(--text-muted)]">
            Worked out after the main saving split, so the society&apos;s share of the energy saving is unchanged. DG charges are an extra cost a month split at the agreement&apos;s share: ₹1,120 at 50/50 is ₹560 to FirsThing and ₹560 saved by the society. Bills already released stay as they are.
          </p>
          {rows.length === 0 && <p className="text-sm text-[var(--text-muted)]">No additional charges.</p>}
          {rows.map((r, i) => (
            <div key={i} className="grid gap-3 sm:grid-cols-[2fr_2fr_1fr_auto] sm:items-end">
              <Field label="Name" htmlFor={`ac-l-${i}`}>
                <input id={`ac-l-${i}`} className="field" value={r.label} placeholder="DG charges" onChange={(e) => set(i, { label: e.target.value })} />
              </Field>
              <Field label="Charged as" htmlFor={`ac-k-${i}`}>
                <select id={`ac-k-${i}`} className="field" value={r.kind} onChange={(e) => set(i, { kind: e.target.value as Row["kind"] })}>
                  <option value="shared">Extra cost a month, split at the agreement&apos;s share (₹)</option>
                  <option value="fixed">Fixed amount a month, to FirsThing only (₹)</option>
                  <option value="percent_of_fee">% of FirsThing&apos;s fee, to FirsThing only</option>
                </select>
              </Field>
              <Field label={r.kind === "percent_of_fee" ? "Percentage" : "Amount (₹)"} htmlFor={`ac-v-${i}`}>
                <input id={`ac-v-${i}`} className="field" type="number" min={0} step="0.01" value={r.value} onChange={(e) => set(i, { value: e.target.value })} />
              </Field>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          <button type="button" className="btn-secondary btn-sm" onClick={() => setRows([...rows, { label: "", kind: "shared", value: "" }])}>+ Add a charge</button>
          <Field label="Why" htmlFor="ac-reason">
            <input id="ac-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="As per the signed agreement" />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
