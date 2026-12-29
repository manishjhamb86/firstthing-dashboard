import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { signPayload, tuyaSign } from "@/lib/tuya-sign";

/**
 * The Smart Life (Tuya) cloud client behind water tank monitoring.
 *
 * Read-only by construction: the only endpoints this module knows are the
 * token, the device list and a device's shadow properties. There is no
 * command endpoint here, deliberately — INV-08 makes the platform
 * monitor-only for pump hardware, and a client that cannot send commands is
 * the invariant enforced structurally rather than by discipline.
 *
 * Credentials come from the TankApiConfig row (editable by operations on
 * /admin/water-tanks/settings), falling back to TUYA_* env vars so a
 * server can be configured without a UI round trip. The secret never leaves
 * the server: no action returns it, and this module never logs it.
 */

export type TuyaConfig = { baseUrl: string; accessId: string; accessSecret: string };

export type TuyaDevice = {
  tuyaDeviceId: string;
  name: string;
  productName: string;
  productId: string;
  category: string;
  isOnline: boolean;
};

export type TuyaProperty = { code: string; value: unknown; time: number };

/** One stored Tuya account (2026-11-19: more than one is allowed). `id` is
 *  its TankApiConfig row; "env" for the env-only fallback. */
export type TuyaAccount = TuyaConfig & { id: string; label: string | null };

/** Every account to sync, the first one ("singleton") first. Falls back to
 *  the env credentials when none is stored, exactly as before. */
export async function resolveTuyaAccounts(): Promise<TuyaAccount[]> {
  const rows = await db.tankApiConfig.findMany({ where: { provider: "tuya" }, orderBy: { id: "asc" } });
  if (rows.length > 0) {
    return rows
      .sort((a, b) => (a.id === "singleton" ? -1 : b.id === "singleton" ? 1 : 0))
      .map((r) => ({ id: r.id, label: r.label, baseUrl: r.baseUrl, accessId: r.accessId, accessSecret: r.accessSecret }));
  }
  const env = await resolveTuyaConfig();
  return env ? [{ ...env, id: "env", label: null }] : [];
}

/** The credentials to read one tank with: its own account's, else the first. */
export async function resolveTuyaConfigFor(accountId: string | null | undefined): Promise<TuyaConfig | null> {
  if (accountId) {
    const row = await db.tankApiConfig.findFirst({ where: { id: accountId, provider: "tuya" } });
    if (row) return { baseUrl: row.baseUrl, accessId: row.accessId, accessSecret: row.accessSecret };
  }
  return resolveTuyaConfig();
}

export async function resolveTuyaConfig(): Promise<TuyaConfig | null> {
  const row = await db.tankApiConfig.findFirst({ where: { id: "singleton", provider: "tuya" } });
  if (row) return { baseUrl: row.baseUrl, accessId: row.accessId, accessSecret: row.accessSecret };
  const { TUYA_BASE_URL, TUYA_ACCESS_ID, TUYA_ACCESS_SECRET } = process.env;
  if (TUYA_ACCESS_ID && TUYA_ACCESS_SECRET) {
    return {
      baseUrl: TUYA_BASE_URL || "https://openapi.tuyain.com",
      accessId: TUYA_ACCESS_ID,
      accessSecret: TUYA_ACCESS_SECRET,
    };
  }
  return null;
}

// Token cache, keyed by accessId so a credential change never serves the old
// project's token. Tuya tokens live ~2h; refresh 5 minutes early.
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

class TuyaError extends Error {
  constructor(public step: string, msg: string) {
    super(msg);
  }
}

/**
 * Tuya verifies the signature over the path with its query parameters
 * SORTED BY KEY — an unsorted one comes back "sign invalid", with nothing to
 * say which half was wrong. Single-parameter calls are sorted by accident;
 * the paginated device listing was not, so page 2 would have failed silently
 * the moment this account exceeded 20 devices. Found by probing the log
 * endpoints, which need four parameters (2026-08-25).
 */
function signedPath(base: string, params: Record<string, string | number> = {}): string {
  const keys = Object.keys(params).sort();
  if (keys.length === 0) return base;
  return `${base}?${keys.map((k) => `${k}=${params[k]}`).join("&")}`;
}

async function tuyaGet<T>(cfg: TuyaConfig, path: string, token?: string): Promise<T> {
  const t = Date.now().toString();
  const sign = tuyaSign(
    cfg.accessSecret,
    signPayload({ accessId: cfg.accessId, accessToken: token, timestamp: t, method: "GET", path }),
  );
  const headers: Record<string, string> = {
    client_id: cfg.accessId,
    t,
    sign_method: "HMAC-SHA256",
    sign,
  };
  if (token) headers.access_token = token;

  const res = await fetch(`${cfg.baseUrl}${path}`, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const body = (await res.json()) as { success: boolean; msg?: string; code?: number; result?: T };
  if (!body.success) {
    throw new TuyaError(path, `Tuya refused ${path}: ${body.msg ?? "unknown"} (code ${body.code ?? "?"})`);
  }
  return body.result as T;
}

async function getToken(cfg: TuyaConfig): Promise<string> {
  const cached = tokenCache.get(cfg.accessId);
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  const result = await tuyaGet<{ access_token: string; expire_time: number }>(
    cfg,
    "/v1.0/token?grant_type=1",
  );
  tokenCache.set(cfg.accessId, {
    token: result.access_token,
    expiresAt: Date.now() + (result.expire_time - 300) * 1000,
  });
  return result.access_token;
}

/** Every device in the account. Verified live: /v2.0/cloud/thing/device is
 *  the listing this project type actually answers (the iot-03 listing
 *  returns empty for it, and the oem users listing is refused outright). */
export async function listTuyaDevices(cfg: TuyaConfig): Promise<TuyaDevice[]> {
  const token = await getToken(cfg);
  // page_size is capped low on this endpoint (>20 answers "param size too
  // much", found live) — paginate with last_row_key instead.
  // The result is a BARE ARRAY of devices (verified live — not the wrapped
  // {devices: []} shape other Tuya listings use), with pagination driven by
  // last_row_key when a page comes back full.
  const all: Array<Record<string, unknown>> = [];
  const PAGE = 20;
  let lastRowKey: string | undefined;
  for (let pageN = 0; pageN < 25; pageN++) {
    const path = signedPath("/v2.0/cloud/thing/device", {
      page_size: PAGE,
      ...(lastRowKey ? { last_row_key: lastRowKey } : {}),
    });
    const result = await tuyaGet<
      Array<Record<string, unknown>> | { devices?: Array<Record<string, unknown>>; last_row_key?: string }
    >(cfg, path, token);
    const pageDevices = Array.isArray(result) ? result : (result.devices ?? []);
    all.push(...pageDevices);
    if (pageDevices.length < PAGE) break;
    const key = Array.isArray(result)
      ? String(pageDevices[pageDevices.length - 1]?.id ?? "")
      : (result.last_row_key ?? "");
    if (!key || key === lastRowKey) break;
    lastRowKey = key;
  }
  return all.map((d) => ({
    tuyaDeviceId: String(d.id),
    // customName is what the operator typed in Smart Life; the bare name is
    // the product's own label and reads like a part number.
    name: String((d.customName as string) || d.name || d.id),
    productName: String(d.productName ?? ""),
    productId: String(d.productId ?? ""),
    category: String(d.category ?? ""),
    isOnline: Boolean(d.isOnline),
  }));
}

export async function getTuyaShadow(cfg: TuyaConfig, deviceId: string): Promise<TuyaProperty[]> {
  const token = await getToken(cfg);
  const result = await tuyaGet<{ properties: TuyaProperty[] }>(
    cfg,
    `/v2.0/cloud/thing/${deviceId}/shadow/properties`,
    token,
  );
  return result.properties ?? [];
}

/**
 * The one signal the product is about, normalised to a real percentage.
 *
 * The raw datapoint is NOT a percentage, despite its name and its `%` unit.
 * Its declared range comes from the device's own thing model, and the
 * IT56WLCW controllers on this account declare `liquid_level_percent` as
 * **0-60** — so a raw 45 is 75% full. We displayed 45% while the Smart Life
 * app showed 75%, and the app was right (user-caught 2026-08-25: "how is it
 * showing 45% where it can only detect 25-50-75 and 100%" — the question
 * that found it).
 *
 * `max` is whatever the model declares for that device, defaulting to 100
 * only when it is unknown — never assumed.
 */
export function levelFromProperties(
  props: TuyaProperty[],
  max = 100,
): { level: number; raw: number; time: number } | null {
  const p = props.find((x) => x.code === "liquid_level_percent");
  const analog = p && typeof p.value === "number" ? { level: normaliseLevel(p.value, max), raw: p.value, time: p.time } : null;
  const floats = levelFromFloatSwitches(props);
  // Whichever reported last is the truth. Most controllers here keep the
  // analogue channel live and their float switches go quiet (seen August);
  // Palm Drive S6's model is the reverse — its `liquid_level_percent` has
  // read 0 since 27-May-2026 while its four float switches track the tank
  // exactly as the Smart Life app draws it (2026-11-21, user-caught: the
  // app showed 50%, the dashboard a flat 0%).
  if (floats && (!analog || floats.time > analog.time)) return floats;
  return analog;
}

/**
 * The level from the four float switches these controllers carry: the
 * highest one that is wet. The thing models on this account name them
 * switch_3 = 25% (Level 1), switch_4 = 50% (Level 2), switch_5 = 75%
 * (Level 3), switch_2 = 100% (Level 4) — the same codes on both models
 * seen, under different labels. `time` is the latest switch change, so a
 * freshly-dropped probe counts as a reading. Null when the device has none.
 */
const FLOAT_SWITCHES: [code: string, level: number][] = [
  ["switch_3", 25],
  ["switch_4", 50],
  ["switch_5", 75],
  ["switch_2", 100],
];
export function levelFromFloatSwitches(props: TuyaProperty[]): { level: number; raw: number; time: number } | null {
  const found = FLOAT_SWITCHES.map(([code, level]) => ({ level, p: props.find((x) => x.code === code) })).filter(
    (f): f is { level: number; p: TuyaProperty } => !!f.p && typeof f.p.value === "boolean",
  );
  if (found.length < FLOAT_SWITCHES.length) return null;
  const level = Math.max(0, ...found.filter((f) => f.p.value === true).map((f) => f.level));
  return { level, raw: level, time: Math.max(...found.map((f) => f.p.time)) };
}

/**
 * Whether the motor/valve is actually running, from the controller's own
 * `switch_6` datapoint — confirmed against this account's real thing model
 * (2026-10-16): the device names `switch_6` "Motor" in its own schema, a
 * plain boolean, and it is the only datapoint on this controller that is.
 * `switch_2`-`switch_5` are the four float-switch level thresholds
 * (100/75/50/25%); `relay_status` is a power-on BEHAVIOUR setting, not a
 * live reading. This is the one genuine on/off state — `motor_status`
 * (below) was shipped as "valve status" first and was wrong: it is a
 * fault flag, not an on/off reading, caught when the user asked directly
 * "it must be on or off" and a live model dump showed `switch_6: false`
 * alongside `motor_status: "Dryrun"` on the same device at the same
 * instant — two different questions, never the same signal.
 */
export function motorOnFromProperties(props: TuyaProperty[]): boolean | null {
  const p = props.find((x) => x.code === "switch_6");
  return p && typeof p.value === "boolean" ? p.value : null;
}

/**
 * The controller's own `motor_status` datapoint, verbatim — a FAULT/HEALTH
 * flag (its model declares the enum `["Normal", "Dryrun"]`), not an on/off
 * state. "Dryrun" can be true while the motor is currently off (confirmed
 * live) — it means the controller has detected a dry-run condition, not
 * that the motor is running. Shown as-is rather than translated through an
 * invented table — there is no documentation of what other strings this
 * model can report, and guessing at a translation table for values never
 * actually seen would be exactly the class of mistake the levelMax bug
 * already was.
 */
export function motorStatusFromProperties(props: TuyaProperty[]): string | null {
  const p = props.find((x) => x.code === "motor_status");
  return p && typeof p.value === "string" && p.value.trim() ? p.value : null;
}

export function normaliseLevel(raw: number, max: number): number {
  // A zero or nonsensical max would silently produce Infinity or NaN and land
  // in a figure a society reads as its water. Fall back to "raw is already a
  // percentage", which is the only safe reading when the model says nothing.
  const span = Number.isFinite(max) && max > 0 ? max : 100;
  return Math.max(0, Math.min(100, Math.round((raw / span) * 100)));
}

/**
 * The declared maximum of a device's level datapoint, from its thing model.
 * Cached per PRODUCT — every device of one product shares a model, so a
 * 200-tank account costs a handful of calls, not 200.
 */
const levelMaxByProduct = new Map<string, number>();

export async function getLevelMax(
  cfg: TuyaConfig,
  deviceId: string,
  productId: string,
): Promise<number> {
  const cached = productId ? levelMaxByProduct.get(productId) : undefined;
  if (cached !== undefined) return cached;
  try {
    const token = await getToken(cfg);
    const result = await tuyaGet<{ model: string }>(
      cfg,
      `/v2.0/cloud/thing/${deviceId}/model`,
      token,
    );
    const model = JSON.parse(result.model) as {
      services?: { properties?: { code: string; typeSpec?: { max?: number } }[] }[];
    };
    for (const svc of model.services ?? []) {
      for (const prop of svc.properties ?? []) {
        if (prop.code === "liquid_level_percent" && typeof prop.typeSpec?.max === "number") {
          const max = prop.typeSpec.max;
          if (productId) levelMaxByProduct.set(productId, max);
          return max;
        }
      }
    }
  } catch (err) {
    logger.warn("tank.model_read_failed", { deviceId, error: String(err) });
  }
  return 100;
}

/**
 * Mirror the account into water_tanks and refresh each level-bearing
 * device's cached state. Used by the settings page's test/sync, by the
 * level sampling job, and (best-effort) by live page loads.
 */
export async function syncTankDevices(cfg: TuyaConfig, accountId: string = "singleton"): Promise<{ devices: number; tanks: number }> {
  // The env fallback is not a stored row, so a tank synced from it links to none.
  const tankApiConfigId = accountId === "env" ? null : accountId;
  const devices = await listTuyaDevices(cfg);
  let tanks = 0;
  for (const d of devices) {
    let level: { level: number; raw: number; time: number } | null = null;
    let hasLevelSignal = false;
    let levelMax = 100;
    let motorStatus: string | null = null;
    let motorOn: boolean | null = null;
    try {
      const props = await getTuyaShadow(cfg, d.tuyaDeviceId);
      // The model first: without its declared max the raw value cannot be
      // turned into a percentage, and guessing produced a wrong figure once.
      if (props.some((p) => p.code === "liquid_level_percent")) {
        levelMax = await getLevelMax(cfg, d.tuyaDeviceId, d.productId);
      }
      level = levelFromProperties(props, levelMax);
      hasLevelSignal = level !== null;
      motorStatus = motorStatusFromProperties(props);
      motorOn = motorOnFromProperties(props);
    } catch (err) {
      // A device whose shadow read fails stays listed with its cached state
      // — one flaky sensor must not fail the whole sync.
      logger.warn("tank.shadow_read_failed", { deviceId: d.tuyaDeviceId, error: String(err) });
    }
    if (hasLevelSignal) tanks++;
    await db.waterTank.upsert({
      where: { provider_deviceId: { provider: "tuya", deviceId: d.tuyaDeviceId } },
      create: {
        provider: "tuya",
        deviceId: d.tuyaDeviceId,
        name: d.name,
        productName: d.productName,
        category: d.category,
        hasLevelSignal,
        levelMax,
        tankApiConfigId,
        lastOnline: d.isOnline,
        lastMotorStatus: motorStatus,
        lastMotorOn: motorOn,
        ...(level ? { lastLevelPercent: level.level, lastReportedAt: new Date(level.time) } : {}),
      },
      update: {
        tankApiConfigId,
        name: d.name,
        productName: d.productName,
        category: d.category,
        lastOnline: d.isOnline,
        lastMotorStatus: motorStatus,
        lastMotorOn: motorOn,
        syncedAt: new Date(),
        ...(level
          ? {
              hasLevelSignal: true,
              levelMax,
              lastLevelPercent: level.level,
              lastReportedAt: new Date(level.time),
            }
          : {}),
      },
    });
  }
  // A device removed from the Smart Life account no longer comes back in the
  // listing, so the loop above never touches its row again (2026-11-19: a
  // meter deleted in the app stayed on the list under its old name). Remove
  // such a row when it left nothing behind — no readings, alerts or society.
  // One with history stays, shown offline, so a society's record never
  // vanishes. Skipped when the listing is empty or may have been cut short
  // by the page cap, so a bad read can never empty the list.
  if (devices.length > 0 && devices.length < 500) {
    const listed = new Set(devices.map((d) => d.tuyaDeviceId));
    const gone = await db.waterTank.findMany({
      where: { tankApiConfigId, provider: "tuya", deviceId: { notIn: [...listed] } },
      select: { id: true, name: true, deviceId: true, societyId: true, _count: { select: { readings: true, alerts: true } } },
    });
    for (const g of gone) {
      if (!g.societyId && g._count.readings === 0 && g._count.alerts === 0) {
        await db.waterTank.delete({ where: { id: g.id } });
        logger.info("tank.removed_from_account", { deviceId: g.deviceId, name: g.name, deleted: true });
      } else {
        await db.waterTank.update({ where: { id: g.id }, data: { lastOnline: false } });
        logger.info("tank.removed_from_account", { deviceId: g.deviceId, name: g.name, deleted: false });
      }
    }
  }
  await db.tankApiConfig.updateMany({
    where: { id: accountId },
    data: { lastOkAt: new Date(), lastError: null, lastDeviceCount: devices.length, lastSyncAt: new Date() },
  });
  return { devices: devices.length, tanks };
}
