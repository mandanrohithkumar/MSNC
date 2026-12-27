import { NextResponse } from "next/server";
import { verifyCashfreeWebhookSignature } from "@/lib/server/cashfree";
import { updatePaymentOrderStatus } from "@/lib/server/otp-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const timestamp = request.headers.get("x-webhook-timestamp") ?? "";
  const signature = request.headers.get("x-webhook-signature") ?? "";

  if (!verifyCashfreeWebhookSignature({ rawBody, timestamp, signature })) {
    return NextResponse.json({ ok: false, error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: {
    type?: string;
    data?: {
      order?: { order_id?: string };
      payment?: {
        cf_payment_id?: string | number;
        bank_reference?: string;
        payment_status?: string;
        payment_group?: string;
        payment_time?: string;
        payment_message?: string;
      };
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON webhook payload." }, { status: 400 });
  }

  const orderId = payload.data?.order?.order_id?.trim() ?? "";
  if (!orderId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const payment = payload.data?.payment;
  const eventType = (payload.type ?? "").toUpperCase();
  const paymentStatus = (payment?.payment_status ?? "").toUpperCase();

  if (eventType === "PAYMENT_SUCCESS_WEBHOOK" || paymentStatus === "SUCCESS") {
    updatePaymentOrderStatus({
      orderId,
      status: "Paid",
      paymentMethod: "Cashfree",
      transactionId: payment?.bank_reference || String(payment?.cf_payment_id ?? `CF-${orderId}`),
      paidAt: payment?.payment_time || new Date().toISOString(),
    });
  } else if (eventType === "PAYMENT_FAILED_WEBHOOK" || paymentStatus === "FAILED") {
    updatePaymentOrderStatus({
      orderId,
      status: "Failed",
      failureReason: payment?.payment_message || "Payment failed at bank.",
    });
  } else if (eventType === "PAYMENT_USER_DROPPED_WEBHOOK" || paymentStatus === "USER_DROPPED") {
    updatePaymentOrderStatus({
      orderId,
      status: "Cancelled",
      failureReason: "Payment was cancelled before completion.",
    });
  }

  return NextResponse.json({ ok: true });
}
