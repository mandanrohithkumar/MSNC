import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const STAFF_SESSION_COOKIE_NAME = "msn_staff_session";
export const STAFF_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours
export const DEFAULT_SUPER_ADMIN_ALLOWLIST = ["mandan.rohithkumar23@gmail.com"];

function getSessionSecret(): string {
  return (
    process.env.OTP_SESSION_SECRET?.trim() ||
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    "msn-dev-fallback-change-in-production"
  );
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function getAllowedSuperAdminEmails(): string[] {
  const envList = (process.env.SUPER_ADMIN_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_SUPER_ADMIN_ALLOWLIST, ...envList]));
}

export function isAllowedSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return getAllowedSuperAdminEmails().includes(email.trim().toLowerCase());
}

export function verifyRootSuperAdminPassword(candidate: string): boolean {
  const configured = (process.env.ROOT_SUPER_ADMIN_PASSWORD ?? "").trim();
  if (!configured || !candidate) return false;
  return safeEqual(configured, candidate);
}

export interface StaffSessionPayload {
  id: string;
  email: string;
  name: string;
  role: "admin" | "owner";
  provider: "google" | "credentials";
  exp: number;
  nonce: string;
}

export function signStaffSession(input: Omit<StaffSessionPayload, "exp" | "nonce">): string {
  const payload: StaffSessionPayload = {
    ...input,
    exp: Math.floor(Date.now() / 1000) + STAFF_SESSION_TTL_SECONDS,
    nonce: randomBytes(8).toString("hex"),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyStaffSession(token?: string | null): StaffSessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expected = createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as StaffSessionPayload;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() / 1000 > parsed.exp) {
      return null;
    }
    if (parsed.role === "admin" && !isAllowedSuperAdminEmail(parsed.email)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function readCookieValue(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie") ?? "";
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getStaffSessionFromRequest(request: Request): StaffSessionPayload | null {
  const token = readCookieValue(request, STAFF_SESSION_COOKIE_NAME);
  return verifyStaffSession(token);
}

export function sanitizePlainText(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLength);
}

export function isSameOriginRequest(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser server/webhook calls handled separately
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    if (originUrl.host === reqUrl.host) return true;
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    if (forwardedHost && originUrl.host === forwardedHost) return true;
    // Allow explicit production domain
    if (
      originUrl.hostname === "www.msncommunications.com" ||
      originUrl.hostname === "msncommunications.com"
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const g = globalThis as typeof globalThis & { __msnRateLimits?: Map<string, RateBucket> };

export function checkRateLimit(
  key: string,
  maxRequests = 40,
  windowMs = 60_000
): { allowed: boolean; retryAfterSec: number } {
  if (!g.__msnRateLimits) g.__msnRateLimits = new Map<string, RateBucket>();
  const store = g.__msnRateLimits;
  const now = Date.now();
  const current = store.get(key);
  if (!current || now >= current.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (current.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }
  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function rateLimitResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { ok: false, error: `Too many requests. Please retry in ${retryAfterSec}s.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
  );
}

export function validateFileMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 4) return false;
  const mime = mimeType.toLowerCase();
  const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  if (mime.includes("pdf")) return isPdf;
  if (mime.includes("jpeg") || mime.includes("jpg")) return isJpeg;
  if (mime.includes("png")) return isPng;
  if (mime.includes("webp")) return isWebp;
  return isPdf || isJpeg || isPng || isWebp;
}
