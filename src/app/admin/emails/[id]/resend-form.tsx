"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Modal } from "@/components/modal";
import { resendEmail } from "../actions";

/** Pick who gets it again, confirm, send (2026-12-01). */
export function ResendForm({ id, options, blocked }: { id: string; options: { email: string; label: string; checked: boolean }[]; blocked: string | null }) {
  const router = useRouter();
  const [on, setOn] = useState<Record<string, boolean>>(Object.fromEntries(options.map((o) => [o.email, o.checked])));
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, start] = useTransition();
  const chosen = options.filter((o) => on[o.email]).map((o) => o.email);
  if (blocked) return <p className="text-[13.5px] text-[var(--text-muted)]">{blocked}</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] text-[var(--text-muted)]">The same subject, message and attachments.</p>
      {options.map((o) => (
        <label key={o.email} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-[var(--r-md)] border border-[var(--field-border)] px-3 py-1.5 text-[13.5px]">
          <input type="checkbox" className="h-[18px] w-[18px]" checked={!!on[o.email]} onChange={() => setOn({ ...on, [o.email]: !on[o.email] })} />
          <span>{o.email}<br /><span className="text-[12px] text-[var(--text-muted)]">{o.label}</span></span>
        </label>
      ))}
      {error && <p className="text-[13px]" style={{ color: "var(--bad-fg)" }}>{error}</p>}
      {done && <p className="text-[13px]" style={{ color: "var(--ok-fg)" }}>{done}</p>}
      <button type="button" className="btn-primary" disabled={chosen.length === 0 || pending} onClick={() => { setError(undefined); setDone(undefined); setConfirm(true); }}>
        Resend to {chosen.length} {chosen.length === 1 ? "person" : "people"}
      </button>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Send this email again?"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setConfirm(false)}>Cancel</button>
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await resendEmail(id, chosen);
                  setConfirm(false);
                  if (r.error) setError(r.error);
                  else { setDone(`Sent again to ${chosen.join(", ")}.`); router.refresh(); }
                })
              }
            >
              {pending ? "Sending…" : "Send now"}
            </button>
          </>
        }
      >
        <p className="text-[14px]">It goes to:</p>
        <ul className="mt-2 list-disc pl-5 text-[14px]">{chosen.map((e) => <li key={e}>{e}</li>)}</ul>
      </Modal>
    </div>
  );
}
