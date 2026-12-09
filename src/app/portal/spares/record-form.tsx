"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordReplacedLights } from "./actions";

/** "Record lights we replaced": a count up to the working spares, the date, and optionally where and who. */
export function RecordReplacedForm({ working, today }: { working: number; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(1);
  const [date, setDate] = useState(today);
  const [area, setArea] = useState("");
  const [replacedBy, setReplacedBy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (working <= 0) {
    return <p className="text-[13.5px] text-[var(--text-muted)]">No working spares left to record. FirsThing has been told and will bring fresh ones.</p>;
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-2">
        {saved && <p role="status" className="rounded-[var(--r-sm)] border p-3 text-[13.5px]" style={{ background: "var(--ok-bg)", borderColor: "var(--ok-line)", color: "var(--ok-fg)" }}>{saved}</p>}
        <button type="button" className="btn-primary min-h-12 text-[15px]" onClick={() => { setOpen(true); setSaved(null); setError(null); }}>
          Record lights we replaced
        </button>
      </div>
    );
  }

  function save() {
    setError(null);
    start(async () => {
      const r = await recordReplacedLights({ count, date, area, replacedBy });
      if (r.error) return setError(r.error);
      setSaved(`Recorded — ${count} light${count === 1 ? "" : "s"} replaced. FirsThing has been told and will bring fresh ones.`);
      setOpen(false);
      setCount(1);
      setArea("");
      setReplacedBy("");
      router.refresh();
    });
  }

  const step = "h-12 w-12 shrink-0 rounded-[var(--r-sm)] border text-[22px]";
  return (
    <section className="card flex flex-col gap-4 p-5" aria-label="Record lights we replaced">
      <h2 className="text-[15px] font-semibold">Record lights we replaced</h2>
      <p className="text-[13px] text-[var(--text-muted)]">How many faulty lights did you take down and replace with your spares? We&apos;ll bring the same number of fresh ones and take the faulty ones away.</p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="spare-count" className="lbl">How many</label>
        <div className="flex items-center gap-3">
          <button type="button" className={step} style={{ borderColor: "var(--field-border)", background: "var(--surface)" }} aria-label="One fewer" onClick={() => setCount((c) => Math.max(1, c - 1))}>−</button>
          <input
            id="spare-count"
            inputMode="numeric"
            className="field num h-12 min-w-0 flex-1 text-center text-[24px] font-semibold"
            value={count}
            onChange={(e) => setCount(Math.min(working, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)))}
          />
          <button type="button" className={step} style={{ borderColor: "var(--field-border)", background: "var(--surface)" }} aria-label="One more" onClick={() => setCount((c) => Math.min(working, c + 1))}>+</button>
        </div>
        <span className="text-[12.5px] text-[var(--text-subtle)]">You have {working} working spare{working === 1 ? "" : "s"}, so up to {working}.</span>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="lbl">When</span>
        <input type="date" className="field" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="lbl">Where were they? (optional)</span>
        <input className="field" value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Tower B basement" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="lbl">Who replaced them? (optional)</span>
        <input className="field" value={replacedBy} onChange={(e) => setReplacedBy(e.target.value)} placeholder="e.g. society electrician" />
      </label>
      <div className="rounded-[var(--r-sm)] bg-[var(--surface-sunken)] p-3 text-[13.5px]">
        After this: <span className="num font-semibold">{working - count}</span> working spare{working - count === 1 ? "" : "s"} left.
      </div>
      {error && <p role="alert" className="text-[13.5px]" style={{ color: "var(--bad-fg)" }}>{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary min-h-12 flex-1 text-[15px]" disabled={pending} onClick={save}>
          {pending ? "Saving…" : `Record ${count} replaced`}
        </button>
        <button type="button" className="btn-neutral min-h-12" disabled={pending} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </section>
  );
}
