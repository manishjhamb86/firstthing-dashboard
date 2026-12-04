"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** While on hold, only these stay open (2026-12-04, the user's call). */
const OPEN = ["/portal/billing", "/portal/documents", "/portal/account", "/portal/reports", "/portal/inspection"];

export function HoldGate({ onHold, children }: { onHold: boolean; children: ReactNode }) {
  const path = usePathname();
  if (!onHold || OPEN.some((p) => path === p || path.startsWith(`${p}/`))) return <>{children}</>;
  return (
    <div className="card p-6 text-[14px]">
      <p className="text-[15px] font-bold">This page is closed while your account is on hold</p>
      <p className="mt-1 text-[var(--text-muted)]">Your bills, documents and account stay open. Paying everything overdue lifts the hold and reopens every page.</p>
      <div className="mt-3 flex gap-3">
        <Link href="/portal/billing" className="btn-primary btn-sm">See your bills</Link>
        <Link href="/portal/documents" className="btn-secondary btn-sm">Documents</Link>
      </div>
    </div>
  );
}
