"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ErrorText, Field } from "@/components/ui";
import { removeTankApiAccount, saveTankApiConfig } from "../actions";

/**
 * Save-and-test in one act: credentials that never fetched a device list are
 * not stored. The secret is write-only — the form never receives the stored
 * value, and leaving the field blank on an edit keeps it.
 */
export function SettingsForm({
  current,
  accountId = "singleton",
  removable = false,
  onDone,
}: {
  current: { baseUrl: string; accessId: string; hasSecret: boolean; label?: string | null; provider?: "tuya" | "ept" };
  /** Which stored account this edits; "new" adds another (2026-11-19). */
  accountId?: string;
  removable?: boolean;
  onDone?: () => void;
}) {
  const router = useRouter();
  const ept = current.provider === "ept";
  const [label, setLabel] = useState(current.label ?? "");
  const [baseUrl, setBaseUrl] = useState(current.baseUrl);
  const [accessId, setAccessId] = useState(current.accessId);
  const [accessSecret, setAccessSecret] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(undefined);
    setNotice(undefined);
    startTransition(async () => {
      const result = await saveTankApiConfig({ accountId, label, provider: ept ? "ept" : "tuya", baseUrl, accessId, accessSecret }).catch(() => ({ error: "That did not go through — try again." }) as { error?: string; devices?: number; tanks?: number });
      if (result.error) setError(result.error);
      else {
        setNotice(ept ? `Connected — ${result.devices} monitors on this account.` : `Connected — ${result.devices} devices, ${result.tanks} with a water level.`);
        setAccessSecret("");
        router.refresh();
        onDone?.();
      }
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Field label="Name" htmlFor={`ta-label-${accountId}`} hint={ept ? "What you call this EPT account, e.g. EPT monitors." : "What you call this Smart Life account, e.g. Main or Second account."}>
        <input id={`ta-label-${accountId}`} className="field" value={label} onChange={(e) => setLabel(e.target.value)} disabled={pending} maxLength={60} />
      </Field>

{ept ? (
        <Field label="API address" htmlFor={`ta-url-${accountId}`} hint="EPT's cloud. Change it only if EPT gives you another address.">
          <input id={`ta-url-${accountId}`} className="field num" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} disabled={pending} autoComplete="off" />
        </Field>
      ) : (
            <Field
        label="Data center"
        htmlFor={`ta-url-${accountId}`}
        hint="Must match the region the Smart Life account was created in."
      >
        <select
          id={`ta-url-${accountId}`}
          className="field"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          disabled={pending}
        >
          <option value="https://openapi.tuyain.com">India — openapi.tuyain.com</option>
          <option value="https://openapi.tuyaeu.com">Europe — openapi.tuyaeu.com</option>
          <option value="https://openapi.tuyaus.com">America — openapi.tuyaus.com</option>
          <option value="https://openapi.tuyacn.com">China — openapi.tuyacn.com</option>
        </select>
      </Field>
      )}

      <Field label={ept ? "App key" : "Access ID"} htmlFor={`ta-id-${accountId}`}>
        <input
          id={`ta-id-${accountId}`}
          className="field num"
          value={accessId}
          onChange={(e) => setAccessId(e.target.value)}
          disabled={pending}
          autoComplete="off"
        />
      </Field>

      <Field
        label={ept ? "Secret" : "Access secret"}
        htmlFor={`ta-secret-${accountId}`}
        hint={
          current.hasSecret
            ? "Stored server-side only. Leave blank to keep the saved secret."
            : ept
              ? "Issued by EPT with the app key. Stored server-side only — never sent back to the browser."
              : "From Tuya Developer Platform → Cloud Project → Overview. Stored server-side only — never sent back to the browser."
        }
      >
        <input
          id={`ta-secret-${accountId}`}
          type="password"
          className="field"
          value={accessSecret}
          onChange={(e) => setAccessSecret(e.target.value)}
          placeholder={current.hasSecret ? "••••••••  (unchanged)" : ""}
          disabled={pending}
          autoComplete="new-password"
        />
      </Field>

      {error && <ErrorText>{error}</ErrorText>}
      {notice && (
        <p className="text-sm font-medium" style={{ color: "var(--ok-fg)" }}>
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Testing…" : accountId === "new" ? "Add & test connection" : "Save & test connection"}
        </button>
        {removable && (
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(ept ? "Remove this account? Its monitors stay listed with their history, but stop refreshing." : "Remove this account? Its tanks stay listed with their history, but stop refreshing.")) return;
              startTransition(async () => {
                const r = await removeTankApiAccount(accountId);
                if (r.error) setError(r.error);
                else router.refresh();
              });
            }}
          >
            Remove account
          </button>
        )}
      </div>
    </form>
  );
}
