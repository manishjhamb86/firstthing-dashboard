import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { verifyPrintToken } from "@/lib/print-token";
import { agreementTolerance } from "@/lib/agreement-tolerance";
import { MonthlySavingsSheet } from "@/app/admin/societies/[id]/circuits/[circuitId]/reports/monthly-sheet";
import type { SavingsReportSnapshot } from "@/app/admin/societies/[id]/circuits/[circuitId]/reports/report-data";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

/**
 * A published savings report for the server's own PDF printer (2026-11-30,
 * user's rule: the emailed PDF must come from the same page the society
 * prints, so the two can never differ). Opened only with a token minted for
 * this report; the layout is the portal page's, without its toolbar.
 */
export default async function PrintSavingsReport({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params;
  const { t } = await searchParams;
  if (!verifyPrintToken(id, t)) notFound();
  const report = await db.publishedSavingsReport.findFirst({ where: { id, voidedAt: null }, select: { snapshot: true, circuitId: true, period: true } });
  if (!report) notFound();
  return (
    <div className="print-doc mx-auto max-w-[900px] p-4 sm:p-8">
      <MonthlySavingsSheet s={report.snapshot as unknown as SavingsReportSnapshot} tolerancePct={await agreementTolerance(report.circuitId, report.period)} />
    </div>
  );
}
