"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { resolveAdmin } from "@/lib/admin-permissions";
import { logChange } from "@/lib/change-log";

/** How many unpaid bills before a hold, days from hold to termination, and when the rules start (2026-12-04). */
export async function saveDuesSettings(input: { monthsBeforeHold: number; daysToTerminate: number; startsOn: string; reason: string }) {
  const actor = await resolveAdmin();
  if (!actor) return { error: "Your session is no longer valid. Sign in again." };
  if (!(actor.permissions.includes("manage_pipeline") && actor.permissions.includes("manage_survey"))) {
    logger.warn("dues.settings_refused", { actorId: actor.id, reason: "not_operations_lead" });
    return { error: "These are set by the operations lead (pipeline and field permissions)." };
  }
  if (!Number.isInteger(input.monthsBeforeHold) || input.monthsBeforeHold < 1 || input.monthsBeforeHold > 12) return { error: "A hold needs 1 to 12 unpaid bills in a row." };
  if (!Number.isInteger(input.daysToTerminate) || input.daysToTerminate < 1 || input.daysToTerminate > 365) return { error: "Termination can be 1 to 365 days after the hold." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn)) return { error: "Choose the date the rules start from." };
  if (!input.reason.trim()) return { error: "Say why these are changing." };
  const before = await db.duesSetting.upsert({ where: { id: "singleton" }, create: {}, update: {} });
  const startsOn = new Date(`${input.startsOn}T00:00:00Z`);
  await db.$transaction(async (tx) => {
    await tx.duesSetting.update({ where: { id: "singleton" }, data: { monthsBeforeHold: input.monthsBeforeHold, daysToTerminate: input.daysToTerminate, startsOn, updatedById: actor.id } });
    await logChange(tx, {
      entity: "dues_setting",
      entityId: "singleton",
      kind: "edit",
      field: "dues",
      oldValue: { monthsBeforeHold: before.monthsBeforeHold, daysToTerminate: before.daysToTerminate, startsOn: before.startsOn.toISOString().slice(0, 10) },
      newValue: { monthsBeforeHold: input.monthsBeforeHold, daysToTerminate: input.daysToTerminate, startsOn: input.startsOn },
      reason: input.reason.trim(),
      actorId: actor.id,
    });
  });
  logger.info("dues.settings_saved", { actorId: actor.id, ...input, reason: undefined });
  revalidatePath("/admin/settings/dues");
  return { ok: true as const };
}
