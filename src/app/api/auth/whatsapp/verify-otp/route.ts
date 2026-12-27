import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  WA_SESSION_COOKIE_NAME,
  getWhatsAppServerConfig,
  isSecureRequest,
  maskPhoneNumber,
  normalizeIndianPhone,
} from "@/lib/server/auth-config";
import {
  getCustomerLoginByPhone,
  upsertCustomerLoginAsync,
} from "@/lib/server/customer-store";
import {
  OTP_COOKIE_NAME,
  signSessionToken,
  verifyChallengeCookie,
  verifyOtpChallenge,
} from "@/lib/server/otp-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const challengeId = String(body.challengeId ?? "").trim();
  const phone10 = normalizeIndianPhone(String(body.phone ?? ""));
  const otp = String(body.otp ?? "").replace(/\D/g, "");

  if (!challengeId || !phone10) {
    return NextResponse.json(
      { ok: false, error: "Missing OTP session. Please request a new OTP." },
      { status: 400 }
    );
  }
  if (otp.length !== 6) {
    return NextResponse.json(
      { ok: false, error: "Please enter the complete 6-digit OTP received on WhatsApp." },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  const fallbackChallenge = verifyChallengeCookie(cookieStore.get(OTP_COOKIE_NAME)?.value);
  const result = verifyOtpChallenge({ challengeId, phone: phone10, otp, fallbackChallenge });
  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error,
        remainingAttempts: result.remainingAttempts,
      },
      { status: 401 }
    );
  }

  const config = getWhatsAppServerConfig();
  const existing = getCustomerLoginByPhone(phone10);
  const verifiedAt = new Date().toISOString();
  const name = result.challenge.name || existing?.name || "";
  const email = result.challenge.email || existing?.email || "";
  const gender = result.challenge.gender || existing?.gender || "Male";

  const token = signSessionToken({
    phone: phone10,
    name,
    email,
    gender,
    metaAppId: config.metaAppId,
    verifiedAt,
    paymentVerified: true,
  });

  const fallbackEmail = `${phone10}@whatsapp.msnportal.local`;
  const resolvedEmail = (email || existing?.email || fallbackEmail).toLowerCase();
  const resolvedName =
    name ||
    existing?.name ||
    (resolvedEmail.endsWith("@whatsapp.msnportal.local")
      ? `Citizen ${phone10.slice(-4)}`
      : resolvedEmail
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase()));

  const savedRecord = await upsertCustomerLoginAsync({
    id: existing?.id ?? `USR-WA-${phone10}`,
    phone: phone10,
    name: resolvedName,
    email: resolvedEmail,
    gender,
    authProvider: "whatsapp_otp",
    metaAppId: config.metaAppId,
    phoneVerified: true,
    phoneVerifiedAt: verifiedAt,
    isOnline: true,
  });

  const response = NextResponse.json({
    ok: true,
    phoneVerified: true,
    paymentVerified: true,
    phone: phone10,
    maskedPhone: maskPhoneNumber(phone10, config.defaultCountryCode),
    name: savedRecord.name,
    email: savedRecord.email,
    gender: savedRecord.gender,
    verifiedAt,
    metaAppId: config.metaAppId,
    customerId: savedRecord.id,
  });

  response.cookies.set(WA_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  response.cookies.delete(OTP_COOKIE_NAME);

  return response;
}
