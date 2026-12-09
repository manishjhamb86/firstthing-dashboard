"use client";

import type { ReactNode } from "react";
import {
  LayoutDashboard,
  CalendarDays,
  Droplets,
  Building2,
  Target,
  Receipt,
  Zap,
  LifeBuoy,
  Settings,
  Package,
  ListChecks,
  ShieldCheck,
  Flag,
  HardHat,
} from "lucide-react";
import { DemoModeToggle } from "@/components/demo-mode-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { JumpTo } from "@/components/jump-to";
import { NavShell, type NavEntry, type NavGroup, type NavItem } from "@/components/nav-shell";
import { isSuperAdmin } from "@/lib/super-admin";
import { SETTINGS_ROUTES, settingsSections } from "@/lib/settings-sections";
import type { JumpPage, JumpSociety } from "@/lib/jump-search";
import type { ThemeId } from "@/lib/theme";

/** Things waiting on this viewer, per approvals queue — read in the layout. */
export type ApprovalCounts = { corrections: number; dates: number; visits: number; release: number };

// The admin surface's nav. The chrome itself lives in NavShell, which the
// society portal also wears (2026-08-26) — this file is now just which items
// an admin sees, and the permission flags that decide them.
//
// Reorganised 2026-11-19 (user-asked: "most used prioritised to top, no
// duplicates, each submenu under the correct menu"; designed on the canvas
// "Admin navigation" first). The viewer's own work first (Home, Founders'
// page, Tasks, Schedule, Approvals), then the workspace by how often it is
// used, then Settings as one page. Every approval queue sits under Approvals;
// after-sale work under Service; Societies keeps only society records.
export function AppShell({
  theme,
  email,
  showPipeline,
  showField,
  showMonitoring,
  showTanks,
  showMeters,
  showReadings,
  showCatalog,
  showUsers,
  showBilling,
  showSupport,
  showFounders,
  showVisitApprovals = false,
  showRelease = false,
  showOperations = false,
  approvals = { corrections: 0, dates: 0, visits: 0, release: 0 },
  jumpSocieties = [],
  demoMode = false,
  demoAvailable = false,
  unreadCount = 0,
  children,
}: {
  theme: ThemeId;
  email: string;
  demoMode?: boolean;
  /** DEMO_MODE is set in the environment, so the toggle may render. */
  demoAvailable?: boolean;
  /** Open, unacknowledged alerts — read in the layout; this is a client component. */
  unreadCount?: number;
  showPipeline: boolean;
  showField: boolean;
  showMonitoring: boolean;
  showTanks: boolean;
  showMeters: boolean;
  showReadings: boolean;
  showCatalog: boolean;
  showUsers: boolean;
  showBilling: boolean;
  showSupport: boolean;
  /** Manish and Yogesh only (view_founder_dashboard) — the one page that reads across every domain's own narrower gate. */
  showFounders: boolean;
  showVisitApprovals?: boolean;
  /** The accountant's release queue (release_billing only). */
  showRelease?: boolean;
  /** Operations team — the water tank API settings. */
  showOperations?: boolean;
  approvals?: ApprovalCounts;
  jumpSocieties?: JumpSociety[];
  children: ReactNode;
}) {
  // CMP-19: two levels. A group renders only when the viewer can see at
  // least one of its items, so nobody gets an empty header.
  const group = (id: string, label: string, icon: NavGroup["icon"], entries: Array<NavItem | false>, badge?: number): NavEntry[] => {
    const visible = entries.filter((e): e is NavItem => e !== false);
    return visible.length > 0 ? [{ id, label, icon, items: visible, badge }] : [];
  };
  // Bound to one named account (2026-10-20): integration credentials and the
  // data-correction switch. Hiding the links is the courtesy half; the pages
  // and their actions re-check the same account independently.
  const superAdmin = isSuperAdmin(email);
  const settings = settingsSections({
    manageAdmins: showUsers,
    billing: showBilling,
    pipeline: showPipeline,
    field: showField,
    superAdmin,
    operations: showOperations,
  });

  const corrections = approvals.corrections;
  const dates = approvals.dates;
  const visits = showVisitApprovals ? approvals.visits : 0;
  const release = showRelease ? approvals.release : 0;

  const items: NavEntry[] = [
    { href: "/admin", label: "Home", icon: LayoutDashboard, exact: true },
    // Manish and Yogesh only (view_founder_dashboard, 2026-10-22) — under
    // their home screen, since they open it as often.
    ...(showFounders ? [{ href: "/admin/founders", label: "Founders\u2019 page", icon: Flag }] : []),
    // Everyone's own work — not permission-gated.
    { href: "/admin/tasks", label: "Tasks", icon: ListChecks },
    { href: "/admin/schedule", label: "Schedule", icon: CalendarDays },
    // A personal work list with a team view, like Tasks (2026-12-03, menu
    // names audit): a field-only account no longer gets a "Deals" group
    // holding only this.
    ...(showField ? [{ href: "/admin/field", label: "Field work", icon: HardHat }] : []),
    // Every queue of decisions, in one place (2026-11-19). Billing changes
    // and date changes are readable by any admin so a requester can follow
    // theirs; the count is only what waits on THIS viewer.
    ...group(
      "approvals",
      "Approvals",
      ShieldCheck,
      [
        { href: "/admin/approvals", label: "Billing changes", icon: ShieldCheck, badge: corrections },
        { href: "/admin/timeline/requests", label: "Date changes", icon: ShieldCheck, badge: dates },
        showVisitApprovals && { href: "/admin/visits/approvals", label: "Visit approvals", icon: ShieldCheck, badge: visits },
        showRelease && { href: "/admin/billing/release-queue", label: "Release to society", icon: ShieldCheck, badge: release },
      ],
      corrections + dates + visits + release,
    ),
    { divider: "workspace" },
    ...group("societies", "Societies", Building2, [
      { href: "/admin/societies", label: "Societies", icon: Building2 },
      { href: "/admin/defaulters", label: "Defaulters", icon: Building2 },
      { href: "/admin/star-societies", label: "Star partners", icon: Building2 },
      (showUsers || showPipeline) && { href: "/admin/facility-management", label: "FM companies", icon: Building2 },
      // Asks which society first and scopes everything to it (2026-09-20).
      showPipeline && { href: "/admin/documents", label: "Documents", icon: Building2 },
      // Filed documents reach a society's portal only once checked here (2026-12-09).
      showPipeline && { href: "/admin/documents/review", label: "Document review", icon: Building2 },
      // The cross-society queue of dates to fix; each society's own
      // chronology is a tab on its page.
      { href: "/admin/timeline", label: "Date checks", icon: Building2, exact: true },
    ]),
    // Live first: checked daily.
    ...group("lighting", "Lighting", Zap, [
      showMonitoring && { href: "/admin/live-monitoring", label: "Savings vs benchmark", icon: Zap },
      showMeters && { href: "/admin/meters", label: "Meters", icon: Zap },
      showReadings && { href: "/admin/readings", label: "Monthly readings", icon: Zap },
      showMonitoring && { href: "/admin/demo-monitoring", label: "Demos in progress", icon: Zap },
      // Until every light-count change carries the corrected figure (2026-12-09).
      showMonitoring && { href: "/admin/rescale-check", label: "Light-count fixes", icon: Zap },
      // Moved here from Settings (2026-10-17, user-caught).
      showCatalog && { href: "/admin/device-catalog", label: "Light fittings catalog", icon: Zap },
    ]),
    ...group("water", "Water", Droplets, [
      showTanks && { href: "/admin/water-tanks", label: "Water tanks", icon: Droplets },
      showTanks && { href: "/admin/pump-rooms", label: "Pump rooms", icon: Droplets },
    ]),
    ...group("billing", "Billing", Receipt, [
      // Every circuit's monthly report, by society (2026-12-03).
      showBilling && { href: "/admin/savings-reports", label: "Savings reports", icon: Receipt },
      // Where each month starts: report → bill → email (2026-11-18).
      showBilling && { href: "/admin/billing/close", label: "Monthly close", icon: Receipt },
      showBilling && { href: "/admin/billing/intake", label: "Invoice intake", icon: Receipt },
      // Every email the app sent, with resend (2026-12-01).
      showBilling && { href: "/admin/emails", label: "Sent emails", icon: Receipt },
      showBilling && { href: "/admin/retail-customers", label: "Retail customers", icon: Receipt },
      // Deviations is off the menu until phase two (nothing in the live
      // monthly path raises one); jump-to still finds it.
    ]),
    // Looking after live societies (2026-11-19): visits, monthly
    // inspections, what societies raise, and what the field team raises.
    ...group("service", "Service", LifeBuoy, [
      { href: "/admin/visits", label: "Society visits", icon: LifeBuoy },
      showField && { href: "/admin/inspections", label: "Inspections", icon: LifeBuoy },
      showSupport && { href: "/admin/tickets", label: "Society requests", icon: LifeBuoy },
      { href: "/admin/help", label: "Team help desk", icon: LifeBuoy },
    ]),
    // Selling: leads, enquiries, and the public website that brings them.
    ...group("sales", "Sales", Target, [
      showPipeline && { href: "/admin/pipeline", label: "Leads & pipeline", icon: Target },
      // The public homepage's "Request an Assessment" form (2026-10-16).
      showPipeline && { href: "/admin/marketing-enquiries", label: "Website enquiries", icon: Target },
      showPipeline && { href: "/admin/homepage/testimonials", label: "Testimonials", icon: Target },
      showPipeline && { href: "/admin/homepage/societies", label: "Featured societies", icon: Target },
      { href: "/admin/public-pages", label: "Public pages", icon: Target },
    ]),
    ...group("inventory", "Inventory", Package, [
      (showField || showPipeline) && { href: "/admin/inventory", label: "Stock", icon: Package, exact: true, alsoMatches: ["/admin/inventory/where", "/admin/inventory/batches", "/admin/inventory/units"] },
      (showField || showPipeline) && { href: "/admin/spare-lights", label: "Spare lights at societies", icon: Package },
      (showField || showPipeline) && { href: "/admin/inventory/issue", label: "Issue stock", icon: Package },
      (showField || showPipeline) && { href: "/admin/inventory/custody", label: "Stock with employees", icon: Package },
      (showField || showPipeline) && { href: "/admin/inventory/receive", label: "Receive stock", icon: Package },
      (showField || showPipeline) && { href: "/admin/inventory/planning", label: "Procurement planning", icon: Package, alsoMatches: ["/admin/inventory/purchase-requirements"] },
      (showField || showPipeline) && { href: "/admin/inventory/scan", label: "Scan stock", icon: Package },
    ]),
    ...(settings.length > 0
      ? ([{ divider: "settings" }, { href: "/admin/settings", label: "Settings", icon: Settings, alsoMatches: SETTINGS_ROUTES }] as NavEntry[])
      : []),
  ];

  // What jump-to offers: exactly the pages this sidebar offers, plus each
  // Settings page, plus Notifications (reached by the bell, not the menu).
  // Keywords carry the old labels so a habit still finds its page.
  const OLD_NAMES: Record<string, string> = {
    "/admin": "portfolio dashboard",
    "/admin/tickets": "support tickets complaints",
    "/admin/marketing-enquiries": "marketing enquiries assessment",
    "/admin/homepage/testimonials": "testimonials reviews quotes homepage website",
    "/admin/homepage/societies": "homepage results societies impact savings website",
    "/admin/defaulters": "defaulter societies",
    "/admin/timeline/requests": "date change requests",
    "/admin/billing/close": "billing board",
    "/admin/societies": "all societies",
    "/admin/approvals": "corrections pending approvals",
    "/admin/visits/approvals": "visit sign-off",
    "/admin/billing/release-queue": "bill release queue",
    "/admin/facility-management": "facility management fm",
    "/admin/timeline": "timeline",
    "/admin/live-monitoring": "live monitoring",
    "/admin/readings": "monthly uploads readings",
    "/admin/demo-monitoring": "demo monitoring",
    "/admin/device-catalog": "device catalog fittings",
    "/admin/visits": "customer visits",
    "/admin/inventory/custody": "who holds what",
    "/admin/inventory/scan": "scan",
    "/admin/spare-lights": "spares gate pass exchange faulty lights",
    "/admin/inventory/planning": "purchase requirements",
    "/admin/field": "field work deals",
    "/admin/savings-reports": "monthly savings reports published",
  };
  const jumpPages: JumpPage[] = [
    ...items.flatMap((e): JumpPage[] => {
      if ("divider" in e) return [];
      if ("items" in e) return e.items.map((i) => ({ label: i.label, href: i.href, group: e.label, keywords: OLD_NAMES[i.href] }));
      return [{ label: e.label, href: e.href, keywords: OLD_NAMES[e.href] }];
    }),
    { label: "Notifications", href: "/admin/notifications" },
    ...(showBilling ? [{ label: "Deviations", href: "/admin/billing/deviations", group: "Billing", keywords: "deviations out of band" }] : []),
    ...settings.flatMap((s) => s.links.map((l) => ({ label: l.label, href: l.href, group: `Settings · ${s.title}` }))),
  ];

  return (
    <NavShell
      theme={theme}
      email={email}
      items={items}
      jump={<JumpTo pages={jumpPages} societies={jumpSocieties} />}
      homeHref="/admin"
      footerNote="FirsThing · verified savings"
      extras={<NotificationBell count={unreadCount} />}
      settings={demoAvailable ? <DemoModeToggle on={demoMode} surface="content" /> : undefined}
      // On a phone the toggle lives in the account menu, so the header still
      // has to say the mode it is in — the toggle is the only thing that does.
      mobileStatus={
        demoAvailable && demoMode ? (
          <span
            className="rounded-[var(--r-pill)] border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em]"
            style={{ borderColor: "var(--warn-line)", background: "var(--warn-bg)", color: "var(--warn-fg)" }}
          >
            Demo
          </span>
        ) : undefined
      }
    >
      {/* No demo ribbon here. Two stacked amber bars — this one and whatever
          the page itself is warning about — is one too many, and the toggle in
          the header carries the same signal (user's call, 2026-08-21). */}
      {children}
    </NavShell>
  );
}
