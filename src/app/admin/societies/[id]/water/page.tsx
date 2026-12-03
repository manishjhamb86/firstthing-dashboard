import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/admin-permissions";
import { EmptyState, PageHeader, StatusChip } from "@/components/ui";
import { formatInstant } from "@/lib/format-date";
import { SocietyTabs } from "../society-tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Water" };

const SETUP: Record<string, string> = { domestic: "Domestic", flush: "Flush", stp: "STP" };

/** One society's water: its tanks and its pump room, each linking to its own page. */
export default async function SocietyWaterPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const society = await db.society.findUnique({ where: { id }, select: { id: true, name: true, location: true } });
  if (!society) notFound();
  const [tanks, rooms] = await Promise.all([
    db.waterTank.findMany({
      where: { societyId: id },
      orderBy: [{ setupType: "asc" }, { location: "asc" }, { name: "asc" }],
      select: { id: true, name: true, setupType: true, location: true, lastLevelPercent: true, lastOnline: true, lastReportedAt: true, hasLevelSignal: true },
    }),
    db.emsPumpMeter.findMany({ where: { societyId: id }, select: { id: true, roomType: true, vendorSubjectLabel: true, lastKwh: true, lastReadingAt: true } }),
  ]);
  return (
    <>
      <PageHeader backHref="/admin/societies" title={society.name} subtitle={society.location} />
      <SocietyTabs societyId={id} active="water" />
      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <section className="card p-0" aria-label="Water tanks">
          <h2 className="border-b px-4 py-3 text-[15px] font-bold" style={{ borderColor: "var(--border)" }}>Water tanks</h2>
          {tanks.length === 0 ? (
            <div className="p-4"><EmptyState title="No tanks assigned">Assign a tank to this society from Water tanks.</EmptyState></div>
          ) : (
            <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
              {tanks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                  <Link href={`/admin/water-tanks/${t.id}`} className="font-semibold hover:underline">{t.name}</Link>
                  <span className="text-[12.5px] text-[var(--text-subtle)]">{[t.setupType ? SETUP[t.setupType] : "Not classified", t.location].filter(Boolean).join(" · ")}</span>
                  <span className="ml-auto flex items-center gap-2">
                    {t.hasLevelSignal && <span className="num font-semibold">{t.lastLevelPercent === null ? "—" : `${t.lastLevelPercent}%`}</span>}
                    <StatusChip tone={t.lastOnline ? "ok" : "bad"}>{t.lastOnline ? "Online" : "Offline"}</StatusChip>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card p-0" aria-label="Pump room">
          <h2 className="border-b px-4 py-3 text-[15px] font-bold" style={{ borderColor: "var(--border)" }}>Pump room</h2>
          {rooms.length === 0 ? (
            <div className="p-4"><EmptyState title="No pump room">A pump room appears here once its daily report is classified to this society, on Pump rooms.</EmptyState></div>
          ) : (
            <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
              {rooms.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                  <Link href={`/admin/pump-rooms/${r.id}`} className="font-semibold hover:underline">
                    {r.roomType ? `${r.roomType[0].toUpperCase()}${r.roomType.slice(1)} pump room` : r.vendorSubjectLabel}
                  </Link>
                  <span className="ml-auto text-[12.5px] text-[var(--text-muted)]">
                    {r.lastReadingAt ? `Last report ${formatInstant(r.lastReadingAt)}` : "No report yet"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
