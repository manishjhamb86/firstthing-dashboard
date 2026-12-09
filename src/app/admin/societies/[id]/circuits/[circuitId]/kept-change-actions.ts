"use server";

// Record or void a change to fittings kept on a circuit (2026-12-09). The
// rules live in src/lib/kept-fitting-change.ts; this is the DB shell. A
// change moves what comes off every saving from its date on, so it is an
// operations-lead act, logged with its reason, and the figures and the
// society's published months are re-derived from that date.

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { resolveAdmin } from "@/lib/admin-permissions";
import { logChange } from "@/lib/change-log";
import { resyncCircuitFigures } from "@/lib/circuit-figures";
import { refuseKeptFittingChange } from "@/lib/kept-fitting-change";
import { rederiveInvoiceMonthsAfterRescale } from "@/lib/invoice-rederive";

type Outcome = { error: string } | { ok: true };

type Admin = NonNullable<Awaited<ReturnType<typeof resolveAdmin>>>;

async function opsLead(event: string, detail: Record<string, unknown>): Promise<{ error: string } | { admin: Admin }> {
  const admin = await resolveAdmin();
  if (!admin) return { error: "Your session is no longer valid. Sign in again." };
  const p = admin.permissions as string[];
  if (!(p.includes("manage_survey") && p.includes("manage_pipeline"))) {
    logger.warn(event, { actorId: admin.id, ...detail, reason: "not_ops" });
    return { error: "Recording a change to kept fittings is an operations lead action." };
  }
  return { admin };
}

async function afterChange(circuitId: string, societyId: string, from: Date, actorId: string) {
  try {
    await rederiveInvoiceMonthsAfterRescale(circuitId, from.toISOString().slice(0, 7), actorId);
  } catch (err) {
    logger.warn("billing.rederive_after_kept_change_failed", { circuitId, error: String(err) });
  }
  revalidatePath(`/admin/societies/${societyId}/circuits/${circuitId}`);
  revalidatePath(`/admin/live-monitoring/${circuitId}`);
  revalidatePath("/portal");
  revalidatePath("/portal/electricity");
}

export async function recordKeptFittingChange(input: {
  lineId: string;
  effectiveDate: string;
  count: number;
  wattage: number;
  hoursPerDay: number;
  note: string;
}): Promise<Outcome> {
  const gate = await opsLead("inventory.kept_change_refused", { lineId: input.lineId });
  if ("error" in gate) return gate;
  const { admin } = gate;

  const line = await db.circuitDevice.findUnique({
    where: { id: input.lineId },
    select: {
      id: true,
      count: true,
      wattage: true,
      hoursPerDay: true,
      excludedFromCalculation: true,
      deviceTypeId: true,
      replacementCount: true,
      keptReplacedCount: true,
      keptRemovedCount: true,
      keptRecordedAt: true,
      keptChanges: { where: { voidedAt: null }, select: { effectiveDate: true } },
      circuit: {
        select: {
          id: true,
          societyId: true,
          voidedAt: true,
          demos: { where: { voidedAt: null, rejected: false }, select: { lightReplacementDate: true } },
          devices: { select: { deviceTypeId: true, excludedFromCalculation: true, replacementCount: true } },
        },
      },
    },
  });
  if (!line || line.circuit.voidedAt) return { error: "That inventory line is no longer on record." };

  const effectiveDate = /^\d{4}-\d{2}-\d{2}$/.test(input.effectiveDate) ? new Date(`${input.effectiveDate}T00:00:00Z`) : null;
  const replacedTypeIds = line.circuit.devices.filter((d) => !d.excludedFromCalculation && (d.replacementCount ?? 0) > 0).map((d) => d.deviceTypeId);
  const refusal = refuseKeptFittingChange({
    line,
    keptAfterInstallation: line.keptRecordedAt
      ? Math.max(0, line.count - (line.replacementCount ?? 0) - (line.keptReplacedCount ?? 0) - (line.keptRemovedCount ?? 0))
      : null,
    installationRecord: line.keptRecordedAt
      ? { replaced: line.keptReplacedCount ?? 0, removed: line.keptRemovedCount ?? 0, at: line.keptRecordedAt }
      : null,
    replacedTypeIds,
    lightReplacementDate:
      line.circuit.demos
        .map((d) => d.lightReplacementDate)
        .filter((d): d is Date => d !== null)
        .sort((a, b) => a.getTime() - b.getTime())[0] ?? null,
    effectiveDate,
    today: new Date(),
    count: input.count,
    wattage: input.wattage,
    hoursPerDay: input.hoursPerDay,
    note: input.note ?? "",
    existingDates: line.keptChanges.map((c) => c.effectiveDate),
  });
  if (refusal) {
    logger.warn("inventory.kept_change_refused", { actorId: admin.id, lineId: line.id, reason: refusal });
    return { error: refusal };
  }

  const note = input.note.trim();
  const wattage = input.count === 0 ? line.wattage : input.wattage;
  await db.$transaction(async (tx) => {
    const change = await tx.keptFittingChange.create({
      data: { circuitDeviceId: line.id, effectiveDate: effectiveDate!, count: input.count, wattage, hoursPerDay: input.hoursPerDay, note, recordedById: admin.id },
    });
    await logChange(tx, {
      entity: "circuit_device",
      entityId: line.id,
      kind: "edit",
      field: "keptFittingChange",
      circuitId: line.circuit.id,
      oldValue: null,
      newValue: `${change.id}: from ${input.effectiveDate} ${input.count} × ${wattage} W × ${input.hoursPerDay} h`,
      reason: note,
      actorId: admin.id,
    });
    await resyncCircuitFigures(tx, line.circuit.id, admin.id);
  });
  logger.info("inventory.kept_change_recorded", {
    actorId: admin.id,
    circuitId: line.circuit.id,
    lineId: line.id,
    effectiveDate: input.effectiveDate,
    count: input.count,
    wattage,
    hoursPerDay: input.hoursPerDay,
  });
  await afterChange(line.circuit.id, line.circuit.societyId, effectiveDate!, admin.id);
  return { ok: true };
}

export async function voidKeptFittingChange(input: { changeId: string; reason: string }): Promise<Outcome> {
  const gate = await opsLead("inventory.kept_change_void_refused", { changeId: input.changeId });
  if ("error" in gate) return gate;
  const { admin } = gate;
  const reason = input.reason?.trim() ?? "";
  if (!reason) return { error: "Say why this change is wrong — a void with no stated reason cannot be reviewed later." };

  const change = await db.keptFittingChange.findUnique({
    where: { id: input.changeId },
    select: { id: true, voidedAt: true, effectiveDate: true, device: { select: { id: true, circuit: { select: { id: true, societyId: true } } } } },
  });
  if (!change) return { error: "That change is no longer on record." };
  if (change.voidedAt) return { error: "That change has already been voided." };
  const circuit = change.device.circuit;

  await db.$transaction(async (tx) => {
    await tx.keptFittingChange.update({ where: { id: change.id }, data: { voidedAt: new Date(), voidedById: admin.id, voidReason: reason } });
    await logChange(tx, {
      entity: "circuit_device",
      entityId: change.device.id,
      kind: "void",
      field: "keptFittingChange",
      circuitId: circuit.id,
      oldValue: change.id,
      newValue: null,
      reason,
      actorId: admin.id,
    });
    await resyncCircuitFigures(tx, circuit.id, admin.id);
  });
  logger.info("inventory.kept_change_voided", { actorId: admin.id, circuitId: circuit.id, changeId: change.id, reason });
  await afterChange(circuit.id, circuit.societyId, change.effectiveDate, admin.id);
  return { ok: true };
}
