"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/modal";
import { correctCounts, recordSwapForSociety, setOpeningBalance } from "@/app/admin/spare-lights/actions";

type Which = null | "opening" | "correct" | "swap";

/** The society tab's three acts: set what's there, correct a count, record a swap the society reported another way. */
export function SpareForms(p: { societyId: string; hasEvents: boolean; working: number; faulty: number; agreed: number | null; today: string; ops: boolean; mayDo: boolean }) {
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

  function show(w: Which) {
    setError(null);
    setOpen(w);
  }

  function submit(fn: () => Promise<{ error?: string }>) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (r.error) return setError(r.error);
      setOpen(null);
      router.refresh();
    });
  }

  const err = error && <p role="alert" className="text-[13.5px]" style={{ color: "var(--bad-fg)" }}>{error}</p>;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {!p.hasEvents && p.ops && (
          <button type="button" className="btn-primary btn-sm" onClick={() => show("opening")}>Set what&apos;s there</button>
        )}
        {!p.hasEvents && !p.ops && <p className="text-[13px] text-[var(--text-muted)]">Operations sets the spares at the society to start the record.</p>}
        {p.hasEvents && p.mayDo && (
          <button type="button" className="btn-neutral btn-sm" onClick={() => show("swap")}>Record a swap for them</button>
        )}
        {p.hasEvents && p.ops && (
          <button type="button" className="btn-neutral btn-sm" onClick={() => show("correct")}>Correct a count</button>
        )}
      </div>

      <Modal
        open={open === "opening"}
        onClose={() => setOpen(null)}
        title="Spares at the society"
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
        title="Correct the count"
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
        title="Record a swap for the society"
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
