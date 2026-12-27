import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getWhatsAppServerConfig, isSecureRequest } from "@/lib/server/auth-config";
import {
  createCashfreeOrder,
  getCashfreeConfig,
  normalizeInrAmount,
} from "@/lib/server/cashfree";
import {
  SERVICE_ORDER_COOKIE_NAME,
  createPaymentOrder,
  signOrderCookie,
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

  const applicationId = String(body.applicationId ?? "").trim().slice(0, 64);
  const serviceTitle = String(body.serviceTitle ?? "Portal Service").trim().slice(0, 100);
  const cleanAmount = normalizeInrAmount(body.amountInr);
  const customerPhone = String(body.customerPhone ?? "").replace(/\D/g, "").slice(-10);
  const customerName = String(body.customerName ?? "Citizen").trim().slice(0, 80);
  const customerEmail = String(body.customerEmail ?? "").trim().slice(0, 120);

  if (!applicationId) {
    return NextResponse.json({ ok: false, error: "Missing application ID." }, { status: 400 });
  }
  if (cleanAmount === null) {
    return NextResponse.json(
      { ok: false, error: "Invalid payable amount. Expected a positive INR value (e.g. 30.00)." },
      { status: 400 }
    );
  }

  const amountInr = Number(cleanAmount.toFixed(2));
  const cfg = getWhatsAppServerConfig();
  const cfCfg = getCashfreeConfig();
  const orderId = `ORD-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;

  let gatewayMode: "cashfree" | "upi_direct" = "upi_direct";
  let cashfreePaymentSessionId: string | undefined;
  let cashfreeError: string | undefined;

  if (cfCfg.configured) {
    const origin = new URL(request.url).origin;
    const cfOrder = await createCashfreeOrder({
      orderId,
      amountInr,
      customerId: customerPhone ? `CUST-${customerPhone}` : `CUST-${applicationId}`,
      customerName,
      customerPhone: customerPhone || "9999999999",
      customerEmail: customerEmail || `${customerPhone || "citizen"}@msncommunications.com`,
      orderNote: `${serviceTitle} (${applicationId})`,
      returnUrl: `${origin}/?paymentOrderId=${encodeURIComponent(orderId)}&applicationId=${encodeURIComponent(applicationId)}`,
      notifyUrl: `${origin}/api/payments/webhook/cashfree`,
    });

    if (cfOrder.ok) {
      gatewayMode = "cashfree";
      cashfreePaymentSessionId = cfOrder.paymentSessionId;
    } else {
      cashfreeError = cfOrder.error;
      return NextResponse.json(
        {
          ok: false,
          error: `Cashfree order creation failed: ${cfOrder.error}`,
          gatewayMode: "cashfree",
          cashfreeConfigured: true,
        },
        { status: 502 }
      );
    }
  }

  const order = createPaymentOrder({
    phone: customerPhone || "service",
    amountInr,
    merchantVpa: cfg.merchantVpa,
    merchantName: cfg.merchantName,
    applicationId,
    serviceTitle,
    gatewayMode,
    orderIdOverride: orderId,
    cashfreePaymentSessionId,
  });

  // QR-only fallback string (never launched as an unsigned mobile deep link)
  const payeeName = order.merchantName || "MSN COMMUNICATIONS";
  const qrPayload = `upi://pay?pa=${encodeURIComponent(order.merchantVpa)}&pn=${encodeURIComponent(
    payeeName
  )}&am=${order.amountInr.toFixed(2)}&cu=INR&tr=${encodeURIComponent(
    order.orderId
  )}&tn=${encodeURIComponent(`${serviceTitle} - ${order.orderId}`)}`;

  const response = NextResponse.json({
    ok: true,
    orderId: order.orderId,
    applicationId,
    serviceTitle,
    amountInr: order.amountInr,
    currency: order.currency,
    merchantVpa: order.merchantVpa,
    merchantName: order.merchantName,
    upiUri: qrPayload,
    gatewayMode,
    cashfreeConfigured: cfCfg.configured,
    cashfreeEnv: cfCfg.configured ? cfCfg.env : undefined,
    cashfreePaymentSessionId,
    cashfreeError,
    status: "PENDING",
    expiresAt: order.expiresAt,
  });

  response.cookies.set(SERVICE_ORDER_COOKIE_NAME, signOrderCookie(order), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 60 * 30,
  });

  return response;
}
