import type { Prisma, SpareEventKind, SpareExchangeStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { spareBalance, spareFlags, spareLevel, type SpareFlag, type SpareLevel } from "@/lib/spare-lights";
import { loadSocietyInstalledLights } from "@/lib/society-lights";
import { dealLabel } from "@/lib/deal-scope";

// Reads for spare lights at societies (2026-12-08). One place answers "what
// does this society hold, what was agreed, and what is open", so the portal,
// the society's tab, the all-societies list and the exchange page agree.

type Client = Prisma.TransactionClient | typeof db;

/**
 * The spares the society's contracts agree, summed over its running parts:
 * each activated, not-terminated contract's term version in force today.
 * Null when no contract states any.
 */
export type AgreedSparePart = { contractId: string; label: string; count: number };

/**
 * The same contracts agreedSpares sums, one row each (2026-12-22): which deal
 * agrees how many spares, so the figure can be corrected where it is shown.
 */
export async function agreedSpareParts(societyId: string, client: Client = db): Promise<AgreedSparePart[]> {
  const contracts = await client.contract.findMany({
    where: { societyId, status: { in: ["active", "amended"] }, terminatedAt: null },
    orderBy: { termStart: "asc" },
    select: {
      id: true,
      serviceLine: true,
      pipeline: { select: { dealScope: true } },
      versions: { where: { effectiveFrom: { lte: new Date() } }, orderBy: { effectiveFrom: "desc" }, take: 1, select: { spareStockCount: true } },
    },
  });
  return contracts
    .filter((c) => c.versions[0])
    .map((c) => ({ contractId: c.id, label: dealLabel(c.serviceLine, c.pipeline.dealScope), count: c.versions[0].spareStockCount }));
}

export async function agreedSpares(societyId: string, client: Client = db): Promise<number | null> {
  const contracts = await client.contract.findMany({
    where: { societyId, status: { in: ["active", "amended"] }, terminatedAt: null },
    select: { versions: { where: { effectiveFrom: { lte: new Date() } }, orderBy: { effectiveFrom: "desc" }, take: 1, select: { spareStockCount: true } } },
  });
  let total = 0;
  let any = false;
  for (const c of contracts) {
    const v = c.versions[0];
    if (v && v.spareStockCount > 0) {
      total += v.spareStockCount;
      any = true;
    }
  }
  return any ? total : null;
}

export async function societySpareBalance(societyId: string, client: Client = db) {
  const rows = await client.spareLightEvent.findMany({ where: { societyId }, select: { workingDelta: true, faultyDelta: true } });
  return { ...spareBalance(rows), hasEvents: rows.length > 0 };
}

export type SpareHistoryRow = {
  id: string;
  kind: SpareEventKind;
  workingDelta: number;
  faultyDelta: number;
  workingAfter: number;
  faultyAfter: number;
  occurredAt: Date;
  area: string | null;
  replacedBy: string | null;
  reason: string | null;
  note: string | null;
  by: string | null;
  byPortal: boolean;
  exchange: { id: string; number: string; signedKey: string | null } | null;
};

export type SpareExchangeRow = {
  id: string;
  number: string;
  status: SpareExchangeStatus;
  plannedGive: number;
  plannedCollect: number;
  takenBy: string | null;
  takenById: string | null;
  visitOn: Date | null;
  given: number | null;
  collected: number | null;
  signedKey: string | null;
  closedAt: Date | null;
  createdAt: Date;
};

export type SocietySpares = {
  societyId: string;
  agreed: number | null;
  working: number;
  faulty: number;
  hasEvents: boolean;
  level: SpareLevel;
  history: SpareHistoryRow[];
  live: SpareExchangeRow | null;
  exchanges: SpareExchangeRow[];
};

async function names(adminIds: string[], profileIds: string[]) {
  const [admins, profiles] = await Promise.all([
    adminIds.length ? db.adminUser.findMany({ where: { id: { in: adminIds } }, select: { id: true, name: true, email: true } }) : [],
    profileIds.length ? db.profile.findMany({ where: { id: { in: profileIds } }, select: { id: true, name: true, email: true } }) : [],
  ]);
  const m = new Map<string, string>();
  for (const a of admins) m.set(a.id, a.name ?? a.email);
  for (const p of profiles) m.set(p.id, p.name ?? p.email);
  return m;
}

function exchangeRow(e: Prisma.SpareExchangeGetPayload<object>, nameOf: Map<string, string>): SpareExchangeRow {
  return {
    id: e.id,
    number: e.number,
    status: e.status,
    plannedGive: e.plannedGive,
    plannedCollect: e.plannedCollect,
    takenBy: e.takenById ? (nameOf.get(e.takenById) ?? null) : null,
    takenById: e.takenById,
    visitOn: e.visitOn,
    given: e.given,
    collected: e.collected,
    signedKey: e.signedKey,
    closedAt: e.closedAt,
    createdAt: e.createdAt,
  };
}

export async function loadSocietySpares(societyId: string): Promise<SocietySpares> {
  const [events, exchanges, agreed] = await Promise.all([
    db.spareLightEvent.findMany({
      where: { societyId },
      orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
      include: { exchange: { select: { id: true, number: true, signedKey: true } } },
    }),
    db.spareExchange.findMany({ where: { societyId }, orderBy: { createdAt: "desc" } }),
    agreedSpares(societyId),
  ]);
  const nameOf = await names(
    [...new Set([...events.map((e) => e.recordedByAdminId), ...exchanges.map((e) => e.takenById)].filter((x): x is string => !!x))],
    [...new Set(events.map((e) => e.recordedByProfileId).filter((x): x is string => !!x))],
  );
  let working = 0;
  let faulty = 0;
  const history: SpareHistoryRow[] = events.map((e) => {
    working += e.workingDelta;
    faulty += e.faultyDelta;
    const byId = e.recordedByAdminId ?? e.recordedByProfileId;
    return {
      id: e.id,
      kind: e.kind,
      workingDelta: e.workingDelta,
      faultyDelta: e.faultyDelta,
      workingAfter: working,
      faultyAfter: faulty,
      occurredAt: e.occurredAt,
      area: e.area,
      replacedBy: e.replacedBy,
      reason: e.reason,
      note: e.note,
      by: byId ? (nameOf.get(byId) ?? null) : null,
      byPortal: !!e.recordedByProfileId,
      exchange: e.exchange,
    };
  });
  const rows = exchanges.map((e) => exchangeRow(e, nameOf));
  return {
    societyId,
    agreed,
    working,
    faulty,
    hasEvents: events.length > 0,
    level: spareLevel(working, agreed),
    history: history.reverse(),
    live: rows.find((r) => r.status === "open" || r.status === "taken") ?? null,
    exchanges: rows,
  };
}

export type SpareListRow = {
  societyId: string;
  societyName: string;
  location: string | null;
  agreed: number | null;
  agreedParts: AgreedSparePart[];
  working: number;
  faulty: number;
  hasEvents: boolean;
  level: SpareLevel;
  lastAt: Date | null;
  installedLights: number;
  flags: SpareFlag[];
  live: { id: string; number: string; status: SpareExchangeStatus; takenBy: string | null; visitOn: Date | null; plannedGive: number; plannedCollect: number } | null;
};

/**
 * The all-societies list (2026-12-22, user's rule): every society whose
 * agreement is signed or that is billed, whether or not any spare lights are
 * on record yet — plus any society that holds spares or has an open exchange.
 */
export async function loadAllSpares(): Promise<SpareListRow[]> {
  const [events, live, contracts, signed, billed] = await Promise.all([
    db.spareLightEvent.groupBy({ by: ["societyId"], _sum: { workingDelta: true, faultyDelta: true }, _max: { occurredAt: true } }),
    db.spareExchange.findMany({ where: { status: { in: ["open", "taken"] } } }),
    db.contract.findMany({ where: { status: { in: ["active", "amended"] }, terminatedAt: null }, select: { societyId: true } }),
    db.agreement.findMany({ where: { signedAt: { not: null }, pipeline: { stage: { not: "closed_lost" } } }, select: { pipeline: { select: { societyId: true } } } }),
    db.monthlyCalculation.findMany({ where: { releasedAt: { not: null } }, distinct: ["societyId"], select: { societyId: true } }),
  ]);
  const ids = [
    ...new Set([
      ...events.map((e) => e.societyId),
      ...live.map((e) => e.societyId),
      ...contracts.map((c) => c.societyId),
      ...signed.map((a) => a.pipeline.societyId),
      ...billed.map((m) => m.societyId),
    ]),
  ];
  const [societies, agreedList] = await Promise.all([
    db.society.findMany({ where: { id: { in: ids }, status: { not: "terminated" } }, select: { id: true, name: true, location: true } }),
    Promise.all(ids.map(async (id) => [id, await agreedSpareParts(id)] as const)),
  ]);
  const installedList = await Promise.all(ids.map(async (id) => [id, (await loadSocietyInstalledLights(id).catch(() => ({ total: 0 }))).total] as const));
  const installedOf = new Map(installedList);
  const partsOf = new Map(agreedList);
  const nameOf = await names([...new Set(live.map((e) => e.takenById).filter((x): x is string => !!x))], []);
  return societies
    .map((s): SpareListRow => {
      const e = events.find((x) => x.societyId === s.id);
      const working = e?._sum.workingDelta ?? 0;
      const faulty = e?._sum.faultyDelta ?? 0;
      const agreedParts = partsOf.get(s.id) ?? [];
      const sum = agreedParts.reduce((t, x) => t + x.count, 0);
      const agreed = sum > 0 ? sum : null;
      const l = live.find((x) => x.societyId === s.id);
      return {
        societyId: s.id,
        societyName: s.name,
        location: s.location,
        agreed,
        agreedParts,
        working,
        faulty,
        hasEvents: !!e,
        level: spareLevel(working, agreed),
        lastAt: e?._max.occurredAt ?? null,
        installedLights: installedOf.get(s.id) ?? 0,
        flags: spareFlags({ agreed, working, hasEvents: !!e, installedLights: installedOf.get(s.id) ?? 0 }),
        live: l
          ? { id: l.id, number: l.number, status: l.status, takenBy: l.takenById ? (nameOf.get(l.takenById) ?? null) : null, visitOn: l.visitOn, plannedGive: l.plannedGive, plannedCollect: l.plannedCollect }
          : null,
      };
    });
}
