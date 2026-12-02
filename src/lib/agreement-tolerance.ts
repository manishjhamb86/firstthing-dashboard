import { db } from "@/lib/db";

/**
 * The ± tolerance the circuit's agreement allows around its agreed saving,
 * in force for a month (2026-12-02, user-asked: the monthly report says why
 * the agreed figure is used). Read from the contract's term version in force
 * at the month's end; null when no contract or version is on record — stated,
 * never assumed.
 */
export async function agreementTolerance(circuitId: string, month: string): Promise<number | null> {
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return null;
  const monthEnd = new Date(Date.UTC(y, m, 1));
  const c = await db.circuit.findUnique({
    where: { id: circuitId },
    select: {
      siteSurvey: {
        select: {
          pipeline: {
            select: {
              contract: {
                select: { versions: { where: { effectiveFrom: { lt: monthEnd } }, orderBy: { effectiveFrom: "desc" }, take: 1, select: { tolerancePct: true } } },
              },
            },
          },
        },
      },
    },
  });
  return c?.siteSurvey?.pipeline?.contract?.versions[0]?.tolerancePct ?? null;
}
