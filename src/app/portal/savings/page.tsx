import { redirect } from "next/navigation";
import { STALE_SESSION_EXIT } from "@/lib/admin-permissions";
import { resolvePortalViewer } from "@/lib/portal-viewer";
import { hasGrant } from "@/lib/portal-access";
import { societyEnergy } from "@/lib/portal-energy";
import { publishedMonthsFor } from "@/lib/published-months-loader";
import { loadSocietyPumpSavings } from "@/lib/pump-savings-loader";
import { meterHourly, societyMeterRows } from "@/lib/meter-view";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import {
  electricityFromBills,
  electricityFromDays,
  electricityFromHours,
  waterSeries,
  type SavingsPeriod,
  type SavingsSeries,
} from "@/lib/portal-savings";
import { SavingsView } from "./savings-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Savings" };

/**
 * The society's savings, electricity and water, by hour / day / month /
 * overall (2026-12-03, designed on the "Customer savings tab" canvas). A
 * society with no pump room sees no water card.
 */
export default async function PortalSavingsPage() {
  const viewer = await resolvePortalViewer();
  if (!viewer?.societyId) redirect(STALE_SESSION_EXIT);
  const showElec = hasGrant(viewer, "electricity");
  const showWater = hasGrant(viewer, "water_tanks");
  if (!showElec && !showWater) redirect("/portal");
  const societyId = viewer.societyId;

  const [society, energy, published, pump] = await Promise.all([
    db.society.findUnique({ where: { id: societyId }, select: { name: true, location: true, electricityUnitRate: true } }),
    showElec ? societyEnergy(societyId) : null,
    showElec ? publishedMonthsFor(societyId) : null,
    showWater ? loadSocietyPumpSavings(societyId) : null,
  ]);

  let elec: Partial<Record<SavingsPeriod, SavingsSeries>> | null = null;
  if (energy && energy.circuits.length > 0) {
    const metered = energy.circuits.reduce((n, c) => n + c.lightCount, 0);
    const represented = energy.circuits.reduce((n, c) => n + c.representedLightCount, 0);
    const scale = metered > 0 ? represented / metered : 1;
    // The rate the bills are priced at: a released month's saved ₹ ÷ its kWh.
    const latest = published?.latest ?? null;
    // Before any bill is released: the contract's unit rate, then the
    // society's recorded tariff.
    const contractRate =
      (
        await db.contractTermVersion.findFirst({
          where: { contract: { societyId, serviceLine: "lighting" } },
          orderBy: [{ effectiveFrom: "desc" }],
          select: { unitElectricityRate: true },
        })
      )?.unitElectricityRate ?? null;
    const rate = latest && latest.savedKwh > 0 ? latest.savedValue / latest.savedKwh : (contractRate ?? society?.electricityUnitRate ?? null);

    // The latest day any of the society's meters reported hour by hour.
    const circuitIds = new Set(energy.circuits.map((c) => c.id));
    const meters = (await societyMeterRows(societyId)).filter((m) => m.circuitId && circuitIds.has(m.circuitId));
    const perMeter = await Promise.all(meters.map(async (m) => ({ circuitId: m.circuitId!, days: await meterHourly(m.id, 2, societyId) })));
    const latestDay = perMeter.flatMap((p) => p.days.map((d) => d.day)).sort().at(-1) ?? null;
    let hourSeries: SavingsSeries | undefined;
    if (latestDay) {
      const hours = new Map<number, number>();
      let baselinePerDay = 0;
      for (const p of perMeter) {
        const d = p.days.find((x) => x.day === latestDay);
        if (!d) continue;
        for (const h of d.hours) hours.set(h.hour, (hours.get(h.hour) ?? 0) + h.kWh);
        baselinePerDay += energy.circuits.find((c) => c.id === p.circuitId)?.baselineNow ?? 0;
      }
      if (baselinePerDay > 0) {
        hourSeries = electricityFromHours(latestDay, [...hours].map(([hour, kWh]) => ({ hour, kWh })), baselinePerDay, scale, rate);
      }
    }
    elec = {
      ...(hourSeries ? { hour: hourSeries } : {}),
      day: electricityFromDays(energy.daily, scale, rate),
      ...(published && published.months.length > 0
        ? { month: electricityFromBills(published.months, "month"), overall: electricityFromBills(published.months, "overall") }
        : {}),
    };
  }

  const water: Partial<Record<SavingsPeriod, SavingsSeries>> | null =
    pump && pump.days.length > 0
      ? {
          day: waterSeries(pump.days, pump.tariff, "day"),
          month: waterSeries(pump.days, pump.tariff, "month"),
          overall: waterSeries(pump.days, pump.tariff, "overall"),
        }
      : null;

  const lights = energy?.circuits.reduce((n, c) => n + c.representedLightCount, 0) ?? 0;

  return (
    <>
      <PageHeader title="Your savings" subtitle={society ? `${society.name}${society.location ? ` · ${society.location}` : ""}` : undefined} />
      <SavingsView elec={elec} water={water} lights={lights} waterSince={pump?.baseline.savingsFrom.toISOString().slice(0, 10) ?? null} />
    </>
  );
}
