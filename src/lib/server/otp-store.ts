import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { GenderOption } from "@/lib/types";
import {
  MAX_SENDS_PER_WINDOW,
  MAX_VERIFY_ATTEMPTS,
  OTP_EXPIRY_SECONDS,
  PAYMENT_ORDER_EXPIRY_SECONDS,
  RESEND_COOLDOWN_SECONDS,
  SEND_WINDOW_SECONDS,
} from "./auth-config";

const DATA_DIR = path.join(process.cwd(), ".data");
const TMP_ORDERS_PATH = path.join("/tmp", "msn-payment-orders.json");
const CHALLENGES_PATH = path.join(DATA_DIR, "otp-challenges.json");
const ORDERS_PATH = path.join(DATA_DIR, "payment-orders.json");

export interface OtpChallenge {
  challengeId: string;
  phone: string;
  name: string;
  email: string;
  gender: GenderOption;
  salt: string;
  otpHash: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  used: boolean;
  deliveryMode: "whatsapp" | "sms" | "sandbox";
}

export interface SendRateBucket {
  timestamps: number[];
  lastSentAt: number;
}

export type PaymentOrderStatus = "Pending" | "Paid" | "Failed" | "Cancelled" | "Expired";

export type PaymentOrderMethod =
  | "UPI"
  | "UPI QR"
  | "UPI ID"
  | "Net Banking"
  | "Debit/Credit Card"
  | "Web Payments"
  | "Cashfree";

export interface PaymentOrder {
  orderId: string;
  phone: string;
  amountInr: number;
  currency: "INR";
  merchantVpa: string;
  merchantName: string;
  status: PaymentOrderStatus;
  createdAt: string;
  expiresAt: string;
  applicationId?: string;
  serviceTitle?: string;
  gatewayMode?: "cashfree" | "upi_direct";
  cashfreePaymentSessionId?: string;
  paymentMethod?: PaymentOrderMethod;
  upiId?: string;
  utrNumber?: string;
  transactionId?: string;
  paidAt?: string;
  failureReason?: string;
}

export interface WhatsAppAuthCookiePayload {
  phone: string;
  name: string;
  email: string;
  gender: GenderOption;
  metaAppId: string;
  verifiedAt: string;
  paymentVerified: boolean;
  transactionId?: string;
  orderId?: string;
  paidAmountInr?: number;
  exp: number;
  nonce: string;
}

interface GlobalAuthRuntime {
  secret?: string;
  challenges?: Map<string, OtpChallenge>;
  rateLimits?: Map<string, SendRateBucket>;
  orders?: Map<string, PaymentOrder>;
  loadedFromDisk?: boolean;
}

const g = globalThis as typeof globalThis & { __msnWaAuthRuntime?: GlobalAuthRuntime };

function getRuntime(): GlobalAuthRuntime {
  if (!g.__msnWaAuthRuntime) {
    g.__msnWaAuthRuntime = {};
  }
  const rt = g.__msnWaAuthRuntime;
  if (!rt.secret) {
    const envSecret = process.env.OTP_SESSION_SECRET?.trim();
    if (envSecret && envSecret.length >= 16) {
      rt.secret = envSecret;
    } else {
      if (process.env.NODE_ENV === "production") {
        throw new Error("OTP_SESSION_SECRET (min 16 chars) must be set in production.");
      }
      // Stable per-process dev secret; never committed or exposed to client
      rt.secret = randomBytes(32).toString("hex");
    }
  }
  if (!rt.challenges) rt.challenges = new Map();
  if (!rt.rateLimits) rt.rateLimits = new Map();
  if (!rt.orders) rt.orders = new Map();

  if (!rt.loadedFromDisk) {
    rt.loadedFromDisk = true;
    try {
      const raw = readFileSync(CHALLENGES_PATH, "utf8");
      const list = JSON.parse(raw) as OtpChallenge[];
      if (Array.isArray(list)) {
        const now = Date.now();
        for (const c of list) {
          if (c && c.challengeId && c.expiresAt > now) {
            rt.challenges.set(c.challengeId, c);
          }
        }
      }
    } catch {
      // ignore missing file
    }
    try {
      const raw = readFileSync(ORDERS_PATH, "utf8");
      const list = JSON.parse(raw) as PaymentOrder[];
      if (Array.isArray(list)) {
        for (const o of list) {
          if (o && o.orderId) {
            rt.orders.set(o.orderId, o);
          }
        }
      }
    } catch {
      // fallback to /tmp on Vercel serverless
      try {
        const raw = readFileSync(TMP_ORDERS_PATH, "utf8");
        const list = JSON.parse(raw) as PaymentOrder[];
        if (Array.isArray(list)) {
          for (const o of list) {
            if (o && o.orderId) {
              rt.orders.set(o.orderId, o);
            }
          }
        }
      } catch {
        // ignore missing file
      }
    }
  }
  return rt;
}

function persistJson(filePath: string, data: unknown): void {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    renameSync(tmp, filePath);
  } catch {
    // ignore disk errors in restricted dev environments
  }
}

function flushChallenges(): void {
  const rt = getRuntime();
  const now = Date.now();
  const alive: OtpChallenge[] = [];
  for (const [id, c] of rt.challenges!.entries()) {
    if (c.expiresAt <= now) {
      rt.challenges!.delete(id);
    } else {
      alive.push(c);
    }
  }
  persistJson(CHALLENGES_PATH, alive);
}

function flushOrders(): void {
  const rt = getRuntime();
  const payload = Array.from(rt.orders!.values());
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${ORDERS_PATH}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
    renameSync(tmp, ORDERS_PATH);
  } catch {
    // Vercel serverless filesystem is read-only outside /tmp
    try {
      writeFileSync(TMP_ORDERS_PATH, JSON.stringify(payload), "utf8");
    } catch {
      // keep in-memory map active
    }
  }
}

function getSecret(): string {
  return getRuntime().secret!;
}

function hashOtp(otp: string, salt: string): string {
  return createHmac("sha256", getSecret()).update(`${salt}:${otp}`).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

export function generateNumericOtp(): string {
  return String(randomInt(100000, 1000000));
}

export function checkSendRateLimit(phone: string): { ok: true } | { ok: false; retryAfterSeconds: number; reason: string } {
  const rt = getRuntime();
  const now = Date.now();
  const bucket = rt.rateLimits!.get(phone) ?? { timestamps: [], lastSentAt: 0 };
  const windowStart = now - SEND_WINDOW_SECONDS * 1000;
  bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);

  if (bucket.lastSentAt > 0) {
    const elapsedSec = Math.floor((now - bucket.lastSentAt) / 1000);
    if (elapsedSec < RESEND_COOLDOWN_SECONDS) {
      const retry = RESEND_COOLDOWN_SECONDS - elapsedSec;
      return {
        ok: false,
        retryAfterSeconds: retry,
        reason: `Please wait ${retry}s before requesting another OTP.`,
      };
    }
  }

  if (bucket.timestamps.length >= MAX_SENDS_PER_WINDOW) {
    const oldest = bucket.timestamps[0];
    const retry = Math.max(1, Math.ceil((oldest + SEND_WINDOW_SECONDS * 1000 - now) / 1000));
    return {
      ok: false,
      retryAfterSeconds: retry,
      reason: `OTP send limit reached (${MAX_SENDS_PER_WINDOW} per 15 min). Try again in ${retry}s.`,
    };
  }

  rt.rateLimits!.set(phone, bucket);
  return { ok: true };
}

export function recordOtpSent(phone: string): void {
  const rt = getRuntime();
  const now = Date.now();
  const bucket = rt.rateLimits!.get(phone) ?? { timestamps: [], lastSentAt: 0 };
  const windowStart = now - SEND_WINDOW_SECONDS * 1000;
  bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);
  bucket.timestamps.push(now);
  bucket.lastSentAt = now;
  rt.rateLimits!.set(phone, bucket);
}

export const OTP_COOKIE_NAME = "msn_wa_otp";
export const ORDER_COOKIE_NAME = "msn_wa_order";
export const SERVICE_ORDER_COOKIE_NAME = "msn_svc_order";

export function signChallengeCookie(challenge: OtpChallenge): string {
  const encoded = Buffer.from(JSON.stringify(challenge), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyChallengeCookie(token: string | undefined | null): OtpChallenge | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  if (!safeEqualString(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as OtpChallenge;
    if (!parsed || !parsed.challengeId || !parsed.phone || !parsed.otpHash || !parsed.salt) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function signOrderCookie(order: PaymentOrder): string {
  const encoded = Buffer.from(JSON.stringify(order), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyOrderCookie(token: string | undefined | null): PaymentOrder | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  if (!safeEqualString(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as PaymentOrder;
    if (!parsed || !parsed.orderId || !parsed.phone || typeof parsed.amountInr !== "number") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createOtpChallenge(input: {
  phone: string;
  name: string;
  email: string;
  gender: GenderOption;
  otp: string;
  deliveryMode: "whatsapp" | "sms" | "sandbox";
}): { challengeId: string; expiresAtIso: string; challenge: OtpChallenge } {
  const rt = getRuntime();
  const now = Date.now();

  // Invalidate any previous unused challenges for the same phone number
  for (const existing of rt.challenges!.values()) {
    if (existing.phone === input.phone && !existing.used) {
      existing.used = true;
    }
  }

  const challengeId = `OTP-${randomBytes(12).toString("hex").toUpperCase()}`;
  const salt = randomBytes(16).toString("hex");
  const expiresAt = now + OTP_EXPIRY_SECONDS * 1000;

  const challenge: OtpChallenge = {
    challengeId,
    phone: input.phone,
    name: input.name,
    email: input.email,
    gender: input.gender,
    salt,
    otpHash: hashOtp(input.otp, salt),
    createdAt: now,
    expiresAt,
    attempts: 0,
    maxAttempts: MAX_VERIFY_ATTEMPTS,
    used: false,
    deliveryMode: input.deliveryMode,
  };

  rt.challenges!.set(challengeId, challenge);
  flushChallenges();

  return {
    challengeId,
    expiresAtIso: new Date(expiresAt).toISOString(),
    challenge,
  };
}

export function invalidateOtpChallenge(challengeId: string): void {
  const rt = getRuntime();
  rt.challenges!.delete(challengeId);
  flushChallenges();
}

export function verifyOtpChallenge(input: {
  challengeId: string;
  phone: string;
  otp: string;
  fallbackChallenge?: OtpChallenge | null;
}):
  | { ok: true; challenge: OtpChallenge }
  | { ok: false; error: string; remainingAttempts?: number } {
  const rt = getRuntime();
  let challenge = rt.challenges!.get(input.challengeId);
  if (!challenge && input.fallbackChallenge && input.fallbackChallenge.challengeId === input.challengeId) {
    challenge = input.fallbackChallenge;
    rt.challenges!.set(challenge.challengeId, challenge);
  }

  if (!challenge || challenge.phone !== input.phone) {
    return { ok: false, error: "Invalid OTP session. Please request a new OTP." };
  }
  if (challenge.used) {
    return { ok: false, error: "This OTP has already been used or replaced. Request a new OTP." };
  }
  if (Date.now() > challenge.expiresAt) {
    challenge.used = true;
    flushChallenges();
    return { ok: false, error: "OTP has expired. Please request a new OTP." };
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    challenge.used = true;
    flushChallenges();
    return { ok: false, error: "Too many invalid attempts. Please request a new OTP." };
  }

  const candidateHash = hashOtp(input.otp, challenge.salt);
  if (!safeEqualHex(candidateHash, challenge.otpHash)) {
    challenge.attempts += 1;
    const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
    if (remaining === 0) {
      challenge.used = true;
    }
    flushChallenges();
    return {
      ok: false,
      error:
        remaining > 0
          ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many invalid attempts. Please request a new OTP.",
      remainingAttempts: remaining,
    };
  }

  challenge.used = true;
  flushChallenges();
  return { ok: true, challenge };
}

export function signSessionToken(payload: Omit<WhatsAppAuthCookiePayload, "exp" | "nonce">, ttlSeconds = 60 * 60 * 24): string {
  const full: WhatsAppAuthCookiePayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    nonce: randomBytes(10).toString("hex"),
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): WhatsAppAuthCookiePayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  if (!safeEqualString(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as WhatsAppAuthCookiePayload;
    if (!payload || typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!payload.phone || typeof payload.paymentVerified !== "boolean") {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function createPaymentOrder(input: {
  phone: string;
  amountInr: number;
  merchantVpa: string;
  merchantName: string;
  applicationId?: string;
  serviceTitle?: string;
  gatewayMode?: "cashfree" | "upi_direct";
  orderIdOverride?: string;
  cashfreePaymentSessionId?: string;
}): PaymentOrder {
  const rt = getRuntime();
  const now = Date.now();
  const orderId =
    input.orderIdOverride?.trim() ||
    `ORD-${new Date(now).getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
  const order: PaymentOrder = {
    orderId,
    phone: input.phone,
    amountInr: input.amountInr,
    currency: "INR",
    merchantVpa: input.merchantVpa,
    merchantName: input.merchantName,
    status: "Pending",
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + PAYMENT_ORDER_EXPIRY_SECONDS * 1000).toISOString(),
    applicationId: input.applicationId,
    serviceTitle: input.serviceTitle,
    gatewayMode: input.gatewayMode ?? "upi_direct",
    cashfreePaymentSessionId: input.cashfreePaymentSessionId,
  };
  rt.orders!.set(orderId, order);
  flushOrders();
  return order;
}

export function getPaymentOrder(orderId: string): PaymentOrder | null {
  const rt = getRuntime();
  return rt.orders!.get(orderId) ?? null;
}

export function updatePaymentOrderStatus(input: {
  orderId: string;
  status: PaymentOrderStatus;
  paymentMethod?: PaymentOrderMethod;
  upiId?: string;
  utrNumber?: string;
  transactionId?: string;
  paidAt?: string;
  failureReason?: string;
  fallbackOrder?: PaymentOrder | null;
}): PaymentOrder | null {
  const rt = getRuntime();
  let order = rt.orders!.get(input.orderId);
  if (!order && input.fallbackOrder && input.fallbackOrder.orderId === input.orderId) {
    order = input.fallbackOrder;
    rt.orders!.set(order.orderId, order);
  }
  if (!order) return null;

  const updated: PaymentOrder = {
    ...order,
    status: input.status,
    paymentMethod: input.paymentMethod ?? order.paymentMethod,
    upiId: input.upiId ?? order.upiId,
    utrNumber: input.utrNumber ?? order.utrNumber,
    transactionId: input.transactionId ?? order.transactionId,
    paidAt: input.paidAt ?? order.paidAt,
    failureReason: input.failureReason,
  };
  rt.orders!.set(updated.orderId, updated);
  flushOrders();
  return updated;
}

export function markPaymentOrderPaid(input: {
  orderId: string;
  phone: string;
  paymentMethod: PaymentOrderMethod;
  upiId?: string;
  utrNumber?: string;
  fallbackOrder?: PaymentOrder | null;
}):
  | { ok: true; order: PaymentOrder; alreadyPaid: boolean }
  | { ok: false; error: string; status: number } {
  const rt = getRuntime();
  let order = rt.orders!.get(input.orderId);
  if (!order && input.fallbackOrder && input.fallbackOrder.orderId === input.orderId) {
    order = input.fallbackOrder;
    rt.orders!.set(order.orderId, order);
  }
  if (!order) {
    return { ok: false, error: "Payment order not found. Please start checkout again.", status: 404 };
  }
  if (order.phone !== input.phone) {
    return { ok: false, error: "This payment order does not belong to your verified number.", status: 403 };
  }
  if (order.status === "Paid") {
    return { ok: true, order, alreadyPaid: true };
  }
  if (Date.now() > new Date(order.expiresAt).getTime()) {
    return { ok: false, error: "Payment order expired. Please generate a fresh QR/order.", status: 410 };
  }

  const nowIso = new Date().toISOString();
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[randomInt(0, chars.length)];
  }
  const transactionId = `TXN-${code}`;

  const updated: PaymentOrder = {
    ...order,
    status: "Paid",
    paymentMethod: input.paymentMethod,
    upiId: input.upiId?.trim() || undefined,
    utrNumber: input.utrNumber?.trim() || undefined,
    transactionId,
    paidAt: nowIso,
  };
  rt.orders!.set(updated.orderId, updated);
  flushOrders();
  return { ok: true, order: updated, alreadyPaid: false };
}
