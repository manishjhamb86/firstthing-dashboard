import { db } from "@/lib/db";
import { loadCircuitReport } from "@/app/admin/societies/[id]/circuits/[circuitId]/reports/report-data";
import { PostInstallDoc } from "@/app/admin/societies/[id]/circuits/[circuitId]/reports/post-install-doc";

/**
 * The demos a demo savings report stands on: the ones it names, else (a
 * report generated before it named them) each circuit's demo with its lights
 * replaced, newest first.
 */
export async function demosOfReport(report: { demoIds: string[]; circuitSnapshot: unknown }): Promise<{ id: string; circuitId: string }[]> {
  if (report.demoIds.length > 0) {
    const demos = await db.circuitDemo.findMany({
      where: { id: { in: report.demoIds }, voidedAt: null, lightReplacementDate: { not: null } },
      orderBy: { sequence: "asc" },
      select: { id: true, circuitId: true },
    });
    if (demos.length > 0) return demos;
  }
  const circuitIds = [...new Set(((report.circuitSnapshot as { circuitId?: string }[] | null) ?? []).map((c) => c.circuitId).filter((x): x is string => !!x))];
  const out: { id: string; circuitId: string }[] = [];
  for (const circuitId of circuitIds) {
    const d = await db.circuitDemo.findFirst({
      where: { circuitId, voidedAt: null, rejected: false, lightReplacementDate: { not: null } },
      orderBy: { sequence: "desc" },
      select: { id: true, circuitId: true },
    });
    if (d) out.push(d);
  }
  return out;
}

/**
 * A demo savings report IS the post-installation savings report of each demo
 * it stands on (2026-12-09, the user's rule: "the report should be the same —
 * same data, same record, same purpose"). One document, one format, built
 * from the accepted days, wherever it is opened. Returns null when the report
 * names no demo whose lights have been replaced.
 */
export async function DemoSavingsDocs({
  report,
  backHref,
  embedded = false,
}: {
  report: { demoIds: string[]; circuitSnapshot: unknown };
  backHref: string;
  embedded?: boolean;
}) {
  const demos = await demosOfReport(report);
  const docs = (await Promise.all(demos.map((d) => loadCircuitReport(d.circuitId, d.id)))).filter(
    (r): r is NonNullable<typeof r> => !!r && !!r.demo?.lightReplacementDate,
  );
  if (docs.length === 0) return null;
  return (
    <>
      {docs.map((r) => (
        <PostInstallDoc key={r.demo?.id ?? r.circuit.id} report={r} backHref={backHref} embedded={embedded} />
      ))}
    </>
  );
}
