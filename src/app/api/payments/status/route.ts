import { randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isValidUpiVpa, isValidUtr } from "@/lib/server/auth-config";
import { fetchCashfreeOrderStatus, getCashfreeConfig } from "@/lib/server/cashfree";
import {
  SERVICE_ORDER_COOKIE_NAME,
  getPaymentOrder,
  updatePaymentOrderStatus,
  verifyOrderCookie,
  type PaymentOrderMethod,
} from "@/lib/server/otp-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toApiStatus(status: string): "PAID" | "PENDING" | "FAILED" | "CANCELLED" | "EXPIRED" {
  switch (status.toLowerCase()) {
    case "paid":
      return "PAID";
    case "failed":
      return "FAILED";
    case "cancelled":
      return "CANCELLED";
    case "expired":
      return "EXPIRED";
    default:
      return "PENDING";
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const orderId = (url.searchParams.get("orderId") ?? "").trim();

  if (!orderId) {
    return NextResponse.json({ ok: false, error: "Missing orderId query parameter." }, { status: 400 });
  }

  const cookieStore = await cookies();
  const fallbackOrder = verifyOrderCookie(cookieStore.get(SERVICE_ORDER_COOKIE_NAME)?.value);
  let order = getPaymentOrder(orderId);
  if (!order && fallbackOrder && fallbackOrder.orderId === orderId) {
    order = fallbackOrder;
  }

  // Always check live Cashfree status when configured
  const cfCfg = getCashfreeConfig();
  if (cfCfg.configured && (!order || order.status !== "Paid")) {
    const cfStatus = await fetchCashfreeOrderStatus(orderId);
    if (cfStatus.ok && cfStatus.normalizedStatus) {
      order =
        updatePaymentOrderStatus({
          orderId,
          status: cfStatus.normalizedStatus,
          paymentMethod: "Cashfree",
          transactionId: cfStatus.transactionId,
          paidAt: cfStatus.paidAt,
          failureReason: cfStatus.failureReason,
          fallbackOrder,
        }) ?? order;

      if (!order) {
        return NextResponse.json({
          ok: true,
          orderId,
          status: toApiStatus(cfStatus.normalizedStatus),
          gatewayMode: "cashfree",
          transactionId: cfStatus.transactionId,
          cfPaymentId: cfStatus.cfPaymentId,
          bankReference: cfStatus.bankReference,
          paymentMethod: cfStatus.paymentMethod || "Cashfree",
          paidAt: cfStatus.paidAt,
          failureReason: cfStatus.failureReason,
        });
      }
    }
  }

  if (!order) {
    return NextResponse.json(
      { ok: false, error: "Payment order not found.", status: "PENDING" },
      { status: 404 }
    );
  }

  // Mark expired orders cleanly
  if (order.status === "Pending" && Date.now() > new Date(order.expiresAt).getTime()) {
    order =
      updatePaymentOrderStatus({
        orderId: order.orderId,
        status: "Expired",
        failureReason: "Payment session expired. Please retry payment.",
        fallbackOrder,
      }) ?? order;
  }

  return NextResponse.json({
    ok: true,
    orderId: order.orderId,
    applicationId: order.applicationId,
    amountInr: order.amountInr,
    currency: order.currency,
    status: toApiStatus(order.status),
    gatewayMode: order.gatewayMode ?? (cfCfg.configured ? "cashfree" : "upi_direct"),
    transactionId: order.transactionId,
    bankReference: order.utrNumber,
    paymentMethod: order.paymentMethod,
    utrNumber: order.utrNumber,
    upiId: order.upiId,
    paidAt: order.paidAt,
    failureReason: order.failureReason,
  });
}

// POST /api/payments/status: confirm direct UPI UTR / Net Banking / Card reference for a service order
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  const action = String(body.action ?? "confirm").trim();
  const method = String(body.method ?? "UPI").trim() as PaymentOrderMethod;
  const utrNumber = String(body.utrNumber ?? "").replace(/\s+/g, "").trim();
  const upiId = String(body.upiId ?? "").trim();
  const detail = String(body.detail ?? "").trim().slice(0, 80);

  if (!orderId) {
    return NextResponse.json({ ok: false, error: "Missing payment order ID." }, { status: 400 });
  }

  const cookieStore = await cookies();
  const fallbackOrder = verifyOrderCookie(cookieStore.get(SERVICE_ORDER_COOKIE_NAME)?.value);
  let order = getPaymentOrder(orderId);
  if (!order && fallbackOrder && fallbackOrder.orderId === orderId) {
    order = fallbackOrder;
  }

  if (!order) {
    return NextResponse.json({ ok: false, error: "Payment order not found." }, { status: 404 });
  }

  if (action === "cancel") {
    const cancelled = updatePaymentOrderStatus({
      orderId,
      status: "Cancelled",
      failureReason: "Payment cancelled by user.",
      fallbackOrder,
    });
    return NextResponse.json({
      ok: true,
      orderId,
      status: "CANCELLED",
      failureReason: cancelled?.failureReason,
    });
  }

  if (order.status === "Paid") {
    return NextResponse.json({
      ok: true,
      orderId: order.orderId,
      status: "PAID",
      amountInr: order.amountInr,
      transactionId: order.transactionId,
      paymentMethod: order.paymentMethod,
      paidAt: order.paidAt,
      alreadyPaid: true,
    });
  }

  if (method === "UPI ID" && !isValidUpiVpa(upiId)) {
    return NextResponse.json(
      { ok: false, error: "Enter a valid UPI ID (for example: name@okicici or 9876543210@ybl)." },
      { status: 400 }
    );
  }

  if ((method === "UPI" || method === "UPI QR" || method === "UPI ID") && !isValidUtr(utrNumber)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Enter the 12-digit UPI UTR / Transaction Reference Number shown in PhonePe, GPay, Paytm, or Navi after payment.",
      },
      { status: 400 }
    );
  }

  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[randomInt(0, chars.length)];
  }
  const transactionId = utrNumber || `TXN-${code}`;
  const paidAt = new Date().toISOString();

  const updated = updatePaymentOrderStatus({
    orderId,
    status: "Paid",
    paymentMethod: method,
    utrNumber: utrNumber || undefined,
    upiId: upiId || detail || undefined,
    transactionId,
    paidAt,
    fallbackOrder,
  });

  if (!updated) {
    return NextResponse.json({ ok: false, error: "Could not update order status." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    orderId: updated.orderId,
    applicationId: updated.applicationId,
    amountInr: updated.amountInr,
    status: "PAID",
    gatewayMode: updated.gatewayMode ?? "upi_direct",
    transactionId: updated.transactionId,
    paymentMethod: updated.paymentMethod,
    paidAt: updated.paidAt,
  });
}
