import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { DEMO_LIGHTS_SELECT, demoLightsInstalled } from "@/lib/light-population";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { CircuitList } from "./circuit-list";
import { requireAdminPage } from "@/lib/admin-permissions";
import { resolveCircuitRemoval } from "@/lib/circuit-removal";
import { RestoreCircuitButton } from "./restore-circuit-button";
import { SocietyTabs } from "../society-tabs";

export default async function CircuitRegistryPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminPage();

  // FEAT-040-AC-4 — PER-04 (manage_survey) can read the registry in the
  // field; editing is PER-01-only, gated inside CircuitList/the edit action.
  const canView =
    session.user.adminPermissions?.includes("manage_survey") ||
    session.user.adminPermissions?.includes("manage_pipeline");
  if (!canView) redirect("/admin/societies");
  const canEdit =
    (session.user.adminPermissions?.includes("manage_survey") ?? false) &&
    (session.user.adminPermissions?.includes("manage_pipeline") ?? false);

  const { id } = await params;
  const society = await db.society.findUnique({ where: { id } });
  if (!society) notFound();

  const circuits = await db.circuit.findMany({
    where: { societyId: id, voidedAt: null },
    orderBy: { createdAt: "asc" },
    include: {
      devices: { select: DEMO_LIGHTS_SELECT.devices.select },
      demos: DEMO_LIGHTS_SELECT.demos,
      // "Live" — a real meter is currently attached and reporting through
      // this circuit (a cache of the open MeterInstallation, not a second
      // query against it). A circuit built from a backfilled demo, or one
      // whose meter moved elsewhere, has none.
      meterDevice: { select: { id: true } },
    },
  });

  // FEAT-040-AC-2 is "no ad-hoc creation here", not "give no direction".
  // Circuits come from FEAT-007's survey-time selection, and a society
  // enrolled in a service line without a pipeline has no survey to select
  // on — so the empty state has to name which link of that chain is
  // actually missing for THIS society, and link to it.
  const pipelines =
    circuits.length === 0
      ? await db.pipeline.findMany({
          where: { societyId: id },
          include: { siteSurvey: { select: { id: true } } },
          orderBy: { createdAt: "asc" },
        })
      : [];
  const withSurvey = pipelines.find((p) => p.siteSurvey);

  // Removal authority is per circuit, not per screen: an untouched candidate
  // can be removed by whoever added it, while one with commissioning work
  // needs the ops lead. Resolved server-side — the button is not the gate.
  const removal = await resolveCircuitRemoval(
    circuits.map((c) => c.id),
    { id: session.user.id, isOps: canEdit },
  );

  // Removed circuits are kept and stay visible, collapsed — a soft delete
  // that hides the row completely is indistinguishable from a hard one.
  const removedCircuits = await db.circuit.findMany({
    where: { societyId: id, voidedAt: { not: null } },
    orderBy: { voidedAt: "desc" },
    include: { voidedBy: { select: { name: true, email: true } } },
  });

  return (
    <>
      <PageHeader
        backHref={`/admin/societies/${society.id}`}
        title={society.name}
        subtitle="Circuit registry — every metered circuit this society has, through its full commissioning lifecycle."
      />
      <SocietyTabs societyId={society.id} active="lighting" />

      {circuits.length === 0 ? (
        <EmptyState title="No circuits yet">
          Circuits are registered by selecting a demo-circuit candidate on a site survey (the
          eligibility checklist runs there), never created directly here.{" "}
          {withSurvey ? (
            <>
              This society&apos;s survey is ready —{" "}
              <Link href={`/admin/pipeline/${withSurvey.id}/survey`} className="underline">
                open the site survey
              </Link>{" "}
              and select a candidate.
            </>
          ) : pipelines.length > 0 ? (
            <>
              This society has a pipeline, but no site survey yet — a survey opens once the demo proposal
              is accepted.{" "}
              <Link href={`/admin/pipeline/${pipelines[0].id}`} className="underline">
                Open the pipeline
              </Link>{" "}
              to record that decision.
            </>
          ) : (
            <>
              <strong>This society has no pipeline yet.</strong> Enrolling a service line records that the
              society is engaged on it; the survey that produces circuits belongs to a deal.{" "}
              <Link href="/admin/pipeline/new" className="underline">
                Log a lead
              </Link>{" "}
              for this society to start one.
            </>
          )}
        </EmptyState>
      ) : (
        <div className="max-w-none">
          <CircuitList
            circuits={circuits.map(({ devices, demos, meterDevice, ...c }) => ({
              ...c,
              demoLights: demoLightsInstalled({ meteredLightCount: c.meteredLightCount, demos, devices }),
              isLive: meterDevice !== null,
              canRemove: removal.get(c.id)?.canRemove ?? false,
              blockLabel: removal.get(c.id)?.blockLabel ?? null,
            }))}
            canEdit={canEdit}
            societyId={society.id}
          />
        </div>
      )}

      {removedCircuits.length > 0 && (
        <details className="max-w-none mt-6">
          <summary className="text-sm text-[var(--text-muted)] cursor-pointer select-none">
            {removedCircuits.length} removed {removedCircuits.length === 1 ? "circuit" : "circuits"} — kept
            for audit, excluded from monitoring and billing
          </summary>
          <Card className="mt-3 divide-y divide-[var(--border-subtle)]">
            {removedCircuits.map((c) => (
              <div key={c.id} className="p-4 text-sm flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div style={{ opacity: 0.7 }}>
                  <span className="font-medium" style={{ textDecoration: "line-through" }}>
                    {c.name}
                  </span>
                  <p className="text-[var(--text-muted)] text-xs mt-1">
                    Removed by {c.voidedBy?.name ?? c.voidedBy?.email ?? "—"} — {c.voidReason}
                  </p>
                </div>
                {canEdit && <RestoreCircuitButton circuitId={c.id} />}
              </div>
            ))}
          </Card>
        </details>
      )}
    </>
  );
}
