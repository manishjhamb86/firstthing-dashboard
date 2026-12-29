"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ErrorText, Field, StatusChip } from "@/components/ui";
import { addEptMonitor, removeEptMonitor } from "../actions";

export type EptMonitorRow = {
  id: string;
  name: string;
  mac: string;
  online: boolean;
  levelPercent: number | null;
  reportedAt: string | null;
  society: string | null;
  removable: boolean;
};

function macLabel(mac: string) {
  return mac.toUpperCase().match(/.{2}/g)?.join(":") ?? mac;
}

/**
 * The monitors read with one EPT account (2026-12-30). EPT's API cannot list
 * them, so each is added here by the MAC on its label; registering it and
 * setting its tank's size are done in EPT's own app.
 */
export function EptMonitors({ accountId, monitors, canEdit }: { accountId: string; monitors: EptMonitorRow[]; canEdit: boolean }) {
  const router = useRouter();
  const [mac, setMac] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  function add() {
    setError(undefined);
    setNotice(undefined);
    startTransition(async () => {
      const r = await addEptMonitor({ accountId, mac, name }).catch(() => ({ error: "That did not go through — try again." }) as { error?: string; reporting?: boolean });
      if (r.error) return setError(r.error);
      setNotice(r.reporting ? `${name.trim()} added.` : `${name.trim()} added. EPT has no reading from it yet — check it is powered and on WiFi.`);
      setMac("");
      setName("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {monitors.length === 0 ? (
        <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
          No monitors yet. Add each one by the MAC printed on its label.
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
          {monitors.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0">
                <Link href={`/admin/water-tanks/${m.id}`} className="font-medium hover:underline">
                  {m.name}
                </Link>
                <div className="num text-[12px]" style={{ color: "var(--text-muted)" }}>
                  {macLabel(m.mac)} · {m.society ?? "No society yet"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {m.levelPercent !== null && <span className="num font-semibold">{m.levelPercent}%</span>}
                {m.online ? (
                  <StatusChip tone="ok">Online</StatusChip>
                ) : m.reportedAt ? (
                  <StatusChip tone="bad">Offline</StatusChip>
                ) : (
                  <StatusChip tone="neu">Never reported</StatusChip>
                )}
                {canEdit && m.removable && (
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const r = await removeEptMonitor(m.id);
                        if (r.error) setError(r.error);
                        else router.refresh();
                      })
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Field label="MAC" htmlFor={`ept-mac-${accountId}`}>
            <input id={`ept-mac-${accountId}`} className="field num" value={mac} onChange={(e) => setMac(e.target.value)} placeholder="3C:8A:1F:68:62:70" disabled={pending} autoComplete="off" />
          </Field>
          <Field label="Name" htmlFor={`ept-name-${accountId}`}>
            <input id={`ept-name-${accountId}`} className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tower D overhead tank" disabled={pending} maxLength={80} />
          </Field>
          <button type="submit" className="btn-secondary" disabled={pending || !mac.trim() || !name.trim()}>
            {pending ? "Checking…" : "Add monitor"}
          </button>
        </form>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      {notice && (
        <p className="text-sm font-medium" style={{ color: "var(--ok-fg)" }}>
          {notice}
        </p>
      )}
    </div>
  );
}
