/**
 * What a light-count change is scaled from (2026-12-09): the commissioned
 * baseline, the light count it was measured on, and the draw of the fittings
 * kept on the circuit unreplaced at the demo — which a change in the counted
 * lights does not move. Read by the rescale actions, the form's preview and
 * the data fix, so all three compute the same figure.
 */
import { db } from "@/lib/db";
import { excludedKwhAt, exclusionFromDevices } from "@/lib/circuit-load";
import { commissionedLightCount } from "@/lib/savings-baseline";

export type RescaleBasis = {
  commissionedBaseline: number;
  commissionedLightCount: number;
  keptKwh: number;
  keptLikeInCount: number;
};

export function rescaleBasisOf(c: {
  preInstallBaseline: number | null;
  meteredLightCount: number;
  rescaleEvents: { previousLightCount: number; newLightCount: number; effectiveDate: Date; voidedAt: Date | null; previousBaseline: number; rescaledBaseline: number }[];
  devices: Parameters<typeof exclusionFromDevices>[0];
}): RescaleBasis {
  const commissioned = commissionedLightCount(c.meteredLightCount, c.rescaleEvents);
  const baseline = c.preInstallBaseline ?? 0;
  const ex = c.devices.length > 0 ? exclusionFromDevices(c.devices) : undefined;
  const keptLike = ex ? ex.keptLike.reduce((n, k) => n + k.count, 0) : 0;
  return {
    commissionedBaseline: baseline,
    commissionedLightCount: commissioned,
    keptKwh: ex ? excludedKwhAt(baseline, ex) : 0,
    // Kept lights of the counted kind are in the count only when the count is
    // every light of that kind on the circuit.
    keptLikeInCount: ex && keptLike > 0 && commissioned === ex.likeLights ? keptLike : 0,
  };
}

export async function rescaleBasisFor(circuitId: string): Promise<RescaleBasis> {
  const c = await db.circuit.findUniqueOrThrow({
    where: { id: circuitId },
    select: {
      preInstallBaseline: true,
      meteredLightCount: true,
      rescaleEvents: { select: { previousLightCount: true, newLightCount: true, effectiveDate: true, voidedAt: true, previousBaseline: true, rescaledBaseline: true } },
      devices: true,
    },
  });
  return rescaleBasisOf(c);
}
