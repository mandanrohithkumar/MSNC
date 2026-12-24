import { NextResponse } from "next/server";
import { CENTER_SUPPORT } from "@/lib/constants";
import {
  getWhatsAppServerConfig,
  isSecureRequest,
  isValidEmailOptional,
  maskPhoneNumber,
  normalizeIndianPhone,
} from "@/lib/server/auth-config";
import {
  OTP_COOKIE_NAME,
  checkSendRateLimit,
  createOtpChallenge,
  generateNumericOtp,
  recordOtpSent,
  signChallengeCookie,
} from "@/lib/server/otp-store";
import { getSmsServerConfig, sendSmsOtp } from "@/lib/server/sms-client";
import { sendWhatsAppOtpViaMeta } from "@/lib/server/whatsapp-client";
import type { GenderOption } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_GENDERS: GenderOption[] = ["Male", "Female", "Other"];
type OtpChannel = "auto" | "whatsapp" | "sms";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const rawPhone = String(body.phone ?? "");
  const phone10 = normalizeIndianPhone(rawPhone);
  if (!phone10) {
    return NextResponse.json(
      { ok: false, error: "Enter a valid 10-digit Indian mobile number starting with 6–9." },
      { status: 400 }
    );
  }

  const name = String(body.name ?? "").trim().slice(0, 80);
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 120);
  if (!isValidEmailOptional(email)) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid Email ID or leave it blank." },
      { status: 400 }
    );
  }

  const rawGender = String(body.gender ?? "Male") as GenderOption;
  const gender: GenderOption = ALLOWED_GENDERS.includes(rawGender) ? rawGender : "Male";
  const rawChannel = String(body.channel ?? "auto").trim().toLowerCase();
  const channel: OtpChannel =
    rawChannel === "sms" ? "sms" : rawChannel === "whatsapp" ? "whatsapp" : "auto";

  const rate = checkSendRateLimit(phone10);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: rate.reason, retryAfterSeconds: rate.retryAfterSeconds },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const config = getWhatsAppServerConfig();
  const smsConfig = getSmsServerConfig();
  const otp = generateNumericOtp();
  const maskedPhone = maskPhoneNumber(phone10, config.defaultCountryCode);

  const buildSuccess = (payload: {
    deliveryMode: "whatsapp" | "sms" | "sandbox";
    messageId?: string;
    notice: string;
    smsFallbackUsed?: boolean;
    sandboxOtp?: string;
  }) => {
    const challenge = createOtpChallenge({
      phone: phone10,
      name,
      email,
      gender,
      otp,
      deliveryMode: payload.deliveryMode,
    });
    recordOtpSent(phone10);

    const response = NextResponse.json({
      ok: true,
      deliveryMode: payload.deliveryMode,
      smsFallbackUsed: Boolean(payload.smsFallbackUsed),
      smsAvailable: smsConfig.smsConfigured,
      challengeId: challenge.challengeId,
      maskedPhone,
      expiresAt: challenge.expiresAtIso,
      resendAfterSeconds: config.resendCooldownSeconds,
      metaAppId: config.metaAppId,
      messageId: payload.messageId,
      sandboxOtp: payload.sandboxOtp,
      missingEnvKeys: payload.deliveryMode === "sandbox" ? config.missingWhatsAppKeys : undefined,
      notice: payload.notice,
    });
    response.cookies.set(OTP_COOKIE_NAME, signChallengeCookie(challenge.challenge), {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: config.otpExpirySeconds,
    });
    return response;
  };

  // Explicit SMS request
  if (channel === "sms") {
    const smsRes = await sendSmsOtp({
      phone10,
      otp,
      expiryMinutes: Math.floor(config.otpExpirySeconds / 60),
      countryCode: config.defaultCountryCode,
    });
    if (!smsRes.ok) {
      return NextResponse.json(
        { ok: false, error: smsRes.error, smsAvailable: smsConfig.smsConfigured },
        { status: smsRes.status }
      );
    }
    return buildSuccess({
      deliveryMode: "sms",
      messageId: smsRes.messageId,
      notice: `OTP sent via normal SMS to ${maskedPhone}.`,
    });
  }

  // Try WhatsApp first (for "whatsapp" or "auto")
  let whatsappFailure: {
    status: number;
    error: string;
    metaErrorCode?: number;
    isAllowedListError?: boolean;
  } | null = null;
  if (config.whatsappConfigured) {
    const sendResult = await sendWhatsAppOtpViaMeta({ config, phone10, otp });
    if (sendResult.ok) {
      return buildSuccess({
        deliveryMode: "whatsapp",
        messageId: sendResult.messageId,
        notice: `OTP sent to ${maskedPhone} on WhatsApp.`,
      });
    }
    whatsappFailure = sendResult;
  }

  // Auto-fallback to normal SMS OTP when user doesn't have WhatsApp or WhatsApp delivery failed
  if (channel === "auto" && smsConfig.smsConfigured) {
    const smsRes = await sendSmsOtp({
      phone10,
      otp,
      expiryMinutes: Math.floor(config.otpExpirySeconds / 60),
      countryCode: config.defaultCountryCode,
    });
    if (smsRes.ok) {
      return buildSuccess({
        deliveryMode: "sms",
        messageId: smsRes.messageId,
        smsFallbackUsed: true,
        notice: `WhatsApp delivery was unavailable — sent OTP via normal SMS to ${maskedPhone}.`,
      });
    }
    return NextResponse.json(
      {
        ok: false,
        error: whatsappFailure
          ? `${whatsappFailure.error} (SMS fallback also failed: ${smsRes.error})`
          : smsRes.error,
        appEnv: config.appEnv,
        metaAppId: config.metaAppId,
        metaErrorCode: whatsappFailure?.metaErrorCode,
        isAllowedListError: whatsappFailure?.isAllowedListError,
        supportPhone: CENTER_SUPPORT.phone,
        supportEmail: CENTER_SUPPORT.email,
        smsAvailable: true,
      },
      { status: smsRes.status }
    );
  }

  if (whatsappFailure) {
    return NextResponse.json(
      {
        ok: false,
        error: whatsappFailure.error,
        appEnv: config.appEnv,
        metaAppId: config.metaAppId,
        metaErrorCode: whatsappFailure.metaErrorCode,
        isAllowedListError: Boolean(whatsappFailure.isAllowedListError),
        supportPhone: CENTER_SUPPORT.phone,
        supportEmail: CENTER_SUPPORT.email,
        smsAvailable: smsConfig.smsConfigured,
      },
      { status: whatsappFailure.status }
    );
  }

  // Unconfigured WhatsApp & SMS credentials
  if (!config.allowDevFallback) {
    return NextResponse.json(
      {
        ok: false,
        error: `Meta WhatsApp Business API (App ID ${config.metaAppId}) is not configured. Missing: ${config.missingWhatsAppKeys.join(
          ", "
        )}. Add FAST2SMS_API_KEY (or Twilio credentials) for normal SMS OTP fallback.`,
        metaAppId: config.metaAppId,
        missingEnvKeys: config.missingWhatsAppKeys,
        smsAvailable: smsConfig.smsConfigured,
      },
      { status: 503 }
    );
  }

  console.info(
    `[MSN OTP Sandbox | Meta App ID ${config.metaAppId}] OTP for ${maskedPhone}: ${otp}`
  );

  return buildSuccess({
    deliveryMode: "sandbox",
    sandboxOtp: otp,
    notice: `Localhost Sandbox Mode: Missing ${config.missingWhatsAppKeys.join(
      ", "
    )} in .env.local. Add them (or FAST2SMS_API_KEY for SMS) to enable live delivery.`,
  });
}
