import { CENTER_SUPPORT, DEFAULT_PORTAL_ACCESS_FEE_INR, META_APP_ID } from "@/lib/constants";

export type AppEnv = "development" | "preview" | "production";

export interface WhatsAppServerConfig {
  appEnv: AppEnv;
  metaAppId: string;
  graphApiVersion: string;
  phoneNumberId: string;
  accessToken: string;
  sendMode: "template" | "text";
  templateName: string;
  templateLang: string;
  templateCopyCodeButton: boolean;
  defaultCountryCode: string;
  allowDevFallback: boolean;
  whatsappConfigured: boolean;
  missingWhatsAppKeys: string[];
  fixedFeeInr: number;
  merchantVpa: string;
  merchantName: string;
  otpExpirySeconds: number;
  resendCooldownSeconds: number;
  maxVerifyAttempts: number;
  maxSendsPerWindow: number;
  sendWindowSeconds: number;
}

export const WA_SESSION_COOKIE_NAME = "msn_wa_auth";
export const OTP_EXPIRY_SECONDS = 300; // 5 minutes
export const RESEND_COOLDOWN_SECONDS = 30;
export const MAX_VERIFY_ATTEMPTS = 5;
export const MAX_SENDS_PER_WINDOW = 5;
export const SEND_WINDOW_SECONDS = 900; // 15 minutes
export const PAYMENT_ORDER_EXPIRY_SECONDS = 900; // 15 minutes

function resolveAppEnv(): AppEnv {
  const raw = (
    process.env.APP_ENV?.trim() ||
    process.env.VERCEL_ENV?.trim() ||
    process.env.NODE_ENV?.trim() ||
    "development"
  ).toLowerCase();
  if (raw === "production" || raw === "preview" || raw === "development") {
    return raw;
  }
  return "development";
}

export function getWhatsAppServerConfig(): WhatsAppServerConfig {
  const appEnv = resolveAppEnv();
  const metaAppId = (process.env.META_APP_ID ?? process.env.NEXT_PUBLIC_META_APP_ID ?? META_APP_ID).trim() || META_APP_ID;
  const graphApiVersion = (process.env.META_GRAPH_API_VERSION ?? "v25.0").trim() || "v25.0";
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? "").trim();
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim();
  const rawSendMode = (process.env.WHATSAPP_SEND_MODE ?? "template").trim().toLowerCase();
  const sendMode: "template" | "text" = rawSendMode === "text" ? "text" : "template";
  const templateName = (process.env.WHATSAPP_OTP_TEMPLATE_NAME ?? "").trim();
  const templateLang = (process.env.WHATSAPP_OTP_TEMPLATE_LANG ?? "en_US").trim() || "en_US";
  const templateCopyCodeButton =
    (process.env.WHATSAPP_OTP_TEMPLATE_COPY_CODE_BUTTON ?? "true").trim().toLowerCase() !== "false";
  const defaultCountryCode =
    (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE ?? "91").replace(/\D/g, "") || "91";

  const isProd = appEnv === "production" || process.env.NODE_ENV === "production";
  const allowDevFallback =
    !isProd && (process.env.WHATSAPP_ALLOW_DEV_FALLBACK ?? "true").trim().toLowerCase() !== "false";

  const parsedFee = Number(process.env.PORTAL_ACCESS_FEE_INR ?? DEFAULT_PORTAL_ACCESS_FEE_INR);
  const fixedFeeInr =
    Number.isFinite(parsedFee) && parsedFee > 0
      ? Math.round(parsedFee)
      : DEFAULT_PORTAL_ACCESS_FEE_INR;

  const merchantVpa = (process.env.UPI_MERCHANT_VPA ?? CENTER_SUPPORT.upiId).trim() || CENTER_SUPPORT.upiId;
  const merchantName = (process.env.UPI_MERCHANT_NAME ?? "MSN Communication").trim() || "MSN Communication";

  const missingWhatsAppKeys: string[] = [];
  if (!accessToken) missingWhatsAppKeys.push("WHATSAPP_ACCESS_TOKEN");
  if (!phoneNumberId) missingWhatsAppKeys.push("WHATSAPP_PHONE_NUMBER_ID");
  if (sendMode === "template" && !templateName) {
    missingWhatsAppKeys.push("WHATSAPP_OTP_TEMPLATE_NAME");
  }

  const whatsappConfigured = missingWhatsAppKeys.length === 0;

  return {
    appEnv,
    metaAppId,
    graphApiVersion,
    phoneNumberId,
    accessToken,
    sendMode,
    templateName,
    templateLang,
    templateCopyCodeButton,
    defaultCountryCode,
    allowDevFallback,
    whatsappConfigured,
    missingWhatsAppKeys,
    fixedFeeInr,
    merchantVpa,
    merchantName,
    otpExpirySeconds: OTP_EXPIRY_SECONDS,
    resendCooldownSeconds: RESEND_COOLDOWN_SECONDS,
    maxVerifyAttempts: MAX_VERIFY_ATTEMPTS,
    maxSendsPerWindow: MAX_SENDS_PER_WINDOW,
    sendWindowSeconds: SEND_WINDOW_SECONDS,
  };
}

export function normalizeIndianPhone(raw: string): string | null {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return digits;
}

export function toE164Digits(phone10: string, countryCode = "91"): string {
  const cc = countryCode.replace(/\D/g, "") || "91";
  return `${cc}${phone10}`;
}

export function maskPhoneNumber(phone10: string, countryCode = "91"): string {
  const cc = countryCode.replace(/\D/g, "") || "91";
  const last4 = phone10.slice(-4);
  return `+${cc} ••••••${last4}`;
}

export function isValidEmailOptional(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function isValidUpiVpa(vpa: string): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(vpa.trim());
}

export function isValidUtr(utr: string): boolean {
  return /^\d{12}$/.test(utr.trim());
}

export function buildUpiUri(params: {
  merchantVpa: string;
  merchantName: string;
  amountInr: number;
  orderId: string;
  note?: string;
}): string {
  const note = params.note ?? `MSN Portal Verification ${params.orderId}`;
  return `upi://pay?pa=${encodeURIComponent(params.merchantVpa)}&pn=${encodeURIComponent(
    params.merchantName
  )}&am=${params.amountInr.toFixed(2)}&cu=INR&tr=${encodeURIComponent(
    params.orderId
  )}&tn=${encodeURIComponent(note)}`;
}

export function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}
