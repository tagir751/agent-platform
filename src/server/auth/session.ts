import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "tagir_workbench_session";
const MAX_AGE_SEC = 60 * 60 * 12;

export function authConfigured(): boolean {
  return Boolean(process.env.WORKBENCH_PASSWORD && process.env.WORKBENCH_SESSION_SECRET);
}

export function authRequired(): boolean {
  if (process.env.WORKBENCH_AUTH_DISABLED === "true" && process.env.NODE_ENV !== "production") return false;
  if (authConfigured()) return true;
  return process.env.NODE_ENV === "production" || process.env.TAGIR_REQUIRE_AUTH === "true";
}

function secret(): string {
  const value = process.env.WORKBENCH_SESSION_SECRET || "";
  if (!value) throw new Error("WORKBENCH_SESSION_SECRET не задан");
  return value;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("hex");
}

export function createSessionCookieValue(): string {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + MAX_AGE_SEC * 1000, nonce: randomBytes(8).toString("hex") })).toString(
    "base64url",
  );
  return `${payload}.${sign(payload)}`;
}

export function verifySessionCookieValue(value: string | undefined | null): boolean {
  if (!value || !authConfigured()) return false;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: number };
    return Boolean(parsed.exp && parsed.exp > Date.now());
  } catch {
    return false;
  }
}

export function passwordMatches(input: string): boolean {
  const expected = process.env.WORKBENCH_PASSWORD || "";
  if (!expected) return false;
  const left = Buffer.from(input);
  const right = Buffer.from(expected);
  if (left.length !== right.length) {
    timingSafeEqual(Buffer.alloc(right.length), right);
    return false;
  }
  return timingSafeEqual(left, right);
}

export function sessionCookieHeader(value: string, clear = false): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  if (clear) {
    return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  }
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_SEC}${secure}`;
}

const attempts = new Map<string, { count: number; resetAt: number }>();

export function loginRateLimit(ip: string): { ok: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const current = attempts.get(ip);
  if (!current || current.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  current.count += 1;
  if (current.count > 8) {
    return { ok: false, retryAfterSec: Math.ceil((current.resetAt - now) / 1000) };
  }
  return { ok: true };
}

export function resetLoginRateLimitForTests(): void {
  attempts.clear();
}

export function trustProxyEnabled(): boolean {
  const value = (process.env.TRUST_PROXY || "").toLowerCase();
  return value === "true" || value === "1" || value === "yes";
}

export function clientIpFromHeaders(headers: Headers, fallback = "direct"): string {
  if (!trustProxyEnabled()) {
    return fallback;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((item) => item.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }
  return fallback;
}
