import { redirect } from "next/navigation";
import { STALE_SESSION_EXIT } from "@/lib/admin-permissions";
import { resolvePortalViewer } from "@/lib/portal-viewer";
import { hasGrant } from "@/lib/portal-access";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { SpareBar, SpareHistoryList, SpareLegend } from "@/components/spare-lights-ui";
import { loadSocietySpares } from "@/lib/spare-lights-loader";
import { formatDate } from "@/lib/format-date";
import { publicS3Url } from "@/lib/s3";
import { RecordReplacedForm } from "./record-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spare lights" };

function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * The spare lights FirsThing keeps at the society (2026-12-08): how many
 * working spares are left, the faulty ones waiting to be collected, recording
 * a swap, the visit on its way, and every signed gate pass. Mobile first —
 * the person recording a swap is usually standing next to the light.
 */
export default async function PortalSparesPage() {
  const viewer = await resolvePortalViewer();
  if (!viewer?.societyId) redirect(STALE_SESSION_EXIT);
  if (!hasGrant(viewer, "inventory")) redirect("/portal");
  const sp = await loadSocietySpares(viewer.societyId);
  const mayRecord = viewer.role === "office_bearer" || hasGrant(viewer, "tickets_manage");
  const taker = sp.live?.takenById ? await db.adminUser.findUnique({ where: { id: sp.live.takenById }, select: { name: true } }) : null;
  const passes = sp.exchanges.filter((e) => e.status === "done" && e.signedKey);
  const lastSwap = sp.history.find((h) => h.kind === "society_swap");

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4">
      <PageHeader title="Spare lights" subtitle="Working spares FirsThing keeps with your society, so a faulty light can be replaced straight away." />

      <section className="card flex flex-col gap-3 p-5" aria-label="Working spares with you">
        <div className="flex items-baseline justify-between gap-2">
          <span className="lbl">Working spares with you</span>
          {sp.agreed != null && <span className="text-[12.5px] text-[var(--text-subtle)]">of {sp.agreed} agreed</span>}
        </div>
        <div className="flex items-baseline gap-2">
          <span className="num text-[44px] font-semibold leading-none">{sp.working}</span>
          <span className="text-[13px] text-[var(--text-muted)]">ready to fit</span>
        </div>
        <SpareBar working={sp.working} faulty={sp.faulty} />
        <SpareLegend />
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-[var(--r-sm)] bg-[var(--surface-sunken)] p-3">
            <dt className="lbl">Faulty, to collect</dt>
            <dd className="num mt-1 text-[22px] font-semibold" style={{ color: "var(--warn-fg)" }}>{sp.faulty}</dd>
          </div>
          <div className="rounded-[var(--r-sm)] bg-[var(--surface-sunken)] p-3">
            <dt className="lbl">Last swap recorded</dt>
            <dd className="mt-1 font-semibold">{lastSwap ? formatDate(lastSwap.occurredAt) : "—"}</dd>
          </div>
        </dl>
        {sp.live && (
          <div className="rounded-[var(--r-sm)] border p-3 text-[13.5px]" style={{ background: "var(--accent-subtle)", borderColor: "var(--accent-line)" }}>
            {sp.live.status === "open" ? (
              <>FirsThing has been told. Someone will bring {sp.live.plannedGive} fresh light{sp.live.plannedGive === 1 ? "" : "s"} and take the faulty ones away.</>
            ) : (
              <>
                {taker?.name ?? "Our team"} will bring {sp.live.plannedGive} fresh light{sp.live.plannedGive === 1 ? "" : "s"}
                {sp.live.visitOn ? ` on ${formatDate(sp.live.visitOn)}` : ""} and collect {sp.live.plannedCollect} faulty. Please keep the faulty ones together. They bring a printed gate pass for you to sign and stamp.
              </>
            )}
            <a href={`/api/spare-exchanges/${sp.live.id}/gate-pass`} className="ml-1 font-semibold underline" style={{ color: "var(--accent)" }}>Gate pass {sp.live.number}</a>
          </div>
        )}
      </section>

      {mayRecord ? (
        <RecordReplacedForm working={sp.working} today={todayIst()} />
      ) : (
        <p className="text-[13px] text-[var(--text-muted)]">The office-bearer records lights replaced with spares.</p>
      )}

      {passes.length > 0 && (
        <section className="card p-0" aria-label="Signed gate passes">
          <h2 className="px-4 py-3 text-[15px] font-semibold">Signed gate passes</h2>
          <ul className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
            {passes.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{e.number}</p>
                  <p className="text-[12.5px] text-[var(--text-subtle)]">{e.closedAt ? formatDate(e.closedAt) : ""} · {e.given} given, {e.collected} collected</p>
                </div>
                <a href={publicS3Url(e.signedKey!)} target="_blank" rel="noreferrer" className="btn-neutral btn-sm">View</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card p-0" aria-label="History">
        <h2 className="px-4 py-3 text-[15px] font-semibold">History</h2>
        <SpareHistoryList rows={sp.history} empty="Nothing recorded yet." />
      </section>
    </div>
  );
}
