"use client";

import { useState } from "react";
import { Card, CardTitle } from "@/components/ui";
import { EPT_DEFAULT_BASE_URL } from "@/lib/ept-reading";
import { SettingsForm } from "./settings-form";

/** "Add another account" (2026-11-19), for either vendor (2026-12-30): Smart
 *  Life sensors and EPT tank monitors are read side by side. */
export function AddAccount({ eptOnly = false }: { eptOnly?: boolean }) {
  const [open, setOpen] = useState<null | "tuya" | "ept">(null);
  if (!open) {
    return (
      <div className="flex flex-wrap gap-3">
        {!eptOnly && (
          <button type="button" className="btn-secondary" onClick={() => setOpen("tuya")}>
            Add another Smart Life account
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={() => setOpen("ept")}>
          Add an EPT tank monitor account
        </button>
      </div>
    );
  }
  const ept = open === "ept";
  return (
    <Card className="p-6">
      <div className="mb-1 flex items-center justify-between gap-3">
        <CardTitle className="mb-0">{ept ? "New EPT account" : "New Smart Life account"}</CardTitle>
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(null)}>
          Cancel
        </button>
      </div>
      <p className="mb-4 text-[13px]" style={{ color: "var(--text-muted)" }}>
        {ept
          ? "Use the app key and secret EPT issued to FirsThing. Once it connects, add each monitor by the MAC on its label."
          : "Its devices are listed with the others and sampled on the same schedule with this account's keys."}
      </p>
      <SettingsForm
        accountId="new"
        current={{ baseUrl: ept ? EPT_DEFAULT_BASE_URL : "https://openapi.tuyain.com", accessId: "", hasSecret: false, provider: open }}
        onDone={() => setOpen(null)}
      />
    </Card>
  );
}
