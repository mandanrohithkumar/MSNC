import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  WA_SESSION_COOKIE_NAME,
  buildUpiUri,
  getWhatsAppServerConfig,
} from "@/lib/server/auth-config";
import { createPaymentOrder, verifySessionToken } from "@/lib/server/otp-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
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

  return NextResponse.json({
    ok: true,
    orderId: order.orderId,
    amountInr: order.amountInr,
    currency: order.currency,
    merchantVpa: order.merchantVpa,
    merchantName: order.merchantName,
    upiUri,
    expiresAt: order.expiresAt,
  });
}
