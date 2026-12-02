/**
 * One-off data correction (2026-12-02, user-caught): Aditya Urban Casa's
 * Basement circuit — demo 2 ran on 22 lights (its readings, ~12.5 kWh/day,
 * and the paper report's 22 lights agree). On 2026-11-03 its own count was
 * typed over with 49, the number of lights that circuit grew to from
 * 01-Apr-2026. That growth is already recorded where it belongs, as the
 * light-count change 122 → 49 effective 2026-04-01; the demo's own count is a
 * historical fact and goes back to 22. The circuit's metered count (49, owned
 * by the rescale) and its represented count are untouched; figures re-derive
 * through the single writer.
 *
 * pnpm tsx scripts/fix-urban-casa-demo2-count.ts --dry-run
 * pnpm tsx scripts/fix-urban-casa-demo2-count.ts
 */
import "./load-env";
import { db } from "../src/lib/db";
import { logChange } from "../src/lib/change-log";
import { resyncCircuitFigures } from "../src/lib/circuit-figures";

const dryRun = process.argv.includes("--dry-run");
const CIRCUIT_ID = "bf-aditya-urban-casa-ckt-1";
const DEMO_ID = "cmuu0fawh03snk5qscgz8x5t2";
const ACTOR_ID = "cmt9ocs8l0000nnqsiztkadmc"; // yogesh@firsthing.earth
const NEW_COUNT = 22;
const REASON = "Demo 2 ran on 22 lights. The 49 is the light count that circuit grew to from 01-Apr-2026, already recorded as the light-count change 122 → 49 — not the demo's own count.";

async function main() {
  const before = await db.circuit.findUniqueOrThrow({
    where: { id: CIRCUIT_ID },
    select: { meteredLightCount: true, representedLightCount: true, preInstallBaseline: true, theoreticalBaseline: true, benchmarkSavingsPct: true, lightCountAtDemoLock: true, demos: { orderBy: { sequence: "asc" }, select: { id: true, sequence: true, meteredLightCount: true, savingsPct: true } } },
  });
  console.log("before", JSON.stringify(before));
  const demo = before.demos.find((d) => d.id === DEMO_ID);
  if (!demo || demo.meteredLightCount !== 49) throw new Error(`demo 2 is not at 49 (${demo?.meteredLightCount}) — refusing`);
  if (dryRun) return;
  await db.$transaction(async (tx) => {
    await tx.circuitDemo.update({ where: { id: DEMO_ID }, data: { meteredLightCount: NEW_COUNT } });
    await logChange(tx, { entity: "circuit_demo", entityId: DEMO_ID, kind: "edit", field: "meteredLightCount", circuitId: CIRCUIT_ID, demoId: DEMO_ID, oldValue: 49, newValue: NEW_COUNT, reason: REASON, actorId: ACTOR_ID });
    await resyncCircuitFigures(tx, CIRCUIT_ID, ACTOR_ID);
  });
  const after = await db.circuit.findUniqueOrThrow({
    where: { id: CIRCUIT_ID },
    select: { meteredLightCount: true, representedLightCount: true, preInstallBaseline: true, theoreticalBaseline: true, benchmarkSavingsPct: true, lightCountAtDemoLock: true, demos: { orderBy: { sequence: "asc" }, select: { sequence: true, meteredLightCount: true, savingsPct: true } } },
  });
  console.log("after ", JSON.stringify(after));
}
main().finally(() => db.$disconnect());
