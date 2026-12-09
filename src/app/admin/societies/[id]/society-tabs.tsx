import Link from "next/link";
import { db } from "@/lib/db";

export type SocietyTab = "overview" | "lighting" | "spares" | "water" | "reports" | "billing" | "people" | "service" | "records";

/**
 * The society page's tabs (2026-12-03, from the "Admin menu and savings
 * reports" research): one society, one place, each tab its own URL so a link
 * lands on it. Lighting and Water show only when the society has that
 * service; everything else is always there. The tabs link to the screens that
 * already do the work — none of them is a second copy of an action.
 */
export async function SocietyTabs({ societyId, active }: { societyId: string; active: SocietyTab }) {
  const [circuits, lightingLine, tanks, pumpRooms, pumpLine, spareEvents] = await Promise.all([
    db.circuit.count({ where: { societyId, voidedAt: null } }),
    db.engagement.count({ where: { societyId, serviceLine: "lighting" } }),
    db.waterTank.count({ where: { societyId } }),
    db.emsPumpMeter.count({ where: { societyId } }),
    db.engagement.count({ where: { societyId, serviceLine: "pumps" } }),
    db.spareLightEvent.count({ where: { societyId } }),
  ]);
  const base = `/admin/societies/${societyId}`;
  const tabs: { id: SocietyTab; label: string; href: string }[] = [
    { id: "overview", label: "Overview", href: base },
    ...(circuits > 0 || lightingLine > 0 ? [{ id: "lighting" as const, label: "Lighting", href: `${base}/circuits` }] : []),
    // Spare lights kept at the society (2026-12-08).
    ...(circuits > 0 || lightingLine > 0 || spareEvents > 0 ? [{ id: "spares" as const, label: "Spare lights", href: `${base}/spares` }] : []),
    ...(tanks > 0 || pumpRooms > 0 || pumpLine > 0 ? [{ id: "water" as const, label: "Water", href: `${base}/water` }] : []),
    ...(circuits > 0 ? [{ id: "reports" as const, label: "Savings reports", href: `${base}/reports` }] : []),
    { id: "billing", label: "Billing", href: `${base}/billing` },
    { id: "people", label: "People", href: `${base}/members` },
    { id: "service", label: "Service", href: `${base}/service` },
    { id: "records", label: "Records", href: `${base}/records` },
  ];
  return (
    <nav aria-label="Society" className="-mt-2 mb-5 overflow-x-auto border-b" style={{ borderColor: "var(--border)" }}>
      <ul className="flex min-w-max gap-1">
        {tabs.map((t) => {
          const on = t.id === active;
          return (
            <li key={t.id}>
              <Link
                href={t.href}
                aria-current={on ? "page" : undefined}
                className="-mb-px inline-flex min-h-[40px] items-center border-b-2 px-3 text-[13.5px] font-semibold"
                style={{ borderColor: on ? "var(--accent)" : "transparent", color: on ? "var(--accent)" : "var(--text-muted)" }}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
