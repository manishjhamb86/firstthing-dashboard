import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-permissions";
import { Card, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format-date";
import { isSuperAdmin } from "@/lib/super-admin";
import { loadDemoSavingsMismatches, loadRescaleMismatches } from "@/lib/rescale-mismatch";
import { ApplyRecomputeButton } from "./apply-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Light-count figures to recompute" };

/**
 * The to-do for the light-count changes recorded before the formula changed
 * (2026-12-09, user-asked: "visible all the time until I fix all those … I
 * will fix one by one"). Read live from the records: an entry leaves the list
 * the moment its stored figure matches, so the list empties itself.
 */
export default async function RescaleCheckPage() {
  const session = await requireAdminPage();
  const canApply = isSuperAdmin(session.user.email ?? "");
  const [rows, demoRows] = await Promise.all([loadRescaleMismatches(), loadDemoSavingsMismatches()]);
  const societies = new Set(rows.map((r) => r.societyId)).size;

  return (
    <>
      <PageHeader
        title="Light-count figures to recompute"
        subtitle="Each light-count change is now worked out as ((commissioned baseline − kept fittings' draw) ÷ commissioned lights × new lights) + kept draw. These entries were stored before that and still carry the old figure."
      />
      <Card className="p-5">
        {rows.length === 0 && demoRows.length === 0 ? (
          <p className="text-[var(--ok-fg)]">Every light-count change and demo figure matches the shared calculations. Nothing left to fix.</p>
        ) : rows.length === 0 ? (
          <p>Every light-count change matches. {demoRows.length} demo figure{demoRows.length === 1 ? "" : "s"} below still to recompute.</p>
        ) : (
          <p>
            <b>
              {rows.length} entr{rows.length === 1 ? "y" : "ies"} across {societies} societ{societies === 1 ? "y" : "ies"}
            </b>{" "}
            still carry the old figure. Applying one stores the corrected baseline, keeps the old one in the change log and re-works that circuit&apos;s
            published months from its date on. Invoices are not touched.
          </p>
        )}
      </Card>
      {demoRows.length > 0 && (
        <Card>
          <div className="p-4 sm:px-5">
            <h2 className="text-[15px] font-semibold">Demo savings worked out before the printed-figure rule</h2>
            <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
              A demo&apos;s saved % is now worked from its printed before, after and kept figures: (22.54 − 8.92) ÷ (22.54 − 1.30) = 64.12%. These demos still hold the
              older figure. Recomputing updates the circuit&apos;s demo figures; an agreed benchmark is not changed.
            </p>
          </div>
          <div className="relative overflow-x-auto">
            <table className="tbl min-w-[720px]">
              <thead>
                <tr>
                  <th>Society · circuit</th>
                  <th>Demo</th>
                  <th className="text-right">Stored</th>
                  <th className="text-right">Should be</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {demoRows.map((r) => (
                  <tr key={`${r.circuitId}-${r.demoSequence}`} style={{ background: "var(--warn-bg)" }}>
                    <td>
                      <Link href={`/admin/societies/${r.societyId}/circuits/${r.circuitId}`} className="font-semibold">
                        {r.societyName}
                      </Link>
                      <div className="text-[12.5px] text-[var(--text-subtle)]">{r.circuitName}</div>
                    </td>
                    <td>Demo {r.demoSequence}</td>
                    <td className="num text-right">{r.stored.toFixed(2)}%</td>
                    <td className="num text-right font-semibold">{r.expected.toFixed(2)}%</td>
                    <td className="text-right">
                      {canApply ? <ApplyRecomputeButton circuitId={r.circuitId} /> : <span className="text-[12.5px] text-[var(--text-subtle)]">Main admin applies</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {rows.length > 0 && (
        <Card>
          <div className="relative overflow-x-auto">
            <table className="tbl min-w-[860px]">
              <thead>
                <tr>
                  <th>Society · circuit</th>
                  <th>Effective</th>
                  <th>Lights</th>
                  <th className="text-right">Stored kWh/day</th>
                  <th className="text-right">Should be</th>
                  <th>Working</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.eventId} style={{ background: "var(--warn-bg)" }}>
                    <td>
                      <Link href={`/admin/societies/${r.societyId}/circuits/${r.circuitId}`} className="font-semibold">
                        {r.societyName}
                      </Link>
                      <div className="text-[12.5px] text-[var(--text-subtle)]">{r.circuitName}</div>
                    </td>
                    <td className="num">{formatDate(r.effectiveDate)}</td>
                    <td className="num">
                      {r.previousLightCount} → {r.newLightCount}
                    </td>
                    <td className="num text-right">{r.stored.toFixed(2)}</td>
                    <td className="num text-right font-semibold">{r.expected.toFixed(2)}</td>
                    <td className="text-[12.5px] text-[var(--text-muted)]">
                      {r.basis.keptKwh > 0
                        ? `((${r.basis.commissionedBaseline.toFixed(2)} − ${r.basis.keptKwh.toFixed(2)} kept) ÷ ${r.basis.commissionedLightCount - r.basis.keptLikeInCount} × ${r.newLightCount - r.basis.keptLikeInCount}) + ${r.basis.keptKwh.toFixed(2)}`
                        : `${r.basis.commissionedBaseline.toFixed(2)} ÷ ${r.basis.commissionedLightCount} × ${r.newLightCount}`}
                    </td>
                    <td className="text-right">
                      {canApply ? <ApplyRecomputeButton eventId={r.eventId} /> : <span className="text-[12.5px] text-[var(--text-subtle)]">Main admin applies</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
