import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveAdmin } from "@/lib/admin-permissions";
import { logger } from "@/lib/logger";
import { buildSavingsReportPdf } from "@/lib/savings-report-pdf";

/**
 * The chosen published reports as one PDF, a page each (2026-12-03). Under
 * /admin but a Route Handler, so it gates itself: billing readers only.
 */
export async function GET(req: Request) {
  const actor = await resolveAdmin();
  if (!actor) return new NextResponse("Sign in again.", { status: 401 });
  const p = actor.permissions;
  if (!p.includes("manage_pipeline") && !p.includes("release_billing")) {
    logger.warn("savings_reports.pdf_refused", { actorId: actor.id });
    return new NextResponse("You don't have access to billing.", { status: 403 });
  }
  const url = new URL(req.url);
  const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 60);
  if (ids.length === 0) return new NextResponse("Choose a report.", { status: 400 });
  const rows = await db.publishedSavingsReport.findMany({ where: { id: { in: ids }, voidedAt: null }, select: { id: true, period: true } });
  if (rows.length === 0) return new NextResponse("Those reports are not published.", { status: 404 });
  const order = ids.filter((id) => rows.some((r) => r.id === id));
  try {
    const bytes = await buildSavingsReportPdf(order);
    logger.info("savings_reports.pdf_downloaded", { actorId: actor.id, count: order.length });
    const period = rows[0].period;
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Savings_Reports_${period}_${order.length}.pdf"`,
      },
    });
  } catch (e) {
    logger.error("savings_reports.pdf_failed", { actorId: actor.id, error: e instanceof Error ? e.message : String(e) });
    return new NextResponse("The PDF could not be built just now — try again.", { status: 500 });
  }
}
