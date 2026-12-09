import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminPage, resolveAdmin } from "@/lib/admin-permissions";
import { isOperations } from "@/lib/admin-teams";
import { PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format-date";
import { SCHEDULE_KIND, scheduleEventHref, timeLabel } from "@/lib/schedule";
import { TASK_STATE_LABEL, taskState } from "@/lib/tasks";
import { publicS3Url } from "@/lib/s3";
import { TasksClient, type TaskRow } from "./tasks-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tasks" };

/**
 * Everyone's work, as line items (2026-09-25): tasks people set for each
 * other, and the deal's own assignments (survey visits, replacement days,
 * demo meetings) — one list, open ones first by default.
 */
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  await requireAdminPage();
  const actor = await resolveAdmin();
  if (!actor) redirect("/admin");
  const ops = isOperations(actor.team);
  const { open } = await searchParams;

  const scope = ops ? {} : { OR: [{ assigneeId: actor.id }, { createdById: actor.id }] };
  const [openRows, closedRows, people, societies, upForGrabs] = await Promise.all([
    db.scheduledEvent.findMany({
      where: { ...scope, status: "scheduled" },
      orderBy: { startAt: "asc" },
      include: { assignee: { select: { name: true, email: true } }, createdBy: { select: { name: true, email: true } }, society: { select: { id: true, name: true } }, spareExchange: { select: { id: true } } },
    }),
    db.scheduledEvent.findMany({
      where: { ...scope, status: { in: ["done", "cancelled"] } },
      orderBy: { updatedAt: "desc" },
      take: 300,
      include: { assignee: { select: { name: true, email: true } }, createdBy: { select: { name: true, email: true } }, society: { select: { id: true, name: true } }, spareExchange: { select: { id: true } } },
    }),
    db.adminUser.findMany({ where: { isActive: true, deletedAt: null }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } }),
    db.society.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    // Spare-light exchanges nobody has taken yet (2026-12-08): visible to everyone.
    db.spareExchange.findMany({ where: { status: "open" }, orderBy: { createdAt: "asc" }, include: { society: { select: { name: true } } } }),
  ]);
  const completers = new Map(
    (await db.adminUser.findMany({ where: { id: { in: closedRows.map((r) => r.completedById).filter((x): x is string => !!x) } }, select: { id: true, name: true, email: true } })).map((p) => [
      p.id,
      p.name ?? p.email,
    ]),
  );
  const today = new Date();
  const rows: TaskRow[] = [...openRows, ...closedRows].map((e) => {
    const state = taskState({ status: e.status, startAt: e.startAt }, today);
    return {
      id: e.id,
      kind: e.kind,
      kindLabel: SCHEDULE_KIND[e.kind].label,
      title: e.title,
      description: e.description,
      priority: e.priority,
      status: e.status,
      state,
      stateLabel: TASK_STATE_LABEL[state],
      due: dueLabel(e.kind, e.startAt, e.endAt, e.allDay),
      dueIso: e.startAt.toISOString().slice(0, 10),
      timeIso: e.allDay ? "" : e.startAt.toISOString().slice(11, 16),
      dueMs: e.startAt.getTime(),
      assigneeId: e.assigneeId,
      assignee: e.assignee.name ?? e.assignee.email,
      createdById: e.createdById,
      createdBy: e.createdBy.name ?? e.createdBy.email,
      societyId: e.society?.id ?? "",
      society: e.society?.name ?? null,
      href: e.spareExchange ? `/admin/spare-lights/${e.spareExchange.id}` : scheduleEventHref(e),
      exchangeId: e.spareExchange?.id ?? null,
      closedNote:
        e.status === "done"
          ? `Done ${e.completedAt ? formatDate(e.completedAt) : ""}${e.completedById ? ` by ${completers.get(e.completedById) ?? "—"}` : ""}${e.completionNote ? ` — ${e.completionNote}` : ""}`
          : e.status === "cancelled"
            ? `Cancelled${e.cancelledReason ? ` — ${e.cancelledReason}` : ""}`
            : null,
      mayAct: ops || e.assigneeId === actor.id || e.createdById === actor.id,
      meetLink: e.meetLink,
      onGoogle: e.googleEventId !== null && !e.calendarSyncError,
      requiresProof: e.requiresProof,
      proofUrl: e.proofKey ? publicS3Url(e.proofKey) : null,
      proofFileName: e.proofFileName,
    };
  });

  return (
    <>
      <PageHeader title="Tasks" subtitle="Work set for each other, and the deal's own assignments — one list." />
      {upForGrabs.length > 0 && (
        <section className="card mb-6 p-0" aria-label="Up for grabs" style={{ borderColor: "var(--warn-line)" }}>
          <div className="px-4 py-3">
            <h2 className="text-[15px] font-semibold">Up for grabs</h2>
            <p className="text-[12.5px] text-[var(--text-subtle)]">Anyone in the field team or operations can take these. Once taken, it becomes that person&apos;s task.</p>
          </div>
          <ul className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
            {upForGrabs.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3" style={{ background: "var(--warn-bg)" }}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Spare light exchange · {x.society.name}</p>
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    Bring {x.plannedGive} working, collect {x.plannedCollect} faulty · gate pass {x.number} · waiting since {formatDate(x.createdAt)}
                  </p>
                </div>
                <Link href={`/admin/spare-lights/${x.id}`} className="btn-primary btn-sm">Take it</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <TasksClient
        rows={rows}
        me={actor.id}
        isOps={ops}
        people={people.map((p) => ({ id: p.id, name: p.name ?? p.email }))}
        societies={societies}
        today={today.toISOString().slice(0, 10)}
        highlight={open ?? null}
      />
    </>
  );
}

/** A task's due date reads as a date, with its time only when one was set. */
function dueLabel(kind: string, startAt: Date, endAt: Date | null, allDay: boolean): string {
  const date = formatDate(startAt);
  if (kind === "task") return allDay ? date : `${date} · ${timeLabel(startAt, null)}`;
  const t = timeLabel(startAt, endAt);
  return t === "All day" ? date : `${date} · ${t}`;
}
