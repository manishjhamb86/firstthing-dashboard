import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/admin-permissions";
import { isOperations } from "@/lib/admin-teams";
import { db } from "@/lib/db";
import { EmptyState, PageHeader } from "@/components/ui";
import { loadAllSpares } from "@/lib/spare-lights-loader";
import { CountSeveralForm } from "./count-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Count spares at several societies" };

function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Starting spare counts for every society not counted yet, on one screen (2026-12-22). */
export default async function CountSeveralPage() {
  const viewer = await requireAdminPage();
  const me = await db.adminUser.findUnique({ where: { id: viewer.user.id }, select: { team: true, permissions: true } });
  const ops = !!me && (isOperations(me.team) || (me.permissions.includes("manage_pipeline") && me.permissions.includes("manage_survey")));
  if (!ops) redirect("/admin/spare-lights");
  const rows = (await loadAllSpares())
    .filter((r) => !r.hasEvents)
    .sort((a, b) => a.societyName.localeCompare(b.societyName))
    .map((r) => ({ societyId: r.societyId, name: r.societyName, location: r.location, agreed: r.agreed }));
  return (
    <>
      <PageHeader
        backHref="/admin/spare-lights"
        title="Count spares at several societies"
        subtitle="Type what each society holds and save them together. Each row is recorded as that society's starting count, dated as you set it. Leave a row empty to skip it."
      />
      {rows.length === 0 ? (
        <EmptyState title="Every society is counted">To change a count, use Correct the count on the society&apos;s row.</EmptyState>
      ) : (
        <CountSeveralForm rows={rows} today={todayIst()} />
      )}
    </>
  );
}
