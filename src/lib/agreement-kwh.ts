// Keeps each circuit's `agreementKwhPerLight` equal to what its deal's
// accepted offer states (2026-12-05). The column is a cache of the offer
// term so the savings resolver (src/lib/savings-baseline.ts) stays pure and
// every reader can select it with the rest of SAVINGS_BASELINE_SELECT.
// Called inside the same transaction as every write that accepts an offer
// or changes an accepted offer's terms.

import type { Prisma } from "@prisma/client";
import { termKwhPerLight, type OfferCircuitTerm } from "./offer";

const same = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) < 1e-9);

export async function syncAgreementKwhPerLight(tx: Prisma.TransactionClient, pipelineId: string): Promise<void> {
  const offer = await tx.offer.findFirst({
    where: { pipelineId, status: "accepted" },
    orderBy: { version: "desc" },
    select: { circuitTerms: true },
  });
  const terms = ((offer?.circuitTerms as OfferCircuitTerm[] | null) ?? []);
  const circuits = await tx.circuit.findMany({
    where: { siteSurvey: { pipelineId } },
    select: { id: true, agreementKwhPerLight: true },
  });
  for (const c of circuits) {
    const term = terms.find((t) => t.circuitId === c.id);
    const next = term ? termKwhPerLight(term) : null;
    if (!same(next, c.agreementKwhPerLight)) {
      await tx.circuit.update({ where: { id: c.id }, data: { agreementKwhPerLight: next } });
    }
  }
}
