import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/admin-permissions";
import { isOperations } from "@/lib/admin-teams";
import { PageHeader, StatusChip } from "@/components/ui";
import { SpareBar, SpareLegend, SpareLevelChip } from "@/components/spare-lights-ui";
import { agreedSpares, societySpareBalance } from "@/lib/spare-lights-loader";
import { SHORT_REASONS, isShortReason, spareLevel } from "@/lib/spare-lights";
import { formatDate } from "@/lib/format-date";
import { publicS3Url } from "@/lib/s3";
import { ExchangeActions } from "./exchange-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spare light exchange" };

const STATUS: Record<string, { label: string; tone: "warn" | "info" | "ok" | "neu" }> = {
  open: { label: "Waiting for someone to take it", tone: "warn" },
  taken: { label: "Taken", tone: "info" },
  done: { label: "Done", tone: "ok" },
  cancelled: { label: "Cancelled", tone: "neu" },
};

function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * One spare-light exchange (2026-12-08): take it, print the gate pass, record
 * what changed hands, upload the signed copy. Works on a phone — the person
 * at the society does this from here.
 */
export default async function SpareExchangePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireAdminPage();
  const { id } = await params;
  const e = await db.spareExchange.findUnique({ where: { id }, include: { society: { select: { id: true, name: true, location: true } } } });
  if (!e) notFound();
  const me = await db.adminUser.findUnique({ where: { id: actor.user.id }, select: { id: true, team: true, permissions: true } });
  const ops = !!me && (isOperations(me.team) || (me.permissions.includes("manage_pipeline") && me.permissions.includes("manage_survey")));
  const mayDo = !!me && (isOperations(me.team) || me.permissions.includes("manage_survey"));
  const [bal, agreed, people, takenBy, closedBy] = await Promise.all([
    societySpareBalance(e.societyId),
    agreedSpares(e.societyId),
    db.adminUser.findMany({
      where: { isActive: true, deletedAt: null, OR: [{ permissions: { has: "manage_survey" } }, { team: "operations" }] },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    }),
    e.takenById ? db.adminUser.findUnique({ where: { id: e.takenById }, select: { name: true, email: true } }) : null,
    e.closedById ? db.adminUser.findUnique({ where: { id: e.closedById }, select: { name: true, email: true } }) : null,
  ]);
  const live = e.status === "open" || e.status === "taken";
  const level = spareLevel(bal.working, agreed);
  const s = STATUS[e.status];

  return (
    <>
      <PageHeader
        backHref="/admin/spare-lights"
        title={`Spare light exchange · ${e.number}`}
        subtitle={
          <>
            <Link href={`/admin/societies/${e.society.id}/spares`} className="hover:underline">{e.society.name}</Link>
            {e.society.location ? ` · ${e.society.location}` : ""}
          </>
        }
        chip={<StatusChip tone={s.tone}>{s.label}</StatusChip>}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] [&>*]:min-w-0">
        <section className="card flex flex-col gap-4 p-5" aria-label="At the society">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold">With the society now</h2>
            {live && <SpareLevelChip level={level} />}
          </div>
          <dl className="grid grid-cols-3 gap-3">
            <div><dt className="lbl">Agreed</dt><dd className="num mt-1 text-[24px] font-semibold">{agreed ?? "—"}</dd></div>
            <div><dt className="lbl">Working</dt><dd className="num mt-1 text-[24px] font-semibold" style={{ color: "var(--accent)" }}>{bal.working}</dd></div>
            <div><dt className="lbl">Faulty</dt><dd className="num mt-1 text-[24px] font-semibold" style={{ color: "var(--warn-fg)" }}>{bal.faulty}</dd></div>
          </dl>
          <SpareBar working={bal.working} faulty={bal.faulty} />
          <SpareLegend />
          <dl className="grid grid-cols-2 gap-3 rounded-[var(--r-sm)] bg-[var(--surface-sunken)] p-3 text-[13.5px]">
            <div><dt className="lbl">To give</dt><dd className="num mt-1 font-semibold">{e.plannedGive} working</dd></div>
            <div><dt className="lbl">To collect</dt><dd className="num mt-1 font-semibold">{e.plannedCollect} faulty</dd></div>
            <div><dt className="lbl">Taken by</dt><dd className="mt-1">{takenBy ? (takenBy.name ?? takenBy.email) : "Nobody yet"}</dd></div>
            <div><dt className="lbl">Visit</dt><dd className="mt-1">{e.visitedAt ? formatDate(e.visitedAt) : e.visitOn ? formatDate(e.visitOn) : "Not set"}</dd></div>
          </dl>
          <a href={`/api/spare-exchanges/${e.id}/gate-pass`} className="btn-neutral self-start">Download gate pass (PDF)</a>
        </section>

        <section className="card flex flex-col gap-4 p-5" aria-label="The visit">
          {e.status === "done" ? (
            <>
              <h2 className="text-[15px] font-semibold">Visit recorded</h2>
              <p>
                <span className="num font-semibold">{e.given}</span> working given, <span className="num font-semibold">{e.collected}</span> faulty collected on {e.visitedAt ? formatDate(e.visitedAt) : "—"}
                {closedBy ? ` · closed by ${closedBy.name ?? closedBy.email}` : ""}.
              </p>
              {e.shortReason && (
                <p className="text-[13.5px] text-[var(--text-muted)]">
                  Shortfall: {isShortReason(e.shortReason) ? SHORT_REASONS[e.shortReason].label : e.shortReason}
                  {e.shortNote ? ` — ${e.shortNote}` : ""}
                </p>
              )}
              {e.signedKey && (
                <a href={publicS3Url(e.signedKey)} target="_blank" rel="noreferrer" className="font-semibold underline" style={{ color: "var(--accent)" }}>
                  View the signed gate pass
                </a>
              )}
              <p className="text-[12.5px] text-[var(--text-subtle)]">The signed copy is filed under the society&apos;s documents as a gate pass.</p>
            </>
          ) : e.status === "cancelled" ? (
            <>
              <h2 className="text-[15px] font-semibold">Cancelled</h2>
              <p className="text-[13.5px] text-[var(--text-muted)]">{e.cancelReason}</p>
            </>
          ) : (
            <ExchangeActions
              exchangeId={e.id}
              status={e.status}
              plannedGive={e.plannedGive}
              faultyBefore={bal.faulty}
              takenById={e.takenById}
              visitOn={(e.visitOn ?? new Date()).toISOString().slice(0, 10)}
              today={todayIst()}
              meId={actor.user.id}
              mayDo={mayDo}
              ops={ops}
              people={people.map((p) => ({ id: p.id, name: p.name ?? p.email }))}
              reasons={Object.entries(SHORT_REASONS).map(([value, r]) => ({ value, label: r.label, writeOff: r.writeOff }))}
            />
          )}
        </section>
      </div>
    </>
  );
}
