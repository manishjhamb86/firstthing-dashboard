"use server";

import { revalidatePath } from "next/cache";
import { resolveAdmin } from "@/lib/admin-permissions";
import { logger } from "@/lib/logger";
import { publishSavingsReport } from "@/app/admin/societies/[id]/circuits/[circuitId]/reports/monthly/actions";

type Item = { circuitId: string; month: string };
type Outcome = { circuitId: string; ok: boolean; message: string };

/**
 * Publish several circuits' monthly reports in one go (2026-12-03). Each goes
 * through the circuit page's own publish, so every rule it applies — the
 * permission, nothing-changed, no counted days — applies here unchanged. One
 * refusal does not stop the rest; each row says what happened to it.
 */
export async function publishReports(items: Item[]): Promise<{ error: string } | { outcomes: Outcome[] }> {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!actor.permissions.includes("manage_pipeline")) {
    logger.warn("savings_reports.bulk_publish_refused", { actorId: actor.id, count: items.length, reason: "permission" });
    return { error: "Publishing to a society is a pipeline action (Manage pipeline)." };
  }
  if (items.length === 0) return { error: "Choose at least one report." };
  if (items.length > 100) return { error: "Publish at most 100 reports at a time." };
  const outcomes: Outcome[] = [];
  for (const it of items) {
    const r = await publishSavingsReport(it.circuitId, it.month);
    outcomes.push("error" in r ? { circuitId: it.circuitId, ok: false, message: r.error } : { circuitId: it.circuitId, ok: true, message: `Published as version ${r.version}` });
  }
  logger.info("savings_reports.bulk_published", { actorId: actor.id, requested: items.length, published: outcomes.filter((o) => o.ok).length });
  revalidatePath("/admin/savings-reports");
  return { outcomes };
}
