import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { thinHistory } from "@/lib/tank-sample-interval";
import { STALE_SESSION_EXIT } from "@/lib/admin-permissions";
import { resolvePortalViewer } from "@/lib/portal-viewer";
import { Card, PageHeader, StatusChip } from "@/components/ui";
import { hasGrant } from "@/lib/portal-access";
import { publishedMonthsFor } from "@/lib/published-months-loader";
import { formatDate } from "@/lib/format-date";
import { WaterPitch } from "./water-pitch";
import { TankVisual } from "@/components/tank-visual";
import { TankHistory, type LevelPoint } from "./tank-history";
import { formatInstant, timeAgo } from "@/lib/format-date";
import { readEptMonitor, resolveEptConfigFor, type EptConfig } from "@/lib/ept";
import {
  getTuyaShadow,
  levelFromProperties,
  motorOnFromProperties,
  motorStatusFromProperties,
  resolveTuyaConfigFor,
  type TuyaConfig,
} from "@/lib/tuya";
import { ValveStatus } from "@/components/valve-status";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

// Connected is not the same as reporting: a sensor silent for an hour shows
// its last level, labelled as last-reported rather than live.
const STALE_AFTER_MS = 60 * 60 * 1000;
const LOW_PCT = 25;
function isStale(at: Date | null): boolean {
  return at === null || new Date().getTime() - at.getTime() > STALE_AFTER_MS;
}
export const metadata = { title: "Water tanks" };

/** The moment this request rendered. Stamped once on the server and handed to
 *  the history card so its rolling window is identical on the server render
 *  and on hydration; a Date.now() in the client component would differ. */
function requestNow(): number {
  return Date.now();
}

// The society's own tanks, and nobody else's: the query is scoped to the
// viewer's societyId server-side (INV-05) — the assignment made in the back
// office is the only thing that puts a tank on this page.
/** The signed-in member's mobile, from the society's member register — the
 *  record linked to their login, else a current member with their email.
 *  Only a current (not ended) member of their own society counts. */
async function mobileOnRecord(profileId: string, societyId: string, email: string | null): Promise<string | null> {
  const current = { societyId, endedOn: null };
  const linked = await db.societyMember.findFirst({ where: { ...current, profileId }, select: { mobile: true } });
  if (linked) return linked.mobile;
  if (!email) return null;
  const byEmail = await db.societyMember.findFirst({
    where: { ...current, email: { equals: email, mode: "insensitive" } },
    orderBy: { createdAt: "desc" },
    select: { mobile: true },
  });
  return byEmail?.mobile ?? null;
}

export default async function PortalTanksPage() {
  const viewer = await resolvePortalViewer();
  if (!viewer?.societyId) redirect(STALE_SESSION_EXIT);
  // The sidebar hiding the tab is a courtesy; this redirect is the boundary.
  if (!hasGrant(viewer, "water_tanks")) redirect("/portal");
  const societyId = viewer.societyId;

  const tanks = await db.waterTank.findMany({
    where: { societyId, hasLevelSignal: true },
    orderBy: { name: "asc" },
  });

  // With no tanks connected the page is a pitch (water-pitch.tsx): its proof
  // is the society's own published lighting saving, and it remembers a
  // request already sent rather than inviting a second one.
  const [lightingSaved, enquiry] =
    tanks.length === 0
      ? await Promise.all([
          publishedMonthsFor(societyId).then((p) => p.sinceStart?.savedValue ?? null),
          db.ticket.findFirst({
            where: { societyId, type: "enquiry", status: { not: "resolved" }, subject: { startsWith: "Water" } },
            orderBy: { createdAt: "desc" },
            select: { createdAt: true },
          }),
        ])
      : [null, null];

  // Live refresh, best-effort and bounded: the page renders from the mirror
  // when Tuya is slow or down — residents get the last sample, honestly
  // timestamped, not an error page.
  // Each tank is read with the Tuya account it was listed in (2026-11-19).
  const cfgByAccount = new Map<string, TuyaConfig | null>();
  for (const key of new Set(tanks.filter((t) => t.provider === "tuya").map((t) => t.tankApiConfigId ?? ""))) {
    cfgByAccount.set(key, await resolveTuyaConfigFor(key || null));
  }
  const eptByAccount = new Map<string, EptConfig | null>();
  for (const key of new Set(tanks.filter((t) => t.provider === "ept").map((t) => t.tankApiConfigId ?? ""))) {
    eptByAccount.set(key, await resolveEptConfigFor(key || null));
  }
  const live = new Map<string, { level: number; reportedAt: Date; motorOn: boolean | null; motorStatus: string | null }>();
  if (tanks.length > 0) {
    await Promise.allSettled(
      tanks.map(async (t) => {
        if (t.provider === "ept") {
          const ec = eptByAccount.get(t.tankApiConfigId ?? "");
          if (!ec) return;
          try {
            const s = await readEptMonitor(ec, t.deviceId);
            if (s.levelPercent !== null && s.reportedAt)
              live.set(t.id, { level: s.levelPercent, reportedAt: s.reportedAt, motorOn: s.motorOn, motorStatus: null });
          } catch (err) {
            logger.warn("tank.portal_live_read_failed", { tankId: t.id, provider: "ept", error: String(err) });
          }
          return;
        }
        const cfg = cfgByAccount.get(t.tankApiConfigId ?? "");
        if (!cfg) return;
        try {
          const props = await getTuyaShadow(cfg, t.deviceId);
          const level = levelFromProperties(props, t.levelMax);
          if (level)
            live.set(t.id, {
              level: level.level,
              reportedAt: new Date(level.time),
              motorOn: motorOnFromProperties(props),
              motorStatus: motorStatusFromProperties(props),
            });
        } catch (err) {
          logger.warn("tank.portal_live_read_failed", { tankId: t.id, error: String(err) });
        }
      }),
    );
  }

  // 45 days: enough to answer "the whole month" and still step back past it,
  // sent whole so the card windows it without a round trip per arrow press.
  // Levels are read every few minutes (a setting, 10 by default); the last two
  // days go at full detail and older days are thinned to one reading per half
  // hour — every change of level kept — so the page stays as light as it was
  // at half-hourly sampling. The back arrow stops at the oldest reading held.
  const now = requestNow();
  const since = new Date(now - 45 * 24 * 60 * 60 * 1000);
  const readings = await db.tankLevelReading.findMany({
    where: { tankId: { in: tanks.map((t) => t.id) }, recordedAt: { gte: since } },
    orderBy: { recordedAt: "asc" },
    select: { tankId: true, levelPercent: true, recordedAt: true },
  });
  const historyByTank = new Map<string, LevelPoint[]>();
  for (const r of readings) {
    const list = historyByTank.get(r.tankId) ?? [];
    list.push([r.recordedAt.getTime(), r.levelPercent]);
    historyByTank.set(r.tankId, list);
  }
  for (const [id, list] of historyByTank) historyByTank.set(id, thinHistory(list, now - 2 * 24 * 60 * 60 * 1000));

  // One row of facts per tank, so the header chip and the cards are decided
  // by the same values rather than by two separate readings of them.
  const rows = tanks.map((t) => {
    const l = live.get(t.id);
    const reportedAt = l?.reportedAt ?? t.lastReportedAt;
    // Offline is a fault; quiet is not. These controllers report four
    // discrete levels, so a tank that has not moved a quarter has nothing to
    // send — telling a resident it is "not reporting" made a correct figure
    // look untrustworthy (the user's call, 2026-08-26).
    const quiet = !t.lastOnline;
    const unchangedFor = isStale(reportedAt);
    // What the resident sees as "Last updated" (2026-10-15, user-asked): the
    // latest moment we actually fetched this tank via the API and wrote it
    // into our own system — NOT reportedAt, which is the device's own
    // self-reported instant and can be well behind the last time we checked.
    // When this render's own live shadow read succeeded, that moment is
    // right now; otherwise it's the level sampling job's own last
    // successful fetch (syncedAt).
    const updatedAt = l ? new Date(now) : t.syncedAt;
    // The live read when it succeeded this render, else the mirror's own
    // cached value from the last sampling pass (2026-10-16, user-asked:
    // "add Motor status as Valve Status with the water monitors against
    // each sensor").
    const motorOn = l ? l.motorOn : t.lastMotorOn;
    const motorStatus = l ? l.motorStatus : t.lastMotorStatus;
    return {
      tank: t,
      level: l?.level ?? t.lastLevelPercent ?? null,
      reportedAt,
      updatedAt,
      motorOn,
      motorStatus,
      quiet,
      unchangedFor,
      offline: !t.lastOnline,
      history: historyByTank.get(t.id) ?? [],
    };
  });

  // "All healthy" beside a card reading "Not reporting" is the screen
  // contradicting itself (user-reported 2026-08-26). A silent sensor is not a
  // healthy tank — it is a tank nobody can currently see, and it says so.
  const lowCount = rows.filter((r) => !r.quiet && r.level !== null && r.level < LOW_PCT).length;
  const quietCount = rows.filter((r) => r.quiet).length;
  const headerChip =
    tanks.length === 0 ? undefined : lowCount > 0 ? (
      <StatusChip tone="warn">
        {lowCount} running low
        {quietCount > 0 ? `, ${quietCount} offline` : ""}
      </StatusChip>
    ) : quietCount > 0 ? (
      <StatusChip tone="warn">
        {quietCount} of {rows.length} offline
      </StatusChip>
    ) : (
      <StatusChip tone="ok">All healthy</StatusChip>
    );

  // Grouped the way a resident thinks about supply — Domestic, Flush, STP
  // (the revamp's ask). A tank the back office has not classified yet lands
  // in its own stated group rather than being guessed into one.
  const SETUP_META: { key: string | null; title: string; note: string }[] = [
    { key: "domestic", title: "Domestic", note: "drinking & household supply" },
    { key: "flush", title: "Flush", note: "recycled supply for flushing" },
    { key: "stp", title: "STP", note: "treated water storage" },
    { key: null, title: "Not yet classified", note: "FirsThing will assign these to a setup" },
  ];
  const groupsRaw = SETUP_META.map((g) => ({
    ...g,
    rows: rows.filter((r) => (r.tank.setupType ?? null) === g.key),
  })).filter((g) => g.rows.length > 0);

  // With a handful of tanks (user's call, 2026-09-15), headed sections are
  // more structure than there is data — a "Tower D" sub-group holding one
  // tank left a card alone beside an empty half-row. Up to FLAT_MAX tanks
  // render in ONE grid, ordered by setup then tower, with the group named on
  // each card instead of above it. Larger societies keep the sections.
  const FLAT_MAX = 6;
  const flat = rows.length <= FLAT_MAX;
  const setupTitle = (key: string | null) => SETUP_META.find((m) => m.key === key)?.title ?? "Not yet classified";
  const groups = flat
    ? [
        {
          key: "__flat",
          title: null as string | null,
          note: "",
          rows: groupsRaw.flatMap((g) =>
            [...g.rows].sort((a, b) => (a.tank.location?.trim() || "￿").localeCompare(b.tank.location?.trim() || "￿")),
          ),
        },
      ]
    : groupsRaw.map((g) => ({ ...g, title: g.title as string | null }));

  // Within a setup, sub-group by tower/building — a multi-tower complex has
  // several Domestic tanks, one per tower, and "Domestic" alone does not say
  // which is which (user-specified, 2026-09-12). A single-location group
  // (one tower, or nobody has labelled any tank yet) renders without a
  // sub-heading — the extra layer only earns its place once it distinguishes
  // something.
  function byLocation(groupRows: typeof rows) {
    if (flat) return [{ location: null, rows: groupRows }];
    const keys = [...new Set(groupRows.map((r) => r.tank.location?.trim() || null))];
    if (keys.length <= 1) return [{ location: null, rows: groupRows }];
    return keys
      .sort((a, b) => (a ?? "￿").localeCompare(b ?? "￿"))
      .map((location) => ({
        location,
        rows: groupRows.filter((r) => (r.tank.location?.trim() || null) === location),
      }));
  }

  return (
    <>
      <PageHeader
        title="Water tanks"
        subtitle={
          tanks.length === 0
            ? "Your society's tanks"
            : flat
              ? "Live levels — each tank says which supply and tower it serves."
              : "Live levels, grouped by what each setup supplies."
        }
        chip={headerChip}
      />

      {tanks.length === 0 ? (
        <WaterPitch
          lightingSaved={lightingSaved}
          sentOn={enquiry ? formatDate(enquiry.createdAt) : null}
          mobileOnRecord={tanks.length === 0 ? await mobileOnRecord(viewer.id, viewer.societyId, viewer.email) : null}
        />
      ) : (
        <>
          {/* auto-FILL, not auto-fit (user-caught 2026-09-15): a tank alone in
              its group used to stretch across the row and lay its history
              beside the facts, while the two in the next group sat side by
              side with the history beneath — one page, two orientations.
              auto-fill keeps the empty column, so every tank is the same
              width and the same shape whether it is alone or not. The 440px
              minimum makes that two columns on a desktop and one on a phone
              — never the four-column grid with three empties that the
              2026-08-26 fix was about. */}
          {groups.map((g) => {
            const groupQuiet = g.rows.filter((r) => r.quiet).length;
            return (
          <section key={g.title ?? g.key} className="mb-7">
          {g.title && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[15px] font-bold">{g.title}</h2>
                <span className="text-xs" style={{ color: "var(--text-subtle)" }}>{g.note}</span>
              </div>
              {g.rows.length > 0 &&
                (groupQuiet === 0 ? (
                  <StatusChip tone="ok">All reporting</StatusChip>
                ) : (
                  <StatusChip tone="warn">
                    {groupQuiet} of {g.rows.length} offline
                  </StatusChip>
                ))}
            </div>
          )}
          {byLocation(g.rows).map((sub) => (
          <div key={sub.location ?? "__single"}>
          {sub.location && (
            <h3 className="mb-2.5 text-[13px] font-semibold" style={{ color: "var(--text-muted)" }}>
              {sub.location}
            </h3>
          )}
          {/* Exactly two per row on desktop, never auto-fill-however-many-fit
              (user-asked, 2026-10-16: "on desktop can show two tanks in one
              row... dont touch mobile design") — a single column below `lg`
              is untouched from before this change. */}
          <div className="mb-5 grid grid-cols-1 gap-5 last:mb-0 lg:grid-cols-2">
            {sub.rows.map(({ tank: t, level, updatedAt, motorOn, motorStatus, quiet, unchangedFor, offline, history }) => {
              const isLow = !quiet && level !== null && level < LOW_PCT;
              return (
                <Card key={t.id} className="flex flex-wrap items-stretch gap-x-5 gap-y-3 p-4 sm:p-5">
                  <TankVisual pct={level ?? 0} offline={offline} width={92} height={128} pctSize={20} />
                  <div className="flex min-w-[170px] flex-1 flex-col">
                    {flat && (
                      <p className="lbl mb-1">
                        {setupTitle(t.setupType ?? null)}
                        {t.location?.trim() ? ` · ${t.location.trim()}` : ""}
                      </p>
                    )}
                    <p className="text-[15px] font-bold" title={t.name}>
                      {t.name}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs" style={{ color: "var(--text-muted)" }}>
                      {offline ? (
                        <StatusChip tone="warn">Sensor offline</StatusChip>
                      ) : isLow ? (
                        <StatusChip tone="warn">Running low</StatusChip>
                      ) : (
                        <StatusChip tone="ok">Live</StatusChip>
                      )}
                      <ValveStatus motorOn={motorOn} motorStatus={motorStatus} label="Valve: " />
                      <span>
                        Last updated <span className="num">{formatInstant(updatedAt)}</span>
                        {" · "}
                        {timeAgo(updatedAt)}
                      </span>
                    </div>
                    {quiet ? (
                      <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: "var(--text-subtle)" }}>
                        The level above is that last report, not a live reading.
                      </p>
                    ) : unchangedFor ? (
                      // Not a warning: the sensor reports four discrete levels,
                      // so an unchanged reading is the level holding steady.
                      <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: "var(--text-subtle)" }}>
                        Steady since then — this sensor reports in steps of 25%.
                      </p>
                    ) : null}
                  </div>
                  {/* The history sits beside the facts when the card is wide
                      and wraps beneath them when it is not — one rule, both
                      the one-tank and the many-tank case. */}
                  <div className="flex min-w-[248px] flex-[1.6] flex-col justify-end">
                    {history.length > 0 ? (
                      <TankHistory points={history} quiet={quiet} now={now} />
                    ) : (
                      <>
                        <p className="lbl mb-2">Level history</p>
                        <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-subtle)" }}>
                          A history appears here once this tank has been sampled — levels are
                          recorded every few minutes.
                        </p>
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
          </div>
          ))}
          </section>
            );
          })}
          <p className="mt-1 text-[13px]" style={{ color: "var(--text-muted)" }}>
            Levels refresh automatically. Only tanks assigned to your society appear here.
          </p>
        </>
      )}
    </>
  );
}
