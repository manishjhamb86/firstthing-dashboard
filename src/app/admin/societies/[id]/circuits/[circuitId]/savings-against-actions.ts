"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { resolveAdmin } from "@/lib/admin-permissions";
import { logger } from "@/lib/logger";
import { logChange } from "@/lib/change-log";
import { refuseSavingsAgainstChange } from "@/lib/savings-baseline";

export type SavingsAgainstResult = { error?: string };

/**
 * Choose which stored figure this circuit's savings are measured against —
 * its benchmark consumption, its theoretical consumption (2026-12-02,
 * user-specified) or the consumption the signed agreement states (2026-12-05). A thin shell: the rule is `refuseSavingsAgainstChange`.
 *
 * Operations lead only (the same technical proxy rescale uses: both
 * manage_survey and manage_pipeline), because it moves a billable figure.
 * Refuses by RETURNING — a throw reaches the browser as an opaque digest in
 * production. The old value, who, when and why go to the change log; bills
 * already released keep the basis on their own fee line and are not restated.
 */
export async function setSavingsAgainst(
  circuitId: string,
  input: { next: string; reason: string },
): Promise<SavingsAgainstResult> {
  const admin = await resolveAdmin();
  if (!admin) return { error: "Your session is no longer valid. Sign in again." };
  if (!admin.permissions.includes("manage_survey") || !admin.permissions.includes("manage_pipeline")) {
    logger.warn("circuit.savings_against_refused", { actorId: admin.id, circuitId, reason: "permission" });
    return { error: "Changing what savings are measured against is an operations lead action. It needs both pipeline and field-survey authority." };
  }

  const circuit = await db.circuit.findUnique({
    where: { id: circuitId },
    select: { id: true, societyId: true, voidedAt: true, savingsAgainst: true, preInstallBaseline: true, theoreticalBaseline: true, agreementKwhPerLight: true, siteSurvey: { select: { pipelineId: true } } },
  });
  if (!circuit || circuit.voidedAt) return { error: "Circuit not found." };

  const refusal = refuseSavingsAgainstChange({
    current: circuit.savingsAgainst,
    next: input.next,
    reason: input.reason,
    hasCommissionedBaseline: circuit.preInstallBaseline !== null,
    theoreticalBaseline: circuit.theoreticalBaseline,
    agreementKwhPerLight: circuit.agreementKwhPerLight,
  });
  if (refusal) {
    logger.warn("circuit.savings_against_refused", { actorId: admin.id, circuitId, reason: refusal, next: input.next });
    return { error: refusal };
  }
  const next = input.next as "benchmark" | "theoretical" | "agreement";
  const reason = input.reason.trim();

  await db.$transaction(async (tx) => {
    await tx.circuit.update({
      where: { id: circuitId },
      data: { savingsAgainst: next, savingsAgainstReason: reason, savingsAgainstById: admin.id, savingsAgainstAt: new Date() },
    });
    await logChange(tx, {
      entity: "circuit",
      entityId: circuitId,
      kind: "savings_against_changed",
      circuitId,
      field: "savingsAgainst",
      oldValue: circuit.savingsAgainst,
      newValue: next,
      reason,
      actorId: admin.id,
    });
  });

  logger.info("circuit.savings_against_changed", { actorId: admin.id, circuitId, from: circuit.savingsAgainst, to: next });
  revalidatePath(`/admin/societies/${circuit.societyId}/circuits/${circuitId}`);
  revalidatePath("/admin/live-monitoring");
  revalidatePath("/portal");
  return {};
}
