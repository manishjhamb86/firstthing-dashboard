"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/modal";
import { correctAgreedSpares, correctCounts, recordSwapForSociety, setOpeningBalance } from "@/app/admin/spare-lights/actions";
import type { AgreedSparePart } from "@/lib/spare-lights-loader";

type Which = null | "opening" | "correct" | "swap" | "agreed";
type Act = Exclude<Which, null>;

const ACT_LABEL: Record<Act, string> = {
  opening: "Record count",
  swap: "Record a swap",
  correct: "Correct the count",
  agreed: "Edit agreed spares",
};

/** The society tab's three acts: set what's there, correct a count, record a swap the society reported another way. */
export function SpareForms(p: {
  societyId: string;
  /** Named in each dialog's title when the forms sit on a list of societies. */
  societyName?: string;
  hasEvents: boolean;
  working: number;
  faulty: number;
  agreed: number | null;
  /** The running contracts the agreed figure is summed from, one per deal. */
  agreedParts: AgreedSparePart[];
  today: string;
  ops: boolean;
  mayDo: boolean;
  /** On the all-societies list: shorter labels, no explanatory line. */
  compact?: boolean;
  /**
   * On the all-societies list (2026-12-22 redesign): "agreed" renders only a
   * pencil beside the agreed figure; "actions" renders the row's one next step
   * (`primary`) and a menu holding the rest.
   */
  slot?: "agreed" | "actions";
  primary?: Act | null;
  primaryTone?: "accent" | "warn";
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Which>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [count, setCount] = useState(String(p.agreed ?? ""));
  const [date, setDate] = useState(p.today);
  const [note, setNote] = useState("");
  const [working, setWorking] = useState(String(p.working));
  const [faulty, setFaulty] = useState(String(p.faulty));
  const [reason, setReason] = useState("");
  const [swapCount, setSwapCount] = useState("");
  const [area, setArea] = useState("");
  const [replacedBy, setReplacedBy] = useState("");
  const [parts, setParts] = useState<Record<string, string>>({});
  const [agreedReason, setAgreedReason] = useState("");

  function show(w: Which) {
    setError(null);
    // Start each dialog from the figures on record now, not from an earlier visit.
    setWorking(String(p.working));
    setFaulty(String(p.faulty));
    if (w === "opening") setCount(String(p.agreed ?? ""));
    if (w === "agreed") setParts(Object.fromEntries(p.agreedParts.map((x) => [x.contractId, String(x.count)])));
    setOpen(w);
  }
  const of = p.societyName ? ` — ${p.societyName}` : "";

  function submit(fn: () => Promise<{ error?: string }>) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (r.error) return setError(r.error);
      setOpen(null);
      router.refresh();
    });
  }

  const allowed: Act[] = [
    ...(!p.hasEvents && p.ops ? (["opening"] as const) : []),
    ...(p.hasEvents && p.mayDo ? (["swap"] as const) : []),
    ...(p.hasEvents && p.ops ? (["correct"] as const) : []),
    ...(p.ops && p.agreedParts.length > 0 ? (["agreed"] as const) : []),
  ];
  // Fixed to the viewport, so a table's scroll box cannot clip it.
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  const err = error && <p role="alert" className="text-[13.5px]" style={{ color: "var(--bad-fg)" }}>{error}</p>;

  return (
    <>
      {p.slot === "agreed" ? (
        allowed.includes("agreed") && (
          <button type="button" aria-label={`Edit agreed spares${of}`} title="Edit agreed spares" className="inline-grid h-7 w-7 place-items-center rounded-lg border border-[var(--neu-line)] bg-[var(--surface)] hover:bg-[var(--surface-hover)]" onClick={() => show("agreed")}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-[var(--text-muted)]"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
          </button>
        )
      ) : p.slot === "actions" ? (
        <div className="relative inline-flex items-center justify-end gap-1.5">
          {p.primary && allowed.includes(p.primary) && (
            <button
              type="button"
              className={`${p.primaryTone === "warn" ? "btn-tone-warn" : p.primary === "swap" ? "btn-outline" : "btn-primary"} btn-sm whitespace-nowrap`}
              onClick={() => show(p.primary!)}
            >
              {p.primary === "agreed" ? "Review agreed" : p.primary === "correct" ? "Check count" : ACT_LABEL[p.primary]}
            </button>
          )}
          {allowed.filter((a) => a !== p.primary).length > 0 && (
            <>
              <button type="button" aria-label={`More for${of || " this society"}`} aria-expanded={!!menu} className="inline-grid h-8 w-8 place-items-center rounded-[10px] border border-[var(--neu-line)] bg-[var(--surface)] hover:bg-[var(--surface-hover)]" onClick={(e) => {
                const b = e.currentTarget.getBoundingClientRect();
                setMenu((m) => (m ? null : { top: Math.min(b.bottom + 4, window.innerHeight - 180), right: window.innerWidth - b.right }));
              }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden className="text-[var(--text-muted)]"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
              </button>
              {menu && (
                <>
                <div aria-hidden className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                <div role="menu" className="fixed z-50 flex min-w-[190px] flex-col rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-1 text-left shadow-[var(--e2)]" style={{ top: menu.top, right: menu.right }}>
                  {allowed
                    .filter((a) => a !== p.primary)
                    .map((a) => (
                      <button key={a} type="button" role="menuitem" className="rounded-lg px-3 py-2 text-left text-[13.5px] hover:bg-[var(--surface-hover)]" onClick={() => { setMenu(null); show(a); }}>
                        {ACT_LABEL[a]}
                      </button>
                    ))}
                </div>
                </>
              )}
            </>
          )}
          {allowed.length === 0 && <span className="text-[12.5px] text-[var(--text-subtle)]">Operations updates it</span>}
        </div>
      ) : (
      <div className={`flex gap-2 ${p.compact ? "flex-nowrap" : "flex-wrap"}`}>
        {!p.hasEvents && p.ops && (
          <button type="button" className={`${p.compact ? "btn-secondary" : "btn-primary"} btn-sm whitespace-nowrap`} onClick={() => show("opening")}>Set what&apos;s there</button>
        )}
        {!p.hasEvents && !p.ops && (
          <p className="text-[13px] text-[var(--text-muted)]">{p.compact ? "Operations sets it" : "Operations sets the spares at the society to start the record."}</p>
        )}
        {p.hasEvents && p.mayDo && (
          <button type="button" className="btn-neutral btn-sm whitespace-nowrap" onClick={() => show("swap")}>{p.compact ? "Record a swap" : "Record a swap for them"}</button>
        )}
        {p.hasEvents && p.ops && (
          <button type="button" className="btn-neutral btn-sm whitespace-nowrap" onClick={() => show("correct")}>{p.compact ? "Correct" : "Correct a count"}</button>
        )}
        {p.ops && p.agreedParts.length > 0 && (
          <button type="button" className="btn-neutral btn-sm whitespace-nowrap" onClick={() => show("agreed")}>{p.compact ? "Edit agreed" : "Correct the agreed spares"}</button>
        )}
      </div>
      )}

      <Modal
        open={open === "agreed"}
        onClose={() => setOpen(null)}
        title={`Agreed spare lights${of}`}
        description="The number of spare lights the contract says FirsThing keeps at the society — not the lights installed. Changing it updates the contract's terms in force and the accepted offer; it never changes a bill."
        footer={
          <button
            type="button"
            className="btn-primary"
            disabled={pending}
            onClick={() =>
              submit(() =>
                correctAgreedSpares({
                  societyId: p.societyId,
                  parts: p.agreedParts.map((x) => ({ contractId: x.contractId, count: Number(parts[x.contractId] ?? x.count) })),
                  reason: agreedReason,
                }),
              )
            }
          >
            Save
          </button>
        }
      >
        <div className="flex flex-col gap-3">
          {p.agreedParts.map((x) => (
            <label key={x.contractId} className="flex flex-col gap-1.5">
              <span className="lbl">{p.agreedParts.length > 1 ? `Agreed spares · ${x.label}` : "Agreed spares"}</span>
              <input
                inputMode="numeric"
                className="field num"
                value={parts[x.contractId] ?? ""}
                onChange={(e) => setParts((s) => ({ ...s, [x.contractId]: e.target.value.replace(/\D/g, "") }))}
              />
              <span className="text-[12.5px] text-[var(--text-subtle)]">{x.count.toLocaleString("en-IN")} on record now.</span>
            </label>
          ))}
          <label className="flex flex-col gap-1.5"><span className="lbl">Why</span><input className="field" value={agreedReason} onChange={(e) => setAgreedReason(e.target.value)} placeholder="e.g. the agreement gives 50 spares; 1,200 was the light count" /></label>
          {err}
        </div>
      </Modal>

      <Modal
        open={open === "opening"}
        onClose={() => setOpen(null)}
        title={`Spares at the society${of}`}
        description="How many working spare lights are at the society now — usually the agreed number handed over at installation."
        footer={<button type="button" className="btn-primary" disabled={pending} onClick={() => submit(() => setOpeningBalance({ societyId: p.societyId, count: Number(count), date, note }))}>Save</button>}
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5"><span className="lbl">Working spares</span><input inputMode="numeric" className="field num" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))} /></label>
          <label className="flex flex-col gap-1.5"><span className="lbl">Handed over on</span><input type="date" className="field" value={date} max={p.today} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="flex flex-col gap-1.5"><span className="lbl">Note (optional)</span><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. counted at the November visit" /></label>
          {err}
        </div>
      </Modal>

      <Modal
        open={open === "correct"}
        onClose={() => setOpen(null)}
        title={`Correct the count${of}`}
        description="Enter what is really at the society. The difference is recorded as a correction with your reason; nothing earlier is changed."
        footer={<button type="button" className="btn-primary" disabled={pending} onClick={() => submit(() => correctCounts({ societyId: p.societyId, working: Number(working), faulty: Number(faulty), reason }))}>Save the correction</button>}
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5"><span className="lbl">Working spares</span><input inputMode="numeric" className="field num" value={working} onChange={(e) => setWorking(e.target.value.replace(/\D/g, ""))} /></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Faulty, to collect</span><input inputMode="numeric" className="field num" value={faulty} onChange={(e) => setFaulty(e.target.value.replace(/\D/g, ""))} /></label>
          </div>
          <label className="flex flex-col gap-1.5"><span className="lbl">Why</span><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. counted at the visit, 2 were missing" /></label>
          {err}
        </div>
      </Modal>

      <Modal
        open={open === "swap"}
        onClose={() => setOpen(null)}
        title={`Record a swap${of}`}
        description="When the society tells you by phone or WhatsApp instead of on the portal."
        footer={<button type="button" className="btn-primary" disabled={pending} onClick={() => submit(() => recordSwapForSociety({ societyId: p.societyId, count: Number(swapCount), date, area, replacedBy, note }))}>Record it</button>}
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5"><span className="lbl">How many lights they replaced</span><input inputMode="numeric" className="field num" value={swapCount} onChange={(e) => setSwapCount(e.target.value.replace(/\D/g, ""))} /><span className="text-[12.5px] text-[var(--text-subtle)]">{p.working} working spares on record.</span></label>
          <label className="flex flex-col gap-1.5"><span className="lbl">When</span><input type="date" className="field" value={date} max={p.today} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="flex flex-col gap-1.5"><span className="lbl">Where (optional)</span><input className="field" value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Tower B basement" /></label>
          <label className="flex flex-col gap-1.5"><span className="lbl">Who replaced them (optional)</span><input className="field" value={replacedBy} onChange={(e) => setReplacedBy(e.target.value)} placeholder="e.g. society electrician" /></label>
          {err}
        </div>
      </Modal>
    </>
  );
}
