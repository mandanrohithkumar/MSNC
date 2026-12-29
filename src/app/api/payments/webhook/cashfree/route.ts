import { NextResponse } from "next/server";
import { verifyCashfreeWebhookSignature } from "@/lib/server/cashfree";
import { getPaymentOrder, updatePaymentOrderStatus } from "@/lib/server/otp-store";
import { upsertTransactionAsync } from "@/lib/server/transaction-store";
import type { PaymentMethod } from "@/lib/types";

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
  const rawGroup = (payment?.payment_group ?? "").toLowerCase();
  const normalizedMethod: PaymentMethod = rawGroup.includes("net")
    ? "Net Banking"
    : rawGroup.includes("card")
      ? "Debit/Credit Card"
      : "UPI";
  const txnId = payment?.bank_reference || String(payment?.cf_payment_id ?? `CF-${orderId}`);
  const paidAt = payment?.payment_time || new Date().toISOString();
  const existingOrder = getPaymentOrder(orderId);

  if (eventType === "PAYMENT_SUCCESS_WEBHOOK" || paymentStatus === "SUCCESS") {
    const updated = updatePaymentOrderStatus({
      orderId,
      status: "Paid",
      paymentMethod: "Cashfree",
      transactionId: txnId,
      paidAt,
    });
    const orderRef = updated ?? existingOrder;
    await upsertTransactionAsync({
      id: txnId,
      orderId,
      applicationId: orderRef?.applicationId ?? orderId,
      serviceTitle: orderRef?.serviceTitle ?? "Portal Service",
      customerId: orderRef?.phone ? `CUST-${orderRef.phone}` : "",
      customerName: "Customer",
      customerPhone: orderRef?.phone ?? "",
      amount: orderRef?.amountInr ?? 0,
      method: normalizedMethod,
      detail: `Cashfree Order ${orderId}`,
      status: "Success",
      createdAt: paidAt,
    });
  } else if (eventType === "PAYMENT_FAILED_WEBHOOK" || paymentStatus === "FAILED") {
    const reason = payment?.payment_message || "Payment failed at bank.";
    const updated = updatePaymentOrderStatus({
      orderId,
      status: "Failed",
      failureReason: reason,
    });
    const orderRef = updated ?? existingOrder;
    await upsertTransactionAsync({
      id: txnId,
      orderId,
      applicationId: orderRef?.applicationId ?? orderId,
      serviceTitle: orderRef?.serviceTitle ?? "Portal Service",
      customerId: orderRef?.phone ? `CUST-${orderRef.phone}` : "",
      customerName: "Customer",
      customerPhone: orderRef?.phone ?? "",
      amount: orderRef?.amountInr ?? 0,
      method: normalizedMethod,
      detail: reason,
      status: "Failed",
      createdAt: paidAt,
    });
  } else if (eventType === "PAYMENT_USER_DROPPED_WEBHOOK" || paymentStatus === "USER_DROPPED") {
    const reason = "Payment was cancelled before completion.";
    const updated = updatePaymentOrderStatus({
      orderId,
      status: "Cancelled",
      failureReason: reason,
    });
    const orderRef = updated ?? existingOrder;
    await upsertTransactionAsync({
      id: txnId,
      orderId,
      applicationId: orderRef?.applicationId ?? orderId,
      serviceTitle: orderRef?.serviceTitle ?? "Portal Service",
      customerId: orderRef?.phone ? `CUST-${orderRef.phone}` : "",
      customerName: "Customer",
      customerPhone: orderRef?.phone ?? "",
      amount: orderRef?.amountInr ?? 0,
      method: normalizedMethod,
      detail: reason,
      status: "Failed",
      createdAt: paidAt,
    });
  }

  return NextResponse.json({ ok: true });
}
