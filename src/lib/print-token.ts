import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A short-lived token that lets the server's own headless Chrome open a
 * published report's print page (2026-11-30). The page is the same one the
 * society prints from the portal; the token stands in for a session, so it is
 * tied to one report and expires in minutes.
 */
const TTL_MS = 5 * 60 * 1000;

function sig(id: string, exp: number): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`print:${id}:${exp}`).digest("base64url");
}

export function printToken(id: string, now = Date.now()): string {
  const exp = now + TTL_MS;
  return `${exp}.${sig(id, exp)}`;
}

export function verifyPrintToken(id: string, token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [expStr, given] = token.split(".");
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < now || !given) return false;
  const want = Buffer.from(sig(id, exp));
  const got = Buffer.from(given);
  return want.length === got.length && timingSafeEqual(want, got);
}
