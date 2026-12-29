import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminPage, resolveAdmin } from "@/lib/admin-permissions";
import { EmptyState, PageHeader, Stat, StatRow, StatusChip } from "@/components/ui";
import { TanksListClient } from "./tanks-list-client";

export const dynamic = "force-dynamic";

// A sensor can be connected and still silent. Anything that has not reported
// for an hour is shown as not reporting rather than as a live figure — the
// level is still the best thing to show, it just is not current
// (user-reported 2026-08-25: the app read 45% while the device had moved on).
const STALE_AFTER_MS = 60 * 60 * 1000;
function isStale(at: Date | null): boolean {
  return at === null || new Date().getTime() - at.getTime() > STALE_AFTER_MS;
}
export const metadata = { title: "Water tanks" };

// CAP — water tank monitoring. The list mirrors the Smart Life account: every
// device appears (nothing in the account is invisible), level-bearing
// sensors are assignable to the society they serve, and that assignment is
// what scopes the portal (INV-05). The page reads the mirror, not Tuya —
// the level sampling job keeps the mirror fresh.
export default async function WaterTanksPage() {
  await requireAdminPage();
  const actor = await resolveAdmin();
  if (!actor?.permissions.includes("manage_users")) redirect("/admin");

  const [tanks, societies, config] = await Promise.all([
    db.waterTank.findMany({
      orderBy: [{ hasLevelSignal: "desc" }, { name: "asc" }],
      include: { society: { select: { id: true, name: true, location: true } } },
    }),
    db.society.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, location: true } }),
    db.tankApiConfig.findUnique({ where: { id: "singleton" } }),
  ]);

  const sensors = tanks.filter((t) => t.hasLevelSignal);
  const unassigned = sensors.filter((t) => t.societyId === null);
  const low = sensors.filter((t) => (t.lastLevelPercent ?? 100) < 25);

  const configured = config !== null || tanks.length > 0;

  return (
    <>
      <PageHeader
        title="Water tanks"
        chip={
          !configured ? (
            <StatusChip tone="neu">Not configured</StatusChip>
          ) : unassigned.length > 0 ? (
            <StatusChip tone="warn">{unassigned.length} unassigned</StatusChip>
          ) : (
            <StatusChip tone="ok">All assigned</StatusChip>
          )
        }
        subtitle="Every tank sensor — Smart Life sensors and EPT tank monitors — assign each one to the society it serves."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/water-tanks/settings#ept" className="btn-secondary">
              Add an EPT monitor
            </Link>
            <Link href="/admin/water-tanks/settings" className="btn-ghost">
              API settings
            </Link>
          </div>
        }
      />

      <StatRow>
        <Stat label="Devices" value={tanks.length} detail={`${tanks.filter((t) => t.provider === "ept").length} EPT · ${tanks.filter((t) => t.provider === "tuya").length} Smart Life`} />
        <Stat label="Tank sensors" value={sensors.length} detail="report a water level" />
        <Stat
          label="Unassigned"
          value={unassigned.length}
          tone={unassigned.length > 0 ? "warn" : "ok"}
          detail={unassigned.length === 0 ? "every sensor has a society" : "not visible to any society yet"}
        />
        <Stat
          label="Low level"
          value={low.length}
          tone={low.length > 0 ? "warn" : "ok"}
          detail={low.length === 0 ? "nothing below 25%" : "below 25% right now"}
        />
      </StatRow>

      {tanks.length === 0 ? (
        <EmptyState title={configured ? "No devices in the account" : "Not connected yet"}>
          {configured
            ? "The Smart Life account answered with no devices — add the sensors there first."
            : "Set up a Smart Life or EPT account under API settings; its tank sensors then appear here."}
        </EmptyState>
      ) : (
        <TanksListClient
          canAssign={actor.permissions.includes("manage_users")}
          societies={societies}
          syncedAt={config?.lastSyncAt?.toISOString() ?? null}
          tanks={tanks.map((t) => ({
            id: t.id,
            name: t.name,
            deviceId: t.deviceId,
            productName: t.productName,
            hasLevelSignal: t.hasLevelSignal,
            level: t.lastLevelPercent,
            online: t.lastOnline,
            reportedAt: t.lastReportedAt?.toISOString() ?? null,
            // When OUR OWN sampling job last actually fetched this device's
            // status — a different fact from reportedAt, which is the
            // device's own self-reported instant and can lag well behind a
            // poll that found nothing new (2026-10-15, user-asked: "show 2
            // timestamps, first Last Report and 2nd last updated/fetched").
            syncedAt: t.syncedAt.toISOString(),
            motorOn: t.lastMotorOn,
            motorStatus: t.lastMotorStatus,
            stale: isStale(t.lastReportedAt),
            society: t.society ? { id: t.society.id, name: t.society.name, location: t.society.location } : null,
          }))}
        />
      )}
    </>
  );
}
