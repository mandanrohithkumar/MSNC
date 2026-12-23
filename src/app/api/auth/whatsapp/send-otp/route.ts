import { NextResponse } from "next/server";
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
import { sendWhatsAppOtpViaMeta } from "@/lib/server/whatsapp-client";
import type { GenderOption } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_GENDERS: GenderOption[] = ["Male", "Female", "Other"];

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

  const rate = checkSendRateLimit(phone10);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: rate.reason, retryAfterSeconds: rate.retryAfterSeconds },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const config = getWhatsAppServerConfig();
  const otp = generateNumericOtp();

  if (config.whatsappConfigured) {
    const sendResult = await sendWhatsAppOtpViaMeta({ config, phone10, otp });
    if (!sendResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: sendResult.error,
          metaAppId: config.metaAppId,
          metaErrorCode: sendResult.metaErrorCode,
        },
        { status: sendResult.status }
      );
    }

    const challenge = createOtpChallenge({
      phone: phone10,
      name,
      email,
      gender,
      otp,
      deliveryMode: "whatsapp",
    });
    recordOtpSent(phone10);

    const response = NextResponse.json({
      ok: true,
      deliveryMode: "whatsapp",
      challengeId: challenge.challengeId,
      maskedPhone: maskPhoneNumber(phone10, config.defaultCountryCode),
      expiresAt: challenge.expiresAtIso,
      resendAfterSeconds: config.resendCooldownSeconds,
      metaAppId: config.metaAppId,
      messageId: sendResult.messageId,
      notice: "OTP sent to your WhatsApp number via Meta WhatsApp Business API.",
    });
    response.cookies.set(OTP_COOKIE_NAME, signChallengeCookie(challenge.challenge), {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: config.otpExpirySeconds,
    });
    return response;
  }

  // Unconfigured WhatsApp API credentials
  if (!config.allowDevFallback) {
    return NextResponse.json(
      {
        ok: false,
        error: `Meta WhatsApp Business API (App ID ${config.metaAppId}) is not configured. Missing: ${config.missingWhatsAppKeys.join(", ")}.`,
        metaAppId: config.metaAppId,
        missingEnvKeys: config.missingWhatsAppKeys,
      },
      { status: 503 }
    );
  }

  const challenge = createOtpChallenge({
    phone: phone10,
    name,
    email,
    gender,
    otp,
    deliveryMode: "sandbox",
  });
  recordOtpSent(phone10);

  console.info(
    `[MSN WhatsApp OTP Sandbox | Meta App ID ${config.metaAppId}] OTP for ${maskPhoneNumber(
      phone10,
      config.defaultCountryCode
    )}: ${otp} (Expires ${challenge.expiresAtIso})`
  );

  const response = NextResponse.json({
    ok: true,
    deliveryMode: "sandbox",
    challengeId: challenge.challengeId,
    maskedPhone: maskPhoneNumber(phone10, config.defaultCountryCode),
    expiresAt: challenge.expiresAtIso,
    resendAfterSeconds: config.resendCooldownSeconds,
    metaAppId: config.metaAppId,
    sandboxOtp: otp,
    missingEnvKeys: config.missingWhatsAppKeys,
    notice: `Localhost Sandbox Mode: Missing ${config.missingWhatsAppKeys.join(", ")} in .env.local, so no real WhatsApp message was sent yet. Add the missing value(s) and restart next dev to enable live Meta delivery.`,
  });
  response.cookies.set(OTP_COOKIE_NAME, signChallengeCookie(challenge.challenge), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: config.otpExpirySeconds,
  });
  return response;
}
