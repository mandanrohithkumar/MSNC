import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  WA_SESSION_COOKIE_NAME,
  getWhatsAppServerConfig,
  maskPhoneNumber,
} from "@/lib/server/auth-config";
import { ORDER_COOKIE_NAME, OTP_COOKIE_NAME, verifySessionToken } from "@/lib/server/otp-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(WA_SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const config = getWhatsAppServerConfig();

  if (!session) {
    return NextResponse.json({
      authenticated: false,
      phoneVerified: false,
      paymentVerified: false,
      metaAppId: config.metaAppId,
      fixedFeeInr: config.fixedFeeInr,
    });
  }

  return NextResponse.json({
    authenticated: session.paymentVerified,
    phoneVerified: true,
    paymentVerified: session.paymentVerified,
    phone: session.phone,
    maskedPhone: maskPhoneNumber(session.phone, config.defaultCountryCode),
    name: session.name,
    email: session.email,
    gender: session.gender,
    verifiedAt: session.verifiedAt,
    metaAppId: session.metaAppId,
    transactionId: session.transactionId,
    orderId: session.orderId,
    paidAmountInr: session.paidAmountInr,
    fixedFeeInr: config.fixedFeeInr,
    merchantVpa: config.merchantVpa,
    merchantName: config.merchantName,
  });
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(WA_SESSION_COOKIE_NAME);
  response.cookies.delete(OTP_COOKIE_NAME);
  response.cookies.delete(ORDER_COOKIE_NAME);
  return response;
}
