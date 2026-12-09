"use client";

// Record or void a dated change to fittings kept on the circuit (2026-12-09).
// The change applies from its date on; days before it keep the old draw.

import { useState, useTransition } from "react";
import { ErrorText, Field } from "@/components/ui";
import { Modal } from "@/components/modal";
import { recordKeptFittingChange, voidKeptFittingChange } from "./kept-change-actions";

export type KeptChangeDTO = {
  id: string;
  /** DD-MM-YYYY, already formatted. */
  from: string;
  count: number;
  wattage: number;
  hoursPerDay: number;
  note: string;
  by: string;
  voided: { at: string; by: string; reason: string } | null;
};

const kwh = (c: { count: number; wattage: number; hoursPerDay: number }) => (c.count * c.wattage * c.hoursPerDay) / 1000;

/** The change history under a kept line. Void is offered only to the operations lead. */
export function KeptChangeList({ changes, canAct }: { changes: KeptChangeDTO[]; canAct: boolean }) {
  if (changes.length === 0) return null;
  return (
    <ul className="mt-1 space-y-1 text-xs">
      {changes.map((c) => (
        <li key={c.id} className={c.voided ? "line-through opacity-60" : ""}>
          From {c.from}: {c.count} × {c.wattage} W × {c.hoursPerDay} h = {kwh(c).toFixed(2)} kWh/day — {c.note} ({c.by})
          {c.voided ? (
            <span className="no-underline"> · voided {c.voided.at} by {c.voided.by}: {c.voided.reason}</span>
          ) : (
            canAct && <VoidKeptChange change={c} />
          )}
        </li>
      ))}
    </ul>
  );
}

function VoidKeptChange({ change }: { change: KeptChangeDTO }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();
  function save() {
    start(async () => {
      const r = await voidKeptFittingChange({ changeId: change.id, reason });
      if ("error" in r) setError(r.error);
      else setOpen(false);
    });
  }
  return (
    <>
      {" "}
      <button type="button" className="btn-ghost text-xs" onClick={() => { setReason(""); setError(undefined); setOpen(true); }}>
        Void
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Void the change from ${change.from}`}
        description="The kept fittings go back to what they were before this change, for every day from its date. The record stays, struck through, with your reason."
        footer={
          <>
            <button type="button" onClick={save} disabled={pending || reason.trim() === ""} className="btn-primary">
              {pending ? "Voiding…" : "Void the change"}
            </button>
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn-ghost">
              Cancel
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Why it is wrong" htmlFor={`kv-${change.id}`}>
            <input id={`kv-${change.id}`} value={reason} onChange={(e) => setReason(e.target.value)} disabled={pending} className="field" />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
        </div>
      </Modal>
    </>
  );
}

/** "Record a change" on a kept line: date, new count, wattage, hours and why. */
export function RecordKeptChange({
  line,
}: {
  line: { id: string; deviceTypeName: string; count: number; wattage: number; hoursPerDay: number };
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [count, setCount] = useState(String(line.count));
  const [wattage, setWattage] = useState(String(line.wattage));
  const [hours, setHours] = useState(String(line.hoursPerDay));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();
  const before = kwh(line);
  const after = kwh({ count: Number(count) || 0, wattage: Number(wattage) || 0, hoursPerDay: Number(hours) || 0 });
  function save() {
    start(async () => {
      const r = await recordKeptFittingChange({
        lineId: line.id,
        effectiveDate: date,
        count: Number(count),
        wattage: Number(wattage),
        hoursPerDay: Number(hours),
        note,
      });
      if ("error" in r) setError(r.error);
      else setOpen(false);
    });
  }
  return (
    <>
      <button
        type="button"
        className="btn-ghost text-xs"
        onClick={() => {
          setDate("");
          setCount(String(line.count));
          setWattage(String(line.wattage));
          setHours(String(line.hoursPerDay));
          setNote("");
          setError(undefined);
          setOpen(true);
        }}
      >
        Record a change
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Change to the kept ${line.deviceTypeName}`}
        description="For fittings that really changed on the circuit — more or fewer, or a different wattage. From that date the saving uses the new draw; every day before it keeps the old one. For a count typed wrong, use Correct count instead."
        footer={
          <>
            <button type="button" onClick={save} disabled={pending || date === "" || note.trim() === ""} className="btn-primary">
              {pending ? "Saving…" : "Record the change"}
            </button>
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn-ghost">
              Cancel
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Changed on" htmlFor={`kd-${line.id}`}>
            <input id={`kd-${line.id}`} type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={pending} className="field" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Count now" htmlFor={`kc-${line.id}`}>
              <input id={`kc-${line.id}`} type="number" min={0} value={count} onChange={(e) => setCount(e.target.value)} disabled={pending} className="field" />
            </Field>
            <Field label="Watts each" htmlFor={`kw-${line.id}`}>
              <input id={`kw-${line.id}`} type="number" min={1} step="any" value={wattage} onChange={(e) => setWattage(e.target.value)} disabled={pending} className="field" />
            </Field>
            <Field label="Hours a day" htmlFor={`kh-${line.id}`}>
              <input id={`kh-${line.id}`} type="number" min={1} max={24} step="any" value={hours} onChange={(e) => setHours(e.target.value)} disabled={pending} className="field" />
            </Field>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            Was {line.count} × {line.wattage} W × {line.hoursPerDay} h = {before.toFixed(2)} kWh/day. Becomes {after.toFixed(2)} kWh/day — the before figure moves by{" "}
            {after - before >= 0 ? "+" : "−"}
            {Math.abs(after - before).toFixed(2)} kWh/day from that date.
          </p>
          <Field label="What changed and how you know" htmlFor={`kn-${line.id}`}>
            <input id={`kn-${line.id}`} value={note} onChange={(e) => setNote(e.target.value)} disabled={pending} className="field" placeholder="e.g. Society replaced the 9 ramp lights with 5 × 24 W" />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
        </div>
      </Modal>
    </>
  );
}
