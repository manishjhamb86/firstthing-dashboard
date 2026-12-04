"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/ui";
import { saveDuesSettings } from "./actions";

export function DuesForm({ monthsBeforeHold, daysToTerminate, startsOn, canEdit }: { monthsBeforeHold: number; daysToTerminate: number; startsOn: string; canEdit: boolean }) {
  const router = useRouter();
  const [months, setMonths] = useState(String(monthsBeforeHold));
  const [days, setDays] = useState(String(daysToTerminate));
  const [start, setStart] = useState(startsOn);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [pending, run] = useTransition();
  const dirty = months !== String(monthsBeforeHold) || days !== String(daysToTerminate) || start !== startsOn;
  return (
    <form
      className="card flex max-w-xl flex-col gap-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveDuesSettings({ monthsBeforeHold: Number(months), daysToTerminate: Number(days), startsOn: start, reason });
          if ("error" in r && r.error) return setMsg({ ok: false, text: r.error });
          setMsg({ ok: true, text: "Saved — the next sweep applies them." });
          setReason("");
          router.refresh();
        });
      }}
    >
      <Field label="Unpaid bills in a row before a hold" htmlFor="d-months" hint="When this many bills in a row are unpaid past their due date, the society's account goes on hold.">
        <input id="d-months" className="field" type="number" min={1} max={12} value={months} onChange={(e) => setMonths(e.target.value)} disabled={!canEdit} />
      </Field>
      <Field label="Days from hold to termination" htmlFor="d-days" hint="The portal names this date; when it passes unpaid, operations is told to terminate.">
        <input id="d-days" className="field" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} disabled={!canEdit} />
      </Field>
      <Field label="Count bills falling due from" htmlFor="d-start" hint="Bills that fell due earlier never bring a late fee or a hold.">
        <input id="d-start" className="field" type="date" value={start} onChange={(e) => setStart(e.target.value)} disabled={!canEdit} />
      </Field>
      {canEdit && (
        <>
          <Field label="Why" htmlFor="d-reason">
            <input id="d-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-primary" disabled={pending || !dirty}>{pending ? "Saving…" : "Save"}</button>
            {msg && <span className="text-[13px]" style={{ color: msg.ok ? "var(--ok-fg)" : "var(--bad-fg)" }}>{msg.text}</span>}
          </div>
        </>
      )}
    </form>
  );
}
