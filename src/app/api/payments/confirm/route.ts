import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  WA_SESSION_COOKIE_NAME,
  getWhatsAppServerConfig,
  isSecureRequest,
  isValidUpiVpa,
  isValidUtr,
} from "@/lib/server/auth-config";
import { getCustomerLoginByPhone, upsertCustomerLogin } from "@/lib/server/customer-store";
import {
  ORDER_COOKIE_NAME,
  markPaymentOrderPaid,
  signSessionToken,
  verifyOrderCookie,
  verifySessionToken,
} from "@/lib/server/otp-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ClientPaymentMethod = "upi_qr" | "upi_id" | "web_payment";

const METHOD_LABEL: Record<ClientPaymentMethod, "UPI QR" | "UPI ID" | "Web Payments"> = {
  upi_qr: "UPI QR",
  upi_id: "UPI ID",
  web_payment: "Web Payments",
};

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = verifySessionToken(cookieStore.get(WA_SESSION_COOKIE_NAME)?.value);

  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Please verify your WhatsApp OTP before confirming payment." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  const rawMethod = String(body.method ?? "").trim() as ClientPaymentMethod;
  const upiId = String(body.upiId ?? "").trim();
  const utrNumber = String(body.utrNumber ?? "").replace(/\s+/g, "").trim();
  const webPaymentResponse = body.webPaymentResponse;

  if (!orderId) {
    return NextResponse.json({ ok: false, error: "Missing payment order ID." }, { status: 400 });
  }
  if (!["upi_qr", "upi_id", "web_payment"].includes(rawMethod)) {
    return NextResponse.json({ ok: false, error: "Invalid payment method selected." }, { status: 400 });
  }

  if (rawMethod === "upi_id" && !isValidUpiVpa(upiId)) {
    return NextResponse.json(
      { ok: false, error: "Enter a valid UPI ID (for example: name@okicici or 9876543210@ybl)." },
      { status: 400 }
    );
  }

  if (rawMethod === "upi_qr" || rawMethod === "upi_id") {
    if (!isValidUtr(utrNumber)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Enter the 12-digit UPI UTR / Transaction Reference Number shown in your UPI app after payment.",
        },
        { status: 400 }
      );
    }
  } else if (!webPaymentResponse || typeof webPaymentResponse !== "object") {
    return NextResponse.json(
      { ok: false, error: "Missing Web Payment confirmation payload." },
      { status: 400 }
    );
  }

  const fallbackOrder = verifyOrderCookie(cookieStore.get(ORDER_COOKIE_NAME)?.value);
  const paidResult = markPaymentOrderPaid({
    orderId,
    phone: session.phone,
    paymentMethod: METHOD_LABEL[rawMethod],
    upiId: upiId || undefined,
    utrNumber: utrNumber || undefined,
    fallbackOrder,
  });

  if (!paidResult.ok) {
    return NextResponse.json({ ok: false, error: paidResult.error }, { status: paidResult.status });
  }

  const { order } = paidResult;
  const config = getWhatsAppServerConfig();
  const transactionId = order.transactionId!;
  const paidAt = order.paidAt!;

  const existingCustomer = paidResult.alreadyPaid ? getCustomerLoginByPhone(session.phone) : null;
  const customerLogin =
    existingCustomer ??
    upsertCustomerLogin({
      phone: session.phone,
      name: session.name || undefined,
      email: session.email || undefined,
      gender: session.gender,
      metaAppId: session.metaAppId || config.metaAppId,
      phoneVerifiedAt: session.verifiedAt,
      orderId: order.orderId,
      transactionId,
      amountInr: order.amountInr,
      paymentMethod:
        order.paymentMethod === "UPI QR" ||
        order.paymentMethod === "UPI ID" ||
        order.paymentMethod === "Web Payments"
          ? order.paymentMethod
          : METHOD_LABEL[rawMethod],
      upiId: order.upiId,
      utrNumber: order.utrNumber,
      paidAt,
    });

  const upgradedToken = signSessionToken({
    phone: session.phone,
    name: customerLogin.name,
    email: customerLogin.email,
    gender: customerLogin.gender,
    metaAppId: customerLogin.metaAppId,
    verifiedAt: session.verifiedAt,
    paymentVerified: true,
    transactionId,
    orderId: order.orderId,
    paidAmountInr: order.amountInr,
  });

  const response = NextResponse.json({
    ok: true,
    alreadyPaid: paidResult.alreadyPaid,
    verificationNote:
      "Localhost verification confirmed order lock, fixed amount, and reference format. Connect Razorpay/PhonePe/Cashfree webhooks for automated bank settlement in production.",
    customerLogin,
    transaction: {
      id: transactionId,
      orderId: order.orderId,
      amountInr: order.amountInr,
      currency: "INR",
      method: order.paymentMethod ?? METHOD_LABEL[rawMethod],
      upiId: order.upiId,
      utrNumber: order.utrNumber,
      merchantVpa: order.merchantVpa,
      paidAt,
    },
  });

  response.cookies.set(WA_SESSION_COOKIE_NAME, upgradedToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  response.cookies.delete(ORDER_COOKIE_NAME);

  return response;
}
