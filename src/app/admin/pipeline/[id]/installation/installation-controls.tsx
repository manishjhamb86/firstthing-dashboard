"use client";

import { FileDrop } from "@/components/file-drop";
import { formatDate } from "@/lib/format-date";
import { useState, useTransition } from "react";
import type { BlockerType } from "@prisma/client";
import { ErrorText, Field } from "@/components/ui";
import { Modal } from "@/components/modal";
import { uploadFileToS3 } from "@/lib/upload-to-s3";
import { prorateFirstMonth } from "@/lib/billing-start";
import { BLOCKER_TYPE_LABEL } from "@/lib/status-maps";
import {
  addPlannedDay,
  signPhase,
  changeOnlooker,
  correctPhase,
  attachSignedCertificate,
  moveDayToPreviousPhase,
  reopenInstallation,
  removePhase,
  correctBatchDates,
  correctBatchInstalledCount,
  correctBatchPhotos,
  correctCertificateDate,
  correctContractedLightCount,
  correctPlannedDayCount,
  correctPlannedDayDate,
  deletePlannedDay,
  raiseBlocker,
  recordKeptOutcome,
  reopenBatch,
  resolveBlocker,
  signCompletionCertificate,
  skipReviewGate,
  startBatch,
  submitBatch,
  setUpInstallationProject,
  waiveBlocker,
  type PlannedDayInput,
} from "./actions";

// Every form here uses controlled inputs. That is not a style preference in
// this codebase: React 19 resets uncontrolled fields after *every* submission,
// success or failure, and combined with HTML5 `required` the browser then
// silently blocks the retry — the bug PROJECT_CONTEXT.md records against
// new-society-form.tsx and login-form.tsx.

type Account = { id: string; name: string | null; email: string; portalAuthority: string | null };

export function ProjectSetupForm({
  pipelineId,
  societyName,
  surveyedLightCount,
  alreadyInstalledCount,
  accounts,
  initial,
}: {
  pipelineId: string;
  societyName: string;
  surveyedLightCount: number;
  /** Lights already replaced on this deal's own demo circuit(s) — real work,
   *  already done, shown as its own line rather than silently subtracted
   *  from the contracted scope (2026-10-17, user-asked, then corrected:
   *  the contracted figure is the true agreed total and stays as the
   *  survey found it; the demo's own lights are a VISIBLE part of that
   *  total, not a reduction of it). */
  alreadyInstalledCount: number;
  accounts: Account[];
  initial?: { contractedLightCount: number; scopeVarianceNote: string; onlookerId: string; days: PlannedDayInput[] };
}) {
  const [contracted, setContracted] = useState(String(initial?.contractedLightCount ?? surveyedLightCount));
  const [variance, setVariance] = useState(initial?.scopeVarianceNote ?? "");
  const [onlookerId, setOnlookerId] = useState(initial?.onlookerId ?? "");
  const [days, setDays] = useState<PlannedDayInput[]>(
    initial?.days ?? [
      { day: 1, plannedDate: "", startTime: "09:00", areaKey: "", plannedCount: 0, assignedToId: null },
    ],
  );
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  const plannedTotal = days.reduce((n, d) => n + (Number(d.plannedCount) || 0), 0);
  const accountedTotal = plannedTotal + alreadyInstalledCount;
  const contractedNum = Number(contracted) || 0;
  const reconciles = accountedTotal === contractedNum;
  // What's left to plan day-by-day, for the hint only — Contracted itself
  // stays the true agreed total (the survey's own count), never silently
  // reduced by what the demo already did (2026-10-17, user-corrected: the
  // first cut subtracted this from Contracted; the demo's lights are shown
  // as their own visible line in the plan instead, see accountedTotal above).
  const stillToPlan = Math.max(0, surveyedLightCount - alreadyInstalledCount);

  function setDay(i: number, patch: Partial<PlannedDayInput>) {
    setDays((prev) => prev.map((d, j) => (i === j ? { ...d, ...patch } : d)));
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const r = await setUpInstallationProject(pipelineId, {
            contractedLightCount: contractedNum,
            scopeVarianceNote: variance,
            onlookerId,
            days: days.map((d) => ({ ...d, plannedCount: Number(d.plannedCount) || 0 })),
          });
          setError(r?.error);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Contracted light count"
          htmlFor="contracted-count"
          hint={
            alreadyInstalledCount > 0
              ? `The survey found ${surveyedLightCount}; ${alreadyInstalledCount} were already installed on the demo circuit, so the day-by-day plan below needs to cover ${stillToPlan}.`
              : `The survey found ${surveyedLightCount}.`
          }
        >
          <input
            id="contracted-count"
            className="field"
            type="number"
            min={1}
            value={contracted}
            onChange={(e) => setContracted(e.target.value)}
            required
          />
        </Field>
        <Field
          label="Society onlooker"
          htmlFor="onlooker-select"
          hint="Reviews each day's work. The gate cannot run without one."
        >
          <select id="onlooker-select" className="field" value={onlookerId} onChange={(e) => setOnlookerId(e.target.value)} required>
            <option value="">Choose an account…</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name ?? a.email} — {a.portalAuthority?.replace("_", "-")}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {contractedNum !== surveyedLightCount && (
        <Field
          label="Why the contracted scope differs from the survey"
          htmlFor="scope-variance"
          hint="Recorded against the project. The survey itself stays as it is — it is the record of what exists."
        >
          <textarea
            id="scope-variance"
            className="field"
            rows={2}
            value={variance}
            onChange={(e) => setVariance(e.target.value)}
            placeholder=""
          />
        </Field>
      )}

      <div>
        <p className="lbl mb-2">Day-by-day plan for {societyName}</p>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Day</th>
                <th>Date</th>
                <th>Crew start</th>
                <th>Area</th>
                <th>Planned lights</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={i}>
                  <td className="num">{d.day}</td>
                  <td>
                    <input
                      className="field field-auto"
                      type="date"
                      value={d.plannedDate}
                      onChange={(e) => setDay(i, { plannedDate: e.target.value })}
                      required
                      aria-label={`Day ${d.day} date`}
                    />
                  </td>
                  <td>
                    <input
                      className="field field-auto"
                      type="time"
                      value={d.startTime}
                      onChange={(e) => setDay(i, { startTime: e.target.value })}
                      required
                      aria-label={`Day ${d.day} start time`}
                    />
                  </td>
                  <td>
                    <input
                      className="field field-auto"
                      value={d.areaKey}
                      onChange={(e) => setDay(i, { areaKey: e.target.value })}
                      required
                      aria-label={`Day ${d.day} area`}
                    />
                  </td>
                  <td>
                    <input
                      className="field field-auto num"
                      type="number"
                      min={0}
                      value={d.plannedCount}
                      onChange={(e) => setDay(i, { plannedCount: Number(e.target.value) })}
                      required
                      aria-label={`Day ${d.day} planned count`}
                    />
                  </td>
                  <td>
                    {days.length > 1 && (
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => setDays((prev) => prev.filter((_, j) => j !== i).map((x, j) => ({ ...x, day: j + 1 })))}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() =>
              setDays((prev) => [
                ...prev,
                { day: prev.length + 1, plannedDate: "", startTime: "09:00", areaKey: "", plannedCount: 0, assignedToId: null },
              ])
            }
          >
            Add a day
          </button>
          <span className={`text-sm ${reconciles ? "text-[var(--text-muted)]" : "text-[var(--bad-fg)]"}`}>
            {alreadyInstalledCount > 0
              ? `${plannedTotal} planned + ${alreadyInstalledCount} already installed on the demo circuit = ${accountedTotal}`
              : `${plannedTotal} planned`}{" "}
            against {contractedNum} contracted
            {reconciles ? " — reconciled" : " — these must match before publishing"}
          </span>
        </div>
      </div>

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Publishing…" : "Publish the plan"}
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}

export function StartBatchButton({ pipelineId, plannedDayId }: { pipelineId: string; plannedDayId: string }) {
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  return (
    <span>
      <button
        type="button"
        className="btn-secondary btn-sm"
        disabled={pending}
        onClick={() => startTransition(async () => setError((await startBatch(pipelineId, plannedDayId)).error))}
      >
        {pending ? "Opening…" : "Start this day"}
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </span>
  );
}

export function BatchCaptureForm({
  pipelineId,
  batchId,
  societyName,
  plannedCount,
  isOldRecord,
  plannedDate,
  today,
}: {
  pipelineId: string;
  batchId: string;
  societyName: string;
  plannedCount: number;
  /** The planned day is already past — photos may be waived with a reason. */
  isOldRecord: boolean;
  /** The planned day, YYYY-MM-DD — what an old record's work date starts at. */
  plannedDate: string | null;
  /** Today, YYYY-MM-DD, from the server so the default cannot drift at hydration. */
  today: string;
}) {
  const [installed, setInstalled] = useState(String(plannedCount));
  const [workedOn, setWorkedOn] = useState(isOldRecord && plannedDate ? plannedDate : today);
  const [noPhotos, setNoPhotos] = useState(false);
  const [waivedReason, setWaivedReason] = useState("");
  const [removed, setRemoved] = useState("0");
  const [skipped, setSkipped] = useState("0");
  const [skippedReason, setSkippedReason] = useState("");
  const [location, setLocation] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const busy = uploading || pending;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        setUploading(true);
        void (async () => {
          try {
            const keys: string[] = [];
            for (const [i, f] of files.entries()) {
              keys.push(
                await uploadFileToS3(f, {
                  society: societyName,
                  // INV-04 — the period is an explicit selection everywhere
                  // else; a batch photo's period is the day it documents,
                  // which the batch itself already fixes.
                  month: new Date().toISOString().slice(0, 7),
                  docType: "installationBatch",
                  dateLabel: new Date().toISOString().slice(0, 10),
                  identifier: `${batchId.slice(-6)}-${i + 1}`,
                }),
              );
            }
            setUploading(false);
            startTransition(async () => {
              const r = await submitBatch(pipelineId, batchId, {
                installedCount: Number(installed) || 0,
                removedFittingsCount: Number(removed) || 0,
                skippedCount: Number(skipped) || 0,
                skippedReason,
                locationDetail: location,
                photoKeys: keys,
                photosWaivedReason: noPhotos ? waivedReason : undefined,
                workedOn,
              });
              setError(r?.error);
            });
          } catch (err) {
            setUploading(false);
            setError(err instanceof Error ? err.message : "Photo upload failed.");
          }
        })();
      }}
    >
      <Field label="Date of the work" htmlFor="batch-worked-on" hint={isOldRecord ? "The day the work was done — this day is being recorded after the fact." : "The day the work was done."}>
        <input id="batch-worked-on" className="field field-auto" type="date" max={today} value={workedOn} onChange={(e) => setWorkedOn(e.target.value)} required />
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Fittings installed" htmlFor="installed-count" hint={`Today's target is ${plannedCount}.`}>
          <input id="installed-count" className="field num" type="number" min={0} value={installed} onChange={(e) => setInstalled(e.target.value)} required />
        </Field>
        <Field label="Old fittings taken away" hint="Reconciles against the outbound gate pass.">
          <input className="field num" type="number" min={0} value={removed} onChange={(e) => setRemoved(e.target.value)} />
        </Field>
        <Field label="Skipped" hint="Stays in outstanding scope.">
          <input className="field num" type="number" min={0} value={skipped} onChange={(e) => setSkipped(e.target.value)} />
        </Field>
      </div>

      {Number(skipped) > 0 && (
        <Field label="Why those were skipped">
          <input className="field" value={skippedReason} onChange={(e) => setSkippedReason(e.target.value)} required />
        </Field>
      )}

      <Field label="Where in the area" htmlFor="batch-location" hint="Floor, wing, corridor — what a disputing onlooker needs to go and check.">
        <input id="batch-location" className="field" value={location} onChange={(e) => setLocation(e.target.value)} />
      </Field>

      {!noPhotos && (
        <Field label="Photos" htmlFor="batch-photos" hint={isOldRecord ? "Without them a dispute is one person's word against another's." : "Required. Without them a dispute is one person's word against another's."}>
          <FileDrop id="batch-photos" accept="image/*" multiple files={files} onFiles={setFiles} hint="Photos of the day's work" />
        </Field>
      )}
      {isOldRecord && (
        // A day already past, typed up after the fact — the photos may not
        // exist. The waiver is stated on the batch so a reviewer can tell an
        // old record from a day somebody forgot to photograph.
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input id="batch-no-photos" type="checkbox" checked={noPhotos} onChange={(e) => { setNoPhotos(e.target.checked); if (e.target.checked) setFiles([]); }} />
            No photos — this day is being recorded after the fact
          </label>
          {noPhotos && (
            <Field label="Why there are none" htmlFor="batch-waived-reason" hint="Stated on the batch, where the society reviews it.">
              <input id="batch-waived-reason" className="field" value={waivedReason} onChange={(e) => setWaivedReason(e.target.value)} placeholder="Recorded from the installation register; no photos were taken at the time." />
            </Field>
          )}
        </div>
      )}

      <button type="submit" className="btn-primary" disabled={busy}>
        {uploading ? "Uploading photos…" : pending ? "Submitting…" : "Submit the day's batch"}
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}

export function ReopenBatchControl({ pipelineId, batchId }: { pipelineId: string; batchId: string }) {
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" className="btn-secondary btn-sm mt-2" onClick={() => setOpen(true)}>
        Reopen for rework
      </button>
    );
  }
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => setError((await reopenBatch(pipelineId, batchId, reason))?.error));
      }}
    >
      <input
        className="field"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        aria-label="Why it is being reopened"
        required
      />
      <div className="flex gap-2">
        <button type="submit" className="btn-secondary btn-sm" disabled={pending}>
          {pending ? "Reopening…" : "Reopen"}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}

export function SkipGateForm({ pipelineId, plannedDayId }: { pipelineId: string; plannedDayId: string }) {
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(true)}>
        Skip the review gate for this day
      </button>
    );
  }
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => setError((await skipReviewGate(pipelineId, plannedDayId, reason))?.error));
      }}
    >
      <Field
        label="Why this project is spending its one skip"
        htmlFor="skip-reason"
        hint="Only one is allowed per project. There is no second."
      >
        <textarea id="skip-reason" className="field" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} required />
      </Field>
      <div className="flex gap-2">
        <button type="submit" className="btn-tone-bad btn-sm" disabled={pending}>
          {pending ? "Recording…" : "Use the skip"}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}

/**
 * Correct or delete one planned day — only ever offered while nothing has
 * been submitted against it yet (2026-10-02, user-asked: "allow to edit
 * that's incorrect" / "also allow to delete a row and reenter again"). A day
 * planned for the wrong date blocks real work: the no-photos waiver only
 * applies once a day's planned date has already passed, so a typo that
 * leaves a day planned for the future when the crew is really there today
 * made it impossible to record at all.
 */
export function PlannedDayActions({
  pipelineId,
  plannedDayId,
  plannedDate,
  startTime,
  plannedCount,
  logged = null,
  canDelete = true,
  societyName = "",
  moveTo = null,
}: {
  pipelineId: string;
  plannedDayId: string;
  /** The day may move up into the phase before it (2026-11-30). */
  moveTo?: { day: number; phase: number } | null;
  /** The society's name — where new day photos are filed. */
  societyName?: string;
  /** Deleting a day needs pipeline or field access; the add-days permission corrects only. */
  canDelete?: boolean;
  /** YYYY-MM-DD */
  plannedDate: string;
  /** HH:MM */
  startTime: string;
  plannedCount: number;
  /** The work logged against this day, when it has been submitted. */
  logged?: { batchId: string; installedCount: number; photos?: { key: string; url: string }[] } | null;
}) {
  const [open, setOpen] = useState<"date" | "count" | "installed" | "delete" | "photos" | "move" | null>(null);
  const [keep, setKeep] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [installed, setInstalled] = useState(String(logged?.installedCount ?? ""));
  const [date, setDate] = useState(plannedDate);
  const [time, setTime] = useState(startTime);
  const [count, setCount] = useState(String(plannedCount));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  function close() {
    setOpen(null);
    setError(undefined);
    setReason("");
  }

  return (
    <span className="inline-flex gap-2">
      <button type="button" className="btn-ghost btn-sm" onClick={() => { setDate(plannedDate); setTime(startTime); setOpen("date"); }}>
        {logged ? "Planned date" : "Correct the date"}
      </button>
      <button type="button" className="btn-ghost btn-sm" onClick={() => { setCount(String(plannedCount)); setOpen("count"); }}>
        {logged ? "Planned count" : "Correct the count"}
      </button>
      {logged && (
        <button type="button" className="btn-ghost btn-sm" onClick={() => { setInstalled(String(logged.installedCount)); setOpen("installed"); }}>
          Installed count
        </button>
      )}
      {logged && (
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={() => {
            setKeep((logged.photos ?? []).map((p) => p.key));
            setNewPhotos([]);
            setOpen("photos");
          }}
        >
          Photos
        </button>
      )}
      {moveTo && (
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen("move")}>
          Move to phase {moveTo.phase}
        </button>
      )}
      {canDelete && (
        <button type="button" className="btn-ghost btn-sm" style={{ color: "var(--bad-fg)" }} onClick={() => setOpen("delete")}>
          Delete day
        </button>
      )}

      {moveTo && (
        <Modal open={open === "move"} onClose={close} title={`Move day ${moveTo.day} to phase ${moveTo.phase}?`}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setError(undefined);
              startTransition(async () => {
                const r = await moveDayToPreviousPhase(pipelineId, moveTo.day, reason);
                if (r && "error" in r) setError(r.error);
                else close();
              });
            }}
          >
            <p className="text-sm text-[var(--text-muted)]">
              Phase {moveTo.phase} then ends on day {moveTo.day}, and its lights count in phase {moveTo.phase}. A billed count only moves forward —
              never into a month already released.
            </p>
            <Field label="Why" htmlFor={`pd-move-reason-${plannedDayId}`}>
              <input id={`pd-move-reason-${plannedDayId}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={`Day ${moveTo.day} was part of phase ${moveTo.phase}.`} />
            </Field>
            {error && <ErrorText>{error}</ErrorText>}
            <div className="flex gap-2">
              <button type="submit" className="btn-primary btn-sm" disabled={pending}>
                {pending ? "Moving…" : `Move to phase ${moveTo.phase}`}
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={close}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {logged && (
        <Modal open={open === "photos"} onClose={close} title="The day's photos">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setError(undefined);
              startTransition(async () => {
                try {
                  const added: string[] = [];
                  for (const [i, f] of newPhotos.entries()) {
                    added.push(
                      await uploadFileToS3(f, {
                        society: societyName,
                        month: plannedDate.slice(0, 7),
                        docType: "installationBatch",
                        dateLabel: plannedDate,
                        identifier: `${logged.batchId.slice(-6)}-${Date.now().toString(36)}-${i + 1}`,
                      }),
                    );
                  }
                  const r = await correctBatchPhotos(pipelineId, logged.batchId, { keep, add: added, reason });
                  if (r && "error" in r) setError(r.error);
                  else close();
                } catch {
                  setError("A photo did not upload — check the connection and try again.");
                }
              });
            }}
          >
            {(logged.photos ?? []).length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {(logged.photos ?? []).map((p, i) => {
                  const kept = keep.includes(p.key);
                  return (
                    <div key={p.key} className="flex flex-col gap-1">
                      <a href={p.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-[var(--r-sm)] border border-[var(--border)]" style={kept ? undefined : { opacity: 0.35 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- a stored photo shown as is */}
                        <img src={p.url} alt={`Photo ${i + 1}`} className="aspect-square w-full object-cover" />
                      </a>
                      <button
                        type="button"
                        className="text-[12.5px] font-semibold"
                        style={{ color: kept ? "var(--bad-fg)" : "var(--accent)" }}
                        onClick={() => setKeep((k) => (kept ? k.filter((x) => x !== p.key) : [...k, p.key]))}
                      >
                        {kept ? "Remove" : "Keep"}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[13px] text-[var(--text-muted)]">No photos on this day yet.</p>
            )}
            <FileDrop
              id={`pd-photos-${plannedDayId}`}
              accept="image/*"
              multiple
              files={newPhotos}
              onFiles={setNewPhotos}
              hint="Photos of the day's work"
              disabled={pending}
              ariaLabel="Add photos"
            />
            <Field label="Why this is being changed" htmlFor={`pd-photos-reason-${plannedDayId}`}>
              <input id={`pd-photos-reason-${plannedDayId}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Wrong photo was uploaded." />
            </Field>
            {error && <ErrorText>{error}</ErrorText>}
            <div className="flex gap-2">
              <button type="submit" className="btn-primary btn-sm" disabled={pending}>
                {pending ? "Saving…" : "Save photos"}
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={close}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {logged && (
        <Modal open={open === "installed"} onClose={close} title="Correct the lights installed">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setError(undefined);
              const n = Number(installed);
              if (!Number.isInteger(n) || n <= 0) return setError("Enter a positive whole number.");
              startTransition(async () => {
                const r = await correctBatchInstalledCount(pipelineId, logged.batchId, { installedCount: n, reason });
                if (r && "error" in r) setError(r.error);
                else close();
              });
            }}
          >
            <Field label="Lights installed that day" htmlFor={`pd-inst-${plannedDayId}`}>
              <input id={`pd-inst-${plannedDayId}`} className="field" type="number" min={1} value={installed} onChange={(e) => setInstalled(e.target.value)} required />
            </Field>
            <Field label="Why this is being corrected" htmlFor={`pd-inst-reason-${plannedDayId}`}>
              <input id={`pd-inst-reason-${plannedDayId}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The count was entered wrong." />
            </Field>
            {error && <ErrorText>{error}</ErrorText>}
            <div className="flex gap-2">
              <button type="submit" className="btn-primary btn-sm" disabled={pending}>
                {pending ? "Saving…" : "Save"}
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={close}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      <Modal open={open === "count"} onClose={close} title="Correct the planned count">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            startTransition(async () => {
              const n = Number(count);
              if (!Number.isInteger(n) || n <= 0) {
                setError("Enter a positive whole number.");
                return;
              }
              const r = await correctPlannedDayCount(pipelineId, plannedDayId, { plannedCount: n, reason });
              if (r && "error" in r) setError(r.error);
              else close();
            });
          }}
        >
          <Field label="Planned count" htmlFor={`pd-count-${plannedDayId}`}>
            <input id={`pd-count-${plannedDayId}`} type="number" min={1} step={1} className="field num" value={count} onChange={(e) => setCount(e.target.value)} required />
          </Field>
          <Field label="Why this is being corrected" htmlFor={`pd-count-reason-${plannedDayId}`}>
            <input
              id={`pd-count-reason-${plannedDayId}`}
              className="field"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="The plan was set up before subtracting the lights already installed on the demo circuit."
              required
            />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending}>
              {pending ? "Saving…" : "Save the correction"}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={open === "date"} onClose={close} title="Correct the planned date">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            startTransition(async () => {
              const r = await correctPlannedDayDate(pipelineId, plannedDayId, { plannedDate: date, startTime: time, reason });
              if (r && "error" in r) setError(r.error);
              else close();
            });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date" htmlFor={`pd-date-${plannedDayId}`}>
              <input id={`pd-date-${plannedDayId}`} type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} required />
            </Field>
            <Field label="Start time" htmlFor={`pd-time-${plannedDayId}`}>
              <input id={`pd-time-${plannedDayId}`} type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} required />
            </Field>
          </div>
          <Field label="Why this is being corrected" htmlFor={`pd-reason-${plannedDayId}`}>
            <input id={`pd-reason-${plannedDayId}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The plan was set up with the wrong date." required />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending}>
              {pending ? "Saving…" : "Save the correction"}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={open === "delete"} onClose={close} title="Delete this planned day">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            startTransition(async () => {
              const r = await deletePlannedDay(pipelineId, plannedDayId, reason);
              if (r && "error" in r) setError(r.error);
              else close();
            });
          }}
        >
          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            Removes this row entirely
            {logged ? `, with the ${logged.installedCount} light${logged.installedCount === 1 ? "" : "s"} logged against it and the society's approval` : ""}
            . Re-enter it with &ldquo;Add a planned day&rdquo; below the table if it was set up wrong rather than
            genuinely not needed.
          </p>
          <Field label="Why this day is being removed" htmlFor={`pd-del-reason-${plannedDayId}`}>
            <input id={`pd-del-reason-${plannedDayId}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} required />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-danger btn-sm" disabled={pending}>
              {pending ? "Deleting…" : "Delete"}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </span>
  );
}

/**
 * Correct the project's own contracted figure (2026-10-17, user-asked,
 * alongside correcting a single day's count) — closed by default, showing
 * the figure as a fact; "Correct it" opens the one field it is.
 */
export function CorrectContractedCountControl({ pipelineId, contractedLightCount }: { pipelineId: string; contractedLightCount: number }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(String(contractedLightCount));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" className="btn-ghost btn-sm mt-1" onClick={() => { setCount(String(contractedLightCount)); setOpen(true); }}>
        Correct it
      </button>
    );
  }

  return (
    <form
      className="mt-2 space-y-2 rounded-[var(--r-md)] border border-[var(--border)] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const n = Number(count);
          if (!Number.isInteger(n) || n <= 0) {
            setError("Enter a positive whole number.");
            return;
          }
          const r = await correctContractedLightCount(pipelineId, { contractedLightCount: n, reason });
          if (r && "error" in r) setError(r.error);
          else {
            setOpen(false);
            setReason("");
          }
        });
      }}
    >
      <Field label="Contracted light count" htmlFor="contracted-correct">
        <input id="contracted-correct" type="number" min={1} step={1} className="field num" value={count} onChange={(e) => setCount(e.target.value)} required />
      </Field>
      <Field label="Why this is being corrected" htmlFor="contracted-correct-reason">
        <input
          id="contracted-correct-reason"
          className="field"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Set up before subtracting the lights already installed on the demo circuit."
          required
        />
      </Field>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save the correction"}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => { setOpen(false); setError(undefined); }}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * Correct an already-submitted day's logged count (2026-10-17, user-asked) —
 * PlannedDayActions's own "Correct the count" is hidden the moment a batch
 * is submitted, on purpose: the plan is no longer the thing to revise. This
 * is the sibling for what IS still correctable once the work is done —
 * what actually got logged — for exactly the shape that prompted it:
 * a day's reported count baked in lights the demo circuit had already
 * installed, before anyone subtracted them.
 */
export function CorrectInstalledCountControl({ pipelineId, batchId, installedCount }: { pipelineId: string; batchId: string; installedCount: number }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(String(installedCount));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" className="btn-ghost btn-sm mt-1" onClick={() => { setCount(String(installedCount)); setOpen(true); }}>
        Correct the installed count
      </button>
    );
  }

  return (
    <form
      className="mt-2 space-y-2 rounded-[var(--r-md)] border border-[var(--border)] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const n = Number(count);
          if (!Number.isInteger(n) || n <= 0) {
            setError("Enter a positive whole number.");
            return;
          }
          const r = await correctBatchInstalledCount(pipelineId, batchId, { installedCount: n, reason });
          if (r && "error" in r) setError(r.error);
          else {
            setOpen(false);
            setReason("");
          }
        });
      }}
    >
      <Field label="Installed count" htmlFor={`batch-count-${batchId}`}>
        <input id={`batch-count-${batchId}`} type="number" min={1} step={1} className="field num" value={count} onChange={(e) => setCount(e.target.value)} required />
      </Field>
      <Field label="Why this is being corrected" htmlFor={`batch-count-reason-${batchId}`}>
        <input
          id={`batch-count-reason-${batchId}`}
          className="field"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Logged before subtracting the lights already installed on the demo circuit."
          required
        />
      </Field>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save the correction"}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => { setOpen(false); setError(undefined); }}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Re-enter a day after deleting a wrong one — the same fields setup itself asks for, one at a time. */
export function AddPlannedDayForm({ pipelineId, areas }: { pipelineId: string; areas: string[] }) {
  const [open, setOpen] = useState(false);
  const [dayNum, setDayNum] = useState("");
  const [areaKey, setAreaKey] = useState(areas[0] ?? "");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [count, setCount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" className="btn-secondary btn-sm mt-3" onClick={() => setOpen(true)}>
        Add a planned day
      </button>
    );
  }
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const r = await addPlannedDay(pipelineId, {
            day: Number(dayNum),
            plannedDate: date,
            startTime: time,
            areaKey,
            plannedCount: Number(count),
            assignedToId: null,
            reason,
          });
          if (r && "error" in r) setError(r.error);
          else {
            setOpen(false);
            setDayNum("");
            setDate("");
            setCount("");
            setReason("");
          }
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Day" htmlFor="apd-day">
          <input id="apd-day" type="number" min={1} className="field" value={dayNum} onChange={(e) => setDayNum(e.target.value)} required />
        </Field>
        <Field label="Area" htmlFor="apd-area">
          <input id="apd-area" list="apd-areas" className="field" value={areaKey} onChange={(e) => setAreaKey(e.target.value)} required />
          <datalist id="apd-areas">
            {areas.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </Field>
        <Field label="Date" htmlFor="apd-date">
          <input id="apd-date" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Start time" htmlFor="apd-time">
          <input id="apd-time" type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} required />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Planned count" htmlFor="apd-count">
          <input id="apd-count" type="number" min={1} className="field" value={count} onChange={(e) => setCount(e.target.value)} required />
        </Field>
        <Field label="Why this is being added" htmlFor="apd-reason">
          <input id="apd-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Re-entered after deleting a day set up with the wrong date." required />
        </Field>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary btn-sm" disabled={pending}>
          {pending ? "Adding…" : "Add the day"}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function RaiseBlockerForm({
  pipelineId,
  areas,
  batches,
}: {
  pipelineId: string;
  areas: string[];
  batches: { id: string; label: string }[];
}) {
  const [type, setType] = useState<BlockerType>("site_condition");
  const [areaKey, setAreaKey] = useState(areas[0] ?? "");
  const [detail, setDetail] = useState("");
  const [batchId, setBatchId] = useState("");
  const [affectedDate, setAffectedDate] = useState("");
  const [discovered, setDiscovered] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  // A form nobody is filling in most of the time does not belong open under
  // the list it adds to (user-reported 2026-08-20). It is one button now,
  // and the form is a dialog — the same treatment the inventory's own
  // add-line control already uses.
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(true)}>
        Raise a blocker
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Raise a blocker"
        description="Anything stopping the crew, or a requirement that turned out different on site."
      >
    <form
      id="raise-blocker-form"
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const r = await raiseBlocker(pipelineId, {
            type,
            areaKey,
            detail,
            batchId: batchId || null,
            affectedDate: affectedDate || null,
            discoveredLightCount: type === "count_discrepancy" ? Number(discovered) || null : null,
            photoKeys: [],
          });
          if (r?.error) setError(r.error);
          else {
            setDetail("");
            setDiscovered("");
            setOpen(false);
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What kind" htmlFor="blocker-type">
          <select id="blocker-type" className="field" value={type} onChange={(e) => setType(e.target.value as BlockerType)}>
            {Object.entries(BLOCKER_TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Area">
          <input className="field" value={areaKey} onChange={(e) => setAreaKey(e.target.value)} list="blocker-areas" />
          <datalist id="blocker-areas">
            {areas.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </Field>
      </div>

      {type === "count_discrepancy" && (
        <Field
          label="Light count actually found"
          htmlFor="discovered-count"
          hint="This changes the represented count and therefore every future bill — it routes to a contract decision, never a silent edit."
        >
          <input id="discovered-count" className="field num" type="number" min={1} value={discovered} onChange={(e) => setDiscovered(e.target.value)} required />
        </Field>
      )}

      <Field label="What is happening" htmlFor="blocker-detail">
        <textarea id="blocker-detail" className="field" rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} required />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date affected" hint="A blocker still open past this is schedule-impacting.">
          <input className="field" type="date" value={affectedDate} onChange={(e) => setAffectedDate(e.target.value)} />
        </Field>
        {batches.length > 0 && (
          <Field label="Against a batch (optional)">
            <select className="field" value={batchId} onChange={(e) => setBatchId(e.target.value)}>
              <option value="">Not batch-specific</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Raising…" : "Raise the blocker"}
        </button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
      </Modal>
    </>
  );
}

export function ResolveBlockerControls({
  pipelineId,
  blockerId,
  canWaive,
}: {
  pipelineId: string;
  blockerId: string;
  canWaive: boolean;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-2">
      <input
        className="field"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="What was done"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-secondary btn-sm"
          disabled={pending}
          onClick={() => startTransition(async () => setError((await resolveBlocker(pipelineId, blockerId, text))?.error))}
        >
          {pending ? "Saving…" : "Resolve"}
        </button>
        {canWaive && (
          <button
            type="button"
            className="btn-ghost btn-sm"
            disabled={pending}
            onClick={() => startTransition(async () => setError((await waiveBlocker(pipelineId, blockerId, text))?.error))}
          >
            Waive for completion
          </button>
        )}
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function CompletionForm({ pipelineId }: { pipelineId: string }) {
  const [signedAt, setSignedAt] = useState(new Date().toISOString().slice(0, 10));
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  // Computed client-side from the same pure module the Server Action uses, so
  // the figure shown before signing and the figure written on signing cannot
  // disagree — and so the preview updates as the date changes without a round
  // trip.
  const proration = prorateFirstMonth(new Date(`${signedAt}T00:00:00.000Z`));
  const preview = {
    start: formatDate(proration.billingStart),
    days: proration.proratedDays,
    daysInMonth: proration.daysInMonth,
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const r = await signCompletionCertificate(pipelineId, {
            signedAt,
            signatoryName: name,
            signatoryRole: role,
            signatureKey: null,
          });
          setError(r?.error);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Completed and signed off on" htmlFor="signed-at">
          <input id="signed-at" className="field" type="date" value={signedAt} onChange={(e) => setSignedAt(e.target.value)} required />
        </Field>
        <Field label="Signed off by (society)" htmlFor="signatory-name">
          <input id="signatory-name" className="field" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="In what capacity" htmlFor="signatory-role">
          <input id="signatory-role" className="field" placeholder="e.g. Estate manager, Secretary" value={role} onChange={(e) => setRole(e.target.value)} required />
        </Field>
      </div>

      {/* CON-22 stated before the signature, never discovered on the first
          invoice — SCR-064's own rule. */}
      <div
        className="rounded-[var(--r-md)] border p-4 text-sm"
        style={{ borderColor: "var(--info-line)", background: "var(--info-bg)", color: "var(--info-fg)" }}
      >
        <strong>Billing starts {preview.start}</strong> — the day after signing. The first invoice covers{" "}
        {preview.days} of {preview.daysInMonth} days that month, prorated.
      </div>

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Recording…" : "Mark the installation complete"}
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}

/**
 * The exceptional path (2026-10-14, user-asked): "start billing of installed
 * lights even if the full installation is not done... in exceptional cases
 * when full installation is delayed." Only ever offered when more planned
 * days are the SOLE thing outstanding (page.tsx's own gate) — every other
 * data-integrity reason still blocks it. A typed reason is required, same
 * as every other exception this codebase records rather than silently
 * allows.
 */
export function PartialCompletionForm({ pipelineId }: { pipelineId: string }) {
  const [signedAt, setSignedAt] = useState(new Date().toISOString().slice(0, 10));
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const proration = prorateFirstMonth(new Date(`${signedAt}T00:00:00.000Z`));

  if (!open) {
    return (
      <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(true)}>
        Bill what&apos;s installed so far (exceptional)
      </button>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const r = await signCompletionCertificate(pipelineId, {
            signedAt,
            signatoryName: name,
            signatoryRole: role,
            signatureKey: null,
            partialReason: reason,
          });
          setError(r?.error);
        });
      }}
    >
      <Field label="Why the rest is being delayed" htmlFor="partial-reason">
        <input id="partial-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Signature date" htmlFor="partial-signed-at">
          <input id="partial-signed-at" className="field" type="date" value={signedAt} onChange={(e) => setSignedAt(e.target.value)} required />
        </Field>
        <Field label="Who signed" htmlFor="partial-signatory-name">
          <input id="partial-signatory-name" className="field" value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="In what capacity" htmlFor="partial-signatory-role">
          <input id="partial-signatory-role" className="field" value={role} onChange={(e) => setRole(e.target.value)} required />
        </Field>
      </div>
      <div
        className="rounded-[var(--r-md)] border p-4 text-sm"
        style={{ borderColor: "var(--warn-line)", background: "var(--warn-bg)", color: "var(--warn-fg)" }}
      >
        <strong>Billing starts {formatDate(proration.billingStart)}</strong> on only the lights already installed
        and approved — not the full agreed count. The first invoice covers {proration.proratedDays} of{" "}
        {proration.daysInMonth} days that month, prorated. The rest bills once it is confirmed installed, from
        whenever that actually happens.
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Recording…" : "Start billing the partial installation"}
        </button>
        <button type="button" className="btn-ghost" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}

/** The rest has been confirmed installed — bill the full agreed count from here (2026-10-14). */
/**
 * On the latest logged day of the open phase (2026-11-26, user-specified):
 * mark phase N complete — the next planned day then starts phase N+1 — or
 * mark the installation finished. Either starts billing for the lights
 * installed by then, from the day after the sign-off.
 */
export function PhaseSignoffControl({
  pipelineId,
  throughDay,
  phaseNumber,
  canClosePhase,
  workedOn,
  today,
  loggedSoFar,
  demoLights,
}: {
  pipelineId: string;
  throughDay: number;
  phaseNumber: number;
  /** false on phase 5, which must be the full installation. */
  canClosePhase: boolean;
  workedOn: string;
  today: string;
  /** Full-installation lights logged up to this day (demo excluded). */
  loggedSoFar: number;
  demoLights: number;
}) {
  const [mode, setMode] = useState<"phase" | "final" | null>(null);
  const [on, setOn] = useState(workedOn);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [override, setOverride] = useState(false);
  const [count, setCount] = useState(String(loggedSoFar));
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  const start = on ? prorateFirstMonth(new Date(`${on}T00:00:00.000Z`)).billingStart : null;
  const lights = override ? Number(count) || 0 : loggedSoFar;
  const withDemo = phaseNumber === 1 ? lights + demoLights : lights;
  const close = () => { setMode(null); setError(undefined); };

  return (
    <>
      {canClosePhase && (
        <button type="button" className="btn-ghost btn-sm" onClick={() => setMode("phase")}>
          Mark phase {phaseNumber} complete
        </button>
      )}
      <button type="button" className="btn-ghost btn-sm" onClick={() => setMode("final")}>
        Mark installation finished
      </button>
      <Modal open={mode !== null} onClose={close} title={mode === "final" ? "Mark the installation finished" : `Mark phase ${phaseNumber} complete`}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            if (override && (!Number.isInteger(Number(count)) || Number(count) <= 0)) return setError("Enter a positive whole number.");
            startTransition(async () => {
              const r = await signPhase(pipelineId, {
                throughDay,
                signedAt: on,
                signatoryName: name,
                signatoryRole: role,
                lightsOverride: override ? Number(count) : null,
                isFinal: mode === "final",
              });
              if (r && "error" in r) setError(r.error);
              else close();
            });
          }}
        >
          <p className="text-[13px] text-[var(--text-muted)]">
            {mode === "final"
              ? `Closes the installation at day ${throughDay}. The work completion certificate is generated from it.`
              : `Closes phase ${phaseNumber} at day ${throughDay}. The next planned day starts phase ${phaseNumber + 1}.`}
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Signed off on" htmlFor="ph-on">
              <input id="ph-on" className="field" type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required />
            </Field>
            <Field label="Signed off by (society)" htmlFor="ph-name">
              <input id="ph-name" className="field" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field label="In what capacity" htmlFor="ph-role">
              <input id="ph-role" className="field" placeholder="e.g. Estate manager" value={role} onChange={(e) => setRole(e.target.value)} required />
            </Field>
          </div>
          <div className="rounded-[var(--r-md)] border border-[var(--border)] p-3 text-sm">
            <p>
              Lights installed so far: <strong className="num">{(loggedSoFar + (phaseNumber === 1 ? demoLights : 0)).toLocaleString("en-IN")}</strong>
              {phaseNumber === 1 && demoLights > 0 ? ` (${loggedSoFar.toLocaleString("en-IN")} + ${demoLights} demo)` : ""}
              {" · "}billing on <strong className="num">{withDemo.toLocaleString("en-IN")}</strong>
            </p>
            <label className="mt-2 flex items-center gap-2">
              <input type="checkbox" checked={override} onChange={(e) => { setOverride(e.target.checked); setCount(String(loggedSoFar)); }} />
              Billing starts on fewer lights than installed
            </label>
            {override && (
              <Field label="Lights billed — full installation, excluding demo" htmlFor="ph-count">
                <input id="ph-count" className="field" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} required />
              </Field>
            )}
          </div>
          {start && <p className="text-sm">Billing for these lights starts {formatDate(start)}, the day after.</p>}
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending}>
              {pending ? "Recording…" : mode === "final" ? "Mark installation finished" : `Mark phase ${phaseNumber} complete`}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/**
 * Correct a batch's work and approval dates, or the certificate's signature
 * date (2026-09-27). Closed until asked for — an open date on a finished
 * record reads as something waiting to be filled in. In demo mode the reason
 * is optional; once live the server requires it.
 */
export function CorrectDatesControl(
  props:
    | { kind: "batch"; pipelineId: string; batchId: string; workedOn: string; approvedOn: string | null; today: string; live: boolean; label?: string }
    | {
        kind: "certificate";
        pipelineId: string;
        signedOn: string;
        /** Every submitted day, corrected alongside the signature and checked with it. */
        days: { batchId: string; day: number; workedOn: string; approvedOn: string | null }[];
        today: string;
        live: boolean;
      },
) {
  const [open, setOpen] = useState(false);
  const [worked, setWorked] = useState(props.kind === "batch" ? props.workedOn : "");
  const [approved, setApproved] = useState(props.kind === "batch" ? props.approvedOn ?? "" : "");
  const [signed, setSigned] = useState(props.kind === "certificate" ? props.signedOn : "");
  const [days, setDays] = useState<Record<string, { workedOn: string; approvedOn: string }>>(() =>
    props.kind === "certificate"
      ? Object.fromEntries(props.days.map((d) => [d.batchId, { workedOn: d.workedOn, approvedOn: d.approvedOn ?? "" }]))
      : {},
  );
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" className={`btn-ghost btn-sm ${props.kind === "batch" && props.label ? "" : "mt-2"}`} onClick={() => setOpen(true)}>
        {props.kind === "batch" && props.label ? props.label : "Correct the dates"}
      </button>
    );
  }

  const preview = props.kind === "certificate" && signed ? prorateFirstMonth(new Date(`${signed}T00:00:00.000Z`)) : null;

  return (
    <form
      className="mt-3 space-y-3 rounded-[var(--r-md)] border border-[var(--border)] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const r =
            props.kind === "batch"
              ? await correctBatchDates(props.pipelineId, props.batchId, {
                  workedOn: worked,
                  approvedOn: props.approvedOn ? approved : undefined,
                  reason,
                })
              : await correctCertificateDate(props.pipelineId, {
                  signedOn: signed,
                  reason,
                  batches: props.days.map((d) => ({
                    batchId: d.batchId,
                    workedOn: days[d.batchId]?.workedOn,
                    approvedOn: d.approvedOn ? days[d.batchId]?.approvedOn : undefined,
                  })),
                });
          if (r && "error" in r) setError(r.error);
          else setOpen(false);
        });
      }}
    >
      {props.kind === "batch" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date of the work" htmlFor={`fix-worked-${props.batchId}`}>
            <input id={`fix-worked-${props.batchId}`} className="field" type="date" max={props.today} value={worked} onChange={(e) => setWorked(e.target.value)} required />
          </Field>
          {props.approvedOn && (
            <Field label="Approved by the society on" htmlFor={`fix-approved-${props.batchId}`}>
              <input id={`fix-approved-${props.batchId}`} className="field" type="date" max={props.today} value={approved} onChange={(e) => setApproved(e.target.value)} required />
            </Field>
          )}
        </div>
      ) : (
        <>
          {/* Corrected together and checked once against the result — one at
              a time, a certificate dated before its own day could not move
              past the day, nor the day past the certificate (2026-09-27). */}
          {props.days.map((d) => (
            <div key={d.batchId} className="grid gap-3 sm:grid-cols-2">
              <Field label={`Day ${d.day} — date of the work`} htmlFor={`fix-worked-${d.batchId}`}>
                <input
                  id={`fix-worked-${d.batchId}`}
                  className="field"
                  type="date"
                  max={props.today}
                  value={days[d.batchId]?.workedOn ?? ""}
                  onChange={(e) => setDays((cur) => ({ ...cur, [d.batchId]: { ...cur[d.batchId], workedOn: e.target.value } }))}
                  required
                />
              </Field>
              {d.approvedOn && (
                <Field label={`Day ${d.day} — approved by the society on`} htmlFor={`fix-approved-${d.batchId}`}>
                  <input
                    id={`fix-approved-${d.batchId}`}
                    className="field"
                    type="date"
                    max={props.today}
                    value={days[d.batchId]?.approvedOn ?? ""}
                    onChange={(e) => setDays((cur) => ({ ...cur, [d.batchId]: { ...cur[d.batchId], approvedOn: e.target.value } }))}
                    required
                  />
                </Field>
              )}
            </div>
          ))}
          <Field
            label="Certificate signed on"
            htmlFor="fix-signed-on"
            hint={preview ? `Billing then starts ${formatDate(preview.billingStart)} — first month ${preview.proratedDays} of ${preview.daysInMonth} days. Monitoring and published months follow.` : undefined}
          >
            <input id="fix-signed-on" className="field field-auto" type="date" max={props.today} value={signed} onChange={(e) => setSigned(e.target.value)} required />
          </Field>
        </>
      )}
      <Field
        label={props.live ? "Why it is being corrected" : "Why (optional in demo mode)"}
        htmlFor={`fix-reason-${props.kind}`}
        hint="Kept with the old date."
      >
        <input id={`fix-reason-${props.kind}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Recorded on the wrong day; the installation was completed earlier." />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save the correction"}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => { setOpen(false); setError(undefined); }}>
          Cancel
        </button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}

export type KeptLine = {
  deviceId: string;
  circuitLabel: string;
  name: string;
  /** Fixtures this line kept at the demo. */
  kept: number;
  recorded: { replaced: number; removed: number } | null;
};

/**
 * What became of the fixtures kept during the demo (2026-09-27). Closed to a
 * summary once recorded; the form asks, per line, whether they are still on
 * the circuit and — if so — how many were replaced with energy-saving lights.
 * From the billing start: replaced ones are no longer deducted, ones taken off
 * come off the before side only, the rest stay deducted as at the demo.
 */
export function KeptOutcomeCard({ pipelineId, lines, live }: { pipelineId: string; lines: KeptLine[]; live: boolean }) {
  const recorded = lines.every((l) => l.recorded);
  const [open, setOpen] = useState(!recorded);
  const [rows, setRows] = useState(() =>
    Object.fromEntries(
      lines.map((l) => [
        l.deviceId,
        {
          still: l.recorded ? l.recorded.removed === 0 : true,
          // Defaults to 0 (2026-12-09): it used to default to every kept
          // fitting, so saving the form untouched recorded them all as
          // replaced by FirsThing — how two lines on production got there.
          replaced: String(l.recorded ? l.recorded.replaced : 0),
        },
      ]),
    ) as Record<string, { still: boolean; replaced: string }>,
  );
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  const outcome = (l: KeptLine) => {
    if (!l.recorded) return "not recorded yet — still treated as not ours, their consumption taken off as at the demo";
    const { replaced, removed } = l.recorded;
    const stillKept = l.kept - replaced - removed;
    const parts = [
      replaced > 0 ? `${replaced} replaced by FirsThing with our lights — counted in the saving, no longer taken off` : null,
      removed > 0 ? `${removed} taken off the circuit` : null,
      stillKept > 0 ? `${stillKept} still on the circuit, not ours — their consumption is taken off` : null,
    ].filter(Boolean);
    return parts.join(" · ");
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--text-muted)]">
        During the demo these fittings were left on the circuit, not replaced by FirsThing, so their consumption was
        taken off before the saving was worked out. Record what became of them at the full installation. Only lights{" "}
        <strong>FirsThing</strong>{" "}replaced with our own lights count in the saving; anything else stays not ours and
        its consumption keeps being taken off. If the society or someone else swapped them for other fittings, they
        are still not ours: leave 0 here and record the new count and wattage as a change on the circuit&rsquo;s load
        inventory.
      </p>
      {!open ? (
        <>
          <ul className="space-y-1 text-sm">
            {lines.map((l) => (
              <li key={l.deviceId}>
                <span className="font-medium">{l.circuitLabel}</span> · {l.kept} × {l.name}: {outcome(l)}
              </li>
            ))}
          </ul>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(true)}>
            Change what was recorded
          </button>
        </>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            startTransition(async () => {
              const r = await recordKeptOutcome(pipelineId, {
                reason,
                lines: lines.map((l) => ({
                  deviceId: l.deviceId,
                  stillOnCircuit: rows[l.deviceId].still,
                  replacedCount: rows[l.deviceId].still ? Number(rows[l.deviceId].replaced) : 0,
                })),
              });
              if (r && "error" in r) setError(r.error);
              else setOpen(false);
            });
          }}
        >
          {lines.map((l) => {
            const r = rows[l.deviceId];
            const set = (patch: Partial<typeof r>) => setRows((cur) => ({ ...cur, [l.deviceId]: { ...cur[l.deviceId], ...patch } }));
            return (
              <fieldset key={l.deviceId} className="rounded-[var(--r-md)] border border-[var(--border)] p-3">
                <legend className="px-1 text-sm font-semibold">
                  {l.circuitLabel} · {l.kept} × {l.name} kept at the demo
                </legend>
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="radio" name={`still-${l.deviceId}`} checked={r.still} onChange={() => set({ still: true })} />
                    Still on the circuit
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" name={`still-${l.deviceId}`} checked={!r.still} onChange={() => set({ still: false })} />
                    Taken off the circuit
                  </label>
                </div>
                {r.still ? (
                  <Field
                    label="How many did FirsThing replace with our own lights?"
                    htmlFor={`kept-replaced-${l.deviceId}`}
                    hint={`0 to ${l.kept}. These then count in the saving and stop being taken off. Lights kept as they were, lights the society swapped for its own, or anything that is not a light: 0 — they stay not ours and their consumption keeps being taken off.`}
                  >
                    <input
                      id={`kept-replaced-${l.deviceId}`}
                      className="field field-auto w-28 num"
                      type="number"
                      min={0}
                      max={l.kept}
                      value={r.replaced}
                      onChange={(e) => set({ replaced: e.target.value })}
                      required
                    />
                  </Field>
                ) : (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    The meter no longer sees them, so their share comes off the before figure only.
                  </p>
                )}
              </fieldset>
            );
          })}
          {recorded && (
            <Field
              label={live ? "Why it is being changed" : "Why (optional in demo mode)"}
              htmlFor="kept-reason"
              hint="Kept with the previous record."
            >
              <input id="kept-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </button>
            {recorded && (
              <button type="button" className="btn-ghost btn-sm" onClick={() => { setOpen(false); setError(undefined); }}>
                Cancel
              </button>
            )}
          </div>
          {error && <ErrorText>{error}</ErrorText>}
        </form>
      )}
    </div>
  );
}

/** Correct a recorded phase's count, signatory and (phase 2 onward) date — 2026-11-26. */
export function CorrectPhaseControl({
  pipelineId,
  number,
  loggedCount,
  lightsOverride,
  signatoryName,
  signatoryRole,
  signedOn,
  today,
  demoLights,
  live,
  throughDay,
  throughOptions,
  dayCounts,
  isLatest,
  isFinal,
}: {
  pipelineId: string;
  number: number;
  /** Full-installation lights logged up to the phase's last day (demo excluded). */
  loggedCount: number;
  /** The phase's last day, the days it may end at, and each logged day's count (2026-11-30). */
  throughDay: number;
  throughOptions: number[];
  dayCounts: { day: number; count: number }[];
  /** The latest phase may finish the installation, or stop finishing it. */
  isLatest: boolean;
  isFinal: boolean;
  lightsOverride: number | null;
  signatoryName: string;
  signatoryRole: string;
  signedOn: string;
  today: string;
  demoLights: number;
  live: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [useLogged, setUseLogged] = useState(lightsOverride === null);
  const [count, setCount] = useState(String(lightsOverride ?? loggedCount));
  const [name, setName] = useState(signatoryName);
  const [role, setRole] = useState(signatoryRole);
  const [on, setOn] = useState(signedOn);
  const [through, setThrough] = useState(throughDay);
  const [final, setFinal] = useState(isFinal);
  const lastDay = Math.max(throughDay, ...dayCounts.map((d) => d.day));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  // Moving the last day changes what the phase's days hold.
  const delta = dayCounts
    .filter((d) => (through > throughDay ? d.day > throughDay && d.day <= through : d.day > through && d.day <= throughDay))
    .reduce((n, d) => n + d.count, 0);
  const logged = loggedCount + (through > throughDay ? delta : -delta);
  const shown = (useLogged ? logged : Number(count) || 0) + (number === 1 ? demoLights : 0);

  return (
    <>
      <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(true)}>
        Correct
      </button>
      <Modal open={open} onClose={() => { setOpen(false); setError(undefined); }} title={`Correct phase ${number}`}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            if (!useLogged && (!Number.isInteger(Number(count)) || Number(count) <= 0)) return setError("Enter a positive whole number.");
            startTransition(async () => {
              const r = await correctPhase(pipelineId, number, {
                lightsOverride: useLogged ? null : Number(count),
                signatoryName: name,
                signatoryRole: role,
                signedAt: on,
                throughDay: through,
                isFinal: isLatest ? final : undefined,
                reason,
              });
              if (r && "error" in r) setError(r.error);
              else setOpen(false);
            });
          }}
        >
          <div className="rounded-[var(--r-md)] border border-[var(--border)] p-3 text-sm space-y-2">
            <label className="flex items-center gap-2">
              <input type="radio" checked={useLogged} onChange={() => setUseLogged(true)} />
              Bill all installed: {logged.toLocaleString("en-IN")} full installation
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" checked={!useLogged} onChange={() => setUseLogged(false)} />
              Bill a different number, as signed off
            </label>
            {!useLogged && (
              <Field label="Lights billed — full installation, excluding demo" htmlFor={`pc-count-${number}`}>
                <input id={`pc-count-${number}`} className="field" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} required />
              </Field>
            )}
            <p className="text-[var(--text-muted)]">
              Phase {number} then bills <strong className="num">{shown.toLocaleString("en-IN")}</strong> lights
              {number === 1 && demoLights > 0 ? ` (including the ${demoLights} demo lights)` : ""}; lights installed stay{" "}
              {(logged + (number === 1 ? demoLights : 0)).toLocaleString("en-IN")}.
            </p>
          </div>
          {throughOptions.length > 1 && (
            <Field label="Covers days up to" htmlFor={`pc-through-${number}`} hint="A day logged after this phase was signed off can be counted in it.">
              <select id={`pc-through-${number}`} className="field" value={through} onChange={(e) => setThrough(Number(e.target.value))}>
                {throughOptions.map((d) => (
                  <option key={d} value={d}>Day {d}{d === throughDay ? " (as recorded)" : ""}</option>
                ))}
              </select>
            </Field>
          )}
          {isLatest && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={final} disabled={!final && through < lastDay} onChange={(e) => setFinal(e.target.checked)} />
              <span>
                This phase finishes the installation
                {!final && through < lastDay && (
                  <span className="block text-[12px] text-[var(--text-muted)]">Cover up to day {lastDay} first — no logged day can come after the finished phase.</span>
                )}
              </span>
            </label>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Signed off on" htmlFor={`pc-on-${number}`}>
              <input id={`pc-on-${number}`} className="field" type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required />
            </Field>
            <Field label="Signed off by (society)" htmlFor={`pc-name-${number}`}>
              <input id={`pc-name-${number}`} className="field" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field label="In what capacity" htmlFor={`pc-role-${number}`}>
              <input id={`pc-role-${number}`} className="field" value={role} onChange={(e) => setRole(e.target.value)} required />
            </Field>
          </div>
          {number === 1 && on !== signedOn && (
            <p className="text-[13px] text-[var(--text-muted)]">
              Phase 1&apos;s date is the deal&apos;s first billing day — billing will start {formatDate(prorateFirstMonth(new Date(`${on}T00:00:00.000Z`)).billingStart)}.
            </p>
          )}
          <Field label={live ? "Why this is being corrected" : "Why this is being corrected (optional)"} htmlFor={`pc-reason-${number}`}>
            <input id={`pc-reason-${number}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} required={live} />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Change the society's onlooker — 2026-11-26. */
export function ChangeOnlookerControl({
  pipelineId,
  currentId,
  accounts,
  live,
}: {
  pipelineId: string;
  currentId: string;
  accounts: { id: string; name: string | null; email: string; portalAuthority: string | null }[];
  live: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(currentId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  return (
    <>
      <button type="button" className="btn-ghost btn-sm" onClick={() => { setPick(currentId); setOpen(true); }}>
        Change
      </button>
      <Modal open={open} onClose={() => { setOpen(false); setError(undefined); }} title="Change the onlooker">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            startTransition(async () => {
              const r = await changeOnlooker(pipelineId, { onlookerId: pick, reason });
              if (r && "error" in r) setError(r.error);
              else setOpen(false);
            });
          }}
        >
          <p className="text-[13px] text-[var(--text-muted)]">
            The onlooker reviews each day&apos;s work on the society portal. Days still awaiting review pass to the new onlooker.
          </p>
          <Field label="Onlooker" htmlFor="onlooker-pick">
            <select id="onlooker-pick" className="field" value={pick} onChange={(e) => setPick(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name ?? a.email}{a.portalAuthority ? ` — ${a.portalAuthority.replace("_", "-")}` : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label={live ? "Why it is changing" : "Why it is changing (optional)"} htmlFor="onlooker-reason">
            <input id="onlooker-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} required={live} />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending || pick === currentId}>
              {pending ? "Saving…" : "Save"}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Undo "installation finished" — back in progress (2026-11-30). */
export function ReopenInstallationControl({ pipelineId, live }: { pipelineId: string; live: boolean }) {
  return (
    <ReasonedAction
      label="Undo finished"
      title="Mark the installation in progress again?"
      body="The last phase stays signed off and billing already started is unchanged. More days and phases can then be added, and the installation marked finished again."
      confirm="Put back in progress"
      live={live}
      run={(reason) => reopenInstallation(pipelineId, reason)}
    />
  );
}

/** Remove the latest phase — its days go back to the phase in progress (2026-11-30). */
export function RemovePhaseControl({ pipelineId, number, previous, live }: { pipelineId: string; number: number; previous: number; live: boolean }) {
  return (
    <ReasonedAction
      label="Remove"
      title={`Remove phase ${number}?`}
      body={`Phase ${previous} becomes the last phase signed off, and phase ${number}'s days go back to the phase in progress. The billed count phase ${number} set is taken back — unless a month billed on it is already released, in which case it cannot be removed.`}
      confirm={`Remove phase ${number}`}
      live={live}
      run={(reason) => removePhase(pipelineId, number, reason)}
    />
  );
}

function ReasonedAction({
  label, title, body, confirm, live, run,
}: {
  label: string; title: string; body: string; confirm: string; live: boolean;
  run: (reason: string) => Promise<{ error?: string } | { ok: true }>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  return (
    <>
      <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(true)}>
        {label}
      </button>
      <Modal open={open} onClose={() => { setOpen(false); setError(undefined); }} title={title}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            startTransition(async () => {
              const r = await run(reason);
              if (r && "error" in r && r.error) setError(r.error);
              else setOpen(false);
            });
          }}
        >
          <p className="text-sm text-[var(--text-muted)]">{body}</p>
          <Field label={live ? "Why" : "Why (optional)"} htmlFor={`ra-${label}`}>
            <input id={`ra-${label}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} required={live} />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending}>
              {pending ? "Saving…" : confirm}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** The signed completion certificate's photo — asked for once the installation is finished (2026-11-30). */
export function SignedCertificateUpload({
  pipelineId,
  societyName,
  current,
}: {
  pipelineId: string;
  societyName: string;
  current: { url: string; at: string } | null;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [replacing, setReplacing] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  if (current && !replacing) {
    return (
      <p className="text-sm">
        Signed certificate on file ({current.at}) ·{" "}
        <a href={current.url} target="_blank" rel="noreferrer" className="font-semibold" style={{ color: "var(--accent)" }}>
          View
        </a>{" "}
        ·{" "}
        <button type="button" className="font-semibold" style={{ color: "var(--accent)" }} onClick={() => setReplacing(true)}>
          Replace
        </button>
      </p>
    );
  }
  return (
    <form
      className="space-y-2 rounded-[var(--r-md)] border p-3"
      style={{ borderColor: "var(--warn-line, var(--border))", background: "var(--warn-bg, transparent)" }}
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        const f = files[0];
        if (!f) return setError("Choose the photo or scan first.");
        startTransition(async () => {
          try {
            const today = new Date().toISOString().slice(0, 10);
            const key = await uploadFileToS3(f, {
              society: societyName,
              month: today.slice(0, 7),
              docType: "installationBatch",
              dateLabel: today,
              identifier: `signed-certificate-${Date.now().toString(36)}`,
            });
            const r = await attachSignedCertificate(pipelineId, key);
            if (r && "error" in r) setError(r.error);
            else { setFiles([]); setReplacing(false); }
          } catch {
            setError("The file did not upload — check the connection and try again.");
          }
        });
      }}
    >
      <p className="text-sm font-semibold">Upload the signed completion certificate</p>
      <p className="text-[13px] text-[var(--text-muted)]">
        A photo or scan of the work completion certificate, signed by the society&apos;s authorised signatory.
      </p>
      <FileDrop id={`signed-cert-${pipelineId}`} accept="image/*,application/pdf" files={files} onFiles={setFiles} hint="Photo or PDF scan" disabled={pending} ariaLabel="Signed certificate" />
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary btn-sm" disabled={pending}>
          {pending ? "Uploading…" : "Upload"}
        </button>
        {current && (
          <button type="button" className="btn-ghost btn-sm" onClick={() => setReplacing(false)}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
