/**
 * One-off (2026-12-09, the user's formula): recompute every live light-count
 * change's rescaled baseline as
 *   ((commissioned baseline − kept fittings' draw) ÷ commissioned lights × new lights) + kept draw
 * — from the commissioned figures, never chained from the previous change.
 * Arihant Arden's two entries were 27.66 and 21.29; they become 27.37 and 25.92.
 *
 *   pnpm tsx scripts/fix-rescale-kept-draw.ts --dry-run
 *   pnpm tsx scripts/fix-rescale-kept-draw.ts --actor <adminUserId>
 *
 * Each change is logged with its old value, and the published months from the
 * earliest changed entry on are re-derived, as recording a change does.
 */
import "./load-env";
import { db } from "../src/lib/db";
import { rescaledBaselineFor } from "../src/lib/benchmark-rescale";
import { rescaleBasisOf } from "../src/lib/rescale-basis";
import { logChange } from "../src/lib/change-log";
import { rederiveInvoiceMonthsAfterRescale } from "../src/lib/invoice-rederive";

const dry = process.argv.includes("--dry-run");
const actorIdx = process.argv.indexOf("--actor");
const actorId = actorIdx > 0 ? process.argv[actorIdx + 1] : null;

(async () => {
  if (!dry && !actorId) throw new Error("Pass --actor <adminUserId> (or --dry-run).");
  const circuits = await db.circuit.findMany({
    where: { rescaleEvents: { some: { voidedAt: null } } },
    select: {
      id: true,
      name: true,
      society: { select: { name: true } },
      preInstallBaseline: true,
      meteredLightCount: true,
      devices: true,
      rescaleEvents: { orderBy: { effectiveDate: "asc" } },
    },
  });
  let changed = 0;
  for (const c of circuits) {
    if (c.preInstallBaseline == null) continue;
    const basis = rescaleBasisOf(c);
    const updates: { id: string; from: number; to: number; effective: Date; count: number }[] = [];
    for (const e of c.rescaleEvents.filter((x) => !x.voidedAt)) {
      const to = rescaledBaselineFor({ ...basis, newLightCount: e.newLightCount });
      if (Math.abs(to - e.rescaledBaseline) > 1e-6) updates.push({ id: e.id, from: e.rescaledBaseline, to, effective: e.effectiveDate, count: e.newLightCount });
    }
    if (updates.length === 0) continue;
    console.log(
      `${c.society.name} · ${c.name}: commissioned ${basis.commissionedBaseline.toFixed(2)} on ${basis.commissionedLightCount} lights, kept ${basis.keptKwh.toFixed(2)} kWh/day`,
    );
    for (const u of updates) console.log(`   ${u.effective.toISOString().slice(0, 10)} → ${u.count} lights: ${u.from.toFixed(2)} → ${u.to.toFixed(2)}`);
    changed += updates.length;
    if (dry) continue;
    await db.$transaction(async (tx) => {
      for (const u of updates) {
        await tx.benchmarkRescaleEvent.update({ where: { id: u.id }, data: { rescaledBaseline: u.to, previousBaseline: basis.commissionedBaseline } });
        await logChange(tx, {
          entity: "benchmark_rescale_event",
          entityId: u.id,
          kind: "rescale_recomputed",
          circuitId: c.id,
          field: "rescaledBaseline",
          oldValue: u.from,
          newValue: u.to,
          reason: "Recomputed with kept fittings' draw left as it was, from the commissioned figures (user's formula, 2026-12-09)",
          actorId,
        });
      }
    });
    const earliest = updates.map((u) => u.effective.toISOString().slice(0, 7)).sort()[0];
    const r = await rederiveInvoiceMonthsAfterRescale(c.id, earliest, actorId!);
    console.log(`   re-derived ${r.rederivedCalculationIds.length} published month(s) from ${earliest}`);
  }
  console.log(`${dry ? "Would change" : "Changed"} ${changed} entr${changed === 1 ? "y" : "ies"}.`);
  process.exit(0);
})();
