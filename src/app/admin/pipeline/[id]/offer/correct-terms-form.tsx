"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field, ErrorText } from "@/components/ui";
import { Modal } from "@/components/modal";
import { correctAcceptedOfferTerms } from "./actions";

type CircuitRow = { circuitId: string; label: string; agreedLightCount: number; agreedSavingsPct: number; preInstallKwhPerDay: number; pricedLights: number };

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Correct an accepted offer's terms (2026-12-02, the main admin account only).
 * The preview recomputes the saving and the fee from the corrected figures;
 * the server derives them again before saving.
 */
export function CorrectTermsForm({
  pipelineId, offerId, circuits, unitRate, pricingModel, firsthingSharePct, lumpSumMonthlyFee, tolerancePct, termMonths, spareStockCount, tolerances,
}: {
  pipelineId: string; offerId: string; circuits: CircuitRow[]; unitRate: number; pricingModel: "revenue_share" | "lump_sum";
  firsthingSharePct: number | null; lumpSumMonthlyFee: number | null; tolerancePct: number; termMonths: number; spareStockCount: number; tolerances: number[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const monthKwh = (c: CircuitRow) => String(Math.round(c.preInstallKwhPerDay * 30 * 100) / 100);
  const [rows, setRows] = useState(circuits.map((c) => ({ ...c, lights: String(c.agreedLightCount), pct: String(c.agreedSavingsPct), kwhMonth: monthKwh(c) })));
  const [rate, setRate] = useState(String(unitRate));
  const [model, setModel] = useState(pricingModel);
  const [share, setShare] = useState(firsthingSharePct === null ? "" : String(Number(firsthingSharePct.toFixed(4))));
  const [lump, setLump] = useState(lumpSumMonthlyFee === null ? "" : String(lumpSumMonthlyFee));
  const [tol, setTol] = useState(String(tolerancePct));
  const [term, setTerm] = useState(String(termMonths));
  const [spare, setSpare] = useState(String(spareStockCount));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const savedKwh = rows.reduce((n, r) => {
    const lights = Number(r.lights) || 0;
    const typed = r.kwhMonth !== monthKwh(r) && Number(r.kwhMonth) > 0;
    const pre = typed ? Number(r.kwhMonth) / 30 : r.pricedLights > 0 ? (r.preInstallKwhPerDay * lights) / r.pricedLights : r.preInstallKwhPerDay;
    return n + (pre * (Number(r.pct) || 0)) / 100;
  }, 0) * 30;
  const savedValue = savedKwh * (Number(rate) || 0);
  const fee = model === "lump_sum" ? Number(lump) || 0 : (savedValue * (Number(share) || 0)) / 100;

  return (
    <>
      <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(true)}>Correct the terms</button>
      <Modal open={open} onClose={() => { setOpen(false); setError(undefined); }} title="Correct the agreed terms" size="wide">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            start(async () => {
              const r = await correctAcceptedOfferTerms(pipelineId, offerId, {
                circuits: rows.map((x) => ({
                  circuitId: x.circuitId,
                  agreedLightCount: Number(x.lights),
                  agreedSavingsPct: Number(x.pct),
                  // Sent only when typed from the agreement, so a saving-only
                  // correction never relabels the old figure as the agreement's.
                  preInstallKwhPerMonth: x.kwhMonth !== monthKwh(x) ? Number(x.kwhMonth) : null,
                })),
                unitElectricityRate: Number(rate),
                pricingModel: model,
                firsthingSharePct: model === "revenue_share" ? Number(share) : null,
                lumpSumMonthlyFee: model === "lump_sum" ? Number(lump) : null,
                tolerancePct: Number(tol),
                termMonths: Number(term),
                spareStockCount: Number(spare),
                reason,
              });
              if (r.error) setError(r.error);
              else { setOpen(false); router.refresh(); }
            });
          }}
        >
          <p className="text-[13px] text-[var(--text-muted)]">
            For a record that doesn&apos;t match the signed agreement. The correction carries into the contract&apos;s terms and each circuit&apos;s agreed saving. Bills already released stay as they are.
          </p>
          {rows.map((r, i) => (
            <div key={r.circuitId} className="grid gap-3 sm:grid-cols-4">
              <p className="self-end pb-2 text-sm font-semibold">{r.label}</p>
              <Field label="Lights as per agreement" htmlFor={`ct-l-${i}`}>
                <input id={`ct-l-${i}`} className="field" type="number" min={1} value={r.lights} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, lights: e.target.value } : x)))} />
              </Field>
              <Field label="Agreed saving %" htmlFor={`ct-p-${i}`}>
                <input id={`ct-p-${i}`} className="field" type="number" step="0.01" value={r.pct} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, pct: e.target.value } : x)))} />
              </Field>
              <Field label="Pre-installation consumption as per agreement (kWh/month)" htmlFor={`ct-k-${i}`} hint="As written in the signed agreement">
                <input id={`ct-k-${i}`} className="field" type="number" step="0.01" min={0} value={r.kwhMonth} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, kwhMonth: e.target.value } : x)))} />
              </Field>
            </div>
          ))}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Unit rate (₹/kWh)" htmlFor="ct-rate"><input id="ct-rate" className="field" type="number" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
            <Field label="FirsThing is paid" htmlFor="ct-model">
              <select id="ct-model" className="field" value={model} onChange={(e) => setModel(e.target.value as "revenue_share" | "lump_sum")}>
                <option value="revenue_share">A share of the saving</option>
                <option value="lump_sum">A fixed monthly fee</option>
              </select>
            </Field>
            {model === "revenue_share" ? (
              <Field label="FirsThing's share %" htmlFor="ct-share"><input id="ct-share" className="field" type="number" step="0.01" value={share} onChange={(e) => setShare(e.target.value)} /></Field>
            ) : (
              <Field label="Fixed monthly fee (₹)" htmlFor="ct-lump"><input id="ct-lump" className="field" type="number" step="0.01" value={lump} onChange={(e) => setLump(e.target.value)} /></Field>
            )}
            <Field label="Tolerance band" htmlFor="ct-tol">
              <select id="ct-tol" className="field" value={tol} onChange={(e) => setTol(e.target.value)}>
                {tolerances.map((t) => <option key={t} value={t}>±{t}%</option>)}
              </select>
            </Field>
            <Field label="Term (months)" htmlFor="ct-term"><input id="ct-term" className="field" type="number" min={1} value={term} onChange={(e) => setTerm(e.target.value)} /></Field>
            <Field label="Spare lights" htmlFor="ct-spare"><input id="ct-spare" className="field" type="number" min={0} value={spare} onChange={(e) => setSpare(e.target.value)} /></Field>
          </div>
          <div className="rounded-[var(--r-md)] bg-[var(--surface-sunken)] p-3 text-sm">
            Saving <strong className="num">{Math.round(savedKwh).toLocaleString("en-IN")} kWh</strong> · <strong className="num">{inr(savedValue)}</strong> a month →
            FirsThing <strong className="num">{inr(fee)}</strong>, society keeps <strong className="num">{inr(savedValue - fee)}</strong>
          </div>
          <Field label="Why the terms are being corrected" htmlFor="ct-reason">
            <input id="ct-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Agreement: 62% saving, 45% to FirsThing" required />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save the correction"}</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
