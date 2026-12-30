"use client";

import { load } from "@cashfreepayments/cashfree-js";
import type { ApplicationRecord, PaymentMethod } from "@/lib/types";

export type DirectCashfreeResult =
  | {
      status: "paid";
      orderId: string;
      transactionId: string;
      amountInr: number;
      method: PaymentMethod;
      detail: string;
      paidAt: string;
    }
  | {
      status: "pending" | "failed" | "cancelled" | "error";
      orderId?: string;
      message: string;
    };

function normalizeCleanAmount(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Number((Math.round(raw * 100) / 100).toFixed(2));
}

export async function verifyCashfreeOrderStatus(
  orderId: string,
  fallbackAmountInr = 0,
  attempts = 3
): Promise<DirectCashfreeResult> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(
        `/api/payments/status?orderId=${encodeURIComponent(orderId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          status?: "PAID" | "PENDING" | "FAILED" | "CANCELLED" | "EXPIRED";
          transactionId?: string;
          amountInr?: number;
          paymentMethod?: string;
          utrNumber?: string;
          upiId?: string;
          paidAt?: string;
          failureReason?: string;
        };
        if (data.ok && data.status === "PAID") {
          const method: PaymentMethod =
            data.paymentMethod === "Net Banking"
              ? "Net Banking"
              : data.paymentMethod === "Debit/Credit Card"
                ? "Debit/Credit Card"
                : "UPI";
          return {
            status: "paid",
            orderId,
            transactionId: data.transactionId || `CF-${orderId}`,
            amountInr: normalizeCleanAmount(data.amountInr ?? fallbackAmountInr),
            method,
            detail: data.utrNumber
              ? `UPI Ref: ${data.utrNumber}`
              : data.upiId || `Cashfree Order ${orderId}`,
            paidAt: data.paidAt || new Date().toISOString(),
          };
        }
        if (data.status === "FAILED") {
          return {
            status: "failed",
            orderId,
            message: data.failureReason || "Payment failed at the bank. Please try again.",
          };
        }
        if (data.status === "CANCELLED" || data.status === "EXPIRED") {
          return {
            status: "cancelled",
            orderId,
            message: data.failureReason || "Payment was cancelled before completion.",
          };
        }
      }
    } catch {
      // retry transient network hiccup
    }
    if (i < attempts - 1) {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  return {
    status: "pending",
    orderId,
    message: "Payment confirmation is still pending from Cashfree. Check History in a moment.",
  };
}

export async function startDirectCashfreePayment(
  app: ApplicationRecord
): Promise<DirectCashfreeResult> {
  const couponCode = app.formData?.coupon_code?.trim().toUpperCase() || undefined;
  const rawBaseBeforeDiscount = Number(app.formData?.total_before_discount);
  const amountForServer =
    couponCode && Number.isFinite(rawBaseBeforeDiscount) && rawBaseBeforeDiscount > 0
      ? normalizeCleanAmount(rawBaseBeforeDiscount)
      : normalizeCleanAmount(app.fee);
  const cleanAmount = normalizeCleanAmount(app.fee);
  if (amountForServer <= 0) {
    return { status: "error", message: "Invalid payable amount for this service." };
  }

  try {
    const res = await fetch("/api/payments/service-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        applicationId: app.id,
        serviceTitle: app.serviceTitle,
        amountInr: amountForServer,
        couponCode,
        customerPhone: app.customerPhone,
        customerName: app.customerName,
        customerEmail: app.customerEmail,
      }),
      cache: "no-store",
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      orderId?: string;
      gatewayMode?: "cashfree" | "upi_direct";
      cashfreeEnv?: "sandbox" | "production";
      cashfreePaymentSessionId?: string;
      error?: string;
    };

    if (!res.ok || !data.ok || !data.orderId) {
      return {
        status: "error",
        message: data.error || "Failed to create Cashfree payment order. Please try again.",
      };
    }

    if (data.gatewayMode !== "cashfree" || !data.cashfreePaymentSessionId) {
      return {
        status: "error",
        orderId: data.orderId,
        message:
          "Cashfree merchant credentials are not configured in Vercel yet. Add CASHFREE_APP_ID, CASHFREE_SECRET_KEY, and CASHFREE_ENV=production to enable direct Cashfree Checkout.",
      };
    }

    const cashfree = await load({
      mode: data.cashfreeEnv === "sandbox" ? "sandbox" : "production",
    });

    const checkoutResult = await cashfree.checkout({
      paymentSessionId: data.cashfreePaymentSessionId,
      redirectTarget: "_modal",
    });

    if (checkoutResult.error) {
      return {
        status: "cancelled",
        orderId: data.orderId,
        message: checkoutResult.error.message || "Cashfree checkout was cancelled.",
      };
    }

    // Always verify final settlement status from backend Cashfree API
    return await verifyCashfreeOrderStatus(data.orderId, cleanAmount, 3);
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Could not launch Cashfree checkout.",
    };
  }
}
