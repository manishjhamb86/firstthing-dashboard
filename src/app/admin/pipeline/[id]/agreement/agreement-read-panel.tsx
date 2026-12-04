"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, useTransition } from "react";
import { formatInstant } from "@/lib/format-date";
import { Card, CardTitle, ErrorText } from "@/components/ui";
import { startValue, type ProposedField, type TermsProposal } from "@/lib/agreement-terms";
import { confirmAgreementTerms, discardAgreementReading, readAgreementTerms } from "./read-actions";

/** While the reader works (it can take minutes on a scanned copy), the page refreshes itself. */
export function AgreementReading({ startedAt }: { startedAt: string }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 10_000);
    return () => clearInterval(t);
  }, [router]);
  return (
    <div className="mt-3 rounded-[var(--r-sm)] border p-3 text-[13px]" style={{ borderColor: "var(--accent-line)", background: "var(--accent-subtle)" }} role="status">
      <p className="font-semibold">Reading the signed agreement…</p>
      <p className="text-[var(--text-muted)]">Started {formatInstant(startedAt)}. A scanned agreement can take a few minutes; this page refreshes by itself and shows the terms to check when they are ready.</p>
    </div>
  );
}

/** "Read the agreement with AI" — offered when a signed copy is on file and nothing is waiting. */
export function ReadAgreementButton({ pipelineId, failed }: { pipelineId: string; failed?: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="mt-3">
      <button
        type="button"
        className="btn-secondary btn-sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(undefined);
            const r = await readAgreementTerms(pipelineId);
            if (r.error) setError(r.error);
            else router.refresh();
          })
        }
      >
        {pending ? "Starting…" : failed ? "Read the agreement again" : "Read the agreement with AI"}
      </button>
      <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">Reads the signed copy for its terms and shows them here to check. It can take a few minutes. Nothing is saved until you confirm.</p>
      {failed && <ErrorText>{failed}</ErrorText>}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

function Row({ label, f, unit, children }: { label: string; f: ProposedField; unit?: string; children: React.ReactNode }) {
  return (
    <li className="grid gap-1.5 rounded-[var(--r-sm)] border px-3 py-2.5" style={{ borderColor: f.differs ? "var(--warn-line)" : "var(--border)", background: f.differs ? "var(--warn-bg)" : undefined }}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-[13.5px] font-semibold">{label}</span>
        <span className="text-[12.5px] text-[var(--text-muted)]">
          On record <span className="num font-semibold text-[var(--text)]">{show(f.recorded, unit)}</span>
          {f.differs && <span style={{ color: "var(--warn-fg)" }}> · differs</span>}
        </span>
      </div>
      {children}
      <p className="text-[12.5px] text-[var(--text-muted)]">{f.sourceText ? <>Read from: &ldquo;{f.sourceText}&rdquo;</> : <span className="italic">Not stated in the agreement — keeps what is on record</span>}</p>
    </li>
  );
}

const show = (v: number | null, unit = "") => (v === null ? "—" : `${v.toLocaleString("en-IN", { maximumFractionDigits: 4 })}${unit}`);

/**
 * What the AI read, beside what is on record, every figure editable, with the
 * words it came from. Confirming saves it into the accepted offer and the
 * contract; discarding throws it away (2026-12-04).
 */
export function AgreementReadPanel({
  pipelineId,
  proposal,
  readAt,
  tolerances,
}: {
  pipelineId: string;
  proposal: TermsProposal;
  readAt: string;
  tolerances: number[];
}) {
  const router = useRouter();
  const [circuits, setCircuits] = useState(
    proposal.circuits.map((c) => ({ id: c.circuitId, lights: startValue(c.lights), kwh: startValue(c.kwhPerMonth), pct: startValue(c.savingsPct), kwhRead: c.kwhPerMonth.read !== null })),
  );
  const [model, setModel] = useState(proposal.pricingModel.read ?? proposal.pricingModel.recorded);
  const [share, setShare] = useState(startValue(proposal.firsthingSharePct));
  const [lump, setLump] = useState(startValue(proposal.lumpSumMonthlyFee));
  const [rate, setRate] = useState(startValue(proposal.unitElectricityRate));
  const [tol, setTol] = useState(startValue(proposal.tolerancePct));
  const [term, setTerm] = useState(startValue(proposal.termMonths));
  const [spare, setSpare] = useState(startValue(proposal.spareStockCount));
  const [lateFee, setLateFee] = useState(startValue(proposal.lateFeePct));
  const [lateAfter, setLateAfter] = useState(startValue(proposal.lateFeeAfterMonths) || "1");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const setC = (i: number, patch: Partial<(typeof circuits)[number]>) => setCircuits(circuits.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  return (
    <Card className="p-5" id="agreement-reading">
      <CardTitle>Check what was read from the signed agreement</CardTitle>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        Read {formatInstant(readAt)}. Each figure is shown beside what is on record now and the words it was read from; rows in amber differ. Correct anything that is wrong, then confirm — nothing is saved until you do.
      </p>

      {proposal.clarifications.length > 0 && (
        <div className="mt-3 rounded-[var(--r-sm)] border p-3 text-[13px]" style={{ borderColor: "var(--warn-line)", background: "var(--warn-bg)", color: "var(--warn-fg)" }}>
          <p className="font-bold">The reader was unsure about {proposal.clarifications.length === 1 ? "one thing" : `${proposal.clarifications.length} things`}</p>
          <ul className="mt-1 list-disc pl-5">
            {proposal.clarifications.map((q) => (
              <li key={q.id}>
                {q.question} <span className="opacity-80">({q.because}{q.options.length ? ` — ${q.options.join(" / ")}` : ""})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-4">
            {proposal.circuits.map((c, i) => (
              <Fragment key={c.circuitId}>
                <h3 className="text-[13.5px] font-bold">
                  {c.label}
                  <span className="font-normal text-[var(--text-muted)]"> · {c.area ? `the agreement's “${c.area}”` : "no area in the agreement matched this circuit"}</span>
                </h3>
                <ul className="flex flex-col gap-2">
                <Row label="Lights" f={c.lights}>
                  <input className="field" type="number" min={1} value={circuits[i].lights} onChange={(e) => setC(i, { lights: e.target.value })} aria-label={`${c.label} lights`} />
                </Row>
                <Row label="Pre-installation consumption (kWh/month)" f={c.kwhPerMonth}>
                  <input className="field" type="number" step="0.01" min={0} value={circuits[i].kwh} onChange={(e) => setC(i, { kwh: e.target.value, kwhRead: true })} aria-label={`${c.label} kWh per month`} />
                </Row>
                <Row label="Agreed saving %" unit="%" f={c.savingsPct}>
                  <input className="field" type="number" step="0.01" value={circuits[i].pct} onChange={(e) => setC(i, { pct: e.target.value })} aria-label={`${c.label} saving`} />
                </Row>
                </ul>
              </Fragment>
            ))}
            <h3 className="text-[13.5px] font-bold">Commercial terms</h3>
            <ul className="flex flex-col gap-2">
            <li className="grid gap-1.5 rounded-[var(--r-sm)] border px-3 py-2.5" style={{ borderColor: "var(--border)" }}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-[13.5px] font-semibold">FirsThing is paid</span>
                <span className="text-[12.5px] text-[var(--text-muted)]">On record <span className="font-semibold text-[var(--text)]">{proposal.pricingModel.recorded === "lump_sum" ? "a fixed monthly fee" : "a share of the saving"}</span></span>
              </div>
              <select className="field" value={model} onChange={(e) => setModel(e.target.value as "revenue_share" | "lump_sum")} aria-label="Pricing">
                <option value="revenue_share">A share of the saving</option>
                <option value="lump_sum">A fixed monthly fee</option>
              </select>
            </li>
            {model === "revenue_share" ? (
              <Row label="FirsThing's share %" unit="%" f={proposal.firsthingSharePct}>
                <input className="field" type="number" step="0.01" value={share} onChange={(e) => setShare(e.target.value)} aria-label="FirsThing's share" />
              </Row>
            ) : (
              <Row label="Fixed monthly fee (₹)" f={proposal.lumpSumMonthlyFee}>
                <input className="field" type="number" step="0.01" value={lump} onChange={(e) => setLump(e.target.value)} aria-label="Fixed monthly fee" />
              </Row>
            )}
            <Row label="Unit rate (₹/kWh)" f={proposal.unitElectricityRate}>
              <input className="field" type="number" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} aria-label="Unit rate" />
            </Row>
            <Row label="Tolerance band" unit="%" f={proposal.tolerancePct}>
              <select className="field" value={tol} onChange={(e) => setTol(e.target.value)} aria-label="Tolerance">
                {!tolerances.includes(Number(tol)) && <option value={tol}>±{tol}% (not an allowed band)</option>}
                {tolerances.map((t) => (
                  <option key={t} value={String(t)}>±{t}%</option>
                ))}
              </select>
            </Row>
            <Row label="Term (months)" f={proposal.termMonths}>
              <input className="field" type="number" min={1} value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Term" />
            </Row>
            <Row label="Spare lights" f={proposal.spareStockCount}>
              <input className="field" type="number" min={0} value={spare} onChange={(e) => setSpare(e.target.value)} aria-label="Spare lights" />
            </Row>
            <Row label="Late fee, % per month" unit="%" f={proposal.lateFeePct}>
              <input className="field" inputMode="decimal" value={lateFee} onChange={(e) => setLateFee(e.target.value)} placeholder="None" aria-label="Late fee" />
            </Row>
            <Row label="Late fee starts after N late bills" f={proposal.lateFeeAfterMonths}>
              <input className="field" type="number" min={1} max={12} value={lateAfter} onChange={(e) => setLateAfter(e.target.value)} aria-label="Late fee starts after" />
            </Row>
            </ul>
      </div>
      {proposal.unmatchedAreas.length > 0 && (
        <p className="mt-2 text-[13px]" style={{ color: "var(--warn-fg)" }}>
          The agreement also names {proposal.unmatchedAreas.map((a) => `“${a}”`).join(", ")}, which no circuit of this deal matched — not saved.
        </p>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(undefined);
              const r = await confirmAgreementTerms(pipelineId, {
                circuits: circuits.map((c) => ({
                  circuitId: c.id,
                  agreedLightCount: Number(c.lights),
                  agreedSavingsPct: Number(c.pct),
                  // Recorded as the agreement's own figure only when read or typed from it.
                  preInstallKwhPerMonth: c.kwhRead && Number(c.kwh) > 0 ? Number(c.kwh) : null,
                })),
                unitElectricityRate: Number(rate),
                pricingModel: model,
                firsthingSharePct: model === "revenue_share" ? Number(share) : null,
                lumpSumMonthlyFee: model === "lump_sum" ? Number(lump) : null,
                tolerancePct: Number(tol),
                termMonths: Number(term),
                spareStockCount: Number(spare),
                lateFeePct: lateFee.trim() === "" ? null : Number(lateFee),
                lateFeeAfterMonths: Number(lateAfter),
              });
              if (r.error) setError(r.error);
              else router.refresh();
            })
          }
        >
          {pending ? "Saving…" : "Confirm and save"}
        </button>
        <button
          type="button"
          className="btn-neutral"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await discardAgreementReading(pipelineId);
              router.refresh();
            })
          }
        >
          Discard
        </button>
      </div>
    </Card>
  );
}
