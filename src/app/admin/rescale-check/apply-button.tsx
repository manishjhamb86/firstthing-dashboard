"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { applyDemoSavingsRecompute, applyRescaleRecompute } from "@/app/admin/societies/[id]/circuits/[circuitId]/rescale-actions";

export function ApplyRecomputeButton({ eventId, circuitId }: { eventId?: string; circuitId?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        className="btn-primary whitespace-nowrap"
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              const r = eventId ? await applyRescaleRecompute(eventId) : await applyDemoSavingsRecompute(circuitId!);
              setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: r.message ?? "Applied." });
              if (!r.error) router.refresh();
            } catch {
              setMsg({ ok: false, text: "Something went wrong — reload and try again." });
            }
          })
        }
      >
        {pending ? "Applying…" : "Apply corrected figure"}
      </button>
      {msg && <span className={`max-w-[260px] text-[12px] ${msg.ok ? "text-[var(--ok-fg)]" : "text-[var(--bad-fg)]"}`}>{msg.text}</span>}
    </div>
  );
}
