import { redirect } from "next/navigation";
import { requireAdminPage, resolveAdmin } from "@/lib/admin-permissions";
import { PageHeader } from "@/components/ui";
import { duesSettings } from "@/lib/dues-loader";
import { DuesForm } from "./dues-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Late payment & hold" };

/** The dues rules' durations (2026-12-04, configurable by the user's rule). Each contract keeps its own late-fee rate. */
export default async function DuesSettingsPage() {
  await requireAdminPage();
  const actor = (await resolveAdmin())!;
  if (!actor.permissions.includes("manage_pipeline")) redirect("/admin/settings");
  const s = await duesSettings();
  const canEdit = actor.permissions.includes("manage_pipeline") && actor.permissions.includes("manage_survey");
  return (
    <>
      <PageHeader
        backHref="/admin/settings"
        title="Late payment & hold"
        subtitle="When an unpaid society goes on hold and when its termination date falls. Each contract's own late-fee rate is set on its agreement page."
      />
      <DuesForm monthsBeforeHold={s.monthsBeforeHold} daysToTerminate={s.daysToTerminate} startsOn={s.startsOn.toISOString().slice(0, 10)} canEdit={canEdit} />
    </>
  );
}
