import { db } from "@/lib/db";
import { parseAdditionalCharges, type AdditionalCharge } from "@/lib/additional-charges";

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
): Promise<{ tolerancePct: number; pricingModel: string; societySharePct: number | null; lumpSumMonthlyFee: number | null; additionalCharges: AdditionalCharge[] } | null> {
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
                select: { versions: { where: { effectiveFrom: { lt: monthEnd } }, orderBy: { effectiveFrom: "desc" }, take: 1, select: { tolerancePct: true, pricingModel: true, revenueSharePct: true, lumpSumMonthlyFee: true, additionalCharges: true } } },
              },
            },
          },
        },
      },
    },
  });
  const v = c?.siteSurvey?.pipeline?.contract?.versions[0];
  if (!v) return null;
  return { tolerancePct: v.tolerancePct, pricingModel: v.pricingModel, societySharePct: v.revenueSharePct, lumpSumMonthlyFee: v.lumpSumMonthlyFee, additionalCharges: parseAdditionalCharges(v.additionalCharges) };
}

/** What the monthly report sheet reads from the agreement: the tolerance and any additional charges. */
export async function sheetAgreement(
  circuitId: string,
  month: string,
): Promise<{ tolerancePct: number | null; charges: AdditionalCharge[]; firsthingSharePct: number | null }> {
  const t = await agreementTerms(circuitId, month);
  const share = t && t.pricingModel !== "lump_sum" && t.societySharePct !== null ? 100 - t.societySharePct : null;
  return { tolerancePct: t?.tolerancePct ?? null, charges: t?.additionalCharges ?? [], firsthingSharePct: share };
}
