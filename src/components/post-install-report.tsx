import { db } from "@/lib/db";
import { BackButton } from "@/components/back-button";
import { DemoReportDocument } from "@/components/demo-report-document";
import { PrintInspectionButton } from "@/app/portal/inspection/[id]/print-button";

/**
 * One savings report (2026-12-09, the user's rule — "the report should be the
 * same"): a demo's post-installation savings report IS the deal's demo
 * savings report that stands on it, in that report's format. The latest
 * version naming this demo (only a shared one for the society); null when
 * none has been generated yet, and the caller shows the day-by-day record.
 */
export async function findDemoReportFor(demoId: string, opts: { sharedOnly?: boolean } = {}) {
  return db.demoReport.findFirst({
    where: { demoIds: { has: demoId }, ...(opts.sharedOnly ? { status: "shared" } : {}) },
    orderBy: { version: "desc" },
    include: { pipeline: { select: { serviceLine: true, dealScope: true, society: { select: { name: true, location: true } } } } },
  });
}

export function PostInstallSavingsReport({ report, backHref }: { report: NonNullable<Awaited<ReturnType<typeof findDemoReportFor>>>; backHref: string }) {
  return (
    <div className="print-doc mx-auto max-w-[1100px] p-4 sm:p-8">
      <div className="no-print mb-5 flex flex-wrap items-center gap-3">
        <BackButton fallbackHref={backHref} />
        <div className="flex-1" />
        <PrintInspectionButton />
      </div>
      <DemoReportDocument report={report} />
    </div>
  );
}
