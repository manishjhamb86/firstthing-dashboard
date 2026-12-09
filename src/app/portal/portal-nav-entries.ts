import type { PortalGrant } from "@prisma/client";
import {
  Boxes,
  Droplets,
  FileText,
  Gauge,
  Lightbulb,
  LayoutDashboard,
  LifeBuoy,
  MessageSquareQuote,
  PiggyBank,
  Receipt,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { PortalNavEntry } from "./portal-shell";

/**
 * The icon per module — a PLAIN module (no "use client"), deliberately, so
 * both the sidebar (a client component, portal-shell.tsx) and the
 * dashboard's own mobile quick-actions row (a Server Component, page.tsx)
 * can import it directly. A Server Component importing a value FROM a
 * "use client" file breaks even for something as inert as an icon
 * component reference — Next treats every export of a client file as an
 * opaque client reference, which resolves to `undefined` as a JSX element
 * type on the server (found 2026-09-12, the exact "Element type is
 * invalid... got undefined" crash). Living here instead of in
 * portal-shell.tsx is what portal-shell.tsx's own long-standing comment
 * already explained the REVERSE of — icon lookup was kept client-side so a
 * Server Component never had to pass a component reference INTO the
 * client; the same rule cuts the other way when a Server Component wants
 * to render one itself.
 */
export const PORTAL_NAV_ICONS = {
  dashboard: LayoutDashboard,
  savings: PiggyBank,
  electricity: Zap,
  water: Droplets,
  pumpRoom: Gauge,
  documents: FileText,
  inventory: Boxes,
  spares: Lightbulb,
  support: LifeBuoy,
  admin: ShieldCheck,
  billing: Receipt,
  testimonial: MessageSquareQuote,
} as const;

/**
 * The society's own granted modules as nav entries — everything BUT the
 * dashboard itself, since this list's two callers both already have their
 * own way to the dashboard (the sidebar's own top entry; the dashboard page
 * simply doesn't need a link to itself).
 *
 * Factored out so the sidebar (`layout.tsx`) and the dashboard's mobile
 * quick-actions row (`page.tsx`) read one list rather than two hand-written
 * copies that can drift — the exact shape this codebase has hit as a bug
 * more than once (a label restating an ordering defined elsewhere, a rule
 * duplicated instead of shared).
 */
export function portalNavEntries(grants: Set<PortalGrant>, opts: { hasPumpRoom?: boolean; hasSpares?: boolean } = {}): PortalNavEntry[] {
  // Named for what a committee member asks, not for our modules (2026-12-03,
  // menu names audit): what did we save, what do we owe, what's installed.
  return [
    // Savings, electricity and water together (2026-12-03, user-asked).
    ...(grants.has("electricity") || grants.has("water_tanks")
      ? [{ key: "savings" as const, href: "/portal/savings", label: "Savings" }]
      : []),
    ...(grants.has("billing")
      ? [{ key: "billing" as const, href: "/portal/billing", label: "Bills & payments" }]
      : []),
    ...(grants.has("documents")
      ? [{ key: "documents" as const, href: "/portal/documents", label: "Documents" }]
      : []),
    ...(grants.has("electricity")
      ? [{ key: "electricity" as const, href: "/portal/electricity", label: "Lighting & meters" }]
      : []),
    ...(grants.has("water_tanks")
      ? [{ key: "water" as const, href: "/portal/tanks", label: "Water tanks" }]
      : []),
    // The pump room shares the tanks' grant (2026-11-11) and shows only
    // when the society has a pump-room meter — otherwise it led to an empty
    // page.
    ...(grants.has("water_tanks") && opts.hasPumpRoom
      ? [{ key: "pumpRoom" as const, href: "/portal/pump-room", label: "Pump savings" }]
      : []),
    ...(grants.has("inventory")
      ? [{ key: "inventory" as const, href: "/portal/inventory", label: "Installed devices" }]
      : []),
    // The spare lights FirsThing keeps at the society (2026-12-08), under the
    // same grant as the installed devices.
    ...(grants.has("inventory") && opts.hasSpares
      ? [{ key: "spares" as const, href: "/portal/spares", label: "Spare lights" }]
      : []),
    ...(grants.has("tickets_view")
      ? [{ key: "support" as const, href: "/portal/support", label: "Complaints & requests" }]
      : []),
    ...(grants.has("society_admin")
      ? [{ key: "admin" as const, href: "/portal/admin", label: "Committee & access" }]
      : []),
    // Every member may share their experience (2026-11-25) — no grant.
    { key: "testimonial" as const, href: "/portal/testimonial", label: "Share your experience" },
  ];
}
