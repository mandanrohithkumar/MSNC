import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  WA_SESSION_COOKIE_NAME,
  buildUpiUri,
  getWhatsAppServerConfig,
  isSecureRequest,
} from "@/lib/server/auth-config";
import {
  ORDER_COOKIE_NAME,
  createPaymentOrder,
  signOrderCookie,
  verifySessionToken,
} from "@/lib/server/otp-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = verifySessionToken(cookieStore.get(WA_SESSION_COOKIE_NAME)?.value);

  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Phone OTP verification is required before initiating payment." },
      { status: 401 }
    );
  }

  const config = getWhatsAppServerConfig();
  // Amount is strictly fixed on the server — never read from client body
  const order = createPaymentOrder({
    phone: session.phone,
    amountInr: config.fixedFeeInr,
    merchantVpa: config.merchantVpa,
    merchantName: config.merchantName,
  });

  const upiUri = buildUpiUri({
    merchantVpa: order.merchantVpa,
    merchantName: order.merchantName,
    amountInr: order.amountInr,
    orderId: order.orderId,
  });

  const response = NextResponse.json({
    ok: true,
    orderId: order.orderId,
    amountInr: order.amountInr,
    currency: order.currency,
    merchantVpa: order.merchantVpa,
    merchantName: order.merchantName,
    upiUri,
    expiresAt: order.expiresAt,
  });

  // Signed HttpOnly cookie keeps the server-locked order valid across Vercel serverless instances
  response.cookies.set(ORDER_COOKIE_NAME, signOrderCookie(order), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 60 * 15,
  });

  return response;
}
