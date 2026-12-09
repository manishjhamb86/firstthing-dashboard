"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileDrop } from "@/components/file-drop";
import { Modal } from "@/components/modal";
import { cancelExchange, closeExchange, getSignedGatePassUploadUrl, handOverExchange, takeExchange } from "../actions";

type Props = {
  exchangeId: string;
  status: "open" | "taken";
  plannedGive: number;
  faultyBefore: number;
  takenById: string | null;
  visitOn: string;
  today: string;
  meId: string;
  mayDo: boolean;
  ops: boolean;
  people: { id: string; name: string }[];
  reasons: { value: string; label: string; writeOff: boolean }[];
};

/** Take the exchange, hand it over, or record the visit with the signed gate pass. */
export function ExchangeActions(p: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [visitOn, setVisitOn] = useState(p.status === "open" ? p.today : p.visitOn);

  // Recording the visit.
  const [given, setGiven] = useState(String(p.plannedGive));
  const [collected, setCollected] = useState(String(p.faultyBefore));
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [visitedOn, setVisitedOn] = useState(p.today);
  const [file, setFile] = useState<File | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Hand over / cancel.
  const [handTo, setHandTo] = useState("");
  const [handOpen, setHandOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const holds = p.takenById === p.meId;
  const collectedN = Number(collected);
  const short = Number.isFinite(collectedN) && collectedN < p.faultyBefore;
  const chosen = p.reasons.find((r) => r.value === reason);

  function run(fn: () => Promise<{ error?: string } | void>, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (r && r.error) return setError(r.error);
      after?.();
      router.refresh();
    });
  }

  function take() {
    run(() => takeExchange({ exchangeId: p.exchangeId, visitOn }));
  }

  function close() {
    if (!file) return setError("Choose the photo or scan of the signed gate pass.");
    setError(null);
    start(async () => {
      const contentType = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg");
      const ps = await getSignedGatePassUploadUrl({ exchangeId: p.exchangeId, fileName: file.name, contentType, visitedOn });
      if ("error" in ps) return setError(ps.error);
      const put = await fetch(ps.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": contentType } }).catch(() => null);
      if (!put?.ok) return setError("The upload did not go through — check the connection and try again.");
      const r = await closeExchange({
        exchangeId: p.exchangeId,
        given: Number(given),
        collected: Number(collected),
        shortReason: short ? reason : "",
        shortNote: note,
        visitedOn,
        signedKey: ps.key,
        signedFileName: file.name,
      });
      if (r.error) return setError(r.error);
      setDone(r.reopenedId ? "Visit closed. The faulty lights still at the society have a new exchange open for collection." : "Visit closed and the signed gate pass filed.");
      router.refresh();
    });
  }

  if (!p.mayDo) {
    return (
      <p className="text-[13.5px] text-[var(--text-muted)]">
        {p.status === "open" ? "Waiting for someone in the field team or operations to take it." : "Taken — the person holding it records the visit here."}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {p.status === "open" ? (
        <div className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">Take this exchange</h2>
          <p className="text-[13.5px] text-[var(--text-muted)]">
            You&apos;ll carry the working lights and bring back the faulty ones. It becomes your task, due on the visit day.
          </p>
          <label className="flex flex-col gap-1.5">
            <span className="lbl">Visit on</span>
            <input type="date" className="field field-auto" value={visitOn} min={p.today} onChange={(e) => setVisitOn(e.target.value)} />
          </label>
          <button type="button" className="btn-primary self-start" disabled={pending || !visitOn} onClick={take}>
            {pending ? "Taking…" : "Take it"}
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <h2 className="text-[15px] font-semibold">Record the visit</h2>
            <ol className="list-decimal space-y-1 pl-5 text-[13.5px] text-[var(--text-muted)]">
              <li>Print the gate pass and take it with you.</li>
              <li>Hand over the working lights, count back the faulty ones, and have the society sign and stamp.</li>
              <li>Enter what actually changed hands and upload a photo or scan of the signed pass.</li>
            </ol>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5">
                <span className="lbl">Working lights given</span>
                <input inputMode="numeric" className="field num" value={given} onChange={(e) => setGiven(e.target.value.replace(/\D/g, ""))} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="lbl">Faulty lights collected</span>
                <input inputMode="numeric" className="field num" value={collected} onChange={(e) => setCollected(e.target.value.replace(/\D/g, ""))} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="lbl">Visit date</span>
                <input type="date" className="field" value={visitedOn} max={p.today} onChange={(e) => setVisitedOn(e.target.value)} />
              </label>
            </div>
            {short && (
              <div className="flex flex-col gap-2 rounded-[var(--r-sm)] border p-3" style={{ background: "var(--warn-bg)", borderColor: "var(--warn-line)" }}>
                <p className="text-[13.5px] font-semibold" style={{ color: "var(--warn-fg)" }}>
                  {p.faultyBefore - collectedN} fewer faulty light{p.faultyBefore - collectedN === 1 ? "" : "s"} than are on record at the society
                </p>
                <label className="flex flex-col gap-1.5">
                  <span className="lbl">Why?</span>
                  <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="">Choose…</option>
                    {p.reasons.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="lbl">Note{chosen?.writeOff ? "" : " (optional)"}</span>
                  <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened" />
                </label>
              </div>
            )}
            <FileDrop
              id={`gate-pass-${p.exchangeId}`}
              accept="image/*,application/pdf"
              files={file ? [file] : []}
              onFiles={(f) => setFile(f[0] ?? null)}
              hint="Photo or PDF scan of the signed gate pass"
              disabled={pending}
              ariaLabel="Signed gate pass"
            />
            <button type="button" className="btn-primary self-start" disabled={pending} onClick={close}>
              {pending ? "Saving…" : "Close the visit"}
            </button>
            {done && <p role="status" className="text-[13.5px]" style={{ color: "var(--ok-fg)" }}>{done}</p>}
          </div>
          {(holds || p.ops) && (
            <button type="button" className="text-left text-[13px] font-semibold underline" style={{ color: "var(--accent)" }} onClick={() => setHandOpen(true)}>
              Hand it to someone else or move the visit day
            </button>
          )}
        </>
      )}

      {error && <p role="alert" className="text-[13.5px]" style={{ color: "var(--bad-fg)" }}>{error}</p>}

      {p.ops && (
        <button type="button" className="btn-danger btn-sm self-start" onClick={() => setCancelOpen(true)}>
          Cancel this exchange
        </button>
      )}

      <Modal
        open={handOpen}
        onClose={() => setHandOpen(false)}
        title="Hand over the exchange"
        footer={
          <button type="button" className="btn-primary" disabled={pending || !handTo} onClick={() => run(() => handOverExchange({ exchangeId: p.exchangeId, toId: handTo, visitOn }), () => setHandOpen(false))}>
            Save
          </button>
        }
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="lbl">Who will do it</span>
            <select className="field" value={handTo} onChange={(e) => setHandTo(e.target.value)}>
              <option value="">Choose…</option>
              {p.people.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="lbl">Visit on</span>
            <input type="date" className="field" value={visitOn} onChange={(e) => setVisitOn(e.target.value)} />
          </label>
        </div>
      </Modal>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this exchange?"
        footer={
          <button type="button" className="btn-tone-bad" disabled={pending || !cancelReason.trim()} onClick={() => run(() => cancelExchange({ exchangeId: p.exchangeId, reason: cancelReason }), () => setCancelOpen(false))}>
            Cancel the exchange
          </button>
        }
      >
        <p className="mb-3 text-[13.5px] text-[var(--text-muted)]">The spare counts stay as they are. If faulty lights are still at the society, correct the count or record a new swap to open another exchange.</p>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Why</span>
          <input className="field" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
        </label>
      </Modal>
    </div>
  );
}
