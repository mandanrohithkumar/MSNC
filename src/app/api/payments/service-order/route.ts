import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getWhatsAppServerConfig, isSecureRequest } from "@/lib/server/auth-config";
import { createCashfreeOrder, getCashfreeConfig } from "@/lib/server/cashfree";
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
  const rawAmount = Number(body.amountInr);
  const customerPhone = String(body.customerPhone ?? "").replace(/\D/g, "").slice(-10);
  const customerName = String(body.customerName ?? "Citizen").trim().slice(0, 80);
  const customerEmail = String(body.customerEmail ?? "").trim().slice(0, 120);

  if (!applicationId) {
    return NextResponse.json({ ok: false, error: "Missing application ID." }, { status: 400 });
  }
  if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 100000) {
    return NextResponse.json({ ok: false, error: "Invalid payable amount." }, { status: 400 });
  }

  const amountInr = Number(rawAmount.toFixed(2));
  const cfg = getWhatsAppServerConfig();
  const cfCfg = getCashfreeConfig();
  const orderId = `ORD-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;

  let gatewayMode: "cashfree" | "upi_direct" = "upi_direct";
  let cashfreePaymentSessionId: string | undefined;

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

  const payeeName = order.merchantName || "MSN COMMUNICATIONS";
  const upiQuery = `pa=${encodeURIComponent(order.merchantVpa)}&pn=${encodeURIComponent(
    payeeName
  )}&am=${order.amountInr.toFixed(2)}&cu=INR&tr=${encodeURIComponent(
    order.orderId
  )}&tn=${encodeURIComponent(`${serviceTitle} - ${order.orderId}`)}`;
  const upiUri = `upi://pay?${upiQuery}`;

  const response = NextResponse.json({
    ok: true,
    orderId: order.orderId,
    applicationId,
    serviceTitle,
    amountInr: order.amountInr,
    currency: order.currency,
    merchantVpa: order.merchantVpa,
    merchantName: order.merchantName,
    upiQuery,
    upiUri,
    gatewayMode,
    cashfreeEnv: cfCfg.configured ? cfCfg.env : undefined,
    cashfreePaymentSessionId,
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
