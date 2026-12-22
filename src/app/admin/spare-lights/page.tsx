import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-permissions";
import { EmptyState, PageHeader, Stat, StatRow } from "@/components/ui";
import { SpareBar, SpareLegend, SpareLevelChip } from "@/components/spare-lights-ui";
import { loadAllSpares, type SpareListRow } from "@/lib/spare-lights-loader";
import { formatDate } from "@/lib/format-date";
import { db } from "@/lib/db";
import { isOperations } from "@/lib/admin-teams";
import { SpareForms } from "@/app/admin/societies/[id]/spares/spare-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spare lights at societies" };

type View = "all" | "visit" | "low" | "none";

function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

const ORDER = { urgent: 0, soon: 1, routine: 2 } as const;

/**
 * Every society's spare lights (2026-12-08): what each holds, faulty lights
 * waiting to be collected, and the exchange visit that will swap them. A row
 * that needs someone is tinted in the colour of its next step.
 */
export default async function SpareLightsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const viewer = await requireAdminPage();
  const { view: raw } = await searchParams;
  const view: View = raw === "visit" || raw === "low" || raw === "none" ? raw : "all";
  const [rows, me] = await Promise.all([
    loadAllSpares(),
    db.adminUser.findUnique({ where: { id: viewer.user.id }, select: { team: true, permissions: true } }),
  ]);
  const can = {
    ops: !!me && (isOperations(me.team) || (me.permissions.includes("manage_pipeline") && me.permissions.includes("manage_survey"))),
    mayDo: !!me && (isOperations(me.team) || me.permissions.includes("manage_survey")),
    today: todayIst(),
  };
  const counts = {
    all: rows.length,
    visit: rows.filter((r) => r.live).length,
    low: rows.filter((r) => r.hasEvents && r.level !== "routine").length,
    none: rows.filter((r) => !r.hasEvents).length,
  };
  const shown = rows
    .filter((r) => (view === "visit" ? r.live : view === "low" ? r.hasEvents && r.level !== "routine" : view === "none" ? !r.hasEvents : true))
    .sort((a, b) => Number(!!b.live) - Number(!!a.live) || ORDER[a.level] - ORDER[b.level] || a.societyName.localeCompare(b.societyName));
  const working = rows.reduce((s, r) => s + r.working, 0);
  const faulty = rows.reduce((s, r) => s + r.faulty, 0);
  const agreed = rows.reduce((s, r) => s + (r.agreed ?? 0), 0);
  const untaken = rows.filter((r) => r.live?.status === "open").length;

  return (
    <>
      <PageHeader
        title="Spare lights at societies"
        subtitle="Working spares each society holds, faulty lights waiting to be collected, and the visits that swap them."
      />
      <StatRow>
        <Stat label="Working spares out there" value={working.toLocaleString("en-IN")} detail={agreed ? `of ${agreed.toLocaleString("en-IN")} agreed` : "No agreed figure on record"} />
        <Stat label="Faulty, to collect" value={faulty.toLocaleString("en-IN")} tone={faulty > 0 ? "warn" : "accent"} />
        <Stat label="Exchange visits open" value={counts.visit} detail={untaken ? `${untaken} not taken yet` : "All taken"} />
        <Stat label="No spares on record" value={counts.none} detail="Set what's there from its row below" />
      </StatRow>

      <nav aria-label="Filter" className="my-5 flex flex-wrap gap-2">
        {(
          [
            ["all", "All"],
            ["visit", "Needs a visit"],
            ["low", "Running low"],
            ["none", "No spares on record"],
          ] as const
        ).map(([id, label]) => (
          <Link key={id} href={id === "all" ? "/admin/spare-lights" : `/admin/spare-lights?view=${id}`} className={`chip-filter${view === id ? " is-on" : ""}`} aria-current={view === id ? "page" : undefined}>
            {label} · {counts[id]}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <EmptyState title={view === "all" ? "No societies with spare lights yet" : "Nothing here"}>
          {view === "all" ? "A society appears once its agreement is signed or it is billed." : "No society matches this filter."}
        </EmptyState>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="tbl">
            <thead>
              <tr>
                <th>Society</th>
                <th className="text-right">Agreed spares</th>
                <th className="text-right">Working</th>
                <th className="text-right">Faulty to collect</th>
                <th style={{ width: 150 }}>Level</th>
                <th>Exchange visit</th>
                <th>Update</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <Row key={r.societyId} r={r} can={can} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <SpareLegend />
        <p className="text-[12.5px] text-[var(--text-subtle)]">Agreed = the spare count in the society&apos;s contract in force today.</p>
      </div>
    </>
  );
}

function Row({ r, can }: { r: SpareListRow; can: { ops: boolean; mayDo: boolean; today: string } }) {
  const tint = r.live?.status === "open" ? "var(--warn-bg)" : undefined;
  return (
    <tr style={tint ? { background: tint } : undefined}>
      <td>
        <Link href={`/admin/societies/${r.societyId}/spares`} className="font-semibold hover:underline">{r.societyName}</Link>
        <div className="text-[12.5px] text-[var(--text-subtle)]">{[r.location, r.lastAt ? `last change ${formatDate(r.lastAt)}` : null].filter(Boolean).join(" · ")}</div>
      </td>
      <td className="num text-right">{r.agreed ?? "—"}</td>
      <td className="num text-right">{r.hasEvents ? r.working : "—"}</td>
      <td className="num text-right" style={r.faulty > 0 ? { color: "var(--warn-fg)", fontWeight: 600 } : undefined}>{r.hasEvents ? r.faulty : "—"}</td>
      <td>{r.hasEvents ? <SpareBar working={r.working} faulty={r.faulty} height={10} /> : <span className="text-[12.5px] text-[var(--text-subtle)]">Not set</span>}</td>
      <td>
        {r.live ? (
          <div className="flex flex-wrap items-center gap-2">
            <SpareLevelChip level={r.level} />
            {r.live.status === "open" ? (
              <Link href={`/admin/spare-lights/${r.live.id}`} className="btn-primary btn-sm">Take it</Link>
            ) : (
              <Link href={`/admin/spare-lights/${r.live.id}`} className="text-[13px] hover:underline">
                {r.live.takenBy ?? "Taken"}
                {r.live.visitOn ? ` · ${formatDate(r.live.visitOn)}` : ""}
              </Link>
            )}
          </div>
        ) : (
          <span className="text-[12.5px] text-[var(--text-subtle)]">{r.hasEvents ? "None needed" : "—"}</span>
        )}
      </td>
      <td>
        <SpareForms
          societyId={r.societyId}
          societyName={r.societyName}
          hasEvents={r.hasEvents}
          working={r.working}
          faulty={r.faulty}
          agreed={r.agreed}
          agreedParts={r.agreedParts}
          today={can.today}
          ops={can.ops}
          mayDo={can.mayDo}
          compact
        />
      </td>
    </tr>
  );
}
