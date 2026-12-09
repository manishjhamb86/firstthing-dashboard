import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { resolveAdmin } from "@/lib/admin-permissions";
import { resolvePortalViewer } from "@/lib/portal-viewer";
import { hasGrant } from "@/lib/portal-access";
import { spareBalance } from "@/lib/spare-lights";
import { buildGatePassPdf, gatePassFileName } from "@/lib/gate-pass-pdf";

/**
 * A spare-light exchange's gate pass as a PDF, generated on demand from the
 * exchange (2026-12-08). Under /api, which proxy.ts does not cover, so the
 * gate is here: any active admin, or a portal member of THAT society holding
 * the inventory or documents grant (INV-05 — the society comes from the
 * viewer's own row).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await resolveAdmin();
  let societyScope: string | null = null;
  if (!admin) {
    const viewer = await resolvePortalViewer();
    if (!viewer?.societyId || !(hasGrant(viewer, "inventory") || hasGrant(viewer, "documents"))) {
      logger.warn("spares.gate_pass_refused", { exchangeId: id, reason: viewer ? "no_grant" : "not_signed_in" });
      return new Response("Not found", { status: 404 });
    }
    societyScope = viewer.societyId;
  }
  const e = await db.spareExchange.findFirst({
    where: { id, status: { not: "cancelled" }, ...(societyScope ? { societyId: societyScope } : {}) },
    include: { society: { select: { name: true, location: true } } },
  });
  if (!e) return new Response("Not found", { status: 404 });

  // "Before the visit": every ledger row except the ones this exchange's own visit wrote.
  const rows = await db.spareLightEvent.findMany({
    where: { societyId: e.societyId, NOT: { exchangeId: e.id, kind: { in: ["visit", "correction"] } } },
    select: { workingDelta: true, faultyDelta: true },
  });
  const before = spareBalance(rows);
  const carrier = e.takenById ? await db.adminUser.findUnique({ where: { id: e.takenById }, select: { name: true, email: true } }) : null;

  const bytes = await buildGatePassPdf({
    number: e.number,
    societyName: e.society.name,
    societyLocation: e.society.location,
    carrierName: carrier ? (carrier.name ?? carrier.email) : null,
    visitOn: e.visitedAt ?? e.visitOn,
    plannedGive: e.plannedGive,
    plannedCollect: e.plannedCollect,
    workingBefore: before.working,
    faultyBefore: before.faulty,
    generatedAt: new Date(),
  });
  logger.info("spares.gate_pass_downloaded", { exchangeId: id, via: admin ? "admin" : "portal" });
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${gatePassFileName(e.society.name, e.number)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
