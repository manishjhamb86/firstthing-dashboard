"use server";

import { revalidatePath } from "next/cache";
import { logger } from "@/lib/logger";
import { resolvePortalViewer } from "@/lib/portal-viewer";
import { hasGrant } from "@/lib/portal-access";
import { recordSpareSwap } from "@/lib/spare-lights-core";

/**
 * The society records how many faulty lights it replaced with its spares
 * (2026-12-08). The society is the viewer's own (INV-05) — never taken from
 * the request. Recording is for the office-bearer or a member who may raise
 * requests; anyone with the inventory grant can see the page.
 */
export async function recordReplacedLights(input: { count: number; date: string; area: string; replacedBy: string }): Promise<{ error?: string; faulty?: number }> {
  const viewer = await resolvePortalViewer();
  if (!viewer?.societyId) return { error: "Your session has ended. Sign in again." };
  if (!hasGrant(viewer, "inventory") || !(viewer.role === "office_bearer" || hasGrant(viewer, "tickets_manage"))) {
    logger.warn("spares.portal_swap_refused", { profileId: viewer.id });
    return { error: "Recording replaced lights is for the office-bearer or a member who can raise requests." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Choose the date the lights were replaced." };
  const at = new Date(`${input.date}T00:00:00Z`);
  if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 6 * 3_600_000) return { error: "The date can't be in the future." };
  const r = await recordSpareSwap({
    societyId: viewer.societyId,
    count: input.count,
    occurredAt: at,
    area: input.area,
    replacedBy: input.replacedBy,
    note: "",
    by: { profileId: viewer.id },
  });
  if ("error" in r) return { error: r.error };
  revalidatePath("/portal/spares");
  revalidatePath("/portal");
  return { faulty: r.faulty };
}
