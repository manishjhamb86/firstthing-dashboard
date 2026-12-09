import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { STALE_SESSION_EXIT } from "@/lib/admin-permissions";
import { effectiveGrants } from "@/lib/portal-access";
import { societyEvents } from "@/lib/portal-notifications";
import { resolvePortalViewer } from "@/lib/portal-viewer";
import { resolveTheme } from "@/lib/resolve-theme";
import { PortalShell, type PortalNavEntry } from "./portal-shell";
import { portalNavEntries } from "./portal-nav-entries";
import { loadSocietyDues } from "@/lib/dues-loader";
import { DuesBanner } from "./dues-banner";
import { HoldGate } from "./hold-gate";
import { PushRegistration } from "./push-registration";

export const dynamic = "force-dynamic";

// Installable, for the push notifications below (2026-10-14) — the manifest
// is linked from THIS layout only, so installing from any other page does
// not make the back office an app called "FirsThing".
export const metadata: Metadata = {
  manifest: "/portal.webmanifest",
  appleWebApp: { capable: true, title: "FirsThing", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#1C2434",
  width: "device-width",
  initialScale: 1,
};

/**
 * One shell for every portal page (the customer-portal revamp, 2026-08-29) —
 * previously each page rendered its own PortalShell, which meant each page
 * re-fetched the theme and society, and adding the grant-gated sidebar would
 * have meant repeating the grant resolution eight times.
 *
 * The sidebar shows only GRANTED modules; every page still re-checks its own
 * grant server-side. resolvePortalViewer() is cache()d, so the layout and the
 * page share one Profile lookup per request rather than doubling it.
 */
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const viewer = await resolvePortalViewer();
  if (!viewer?.societyId) redirect(STALE_SESSION_EXIT);

  const [theme, society, events, pumpRooms, dues, spareEvents] = await Promise.all([
    resolveTheme(),
    db.society.findUnique({ where: { id: viewer.societyId }, select: { name: true } }),
    // The bell counts what this MEMBER has not seen — feed events newer than
    // their own notificationsSeenAt (null = everything is new). societyEvents
    // is cache()d, so the notifications page shares this per-request.
    societyEvents(viewer.societyId),
    db.emsPumpMeter.count({ where: { societyId: viewer.societyId } }),
    // The society's dues — warned on every page, and a hold closes all but
    // bills, documents and the account (2026-12-04).
    loadSocietyDues(viewer.societyId),
    // Spare lights kept at the society (2026-12-08): the tab shows once any are on record.
    db.spareLightEvent.count({ where: { societyId: viewer.societyId } }),
  ]);
  if (!society) redirect("/login");

  const seenAt = viewer.notificationsSeenAt;
  const unseen = events.filter((e) => seenAt === null || e.at > seenAt).length;

  const grants = effectiveGrants(viewer.role, viewer.grants);

  const entries: PortalNavEntry[] = [
    { key: "dashboard" as const, href: "/portal", label: "Home", exact: true },
    ...portalNavEntries(grants, { hasPumpRoom: pumpRooms > 0, hasSpares: spareEvents > 0 }),
  ];

  return (
    <>
      <PushRegistration />
      <PortalShell
        theme={theme}
        email={viewer.email}
        name={viewer.name}
        societyName={society.name}
        entries={entries}
        bellCount={unseen}
      >
        <DuesBanner dues={dues} now={new Date()} />
        <HoldGate onHold={dues.holdSince !== null}>{children}</HoldGate>
      </PortalShell>
    </>
  );
}
