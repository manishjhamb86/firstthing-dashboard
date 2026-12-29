/**
 * How an EPT tank monitor's reading becomes our tank's state (2026-12-30).
 * Pure: no db, no fetch, so the rules are unit-tested on their own.
 *
 * The device's API (EPT's "API Interface Usage Guide", vendor cloud at
 * api.sensor.fd1905.com) returns one object per monitor from /liquid/get.
 * The tank geometry is set in EPT's own app, and the cloud computes the
 * level (`ratio`) and volume (`capacity`) from it — until it is set they come
 * back null, which reads here as "no level yet", never as an empty tank.
 */

/** EPT's cloud, from the vendor guide. */
export const EPT_DEFAULT_BASE_URL = "https://api.sensor.fd1905.com";

/** The fields of /liquid/get's `attributes` this app reads. Every one can be
 *  null: a monitor that has never reported returns them all null. */
export type EptLiquidAttributes = {
  online?: boolean | null;
  heartbeatTime?: string | null;
  heartbeatTimeUtc?: string | null;
  sleep?: boolean | null;
  ratio?: number | null;
  capacity?: number | null;
  totalCapacity?: number | null;
  /** -1 no socket, 0 off, 1 on. Read only — this app never sets it (INV-08). */
  pump?: number | null;
  distance?: number | null;
  depth?: number | null;
  volumeUnit?: string | null;
};

export type EptTankState = {
  online: boolean;
  /** When the monitor last reported, from its own heartbeat. */
  reportedAt: Date | null;
  /** 0–100, or null until the geometry is set in EPT's app. */
  levelPercent: number | null;
  volumeLitres: number | null;
  totalVolumeLitres: number | null;
  sleeping: boolean | null;
  /** The pump socket's state, or null when the monitor has none. */
  motorOn: boolean | null;
};

/**
 * A monitor's id as the vendor cloud wants it: 12 lowercase hex characters.
 * Accepts the label's forms ("3C:8A:1F:68:62:70", "3c-8a-…", spaces) and
 * returns null for anything that is not a MAC — the cloud answers 404 to a
 * MAC with colons, so the stored form must be the bare one.
 */
export function normaliseMac(input: string): string | null {
  const bare = input.trim().toLowerCase().replace(/[\s:.-]/g, "");
  return /^[0-9a-f]{12}$/.test(bare) ? bare : null;
}

/**
 * "YYYY-MM-DD HH:mm:ss" read as UTC. The live payload carries
 * `heartbeatTimeUtc` beside `heartbeatTime`, and the guide's only populated
 * sample shows the two equal, so the UTC one is preferred and the other is
 * read the same way when it is all there is.
 */
export function parseEptTime(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function finite(n: number | null | undefined): number | null {
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

export function eptStateFromLiquid(a: EptLiquidAttributes): EptTankState {
  const ratio = finite(a.ratio);
  // Volumes are litres when the reading is asked for in metres (the client
  // always asks for metres); gallons would mean the request was not ours.
  const litres = !a.volumeUnit || a.volumeUnit.toLowerCase() === "l";
  const volume = litres ? finite(a.capacity) : null;
  const total = litres ? finite(a.totalCapacity) : null;
  return {
    online: a.online === true,
    reportedAt: parseEptTime(a.heartbeatTimeUtc) ?? parseEptTime(a.heartbeatTime),
    levelPercent: ratio === null ? null : Math.round(Math.min(100, Math.max(0, ratio))),
    volumeLitres: volume === null ? null : Math.max(0, volume),
    totalVolumeLitres: total !== null && total > 0 ? total : null,
    sleeping: typeof a.sleep === "boolean" ? a.sleep : null,
    motorOn: a.pump === 1 ? true : a.pump === 0 ? false : null,
  };
}
