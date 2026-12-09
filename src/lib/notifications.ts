import { cache } from "react";
import { formatDate } from "@/lib/format-date";
import { duesSettings, loadSocietyDues } from "@/lib/dues-loader";
import { loadShowcaseAdmin } from "@/lib/star-showcase-loader";
import { db } from "@/lib/db";
import { loadDemoSavingsMismatches, loadRescaleMismatches } from "@/lib/rescale-mismatch";
import { circuitName } from "@/lib/meter-view";
import { isCircuitInactive } from "@/lib/circuit-standing";
import {
  notificationCategory,
  NOTIFICATION_CATEGORY_LABEL,
  type Notification,
  type NotificationCategory,
} from "@/lib/notification-types";

/**
 * The notification centre's read model.
 *
 * Deliberately NOT a new table: an alert is already a durable row with an
 * open/closed lifecycle, an owner and a stated reason (`MeterAlert`), and a
 * second copy written for the bell would drift from it — the same reasoning
 * that kept the documents listing a live query rather than a shadow table.
 * What was missing was never storage; it was a place to READ them, so a
 * notification that opened and closed while nobody was looking can still be
 * found afterwards.
 *
 * The shape itself and its display category live in `notification-types.ts`
 * (an import-free module) and are re-exported here, so every existing
 * `@/lib/notifications` import keeps working unchanged.
 */
export type { Notification, NotificationCategory };
export { notificationCategory, NOTIFICATION_CATEGORY_LABEL };

/**
 * Display metadata for a notification's `kind`, centralised here (moved out
 * of the page component, 2026-10-07) so every surface that needs to label,
 * tone, link or group a notification reads the one map — a page-local copy
 * is how `replacement_followup_open` and the three `demo_*` kinds ended up
 * with no label at all (falling back to the raw kind string) and the wrong
 * tone, caught while building the category filter below.
 */
export const NOTIFICATION_KIND_LABEL: Record<string, string> = {
  offline: "Not reachable",
  out_of_range: "Out of range",
  savings_out_of_band: "Below the agreed band",
  billing_overdue: "Invoice overdue",
  billing_warning: "Overdue — warning stage",
  billing_suspended: "Suspended",
  inspection_overdue: "Inspection not filed",
  ticket_open: "Society request",
  help_open: "Field help request",
  replacement_followup_open: "Left to the society",
  demo_pre_variance: "Demo reading — before range",
  demo_post_variance: "Demo reading — after range",
  demo_readings_missing: "Demo readings missing",
  showcase_review: "Star partner to review",
  spares_exchange_open: "Spare lights to exchange",
  rescale_recompute: "Light-count figures to fix",
  billing_hold_soon: "Goes on hold soon",
  billing_termination_due: "Termination date passed",
};

// "offline"/"billing_suspended"/an unrecognised future kind default to the
// more alarming tone; every other named kind here is deliberately opted
// into the calmer one — a wrongly-alarming default is the safer failure
// mode for a kind this map hasn't seen yet.
const CALM_KINDS = new Set([
  "out_of_range",
  "savings_out_of_band",
  "billing_overdue",
  "inspection_overdue",
  "ticket_open",
  "help_open",
  "replacement_followup_open",
  "showcase_review",
  "spares_exchange_open",
]);
export function notificationTone(kind: string): "bad" | "warn" {
  return CALM_KINDS.has(kind) ? "warn" : "bad";
}

// What the link actually opens — "Open meter →" was correct for every kind
// this centre carried until billing/inspection/ticket/follow-up notifications
// joined it; a meter-flavoured label pointing at an invoice, a blank
// inspection form, or the ticket desk reads as a broken link even though the
// href itself is right.
export function notificationActionLabel(kind: string): string {
  if (kind.startsWith("billing_")) return "Open bill →";
  if (kind === "inspection_overdue") return "File it →";
  if (kind === "savings_out_of_band") return "Open circuit →";
  if (kind === "help_open") return "Open request →";
  if (kind === "ticket_open") return "Open the desk →";
  if (kind === "replacement_followup_open") return "Open circuit →";
  if (kind === "showcase_review") return "Review →";
  if (kind === "spares_exchange_open") return "Take it →";
  if (kind === "rescale_recompute") return "Fix them →";
  return "Open meter →";
}

// Only a real MeterAlert row can be acknowledged — `n.id` for a billing or
// inspection notification is an invoice id or a synthetic key, and
// `acknowledgeAlert` would correctly (but confusingly) refuse it as "no
// longer exists." Following up on those is the act itself (pay the invoice,
// file the inspection), not a separate acknowledgement.
const METER_ALERT_KINDS = new Set(["offline", "out_of_range", "savings_out_of_band"]);
export function isAcknowledgeableKind(kind: string): boolean {
  return METER_ALERT_KINDS.has(kind);
}

// Shared with meter-view.ts's isCircuitInactive — the fields it needs to say
// whether this circuit's own deal is still live, nested wherever a circuit is
// selected below.
const circuitStandingSelect = {
  siteSurvey: { select: { pipeline: { select: { closedLostStage: true, contract: { select: { status: true } } } } } },
} as const;

const include = {
  meter: {
    select: {
      id: true,
      name: true,
      removedFromAccountAt: true,
      circuitId: true,
      societyId: true,
      society: { select: { name: true } },
      circuit: { select: { id: true, societyId: true, location: true, lightType: true, name: true, voidedAt: true, ...circuitStandingSelect } },
      owner: { select: { name: true, email: true } },
    },
  },
  // A commercial alert names the circuit, which may carry readings from an
  // upload and have no meter bound at all.
  circuit: {
    select: {
      id: true,
      societyId: true,
      location: true,
      lightType: true, name: true,
      voidedAt: true,
      ...circuitStandingSelect,
      society: { select: { name: true } },
      meterDevice: { select: { owner: { select: { name: true, email: true } } } },
    },
  },
} as const;

type Row = Awaited<ReturnType<typeof db.meterAlert.findMany<{ include: typeof include }>>>[number];

const invoiceInclude = {
  calculation: { select: { id: true, period: true, societyId: true, society: { select: { name: true } } } },
} as const;

type InvoiceRow = Awaited<
  ReturnType<typeof db.billingInvoice.findMany<{ include: typeof invoiceInclude }>>
>[number];

const INVOICE_PHASE_MESSAGE: Record<string, string> = {
  overdue: "is overdue",
  warning: "is overdue and approaching suspension",
  suspended: "is suspended — field servicing is paused",
};

function invoiceOpenedAt(i: InvoiceRow): Date {
  return i.overdueTrackingAt ?? i.releasedAt ?? i.uploadedAt;
}

/**
 * CON-13's overdue/warning/suspended invoices, folded into the same
 * notification feed as meter alerts (2026-09-12) — the arrears_sweep job
 * (scripts/job-worker.ts) is what actually writes these statuses; this is
 * only the read side, the same "derived from rows of record, no shadow
 * table" call as the alert feed itself. There is no acknowledge act for an
 * invoice the way there is for a meter alert — following up on arrears is
 * exactly the `paymentStatusConfirmedAt` action already on the calculation's
 * own page, so these stay in the feed, unacknowledged, until paid.
 */
function invoiceToNotification(i: InvoiceRow): Notification {
  return {
    id: i.id,
    kind: `billing_${i.status}`,
    message: `${i.calculation.society.name}'s ${i.calculation.period} invoice ${INVOICE_PHASE_MESSAGE[i.status] ?? i.status}.`,
    openedAt: invoiceOpenedAt(i).toISOString(),
    closedAt: null,
    closedReason: null,
    acknowledgedAt: null,
    raiseCount: 1,
    subject: `Invoice ${i.number}`,
    societyName: i.calculation.society.name,
    societyId: i.calculation.societyId,
    circuitLabel: null,
    ownerLabel: null,
    href: `/admin/billing/${i.calculation.id}`,
  };
}

const STATUS_SEVERITY: Record<string, number> = { overdue: 0, warning: 1, suspended: 2 };
const INVOICE_GROUP_PHASE_MESSAGE: Record<string, string> = {
  overdue: "",
  warning: " — approaching suspension",
  suspended: " — suspended, field servicing is paused",
};

/**
 * One row per invoice buried a society under its own repeat offenders — four
 * months overdue read as four identical-looking rows (2026-10-21,
 * user-asked). Collapsed to one per society, same "a single one still gets
 * its own named row, several collapse with the count" rule
 * `societiesMissingInspection` already applies — grouped by society because
 * that's who actually gets chased, not by month.
 */
function invoicesToNotifications(rows: InvoiceRow[]): Notification[] {
  const bySociety = new Map<string, InvoiceRow[]>();
  for (const r of rows) {
    const key = r.calculation.societyId;
    const g = bySociety.get(key);
    if (g) g.push(r);
    else bySociety.set(key, [r]);
  }
  const out: Notification[] = [];
  for (const [societyId, group] of bySociety) {
    if (group.length === 1) {
      out.push(invoiceToNotification(group[0]));
      continue;
    }
    const worst = group.reduce((a, b) => (STATUS_SEVERITY[b.status] > STATUS_SEVERITY[a.status] ? b : a));
    const societyName = group[0].calculation.society.name;
    const earliest = group.reduce((min, g) => (invoiceOpenedAt(g) < min ? invoiceOpenedAt(g) : min), invoiceOpenedAt(group[0]));
    out.push({
      id: `billing:${societyId}`,
      kind: `billing_${worst.status}`,
      message: `${societyName} has ${group.length} invoices overdue${INVOICE_GROUP_PHASE_MESSAGE[worst.status] ?? ""}.`,
      openedAt: earliest.toISOString(),
      closedAt: null,
      closedReason: null,
      acknowledgedAt: null,
      raiseCount: 1,
      subject: `${group.length} invoices`,
      societyName,
      societyId,
      circuitLabel: null,
      ownerLabel: null,
      href: `/admin/societies/${societyId}`,
    });
  }
  return out;
}

// Wrapped in cache() so the notifications page — where the nav badge
// (unreadNotificationCount) and the page body (openNotifications) both run in
// one request — issues this query once, not twice.
const openInvoiceNotifications = cache(async (): Promise<Notification[]> => {
  const rows = await db.billingInvoice.findMany({
    where: { voidedAt: null, status: { in: ["overdue", "warning", "suspended"] } },
    include: invoiceInclude,
  });
  return invoicesToNotifications(rows);
});

/**
 * The dues rules' two moments operations must act on (2026-12-04): a society
 * that goes on hold within 3 days unless a payment is recorded (a payment
 * nobody has entered would otherwise hold a society that has paid), and one
 * whose termination date has passed unpaid. Read from the rows the sweep
 * writes; only societies already close to a hold are fully re-read.
 */
const openDuesNotifications = cache(async (): Promise<Notification[]> => {
  const now = new Date();
  const settings = await duesSettings();
  const [held, overdue] = await Promise.all([
    db.society.findMany({ where: { duesHoldSince: { not: null }, duesTerminateOn: { lte: now } }, select: { id: true, name: true, duesHoldSince: true, duesTerminateOn: true } }),
    db.billingInvoice.groupBy({ by: ["monthlyCalculationId"], where: { voidedAt: null, status: "overdue" } }),
  ]);
  const out: Notification[] = held.map((s) => ({
    id: `dues-terminate-${s.id}`,
    kind: "billing_termination_due",
    message: `${s.name}'s termination date, ${formatDate(s.duesTerminateOn)}, has passed unpaid. Terminate it or record the payment.`,
    openedAt: s.duesTerminateOn!.toISOString(),
    closedAt: null,
    closedReason: null,
    acknowledgedAt: null,
    raiseCount: 0,
    subject: s.name,
    societyName: s.name,
    societyId: s.id,
    circuitLabel: null,
    ownerLabel: null,
    href: `/admin/societies/${s.id}/billing`,
  }));
  if (overdue.length > 0) {
    const calcs = await db.monthlyCalculation.findMany({ where: { id: { in: overdue.map((o) => o.monthlyCalculationId) } }, select: { societyId: true } });
    const perSociety = new Map<string, number>();
    for (const c of calcs) perSociety.set(c.societyId, (perSociety.get(c.societyId) ?? 0) + 1);
    const near = [...perSociety.entries()].filter(([, n]) => n >= settings.monthsBeforeHold - 1).map(([id]) => id);
    const societies = near.length ? await db.society.findMany({ where: { id: { in: near }, duesHoldSince: null }, select: { id: true, name: true } }) : [];
    for (const soc of societies) {
      const d = await loadSocietyDues(soc.id, now);
      const n = d.nextDue;
      if (!n?.holdIfMissed || n.dueDate.getTime() - now.getTime() > 3 * 86_400_000) continue;
      out.push({
        id: `dues-hold-${soc.id}`,
        kind: "billing_hold_soon",
        message: `${soc.name} goes on hold after ${formatDate(n.dueDate)} unless ${n.number} is paid — ${d.consecutiveUnpaid} bills already unpaid. Record any payment received.`,
        openedAt: now.toISOString(),
        closedAt: null,
        closedReason: null,
        acknowledgedAt: null,
        raiseCount: 0,
        subject: soc.name,
        societyName: soc.name,
        societyId: soc.id,
        circuitLabel: null,
        ownerLabel: null,
        href: `/admin/societies/${soc.id}/billing`,
      });
    }
  }
  return out;
});

/**
 * Societies marked a defaulter (2026-10-21) — a stated, reversible operator
 * flag (src/lib/defaulter.ts), not CON-13's own automatic arrears clock.
 * Wrapped in cache() so every builder below that needs it in the same
 * request shares one query and one Set, rather than a fresh lookup each.
 */
export const defaulterSocietyIds = cache(async (): Promise<Set<string>> => {
  const rows = await db.society.findMany({ where: { markedDefaulterAt: { not: null } }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
});

/** Whether to route a notification to the defaulter section rather than the
 *  main one — true only when it names exactly one society and that society
 *  is marked a defaulter. An aggregate spanning several societies (or a
 *  notification about nothing society-specific) always stays in the main
 *  list, since it cannot be wholly attributed to a defaulter. */
function isDefaulterNotification(n: Notification, defaulterIds: Set<string>): boolean {
  return n.societyId !== null && defaulterIds.has(n.societyId);
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The IST wall-clock calendar month `n` months before the given instant, as
 *  `{ year, month }` (month 0-indexed). "Which month just closed" is a
 *  wall-clock question, not a UTC one — at 00:30 IST on the 1st the server's
 *  own UTC clock is still in the prior month, which would flag a month too
 *  early. Shift into IST first, matching this codebase's "a machine instant
 *  is read in IST" rule. */
function istMonth(now: Date, monthsAgo: number): { year: number; month: number } {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - monthsAgo, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

/** `"YYYY-MM"` for the IST calendar month before `now`'s — the last period
 *  that has actually fully elapsed. */
function previousPeriod(now: Date): string {
  const { year, month } = istMonth(now, 1);
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/**
 * The monthly-inspection reminder (2026-09-14) — the other half of the same
 * bundled instruction the photo-capture build closed the first half of.
 *
 * Deliberately a pure read, not a job: unlike CON-13's arrears clock there is
 * no state to advance here, only a question — "has this society's inspection
 * for the period that just closed been filed?" — that a live query answers
 * for free, so no `Job` row, no written column, nothing that can drift from
 * the `Inspection` rows it reads. The check fires once a period has FULLY
 * elapsed (the previous calendar month), not partway through the current
 * one — a society isn't "overdue" for a month that still has days left in
 * it, and picking an arbitrary day-of-month threshold to flag it early would
 * be an invented rule nobody asked for.
 *
 * Scoped to every society with an ACTIVE contract — the set already used to
 * decide who is billable (`admin/billing/page.tsx`'s own contract query) —
 * since a society with no live engagement has nothing for a field visit to
 * check. One inspection anywhere in the society for the period counts,
 * whichever area or circuit it was filed against; this is a "did anyone
 * visit," not a per-circuit requirement.
 */
/** The period the reminder is about — the last IST month to fully elapse. */
export function inspectionReminderPeriod(now = new Date()): string {
  return previousPeriod(now);
}

/**
 * `"YYYY-MM"` for the IST calendar month `now` itself falls in — the still-
 * open month a society's current-month filing status is judged against
 * (`src/lib/inspection-intelligence.ts`'s `currentMonthSummary`). Exported
 * as its own named function, symmetric with `inspectionReminderPeriod`
 * above, rather than inlining the IST-month arithmetic a second place —
 * this product's own standing rule that a machine instant is read in IST.
 */
export function currentInspectionPeriod(now = new Date()): string {
  const { year, month } = istMonth(now, 0);
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/**
 * Which societies owe an inspection for `period`, newest contract set first.
 *
 * Exported so the notification and the inspections page's own "not filed"
 * panel read ONE query rather than two that can disagree about who is
 * overdue — the fault this whole review pass was about.
 */
export const societiesMissingInspection = cache(
  async (period: string): Promise<{ societyId: string; name: string }[]> => {
    const societies = await db.contract.findMany({
      where: { status: "active" },
      select: { societyId: true, society: { select: { name: true } } },
      distinct: ["societyId"],
    });
    if (societies.length === 0) return [];

    // A FINALIZED inspection counts (totalLightsChecked is written only at
    // finalize) — a bare draft that was started and abandoned must not silence
    // the reminder, the same rule the portal's "latest inspection" query uses.
    const filed = await db.inspection.findMany({
      where: {
        societyId: { in: societies.map((s) => s.societyId) },
        period,
        voidedAt: null,
        totalLightsChecked: { not: null },
      },
      select: { societyId: true },
    });
    const filedIds = new Set(filed.map((f) => f.societyId));

    return societies
      .filter((s) => !filedIds.has(s.societyId))
      .map((s) => ({ societyId: s.societyId, name: s.society.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
);

/**
 * Collapsed to ONE row when more than one society owes an inspection
 * (2026-09-20, the user's call).
 *
 * A row per society is the honest shape, and it was also unreadable: with no
 * inspection ever filed against 14 active contracts, 14 of the bell's 15
 * items were the same sentence, and a badge that always reads 15 stops being
 * a signal at all. The collapsed row carries the count and links to the list
 * of exactly who, so nothing is hidden — it is one click further away.
 *
 * A single overdue society still gets its own named row: "Ace City's 2026-08
 * inspection was never filed" is more useful than "1 society has not filed",
 * and it links straight to that society's prefilled form.
 *
 * Shared by both the main feed and the defaulter feed (2026-10-21): each
 * calls this with its own slice of `missing` — the aggregate-or-single rule
 * applies independently inside each slice, so a defaulter society never
 * surfaces inside a MAIN aggregate's count, and vice versa. `idSuffix`
 * keeps a multi-society aggregate's id from colliding when both slices
 * happen to produce one in the same request.
 */
function buildInspectionOverdueNotifications(
  missing: { societyId: string; name: string }[],
  period: string,
  closedAt: Date,
  idSuffix: string,
): Notification[] {
  if (missing.length === 0) return [];

  const base = {
    kind: "inspection_overdue",
    openedAt: closedAt.toISOString(),
    closedAt: null,
    closedReason: null,
    acknowledgedAt: null,
    raiseCount: 1,
    subject: `${period} inspection`,
    circuitLabel: null,
    ownerLabel: null,
  };

  if (missing.length === 1) {
    const only = missing[0];
    return [
      {
        ...base,
        id: `inspection-overdue-${only.societyId}-${period}`,
        message: `${only.name}'s ${period} inspection was never filed.`,
        societyName: only.name,
        societyId: only.societyId,
        href: `/admin/inspections/new?societyId=${only.societyId}`,
      },
    ];
  }

  return [
    {
      ...base,
      id: `inspection-overdue-${period}${idSuffix}`,
      message: `${missing.length} societies have no ${period} inspection on file.`,
      societyName: null,
      // Several societies, no single one to attribute this to — see
      // isDefaulterNotification's own comment on why that keeps it out of
      // the defaulter split by construction, not by a special case here.
      societyId: null,
      href: `/admin/inspections?missing=${period}`,
    },
  ];
}

/** `{period, closedAt}` the inspection-overdue builders share, computed once. */
function inspectionOverduePeriod(now: Date): { period: string; closedAt: Date } {
  const period = inspectionReminderPeriod(now);
  // Start of the current IST month — the moment the previous period closed,
  // used only to order these rows in the feed.
  const cur = istMonth(now, 0);
  return { period, closedAt: new Date(Date.UTC(cur.year, cur.month, 1) - IST_OFFSET_MS) };
}

const openInspectionOverdueNotifications = cache(async (): Promise<Notification[]> => {
  const now = new Date();
  const { period, closedAt } = inspectionOverduePeriod(now);
  const [missing, defaulterIds] = await Promise.all([societiesMissingInspection(period), defaulterSocietyIds()]);
  const normal = missing.filter((m) => !defaulterIds.has(m.societyId));
  return buildInspectionOverdueNotifications(normal, period, closedAt, "");
});

/** The defaulter-society slice of the same reminder — read only by
 *  defaulterNotifications() below. */
const openDefaulterInspectionOverdueNotifications = cache(async (): Promise<Notification[]> => {
  const now = new Date();
  const { period, closedAt } = inspectionOverduePeriod(now);
  const [missing, defaulterIds] = await Promise.all([societiesMissingInspection(period), defaulterSocietyIds()]);
  const defaulterMissing = missing.filter((m) => defaulterIds.has(m.societyId));
  return buildInspectionOverdueNotifications(defaulterMissing, period, closedAt, "-defaulter");
});

/**
 * Open society requests (the portal's ticket desk).
 *
 * Folded into the feed itself (2026-09-20) rather than staying a separate
 * query the bell counted and the page re-fetched on its own. The bell already
 * added `db.ticket.count` to its total, so the notifications page had to
 * issue its own matching `findMany` to "show what the badge counted" — its
 * own comment said exactly that. Two queries kept in step by hand is the
 * shape this codebase keeps finding as a bug, and it left the Portfolio with
 * no way to show them at all without writing a third. One feed, three
 * readers.
 *
 * In-progress tickets deliberately stay out: taking one up IS the attention
 * this feed asks for.
 */
const openTicketNotifications = cache(async (): Promise<Notification[]> => {
  const rows = await db.ticket.findMany({
    where: { status: "open" },
    orderBy: { createdAt: "asc" },
    include: { society: { select: { name: true } } },
  });
  return rows.map((t) => ({
    id: t.id,
    kind: "ticket_open",
    message: `${t.society.name} raised a request: ${t.subject}`,
    openedAt: t.createdAt.toISOString(),
    closedAt: null,
    closedReason: null,
    // Resolving it with a stated outcome is the act; there is no separate
    // "seen" state, so these never read as acknowledged.
    acknowledgedAt: null,
    raiseCount: 1,
    subject: t.subject,
    societyName: t.society.name,
    societyId: t.societyId,
    circuitLabel: null,
    ownerLabel: null,
    href: "/admin/tickets",
  }));
});

/**
 * Field Help reports waiting on a person (docs/engineering/21-field-help.md):
 * a bug, a blocker on site, a suggestion, a question the AI could not answer,
 * or one the AI could not read at all. An answered question stays out — the
 * AI's answer IS the attention; a reply from the reporter brings it back.
 */
const openHelpNotifications = cache(async (): Promise<Notification[]> => {
  const rows = await db.helpReport.findMany({
    where: { status: "open" },
    orderBy: { createdAt: "asc" },
    include: { reporter: { select: { name: true, email: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    kind: "help_open",
    message: `${r.reporter.name ?? r.reporter.email} asked for help: ${r.title ?? (r.description.slice(0, 60) || "voice note")}`,
    openedAt: r.createdAt.toISOString(),
    closedAt: null,
    closedReason: null,
    acknowledgedAt: null,
    raiseCount: 1,
    subject: r.title ?? "Help request",
    societyName: null,
    societyId: null,
    circuitLabel: null,
    ownerLabel: null,
    href: `/admin/help/${r.id}`,
  }));
});

/**
 * Open "the society agreed to finish these lights itself" handoffs
 * (2026-10-06) — visible to ops so a society that never gets around to it
 * isn't forgotten. No acknowledge act: the society marking it done IS the
 * resolution, same shape as the ticket feed.
 */
const openReplacementFollowUpNotifications = cache(async (): Promise<Notification[]> => {
  const rows = await db.demoReplacementFollowUp.findMany({
    where: { plan: "society_completes", completedAt: null, voidedAt: null },
    orderBy: { raisedAt: "asc" },
    include: {
      circuit: {
        select: { id: true, societyId: true, location: true, lightType: true, name: true, voidedAt: true, ...circuitStandingSelect, society: { select: { name: true } } },
      },
    },
  });
  // Chasing a society to finish lights on a deal that has since closed is
  // pointless — the same circuit-closed rule the meter alerts use (2026-10-21).
  return rows
    .filter((f) => !isCircuitInactive(f.circuit))
    .map((f) => {
      const remaining = Array.isArray(f.remaining) ? (f.remaining as { remainingCount?: number }[]) : [];
      const total = remaining.reduce((n, l) => n + (Number(l.remainingCount) || 0), 0);
      const label = circuitName(f.circuit);
      return {
        id: f.id,
        kind: "replacement_followup_open",
        message: `${f.circuit.society.name} · ${label}: ${total} light${total === 1 ? "" : "s"} still waiting on the society.`,
        openedAt: f.raisedAt.toISOString(),
        closedAt: null,
        closedReason: null,
        acknowledgedAt: null,
        raiseCount: 1,
        subject: label,
        societyName: f.circuit.society.name,
        societyId: f.circuit.societyId,
        circuitLabel: label,
        ownerLabel: null,
        href: `/admin/societies/${f.circuit.societyId}/circuits/${f.circuit.id}`,
      };
    });
});

/**
 * Whether this alert's own context has closed — the meter deleted from the
 * account, detached from everything, or assigned to a circuit that is no
 * longer live (2026-10-21, user-asked: "if a society is closed, a circuit is
 * closed, meter detached... the alerts should disappear"). Computed live
 * from the rows that are already the source of truth, not a stored marker:
 * a deal reopening or a circuit coming back un-suppresses the SAME alert for
 * free, with no second write path to remember — the drift risk is exactly
 * what left the AIPL alert open for five weeks in the first place.
 */
function alertContextClosed(a: Row): boolean {
  if (a.meter) {
    if (a.meter.removedFromAccountAt !== null) return true;
    if (a.meter.circuitId === null && a.meter.societyId === null) return true;
    return isCircuitInactive(a.meter.circuit);
  }
  return isCircuitInactive(a.circuit);
}

function toNotification(a: Row): Notification {
  const circuit = a.circuit ?? a.meter?.circuit ?? null;
  const owner = a.meter?.owner ?? a.circuit?.meterDevice?.owner ?? null;
  return {
    id: a.id,
    kind: a.kind,
    message: a.message,
    openedAt: a.openedAt.toISOString(),
    closedAt: a.closedAt?.toISOString() ?? null,
    closedReason: a.closedReason,
    acknowledgedAt: a.acknowledgedAt?.toISOString() ?? null,
    raiseCount: a.raiseCount,
    subject: a.meter?.name ?? (circuit ? circuitName(circuit) : "Unknown"),
    societyName: a.meter?.society?.name ?? a.circuit?.society?.name ?? null,
    societyId: circuit?.societyId ?? a.meter?.societyId ?? null,
    circuitLabel: circuit ? circuitName(circuit) : null,
    ownerLabel: owner ? (owner.name ?? owner.email) : null,
    // A commercial shortfall belongs on the monitoring screen where the
    // figures are; a hardware fault belongs on the meter. A demo still mid-
    // window belongs on the circuit's own page, where the demo steps and
    // readings live — live-monitoring is for AFTER commissioning.
    href: DEMO_ALERT_KINDS.has(a.kind) && circuit
      ? `/admin/societies/${circuit.societyId}/circuits/${circuit.id}`
      : a.kind === "savings_out_of_band" && circuit
        ? `/admin/live-monitoring/${circuit.id}`
        : a.meter
          ? `/admin/meters/${a.meter.id}`
          : circuit
            ? `/admin/live-monitoring/${circuit.id}`
            : "/admin/notifications",
  };
}

const DEMO_ALERT_KINDS = new Set(["demo_pre_variance", "demo_post_variance", "demo_readings_missing"]);

/**
 * How many need attention right now — the number on the bell.
 *
 * Counts OPEN and UNACKNOWLEDGED only. An acknowledged alert stays open (the
 * meter is still down) but stops nagging: the badge is "how much is
 * unattended", not "how much is wrong", or it never returns to zero and
 * stops meaning anything.
 */
export const unreadNotificationCount = cache(async (): Promise<number> => {
  // Counted off the feed itself, so the badge and every surface that renders
  // the feed are arithmetically the same answer rather than two lists kept in
  // step by hand. `openNotifications` is cache()-memoized, so a page that
  // also renders the list pays for this once.
  const open = await openNotifications();
  return open.filter((n) => n.acknowledgedAt === null).length;
});

/**
 * Star partners waiting on a person (2026-10-21): societies the system raised
 * as paying on time, and proposals made by hand. One aggregate row — the
 * review happens on the star page, not here. Derived, like every other
 * source in this feed; nothing is written to raise it.
 */
const openShowcaseNotifications = cache(async (): Promise<Notification[]> => {
  const rows = await loadShowcaseAdmin();
  const raised = rows.filter((r) => r.candidate).length;
  const proposed = rows.filter((r) => r.pending).length;
  const waiting = raised + proposed;
  if (waiting === 0) return [];
  const parts = [
    raised > 0 && `${raised} ${raised === 1 ? "society qualifies" : "societies qualify"} as a star partner`,
    proposed > 0 && `${proposed} ${proposed === 1 ? "proposal awaits" : "proposals await"} a decision`,
  ].filter(Boolean);
  const oldest = rows
    .flatMap((r) => (r.pending ? [r.pending.proposedAt] : []))
    .sort((a, b) => a.getTime() - b.getTime())[0];
  return [
    {
      id: "showcase-review",
      kind: "showcase_review",
      message: `${parts.join("; ")}.`,
      openedAt: (oldest ?? new Date()).toISOString(),
      closedAt: null,
      closedReason: null,
      acknowledgedAt: null,
      raiseCount: 1,
      subject: "Star partners",
      societyName: null,
      societyId: null,
      circuitLabel: null,
      ownerLabel: null,
      href: "/admin/star-societies",
    },
  ];
});

/**
 * Light-count changes still carrying the figure from before the formula
 * changed (2026-12-09, user-asked: visible until every one is fixed). One
 * row; it disappears by itself when the last entry matches.
 */
const openRescaleRecomputeNotifications = cache(async (): Promise<Notification[]> => {
  const [rows, demoRows] = await Promise.all([loadRescaleMismatches(), loadDemoSavingsMismatches()]);
  if (rows.length + demoRows.length === 0) return [];
  const societies = [...new Set([...rows, ...demoRows].map((r) => r.societyName))];
  return [
    {
      id: "rescale-recompute",
      kind: "rescale_recompute",
      message: `${[rows.length > 0 && `${rows.length} light-count change${rows.length === 1 ? "" : "s"}`, demoRows.length > 0 && `${demoRows.length} demo figure${demoRows.length === 1 ? "" : "s"}`].filter(Boolean).join(" and ")} still carry the old calculation: ${societies.join(", ")}.`,
      openedAt: new Date("2026-12-09T00:00:00Z").toISOString(),
      closedAt: null,
      closedReason: null,
      acknowledgedAt: null,
      raiseCount: 1,
      subject: "Light-count figures",
      societyName: null,
      societyId: null,
      circuitLabel: null,
      ownerLabel: null,
      href: "/admin/rescale-check",
    },
  ];
});

/**
 * Spare-light exchanges nobody has taken yet (2026-12-08): a society replaced
 * faulty lights with its spares and someone needs to bring fresh ones. Taking
 * the exchange is the act that clears it. Derived, like every other source.
 */
const openSpareExchangeNotifications = cache(async (): Promise<Notification[]> => {
  const rows = await db.spareExchange.findMany({ where: { status: "open" }, orderBy: { createdAt: "asc" }, include: { society: { select: { name: true } } } });
  return rows.map((e) => ({
    id: e.id,
    kind: "spares_exchange_open",
    message: `${e.society.name} replaced faulty lights with its spares — bring ${e.plannedGive} working and collect ${e.plannedCollect} faulty (gate pass ${e.number}).`,
    openedAt: e.createdAt.toISOString(),
    closedAt: null,
    closedReason: null,
    acknowledgedAt: null,
    raiseCount: 1,
    subject: `Spare lights · ${e.society.name}`,
    societyName: e.society.name,
    societyId: e.societyId,
    circuitLabel: null,
    ownerLabel: null,
    href: `/admin/spare-lights/${e.id}`,
  }));
});

/**
 * Everything still open, worst-first by age — EXCLUDING any society marked a
 * defaulter (2026-10-21, user-asked: "the notifications of those societies
 * will not be part of main notification window"). Its notifications are not
 * dropped, only moved: see defaulterNotifications() below, which reads the
 * identical rows and keeps exactly the ones this filters out.
 */
export const openNotifications = cache(async (): Promise<Notification[]> => {
  const [alertRows, invoiceNotifications, inspectionNotifications, ticketNotifications, helpNotifications, followUpNotifications, defaulterIds] =
    await Promise.all([
      db.meterAlert.findMany({ where: { closedAt: null }, orderBy: { openedAt: "asc" }, include }),
      openInvoiceNotifications(),
      openInspectionOverdueNotifications(),
      openTicketNotifications(),
      openHelpNotifications(),
      openReplacementFollowUpNotifications(),
      defaulterSocietyIds(),
    ]);
  const all = [
    ...alertRows.filter((a) => !alertContextClosed(a)).map(toNotification),
    ...invoiceNotifications,
    ...(await openDuesNotifications()),
    ...inspectionNotifications,
    ...ticketNotifications,
    ...helpNotifications,
    ...followUpNotifications,
    ...(await openShowcaseNotifications()),
    ...(await openSpareExchangeNotifications()),
    ...(await openRescaleRecomputeNotifications()),
  ];
  return all
    .filter((n) => !isDefaulterNotification(n, defaulterIds))
    .sort((a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime());
});

/**
 * The flip side of openNotifications() — everything open that names a
 * society marked a defaulter, grouped here instead of the main window
 * (2026-10-21). Reads the same underlying rows (invoices, meter alerts,
 * tickets, replacement follow-ups, the inspection reminder in its own
 * defaulter-only slice); nothing here is a second write path, only a second
 * read of the same rows of record.
 */
export const defaulterNotifications = cache(async (): Promise<Notification[]> => {
  const defaulterIds = await defaulterSocietyIds();
  if (defaulterIds.size === 0) return [];
  const [alertRows, invoiceNotifications, inspectionNotifications, ticketNotifications, followUpNotifications] = await Promise.all([
    db.meterAlert.findMany({ where: { closedAt: null }, orderBy: { openedAt: "asc" }, include }),
    openInvoiceNotifications(),
    openDefaulterInspectionOverdueNotifications(),
    openTicketNotifications(),
    openReplacementFollowUpNotifications(),
  ]);
  const all = [
    ...alertRows.filter((a) => !alertContextClosed(a)).map(toNotification),
    ...invoiceNotifications,
    ...inspectionNotifications,
    ...ticketNotifications,
    ...followUpNotifications,
  ];
  return all
    .filter((n) => isDefaulterNotification(n, defaulterIds))
    .sort((a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime());
});

/** The history — resolved alerts, most recently closed first. */
/**
 * `since` keeps the Resolved list from growing forever on screen (2026-10-13,
 * user-caught) without ever deleting anything — every closed alert stays a
 * real row, this just narrows which ones render by default. Omitted (or
 * `null`) shows the full history, capped only by `limit` as before.
 */
export async function pastNotifications(opts: { limit?: number; since?: Date | null } = {}): Promise<Notification[]> {
  const { limit = 50, since } = opts;
  const rows = await db.meterAlert.findMany({
    where: { closedAt: since ? { not: null, gte: since } : { not: null } },
    orderBy: { closedAt: "desc" },
    take: limit,
    include,
  });
  return rows.map(toNotification);
}
