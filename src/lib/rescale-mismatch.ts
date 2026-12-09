/**
 * Light-count changes whose stored baseline differs from the formula
 * (2026-12-09, the user's): kept fittings' draw stays as it was, and every
 * change is worked out from the commissioned baseline and its own light
 * count. Read live — a fixed entry drops off by itself, so the to-do clears
 * itself once every entry matches.
 */
import { cache } from "react";
import { db } from "@/lib/db";
import { rescaledBaselineFor } from "@/lib/benchmark-rescale";
import { rescaleBasisOf, type RescaleBasis } from "@/lib/rescale-basis";
import { exclusionFromDevices, savingsFromPrinted } from "@/lib/circuit-load";

export type RescaleMismatch = {
  eventId: string;
  societyId: string;
  societyName: string;
  circuitId: string;
  circuitName: string;
  effectiveDate: Date;
  previousLightCount: number;
  newLightCount: number;
  stored: number;
  expected: number;
  basis: RescaleBasis;
};

/** Differences below this are floating-point noise, not a mismatch. */
const TOLERANCE = 0.005;

export const loadRescaleMismatches = cache(async (): Promise<RescaleMismatch[]> => {
  const circuits = await db.circuit.findMany({
    where: { voidedAt: null, preInstallBaseline: { not: null }, rescaleEvents: { some: { voidedAt: null } } },
    select: {
      id: true,
      name: true,
      societyId: true,
      society: { select: { name: true } },
      preInstallBaseline: true,
      meteredLightCount: true,
      devices: true,
      rescaleEvents: { orderBy: { effectiveDate: "asc" } },
    },
  });
  const out: RescaleMismatch[] = [];
  for (const c of circuits) {
    const basis = rescaleBasisOf(c);
    for (const e of c.rescaleEvents) {
      if (e.voidedAt) continue;
      const expected = rescaledBaselineFor({ ...basis, newLightCount: e.newLightCount });
      if (Math.abs(expected - e.rescaledBaseline) >= TOLERANCE) {
        out.push({
          eventId: e.id,
          societyId: c.societyId,
          societyName: c.society.name,
          circuitId: c.id,
          circuitName: c.name,
          effectiveDate: e.effectiveDate,
          previousLightCount: e.previousLightCount,
          newLightCount: e.newLightCount,
          stored: e.rescaledBaseline,
          expected,
          basis,
        });
      }
    }
  }
  return out.sort((a, b) => a.societyName.localeCompare(b.societyName) || a.effectiveDate.getTime() - b.effectiveDate.getTime());
});

export type DemoSavingsMismatch = {
  circuitId: string;
  societyId: string;
  societyName: string;
  circuitName: string;
  demoSequence: number;
  stored: number;
  expected: number;
};

/** Demos whose stored saved % was worked out before the printed-figure rule
 *  (2026-12-09). Recomputing the circuit's figures fixes them. */
export const loadDemoSavingsMismatches = cache(async (): Promise<DemoSavingsMismatch[]> => {
  const demos = await db.circuitDemo.findMany({
    where: { voidedAt: null, rejected: false, savingsPct: { not: null }, preInstallBaseline: { not: null }, postInstallAverage: { not: null }, circuit: { voidedAt: null } },
    select: {
      sequence: true,
      savingsPct: true,
      preInstallBaseline: true,
      postInstallAverage: true,
      circuit: { select: { id: true, name: true, societyId: true, society: { select: { name: true } }, devices: true } },
    },
  });
  const out: DemoSavingsMismatch[] = [];
  for (const d of demos) {
    const ex = d.circuit.devices.length > 0 ? exclusionFromDevices(d.circuit.devices) : undefined;
    const expected = savingsFromPrinted(d.preInstallBaseline!, d.postInstallAverage!, ex);
    if (expected === null || Math.abs(expected - d.savingsPct!) < TOLERANCE) continue;
    out.push({
      circuitId: d.circuit.id,
      societyId: d.circuit.societyId,
      societyName: d.circuit.society.name,
      circuitName: d.circuit.name,
      demoSequence: d.sequence,
      stored: d.savingsPct!,
      expected,
    });
  }
  return out.sort((a, b) => a.societyName.localeCompare(b.societyName));
});
