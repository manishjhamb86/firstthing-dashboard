import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { eptStateFromLiquid, type EptLiquidAttributes, type EptTankState } from "@/lib/ept-reading";

/**
 * The EPT tank monitor cloud client (2026-12-30), beside the Smart Life one.
 *
 * Read-only by construction, the same way tuya.ts is: the only endpoints
 * this module knows are the token and the liquid read. EPT's API also has
 * register and control endpoints, and control can switch a pump socket on
 * or off — INV-08 makes the platform monitor-only, so those calls are absent
 * from the code, not merely unused (a test fails if one appears here).
 * Registering a monitor and setting its tank geometry are done in EPT's own
 * app.
 *
 * The API cannot list an account's devices, so the monitors to read are the
 * ones the back office added by MAC (water_tanks rows with provider "ept").
 * The secret never leaves the server: no action returns it and this module
 * never logs it.
 */

export { EPT_DEFAULT_BASE_URL } from "@/lib/ept-reading";

export type EptConfig = { baseUrl: string; appKey: string; secret: string };
export type EptAccount = EptConfig & { id: string; label: string | null };

export class EptError extends Error {
  constructor(
    public code: number | null,
    msg: string,
  ) {
    super(msg);
  }
}

/** Every stored EPT account. */
export async function resolveEptAccounts(): Promise<EptAccount[]> {
  const rows = await db.tankApiConfig.findMany({ where: { provider: "ept" }, orderBy: { id: "asc" } });
  return rows.map((r) => ({ id: r.id, label: r.label, baseUrl: r.baseUrl, appKey: r.accessId, secret: r.accessSecret }));
}

export async function resolveEptConfigFor(accountId: string | null | undefined): Promise<EptConfig | null> {
  if (!accountId) return null;
  const r = await db.tankApiConfig.findFirst({ where: { id: accountId, provider: "ept" } });
  return r ? { baseUrl: r.baseUrl, appKey: r.accessId, secret: r.accessSecret } : null;
}

// Token cache keyed by appKey. A token lives 7 days (checked live,
// 2026-12-29); refresh an hour before it runs out, and at once on a 401.
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

type Envelope = { result?: number; error?: number; message?: string; status?: number };

async function readJson(res: Response, path: string): Promise<Envelope & Record<string, unknown>> {
  try {
    return (await res.json()) as Envelope & Record<string, unknown>;
  } catch {
    throw new EptError(res.status, `EPT answered ${path} with HTTP ${res.status} and no JSON.`);
  }
}

/** Success is the body's `result: 1`, not the HTTP status: the API answers
 *  some refusals with a 200 and a `result: 0` envelope. */
function refusal(body: Envelope, path: string): EptError | null {
  if (body.result === 1) return null;
  const code = typeof body.error === "number" ? body.error : typeof body.status === "number" ? body.status : null;
  const message = body.message ?? (typeof body.error === "string" ? body.error : "unknown error");
  return new EptError(code, `EPT refused ${path}: ${message}${code ? ` (${code})` : ""}`);
}

async function getToken(cfg: EptConfig, fresh = false): Promise<string> {
  const cached = tokenCache.get(cfg.appKey);
  if (!fresh && cached && cached.expiresAt > Date.now()) return cached.token;
  const url = `${cfg.baseUrl}/auth/token?appKey=${encodeURIComponent(cfg.appKey)}&secret=${encodeURIComponent(cfg.secret)}`;
  const res = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10000) });
  const body = await readJson(res, "/auth/token");
  // A successful token reply is just {accessToken, expireTime} — it carries
  // no `result` field — so success is the token itself.
  const token = typeof body.accessToken === "string" && body.accessToken ? body.accessToken : null;
  if (!token) throw refusal(body, "/auth/token") ?? new EptError(null, "EPT issued no token.");
  const expire = typeof body.expireTime === "number" ? body.expireTime : Date.now() + 24 * 3600_000;
  tokenCache.set(cfg.appKey, { token, expiresAt: expire - 3600_000 });
  return token;
}

async function eptPost(cfg: EptConfig, path: string, payload: unknown): Promise<Envelope & Record<string, unknown>> {
  for (const fresh of [false, true]) {
    const token = await getToken(cfg, fresh);
    const res = await fetch(`${cfg.baseUrl}${path}`, {
      method: "POST",
      headers: { "Access-Token": token, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const body = await readJson(res, path);
    const err = refusal(body, path);
    if (!err) return body;
    // An expired or revoked token: get a new one once, then give up.
    if (err.code === 401 && !fresh) {
      tokenCache.delete(cfg.appKey);
      continue;
    }
    throw err;
  }
  throw new EptError(401, "EPT refused the token twice.");
}

/** Prove the credentials: a token is issued. */
export async function testEptConfig(cfg: EptConfig): Promise<void> {
  await getToken(cfg, true);
}

/** One monitor's current state. A MAC the cloud does not know is EptError 404. */
export async function readEptMonitor(cfg: EptConfig, mac: string): Promise<EptTankState> {
  const body = await eptPost(cfg, "/liquid/get", { mac, distanceUnit: "m" });
  const attrs = (body.attributes ?? {}) as EptLiquidAttributes;
  return eptStateFromLiquid(attrs);
}

/** The cached columns a reading writes onto its tank row. */
export function eptTankColumns(s: EptTankState) {
  return {
    lastOnline: s.online,
    lastSleeping: s.sleeping,
    lastMotorOn: s.motorOn,
    lastVolumeLitres: s.volumeLitres,
    totalVolumeLitres: s.totalVolumeLitres,
    syncedAt: new Date(),
    // A null level means the geometry is not set yet — keep it null rather
    // than writing 0, which would read as an empty tank.
    lastLevelPercent: s.levelPercent,
    ...(s.levelPercent !== null ? { hasLevelSignal: true } : {}),
    ...(s.reportedAt ? { lastReportedAt: s.reportedAt } : {}),
  };
}

/**
 * Refresh every monitor of one EPT account. One monitor failing keeps its
 * cached state and does not stop the others.
 */
export async function syncEptDevices(cfg: EptConfig, accountId: string): Promise<{ devices: number; tanks: number }> {
  const monitors = await db.waterTank.findMany({
    where: { provider: "ept", tankApiConfigId: accountId },
    select: { id: true, deviceId: true },
  });
  let tanks = 0;
  let failed = 0;
  for (const m of monitors) {
    try {
      const s = await readEptMonitor(cfg, m.deviceId);
      await db.waterTank.update({ where: { id: m.id }, data: eptTankColumns(s) });
      if (s.levelPercent !== null) tanks++;
    } catch (err) {
      failed++;
      logger.warn("tank.ept_read_failed", { deviceId: m.deviceId, error: String(err) });
      // A credential problem is the account's, not the monitor's.
      if (err instanceof EptError && err.code === 401) throw err;
    }
  }
  await db.tankApiConfig.updateMany({
    where: { id: accountId },
    data: {
      lastOkAt: new Date(),
      lastError: failed > 0 ? `${failed} of ${monitors.length} monitors could not be read.` : null,
      lastDeviceCount: monitors.length,
      lastSyncAt: new Date(),
    },
  });
  return { devices: monitors.length, tanks };
}
