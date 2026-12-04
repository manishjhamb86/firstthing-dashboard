import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { settledTotal } from "@/lib/payment";
import { suspensionApplies } from "@/lib/deal-close";
import { duesState, lateFrom, type DuesCharge, type DuesInvoice, type DuesSettings, type DuesState } from "@/lib/dues";

/**
 * Reads for the dues rules (2026-12-04) and the sweep that applies them. One
 * loader for the portal, the back office and the job, so all three read the
 * same figures.
 */

/** The rules' settings, written once on first read so the start date stays fixed. */
export async function duesSettings(): Promise<DuesSettings> {
  // Created once; two loads on one page may both find it missing, so the
  // create skips a duplicate rather than failing on it.
  let row = await db.duesSetting.findUnique({ where: { id: "singleton" } });
  if (!row) {
    await db.duesSetting.createMany({ data: [{ id: "singleton" }], skipDuplicates: true });
    row = await db.duesSetting.findUniqueOrThrow({ where: { id: "singleton" } });
  }
  return { monthsBeforeHold: row.monthsBeforeHold, daysToTerminate: row.daysToTerminate, startsOn: row.startsOn };
}

export type SocietyDues = DuesState & {
  bills: { id: string; number: string; period: string; amount: number; outstanding: number; dueDate: Date; late: boolean; calculationId: string }[];
  charges: { id: string; triggerNumber: string; amount: number; ratePct: number; basisAmount: number; dueDate: Date; chargedAt: Date; billedOn: string | null; voided: boolean }[];
  settings: DuesSettings;
  lateFeePct: number | null;
};

export async function loadSocietyDues(societyId: string, now: Date = new Date()): Promise<SocietyDues> {
  const [settings, society, invoices, charges, contracts] = await Promise.all([
    duesSettings(),
    db.society.findUnique({ where: { id: societyId }, select: { duesHoldSince: true, duesTerminateOn: true } }),
    db.billingInvoice.findMany({
      where: { voidedAt: null, releasedAt: { not: null }, calculation: { societyId, status: { not: "superseded" } } },
      select: {
        id: true,
        number: true,
        amount: true,
        dueDate: true,
        releasedAt: true,
        invoiceForMonth: true,
        monthlyCalculationId: true,
        calculation: { select: { period: true, serviceLine: true } },
        payments: { select: { amount: true, tdsAmount: true } },
      },
    }),
    db.lateFeeCharge.findMany({
      where: { societyId },
      orderBy: { chargedAt: "asc" },
      include: { triggerInvoice: { select: { number: true } }, billedOnInvoice: { select: { number: true } } },
    }),
    db.contract.findMany({
      where: { societyId, status: { not: "draft" } },
      select: { serviceLine: true, lateFeePct: true, lateFeeAfterMonths: true, lateFeeSetAt: true },
    }),
  ]);
  // A society's contract terms per service line — the one with a rate wins
  // when a line runs in several parts.
  const termsFor = (line: string) =>
    contracts.filter((c) => c.serviceLine === line).sort((a, b) => (b.lateFeePct ?? -1) - (a.lateFeePct ?? -1))[0] ?? null;

  const duesInvoices: DuesInvoice[] = invoices.map((i) => {
    const t = termsFor(i.calculation.serviceLine);
    return {
      id: i.id,
      number: i.number,
      amount: i.amount,
      outstanding: Math.round((i.amount - settledTotal(i.payments)) * 100) / 100,
      dueDate: i.dueDate,
      releasedAt: i.releasedAt!,
      lateFeePct: t?.lateFeePct ?? null,
      lateFeeAfterMonths: t?.lateFeeAfterMonths ?? 1,
      lateFeeSetAt: t?.lateFeeSetAt ?? null,
    };
  });
  const duesCharges: DuesCharge[] = charges.map((c) => ({
    id: c.id,
    triggerInvoiceId: c.triggerInvoiceId,
    amount: c.amount,
    dueDate: c.dueDate,
    billed: c.billedOnInvoiceId !== null,
    voided: c.voidedAt !== null,
  }));
  const state = duesState(duesInvoices, duesCharges, settings, { holdSince: society?.duesHoldSince ?? null, terminateOn: society?.duesTerminateOn ?? null }, now);
  const lateIds = new Set(duesInvoices.filter((i) => i.outstanding > 1 && now.getTime() >= lateFrom(i).getTime()).map((i) => i.id));
  return {
    ...state,
    settings,
    lateFeePct: contracts.find((c) => c.lateFeePct !== null)?.lateFeePct ?? null,
    bills: invoices
      .map((i) => {
        const d = duesInvoices.find((x) => x.id === i.id)!;
        return { id: i.id, number: i.number, period: i.invoiceForMonth ?? i.calculation.period, amount: i.amount, outstanding: d.outstanding, dueDate: i.dueDate, late: lateIds.has(i.id), calculationId: i.monthlyCalculationId };
      })
      .filter((b) => b.outstanding > 1)
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime()),
    charges: charges.map((c) => ({
      id: c.id,
      triggerNumber: c.triggerInvoice.number,
      amount: c.amount,
      ratePct: c.ratePct,
      basisAmount: c.basisAmount,
      dueDate: c.dueDate,
      chargedAt: c.chargedAt,
      billedOn: c.billedOnInvoice?.number ?? null,
      voided: c.voidedAt !== null,
    })),
  };
}

/**
 * Apply the rules to one society: record new late fees, set or lift the hold,
 * and keep each bill's status in step. A terminated society keeps being
 * followed up for what it owes, but is never put on hold — there is no
 * service left to hold.
 */
export async function sweepSocietyDues(societyId: string, now: Date = new Date()): Promise<{ charges: number; hold: "set" | "release" | null }> {
  const society = await db.society.findUnique({ where: { id: societyId }, select: { status: true } });
  if (!society) return { charges: 0, hold: null };
  const dues = await loadSocietyDues(societyId, now);
  if (dues.newCharges.length > 0) {
    await db.lateFeeCharge.createMany({
      data: dues.newCharges.map((c) => ({ societyId, triggerInvoiceId: c.triggerInvoiceId, ratePct: c.ratePct, basisAmount: c.basisAmount, amount: c.amount, dueDate: c.dueDate })),
      skipDuplicates: true,
    });
    for (const c of dues.newCharges) logger.info("dues.late_fee_charged", { societyId, triggerInvoiceId: c.triggerInvoiceId, ratePct: c.ratePct, basisAmount: c.basisAmount, amount: c.amount });
  }
  let hold: "set" | "release" | null = null;
  if (dues.hold === "release") {
    await db.society.update({ where: { id: societyId }, data: { duesHoldSince: null, duesTerminateOn: null } });
    logger.info("dues.hold_released", { societyId });
    hold = "release";
  } else if (dues.hold && suspensionApplies(society.status)) {
    await db.society.update({ where: { id: societyId }, data: { duesHoldSince: dues.hold.set, duesTerminateOn: dues.hold.terminateOn } });
    logger.warn("dues.hold_set", { societyId, since: dues.hold.set.toISOString(), terminateOn: dues.hold.terminateOn.toISOString(), consecutiveUnpaid: dues.consecutiveUnpaid });
    hold = "set";
  }
  // Each bill's status reads its place: late → overdue, on hold → suspended.
  const onHold = hold === "set" || (hold === null && dues.holdSince !== null);
  for (const b of dues.bills) {
    const status = b.late ? (onHold ? "suspended" : "overdue") : null;
    if (status) await db.billingInvoice.updateMany({ where: { id: b.id, status: { notIn: ["paid", status] } }, data: { status } });
  }
  return { charges: dues.newCharges.length, hold };
}

/** Every society with a released bill. */
export async function sweepAllDues(now: Date = new Date()) {
  const rows = await db.monthlyCalculation.findMany({
    where: { status: "released", invoices: { some: { voidedAt: null } } },
    distinct: ["societyId"],
    select: { societyId: true },
  });
  let charges = 0;
  let holds = 0;
  let releases = 0;
  for (const r of rows) {
    try {
      const out = await sweepSocietyDues(r.societyId, now);
      charges += out.charges;
      if (out.hold === "set") holds++;
      if (out.hold === "release") releases++;
    } catch (e) {
      logger.error("dues.sweep_society_failed", { societyId: r.societyId, error: e instanceof Error ? e.message : String(e) });
    }
  }
  logger.info("dues.sweep_done", { societies: rows.length, charges, holds, releases });
}
