import { db } from "@/lib/db";

/**
 * The ± tolerance the circuit's agreement allows around its agreed saving,
 * in force for a month (2026-12-02, user-asked: the monthly report says why
 * the agreed figure is used). Read from the contract's term version in force
 * at the month's end; null when no contract or version is on record — stated,
 * never assumed.
 */
export async function agreementTolerance(circuitId: string, month: string): Promise<number | null> {
  return (await agreementTerms(circuitId, month))?.tolerancePct ?? null;
}

/**
 * The agreement's terms in force for a month (2026-12-02): the tolerance, and
 * how FirsThing's fee is set — a share of the saving (the society keeps
 * `societySharePct`) or a fixed monthly amount.
 */
export async function agreementTerms(
  circuitId: string,
  month: string,
): Promise<{ tolerancePct: number; pricingModel: string; societySharePct: number | null; lumpSumMonthlyFee: number | null } | null> {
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
                select: { versions: { where: { effectiveFrom: { lt: monthEnd } }, orderBy: { effectiveFrom: "desc" }, take: 1, select: { tolerancePct: true, pricingModel: true, revenueSharePct: true, lumpSumMonthlyFee: true } } },
              },
            },
          },
        },
      },
    },
  });
  const v = c?.siteSurvey?.pipeline?.contract?.versions[0];
  if (!v) return null;
  return { tolerancePct: v.tolerancePct, pricingModel: v.pricingModel, societySharePct: v.revenueSharePct, lumpSumMonthlyFee: v.lumpSumMonthlyFee };
}
