import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/admin-permissions";
import { isOperations } from "@/lib/admin-teams";
import { PageHeader, StatusChip } from "@/components/ui";
import { SpareBar, SpareHistoryList, SpareLegend, SpareLevelChip } from "@/components/spare-lights-ui";
import { agreedSpareParts, loadSocietySpares } from "@/lib/spare-lights-loader";
import { spareFlags } from "@/lib/spare-lights";
import { loadSocietyInstalledLights } from "@/lib/society-lights";
import { formatDate } from "@/lib/format-date";
import { publicS3Url } from "@/lib/s3";
import { SocietyTabs } from "../society-tabs";
import { SpareForms } from "./spare-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spare lights" };

function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** One society's spare lights (2026-12-08): what it holds, the open exchange, and every change. */
export default async function SocietySparesPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireAdminPage();
  const { id } = await params;
  const society = await db.society.findUnique({ where: { id }, select: { id: true, name: true, location: true } });
  if (!society) notFound();
  const [sp, parts, installed, me] = await Promise.all([
    loadSocietySpares(id),
    agreedSpareParts(id),
    loadSocietyInstalledLights(id).catch(() => ({ total: 0 })),
    db.adminUser.findUnique({ where: { id: actor.user.id }, select: { team: true, permissions: true } }),
  ]);
  const ops = !!me && (isOperations(me.team) || (me.permissions.includes("manage_pipeline") && me.permissions.includes("manage_survey")));
  const mayDo = !!me && (isOperations(me.team) || me.permissions.includes("manage_survey"));
  const flag = spareFlags({ agreed: sp.agreed, working: sp.working, hasEvents: sp.hasEvents, installedLights: installed.total })[0];
  const passes = sp.exchanges.filter((e) => e.status === "done");

  return (
    <>
      <PageHeader backHref="/admin/societies" title={society.name} subtitle={society.location} />
      <SocietyTabs societyId={id} active="spares" />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] [&>*]:min-w-0">
        <section className="card flex flex-col gap-4 p-5" aria-label="With the society now">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold">With the society now</h2>
            {sp.hasEvents && <SpareLevelChip level={sp.level} />}
          </div>
          <dl className="grid grid-cols-3 gap-3">
            <div><dt className="lbl">Agreed spares</dt><dd className="num mt-1 text-[26px] font-semibold">{sp.agreed ?? "—"}</dd></div>
            <div><dt className="lbl">Working</dt><dd className="num mt-1 text-[26px] font-semibold" style={{ color: "var(--accent)" }}>{sp.hasEvents ? sp.working : "—"}</dd></div>
            <div><dt className="lbl">Faulty</dt><dd className="num mt-1 text-[26px] font-semibold" style={{ color: "var(--warn-fg)" }}>{sp.hasEvents ? sp.faulty : "—"}</dd></div>
          </dl>
          {flag && (
            <div role="note" className="rounded-[14px] border border-[var(--warn-line)] bg-[var(--warn-bg)] px-3.5 py-3 text-[13.5px]">
              <strong className="block" style={{ color: "var(--warn-fg)" }}>{flag.title}</strong>
              <span className="text-[var(--text-muted)]">{flag.detail}</span>
            </div>
          )}
          {sp.hasEvents && (
            <>
              <SpareBar working={sp.working} faulty={sp.faulty} />
              <SpareLegend />
            </>
          )}
          <p className="text-[12.5px] text-[var(--text-subtle)]">
            Agreed comes from the society&apos;s contract in force today{sp.agreed == null ? " — none states a spare count" : ""}. Working and faulty are worked out from the history, never typed. Spares are not installed lights: they never change the light count or the bill.
          </p>
          <SpareForms
            societyId={id}
            hasEvents={sp.hasEvents}
            working={sp.working}
            faulty={sp.faulty}
            agreed={sp.agreed}
            agreedParts={parts}
            today={todayIst()}
            ops={ops}
            mayDo={mayDo}
          />
        </section>

        <div className="flex flex-col gap-5">
          {sp.live ? (
            <section className="card flex flex-col gap-3 p-5" aria-label="Exchange visit" style={{ borderColor: "var(--warn-line)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold">Exchange visit · {sp.live.number}</h2>
                <StatusChip tone={sp.live.status === "open" ? "warn" : "info"}>{sp.live.status === "open" ? "Waiting for someone to take it" : `Taken by ${sp.live.takenBy ?? "—"}`}</StatusChip>
              </div>
              <dl className="grid grid-cols-3 gap-3 text-[13.5px]">
                <div><dt className="lbl">To give</dt><dd className="num mt-1 font-semibold">{sp.live.plannedGive} working</dd></div>
                <div><dt className="lbl">To collect</dt><dd className="num mt-1 font-semibold">{sp.live.plannedCollect} faulty</dd></div>
                <div><dt className="lbl">Visit</dt><dd className="mt-1">{sp.live.visitOn ? formatDate(sp.live.visitOn) : "Not set"}</dd></div>
              </dl>
              <div className="flex flex-wrap gap-2">
                <a href={`/api/spare-exchanges/${sp.live.id}/gate-pass`} className="btn-neutral">Download gate pass</a>
                <Link href={`/admin/spare-lights/${sp.live.id}`} className="btn-primary">{sp.live.status === "open" ? "Take it" : "Record the visit"}</Link>
              </div>
            </section>
          ) : null}

          <section className="card p-0" aria-label="History">
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="text-[15px] font-semibold">History</h2>
              <span className="text-[12.5px] text-[var(--text-subtle)]">Every change, newest first</span>
            </div>
            <SpareHistoryList
              rows={sp.history}
              empty="Nothing on record yet. Set the spares that are at the society to start."
              gatePass={(r) =>
                r.exchange ? (
                  <p className="text-[12.5px]">
                    <Link href={`/admin/spare-lights/${r.exchange.id}`} className="hover:underline" style={{ color: "var(--accent)" }}>Gate pass {r.exchange.number}</Link>
                    {r.kind === "visit" && r.exchange.signedKey ? (
                      <>
                        {" · "}
                        <a href={publicS3Url(r.exchange.signedKey)} target="_blank" rel="noreferrer" className="underline" style={{ color: "var(--accent)" }}>signed copy</a>
                      </>
                    ) : null}
                  </p>
                ) : null
              }
            />
          </section>

          {passes.length > 0 && (
            <section className="card p-0" aria-label="Gate passes">
              <h2 className="px-4 py-3 text-[15px] font-semibold">Signed gate passes</h2>
              <ul className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {passes.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                    <span className="font-semibold">{e.number}</span>
                    <span className="text-[12.5px] text-[var(--text-subtle)]">{e.closedAt ? formatDate(e.closedAt) : ""} · {e.given} given, {e.collected} collected</span>
                    {e.signedKey && (
                      <a href={publicS3Url(e.signedKey)} target="_blank" rel="noreferrer" className="ml-auto text-[13px] font-semibold underline" style={{ color: "var(--accent)" }}>View</a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
