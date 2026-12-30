import { createHmac, timingSafeEqual } from "node:crypto";

export interface CashfreeConfig {
  configured: boolean;
  appId: string;
  secretKey: string;
  env: "sandbox" | "production";
  baseUrl: string;
  apiVersion: string;
}

export function getCashfreeConfig(): CashfreeConfig {
  const appId = (process.env.CASHFREE_APP_ID ?? "").trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY ?? "").trim();
  const rawEnv = (process.env.CASHFREE_ENV ?? "").trim().toLowerCase();
  const env: "sandbox" | "production" =
    rawEnv === "sandbox" ? "sandbox" : rawEnv === "production" ? "production" : "production";

  return {
    configured: Boolean(appId && secretKey),
    appId,
    secretKey,
    env,
    baseUrl: env === "sandbox" ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg",
    apiVersion: (process.env.CASHFREE_API_VERSION ?? "2023-08-01").trim(),
  };
}

export interface CashfreeOrderStatusResult {
  ok: boolean;
  orderStatus?: string; // PAID | ACTIVE | EXPIRED | TERMINATED | TERMINATION_REQUESTED
  normalizedStatus?: "Pending" | "Paid" | "Failed" | "Cancelled" | "Expired";
  transactionId?: string;
  cfPaymentId?: string;
  bankReference?: string;
  paymentMethod?: string;
  paidAt?: string;
  failureReason?: string;
}

export function normalizeInrAmount(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0 || value > 100000) return null;
    return Math.round(value * 100) / 100;
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[₹,\s]/g, "").trim();
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
    const parsed = Number.parseFloat(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 100000) return null;
    return Math.round(parsed * 100) / 100;
  }
  return null;
}

export async function createCashfreeOrder(input: {
  orderId: string;
  amountInr: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  orderNote: string;
  returnUrl: string;
  notifyUrl?: string;
}): Promise<{ ok: true; paymentSessionId: string; orderId: string } | { ok: false; error: string }> {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    return { ok: false, error: "Cashfree credentials are not configured." };
  }

  const cleanAmount = normalizeInrAmount(input.amountInr);
  if (cleanAmount === null) {
    return { ok: false, error: "Invalid order amount. Must be a positive INR value (max 2 decimals)." };
  }

  const safePhone = input.customerPhone.replace(/\D/g, "").slice(-10) || "9999999999";
  const safeEmail = input.customerEmail.includes("@")
    ? input.customerEmail.trim()
    : `${safePhone}@msncommunications.com`;

  try {
    const res = await fetch(`${cfg.baseUrl}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-version": cfg.apiVersion,
        "x-client-id": cfg.appId,
        "x-client-secret": cfg.secretKey,
      },
      body: JSON.stringify({
        order_id: input.orderId,
        order_amount: Number(cleanAmount.toFixed(2)),
        order_currency: "INR",
        order_note: input.orderNote.slice(0, 120),
        customer_details: {
          customer_id: input.customerId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || `CUST-${safePhone}`,
          customer_name: input.customerName.trim().slice(0, 80) || "Citizen",
          customer_email: safeEmail,
          customer_phone: safePhone,
        },
        order_meta: {
          return_url: input.returnUrl,
          ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
        },
      }),
      cache: "no-store",
    });

    const data = (await res.json().catch(() => ({}))) as {
      order_id?: string;
      payment_session_id?: string;
      message?: string;
    };

    if (!res.ok || !data.payment_session_id) {
      return {
        ok: false,
        error: data.message || `Cashfree order creation failed (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      orderId: data.order_id || input.orderId,
      paymentSessionId: data.payment_session_id,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error contacting Cashfree.",
    };
  }
}

export async function fetchCashfreeOrderStatus(orderId: string): Promise<CashfreeOrderStatusResult> {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) return { ok: false };

  try {
    const orderRes = await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
      method: "GET",
      headers: {
        "x-api-version": cfg.apiVersion,
        "x-client-id": cfg.appId,
        "x-client-secret": cfg.secretKey,
      },
      cache: "no-store",
    });

    if (!orderRes.ok) return { ok: false };

    const orderData = (await orderRes.json().catch(() => ({}))) as {
      order_status?: string;
    };
    const rawOrderStatus = (orderData.order_status ?? "").toUpperCase();

    if (rawOrderStatus === "PAID") {
      // Fetch latest successful payment entry for real transaction ID, UTR & method
      let transactionId: string | undefined;
      let cfPaymentId: string | undefined;
      let bankReference: string | undefined;
      let paymentMethod: string | undefined;
      let paidAt: string | undefined;
      try {
        const payRes = await fetch(
          `${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/payments`,
          {
            method: "GET",
            headers: {
              "x-api-version": cfg.apiVersion,
              "x-client-id": cfg.appId,
              "x-client-secret": cfg.secretKey,
            },
            cache: "no-store",
          }
        );
        if (payRes.ok) {
          const payments = (await payRes.json().catch(() => [])) as Array<{
            payment_status?: string;
            cf_payment_id?: string | number;
            bank_reference?: string;
            payment_group?: string;
            payment_completion_time?: string;
          }>;
          const success = payments.find((p) => (p.payment_status ?? "").toUpperCase() === "SUCCESS");
          if (success) {
            cfPaymentId = success.cf_payment_id ? String(success.cf_payment_id) : undefined;
            bankReference = success.bank_reference?.trim() || undefined;
            transactionId = bankReference || cfPaymentId;
            paymentMethod = success.payment_group || "UPI";
            paidAt = success.payment_completion_time || new Date().toISOString();
          }
        }
      } catch {
        // leave metadata fallback
      }

      return {
        ok: true,
        orderStatus: rawOrderStatus,
        normalizedStatus: "Paid",
        transactionId: transactionId || `CF-${orderId}`,
        cfPaymentId,
        bankReference,
        paymentMethod: paymentMethod || "Cashfree",
        paidAt: paidAt || new Date().toISOString(),
      };
    }

    if (rawOrderStatus === "EXPIRED") {
      return {
        ok: true,
        orderStatus: rawOrderStatus,
        normalizedStatus: "Expired",
        failureReason: "Payment session expired. Please retry payment.",
      };
    }

    if (rawOrderStatus === "TERMINATED" || rawOrderStatus === "TERMINATION_REQUESTED") {
      return {
        ok: true,
        orderStatus: rawOrderStatus,
        normalizedStatus: "Cancelled",
        failureReason: "Payment was cancelled.",
      };
    }

    // Check latest payment attempt for immediate FAILED / USER_DROPPED feedback while order is ACTIVE
    try {
      const payRes = await fetch(
        `${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/payments`,
        {
          method: "GET",
          headers: {
            "x-api-version": cfg.apiVersion,
            "x-client-id": cfg.appId,
            "x-client-secret": cfg.secretKey,
          },
          cache: "no-store",
        }
      );
      if (payRes.ok) {
        const payments = (await payRes.json().catch(() => [])) as Array<{
          payment_status?: string;
          payment_message?: string;
        }>;
        if (Array.isArray(payments) && payments.length > 0) {
          const latestStatus = (payments[0].payment_status ?? "").toUpperCase();
          if (latestStatus === "FAILED") {
            return {
              ok: true,
              orderStatus: latestStatus,
              normalizedStatus: "Failed",
              failureReason: payments[0].payment_message || "Payment failed. Please retry.",
            };
          }
          if (latestStatus === "USER_DROPPED" || latestStatus === "CANCELLED") {
            return {
              ok: true,
              orderStatus: latestStatus,
              normalizedStatus: "Cancelled",
              failureReason: "Payment was cancelled before completion.",
            };
          }
        }
      }
    } catch {
      // stay pending
    }

    return {
      ok: true,
      orderStatus: rawOrderStatus || "ACTIVE",
      normalizedStatus: "Pending",
    };
  } catch {
    return { ok: false };
  }
}

export function verifyCashfreeWebhookSignature(input: {
  rawBody: string;
  timestamp: string;
  signature: string;
}): boolean {
  const cfg = getCashfreeConfig();
  if (!cfg.configured || !input.timestamp || !input.signature) return false;
  try {
    const expected = createHmac("sha256", cfg.secretKey)
      .update(`${input.timestamp}${input.rawBody}`)
      .digest("base64");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(input.signature.trim(), "utf8");
    if (a.length !== b.length || a.length === 0) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
