import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-permissions";
import { EmptyState, PageHeader } from "@/components/ui";
import { SpareLegend } from "@/components/spare-lights-ui";
import { loadAllSpares } from "@/lib/spare-lights-loader";
import { db } from "@/lib/db";
import { isOperations } from "@/lib/admin-teams";
import { SparesTable } from "./spares-table";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spare lights at societies" };

function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Every society with a signed agreement or a bill, and its spare lights
 * (2026-12-08; redesigned 2026-12-22 from the "Spare lights at societies"
 * canvas). What needs a look comes first; every row is updated in place.
 */
export default async function SpareLightsPage() {
  const viewer = await requireAdminPage();
  const [rows, me] = await Promise.all([
    loadAllSpares(),
    db.adminUser.findUnique({ where: { id: viewer.user.id }, select: { team: true, permissions: true } }),
  ]);
  const can = {
    ops: !!me && (isOperations(me.team) || (me.permissions.includes("manage_pipeline") && me.permissions.includes("manage_survey"))),
    mayDo: !!me && (isOperations(me.team) || me.permissions.includes("manage_survey")),
    today: todayIst(),
  };
  const counted = rows.filter((r) => r.hasEvents);
  const working = counted.reduce((s, r) => s + r.working, 0);
  const faulty = counted.reduce((s, r) => s + r.faulty, 0);
  const low = counted.filter((r) => r.level !== "routine" && !r.flags.some((f) => f.kind === "agreed_like_light_count")).length;
  const visits = rows.filter((r) => r.live).length;
  const flagged = rows.filter((r) => r.flags.length > 0);
  const share = rows.length ? Math.round((counted.length / rows.length) * 100) : 0;
  const n = (x: number) => x.toLocaleString("en-IN");

  return (
    <>
      <PageHeader
        title="Spare lights at societies"
        subtitle="Every society with a signed agreement or a bill. Count what each one holds, record swaps, and fix the agreed figure — all from here."
        action={
          can.ops && rows.length > counted.length ? (
            <Link href="/admin/spare-lights/count" className="btn-outline">Count several at once</Link>
          ) : undefined
        }
      />

      {rows.length === 0 ? (
        <EmptyState title="No societies yet">A society appears once its agreement is signed or it is billed.</EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          <section aria-label="Where things stand" className="card grid gap-5 p-5 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
            <div className="flex min-w-0 flex-col gap-2 [grid-column:span_2] max-sm:[grid-column:auto]">
              <span className="lbl">Counted so far</span>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="num text-[26px] font-semibold">{counted.length}</span>
                <span className="text-[var(--text-muted)]">of {rows.length} societies have a spare count on record</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--neu-bg)]">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${share}%` }} />
              </div>
              <span className="text-[12.5px] text-[var(--text-subtle)]">
                {rows.length > counted.length ? `${rows.length - counted.length} still to count${can.ops ? " — start with “Count several at once”." : "."}` : "Every society is counted."}
              </span>
            </div>
            <Fig label="Working spares out there" value={n(working)} detail={`at the ${counted.length} counted ${counted.length === 1 ? "society" : "societies"}`} />
            <Fig label="Faulty, to collect" value={n(faulty)} detail={visits ? `${visits} exchange visit${visits === 1 ? "" : "s"} open` : "No exchange visit open"} tone={faulty > 0 ? "warn" : undefined} />
            <Fig label="Running low" value={n(low)} detail="half or less of agreed" tone={low > 0 ? "warn" : undefined} />
          </section>

          {flagged.length > 0 && (
            <section aria-label="Needs a look" className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(340px,1fr))]">
              {flagged.map((r) => (
                <div key={r.societyId} className="flex items-start gap-3.5 rounded-[18px] border border-[var(--warn-line)] bg-[var(--warn-bg)] px-5 py-4">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Needs a look" className="mt-0.5 flex-none text-[var(--warn-fg)]"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <strong className="text-[15px]">{r.societyName} — {r.flags[0].title}</strong>
                    <span className="text-[13.5px] text-[var(--text-muted)]">{r.flags[0].detail}</span>
                  </div>
                  <a href={`#row-${r.societyId}`} className="btn-tone-warn btn-sm flex-none whitespace-nowrap">Go to row</a>
                </div>
              ))}
            </section>
          )}

          <SparesTable rows={rows} can={can} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SpareLegend />
            <p className="text-[12.5px] text-[var(--text-subtle)]">Agreed spares come from the contract in force today. Spares never change the light count or a bill.</p>
          </div>
        </div>
      )}
    </>
  );
}

function Fig({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: "warn" }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="lbl">{label}</span>
      <span className="num text-[20px] font-semibold" style={tone === "warn" ? { color: "var(--warn-fg)" } : undefined}>{value}</span>
      <span className="text-[12.5px] text-[var(--text-subtle)]">{detail}</span>
    </div>
  );
}
