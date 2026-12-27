"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { load } from "@cashfreepayments/cashfree-js";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { BANK_OPTIONS, CENTER_SUPPORT, formatDateTime, formatINR } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { ApplicationRecord, PaymentMethod, TransactionRecord } from "@/lib/types";
import { ModalShell } from "../modals/modal-shell";

interface PaymentModalProps {
  application: ApplicationRecord | null;
  initialOrderId?: string | null;
  onClose: () => void;
  onSuccessReceipt: (txn: TransactionRecord) => void;
}

type PaymentPhase = "checkout" | "pending" | "paid" | "failed" | "cancelled";

interface ActiveOrderState {
  orderId: string;
  amountInr: number;
  merchantVpa: string;
  merchantName: string;
  qrPayload: string;
  gatewayMode: "cashfree" | "upi_direct";
  cashfreeConfigured: boolean;
  cashfreeEnv?: "sandbox" | "production";
  cashfreePaymentSessionId?: string;
}

interface VerifiedPaymentInfo {
  orderId: string;
  transactionId: string;
  amountInr: number;
  method: PaymentMethod;
  detail: string;
  paidAt: string;
}

function isMobileOrTabletDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  if (/iPhone|iPod|iPad|Android/i.test(ua)) return true;
  if (platform === "MacIntel" && maxTouchPoints > 1) return true;
  return window.matchMedia("(max-width: 1024px) and (pointer: coarse)").matches;
}

function normalizeCleanAmount(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Number((Math.round(raw * 100) / 100).toFixed(2));
}

const MemoizedQrBox = memo(function MemoizedQrBox({
  value,
  isGenerating,
  errorText,
  onRetry,
}: {
  value: string;
  isGenerating: boolean;
  errorText?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="mx-auto flex items-center justify-center rounded-[12px] bg-white p-3 shadow-md"
      style={{ width: "220px", height: "220px", aspectRatio: "1 / 1" }}
    >
      {value ? (
        <QRCodeSVG value={value} size={196} level="M" includeMargin={false} />
      ) : isGenerating ? (
        <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-[11px] font-medium">Generating QR code...</span>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 px-3 text-center text-slate-600">
          <XCircle className="h-7 w-7 text-rose-500" />
          <span className="text-[11px] leading-snug text-rose-600">
            {errorText || "Could not load QR code."}
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-1 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-700"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
});

export function PaymentModal({
  application,
  initialOrderId = null,
  onClose,
  onSuccessReceipt,
}: PaymentModalProps) {
  const { recordPayment, pushToast } = usePortal();
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [selectedBank, setSelectedBank] = useState(BANK_OPTIONS[0]);
  const [upiIdInput, setUpiIdInput] = useState("");
  const [utrInput, setUtrInput] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");

  const [order, setOrder] = useState<ActiveOrderState | null>(null);
  // Strictly decoupled states: initial order/QR creation vs background status polling
  const [isGeneratingQR, setIsGeneratingQR] = useState(false);
  const [launchingGateway, setLaunchingGateway] = useState(false);
  const [phase, setPhase] = useState<PaymentPhase>("checkout");
  const [verifiedInfo, setVerifiedInfo] = useState<VerifiedPaymentInfo | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [copiedVpa, setCopiedVpa] = useState(false);

  const recordedTxnRef = useRef<TransactionRecord | null>(null);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  // One-shot guard: guarantees order & QR are generated strictly ONCE per modal open
  const hasInitializedOrderRef = useRef<string | null>(null);
  const applicationRef = useRef<ApplicationRecord | null>(application);
  applicationRef.current = application;

  useEffect(() => {
    setIsTouchDevice(isMobileOrTabletDevice());
  }, []);

  const createOrderForApp = useCallback(async (app: ApplicationRecord) => {
    setIsGeneratingQR(true);
    setError("");
    setStatusMessage("");
    setPhase("checkout");
    setVerifiedInfo(null);
    recordedTxnRef.current = null;

    const cleanAmount = normalizeCleanAmount(app.fee);
    if (cleanAmount <= 0) {
      setIsGeneratingQR(false);
      setError("Invalid payable amount for this service.");
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch("/api/payments/service-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: app.id,
          serviceTitle: app.serviceTitle,
          amountInr: cleanAmount,
          customerPhone: app.customerPhone,
          customerName: app.customerName,
          customerEmail: app.customerEmail,
        }),
        cache: "no-store",
        signal: controller.signal,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        orderId?: string;
        amountInr?: number;
        merchantVpa?: string;
        merchantName?: string;
        upiUri?: string;
        gatewayMode?: "cashfree" | "upi_direct";
        cashfreeConfigured?: boolean;
        cashfreeEnv?: "sandbox" | "production";
        cashfreePaymentSessionId?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.orderId) {
        setError(data.error || "Could not create a verified payment order. Please retry.");
        return;
      }

      setOrder({
        orderId: data.orderId,
        amountInr: normalizeCleanAmount(data.amountInr ?? cleanAmount),
        merchantVpa: data.merchantVpa ?? CENTER_SUPPORT.upiId,
        merchantName: data.merchantName ?? "MSN COMMUNICATIONS",
        qrPayload: data.upiUri ?? "",
        gatewayMode: data.gatewayMode ?? "upi_direct",
        cashfreeConfigured: Boolean(data.cashfreeConfigured),
        cashfreeEnv: data.cashfreeEnv,
        cashfreePaymentSessionId: data.cashfreePaymentSessionId,
      });
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === "AbortError";
      setError(
        isTimeout
          ? "Order creation timed out. Please tap Retry."
          : "Network error while creating payment order. Please retry."
      );
    } finally {
      window.clearTimeout(timeoutId);
      setIsGeneratingQR(false);
    }
  }, []);

  // Finalize & persist verified payment once (never double-charge or double-record)
  const finalizePaidState = useCallback(
    (info: VerifiedPaymentInfo) => {
      setVerifiedInfo(info);
      setPhase("paid");
      setIsCheckingStatus(false);
      setLaunchingGateway(false);
      setError("");
      setStatusMessage("");

      const currentApp = applicationRef.current;
      if (!recordedTxnRef.current && currentApp) {
        const txn = recordPayment({
          applicationId: currentApp.id,
          method: info.method,
          detail: info.detail,
        });
        if (txn) {
          recordedTxnRef.current = txn;
        }
      }
    },
    [recordPayment]
  );

  // Live backend status verification (never touches isGeneratingQR or clears qrPayload)
  const checkOrderStatus = useCallback(
    async (orderIdOverride?: string, manual = false) => {
      const targetOrderId = orderIdOverride ?? order?.orderId;
      if (!targetOrderId || phase === "paid") return;
      if (manual) setIsCheckingStatus(true);
      try {
        const res = await fetch(
          `/api/payments/status?orderId=${encodeURIComponent(targetOrderId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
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
        if (!data.ok || !data.status) return;

        if (data.status === "PAID") {
          const resolvedMethod: PaymentMethod =
            data.paymentMethod === "Net Banking"
              ? "Net Banking"
              : data.paymentMethod === "Debit/Credit Card"
                ? "Debit/Credit Card"
                : "UPI";
          finalizePaidState({
            orderId: targetOrderId,
            transactionId: data.transactionId || `TXN-${targetOrderId}`,
            amountInr: normalizeCleanAmount(
              data.amountInr ?? order?.amountInr ?? applicationRef.current?.fee ?? 0
            ),
            method: resolvedMethod,
            detail: data.utrNumber
              ? `UPI Ref: ${data.utrNumber}`
              : data.upiId || order?.merchantVpa || CENTER_SUPPORT.upiId,
            paidAt: data.paidAt || new Date().toISOString(),
          });
        } else if (data.status === "FAILED") {
          setPhase("failed");
          setError(data.failureReason || "Payment failed at the bank. Please retry.");
        } else if (data.status === "CANCELLED" || data.status === "EXPIRED") {
          setPhase("cancelled");
          setError(data.failureReason || "Payment was cancelled or expired. Please retry.");
        } else if (manual) {
          setStatusMessage(
            order?.gatewayMode === "cashfree"
              ? "Payment still pending confirmation from Cashfree. Keep waiting or retry."
              : "Order is awaiting verification. Once paid, enter your 12-digit UTR below."
          );
        }
      } catch {
        // transient network error; keep polling silently
      } finally {
        if (manual) setIsCheckingStatus(false);
      }
    },
    [order, phase, finalizePaidState]
  );

  const checkOrderStatusRef = useRef(checkOrderStatus);
  checkOrderStatusRef.current = checkOrderStatus;

  const activeAppId = application?.id ?? null;

  // Strictly ONE order & QR generation per modal open — zero dependency on order / polling / checkOrderStatus
  useEffect(() => {
    if (!activeAppId) {
      hasInitializedOrderRef.current = null;
      setOrder(null);
      setIsGeneratingQR(false);
      setIsCheckingStatus(false);
      setPhase("checkout");
      setVerifiedInfo(null);
      setError("");
      setStatusMessage("");
      setUtrInput("");
      setUpiIdInput("");
      recordedTxnRef.current = null;
      return;
    }

    const initKey = `${activeAppId}:${initialOrderId ?? "new"}`;
    if (hasInitializedOrderRef.current === initKey) {
      return;
    }
    hasInitializedOrderRef.current = initKey;

    const currentApp = applicationRef.current;
    if (!currentApp) return;

    if (initialOrderId) {
      setOrder({
        orderId: initialOrderId,
        amountInr: normalizeCleanAmount(currentApp.fee),
        merchantVpa: CENTER_SUPPORT.upiId,
        merchantName: "MSN COMMUNICATIONS",
        qrPayload: "",
        gatewayMode: "cashfree",
        cashfreeConfigured: true,
      });
      setIsGeneratingQR(false);
      setPhase("pending");
      setStatusMessage("Verifying payment status with Cashfree...");
      void checkOrderStatusRef.current(initialOrderId, true);
      return;
    }

    void createOrderForApp(currentApp);
  }, [activeAppId, initialOrderId, createOrderForApp]);

  // Real-time polling + visibilitychange check while pending
  useEffect(() => {
    if (!application || !order || phase !== "pending") return;

    const intervalId = window.setInterval(() => {
      void checkOrderStatus(order.orderId, false);
    }, 2500);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkOrderStatus(order.orderId, true);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [application, order, phase, checkOrderStatus]);

  const merchantVpa = order?.merchantVpa ?? CENTER_SUPPORT.upiId;
  const amountInr = normalizeCleanAmount(order?.amountInr ?? application?.fee ?? 0);
  const stableOrderId = order?.orderId ?? "";
  const stableQrPayload = useMemo(() => {
    if (!stableOrderId || !application) return "";
    if (order?.qrPayload) return order.qrPayload;
    return `upi://pay?pa=${encodeURIComponent(merchantVpa)}&pn=${encodeURIComponent(
      "MSN COMMUNICATIONS"
    )}&am=${amountInr.toFixed(2)}&cu=INR&tr=${encodeURIComponent(
      stableOrderId
    )}&tn=${encodeURIComponent(`${application.serviceTitle} - ${stableOrderId}`)}`;
  }, [stableOrderId, order?.qrPayload, merchantVpa, amountInr, application?.serviceTitle]);

  if (!application) return null;

  // Official Cashfree Verified Merchant Checkout (replaces all raw unsigned UPI deep links)
  const handleLaunchCashfreeCheckout = async () => {
    if (!order?.cashfreePaymentSessionId) {
      setError("Cashfree payment session is unavailable. Please retry creating the order.");
      return;
    }

    setError("");
    setStatusMessage("");
    setLaunchingGateway(true);

    try {
      const cashfree = await load({
        mode: order.cashfreeEnv === "sandbox" ? "sandbox" : "production",
      });
      setPhase("pending");
      setStatusMessage("Complete payment in the verified Cashfree checkout window...");

      const result = await cashfree.checkout({
        paymentSessionId: order.cashfreePaymentSessionId,
        redirectTarget: "_modal",
      });

      if (result.error) {
        setPhase("checkout");
        setStatusMessage("");
        setError(result.error.message || "Payment checkout was closed or could not open.");
        return;
      }

      // Immediately verify actual bank status from Cashfree backend API — never trust client callback alone!
      await checkOrderStatus(order.orderId, true);
    } catch (err) {
      setPhase("checkout");
      setError(
        err instanceof Error ? err.message : "Failed to initialize Cashfree Checkout SDK."
      );
    } finally {
      setLaunchingGateway(false);
    }
  };

  const handleCopyVpa = () => {
    void navigator.clipboard?.writeText(merchantVpa);
    setCopiedVpa(true);
    pushToast("UPI ID Copied", merchantVpa, "success");
    window.setTimeout(() => setCopiedVpa(false), 1800);
  };

  const handleDownloadQr = () => {
    const svgEl = qrContainerRef.current?.querySelector("svg");
    if (!svgEl) return;
    const svgData = new XMLSerializer().serializeToString(svgEl);
    const canvas = document.createElement("canvas");
    const size = 512;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, 24, 24, size - 48, size - 48);
      const link = document.createElement("a");
      link.download = `MSN-UPI-${order?.orderId ?? application.id}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgData)))}`;
  };

  const handleConfirmFallbackPayment = async () => {
    setError("");
    if (!order) return;

    let apiMethod: "UPI" | "UPI QR" | "UPI ID" | "Net Banking" | "Debit/Credit Card" = "UPI";
    let detail = merchantVpa;
    const cleanUtr = utrInput.replace(/\s+/g, "").trim();

    if (method === "UPI") {
      apiMethod = upiIdInput.trim() ? "UPI ID" : "UPI QR";
      if (upiIdInput.trim() && !/^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/.test(upiIdInput.trim())) {
        setError("Enter a valid UPI ID (e.g., name@okicici or 9876543210@ybl).");
        return;
      }
      if (!/^[A-Za-z0-9]{10,22}$/.test(cleanUtr)) {
        setError(
          "Enter the 12-digit UPI UTR / Transaction Reference Number shown after completing payment."
        );
        return;
      }
      detail = `UPI Ref: ${cleanUtr}`;
    } else if (method === "Net Banking") {
      apiMethod = "Net Banking";
      detail = selectedBank;
    } else if (method === "Debit/Credit Card") {
      const digits = cardNumber.replace(/\D/g, "");
      if (digits.length < 12) {
        setError("Enter a valid card number (at least 12 digits).");
        return;
      }
      if (!cardName.trim()) {
        setError("Enter the cardholder name.");
        return;
      }
      apiMethod = "Debit/Credit Card";
      detail = `Card ending •••• ${digits.slice(-4)}`;
    }

    setIsCheckingStatus(true);
    try {
      const res = await fetch("/api/payments/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.orderId,
          action: "confirm",
          method: apiMethod,
          utrNumber: cleanUtr || undefined,
          upiId: upiIdInput.trim() || undefined,
          detail,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        status?: string;
        transactionId?: string;
        amountInr?: number;
        paidAt?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || data.status !== "PAID") {
        setError(data.error || "Payment verification failed. Please check details and retry.");
        return;
      }

      finalizePaidState({
        orderId: order.orderId,
        transactionId: data.transactionId || cleanUtr || `TXN-${order.orderId}`,
        amountInr: normalizeCleanAmount(data.amountInr ?? amountInr),
        method,
        detail,
        paidAt: data.paidAt || new Date().toISOString(),
      });
    } catch {
      setError("Network error while verifying payment. Please try again.");
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const handleRetryPayment = () => {
    hasInitializedOrderRef.current = null;
    setOrder(null);
    setError("");
    setStatusMessage("");
    setUtrInput("");
    if (application) {
      hasInitializedOrderRef.current = `${application.id}:retry:${Date.now()}`;
      void createOrderForApp(application);
    }
  };

  const handleDoneAfterPayment = () => {
    const txn = recordedTxnRef.current;
    onClose();
    if (txn) onSuccessReceipt(txn);
  };

  const isCashfreeLive = Boolean(order?.gatewayMode === "cashfree" && order?.cashfreePaymentSessionId);

  return (
    <ModalShell
      open={Boolean(application)}
      onClose={onClose}
      title={phase === "paid" ? "Payment Confirmed" : "MSN Payment Gateway"}
      subtitle={
        phase === "paid"
          ? `${application.serviceTitle} (${application.id})`
          : `Paying for ${application.serviceTitle} (${application.id})`
      }
      maxWidthClass="max-w-lg"
    >
      {/* ───────── PAID STATE: Animated Green Checkmark Confirmation ───────── */}
      {phase === "paid" && verifiedInfo && (
        <div className="space-y-4 py-2 text-center">
          <div className="payment-check-pop mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-4 ring-emerald-500/25">
            <CheckCircle2 className="h-12 w-12" />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-emerald-500">Payment Successful</h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Verified and locked so you will never be charged twice.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-4 text-left text-xs">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Amount Paid
              </span>
              <p className="mt-0.5 text-lg font-extrabold text-[var(--text-primary)]">
                {formatINR(verifiedInfo.amountInr)}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Method
              </span>
              <p className="mt-0.5 font-bold text-[var(--text-primary)]">{verifiedInfo.method}</p>
            </div>
            <div className="col-span-2 border-t border-[var(--border-subtle)] pt-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Transaction / Reference ID
              </span>
              <p className="mt-0.5 break-all font-mono text-xs font-bold text-emerald-500">
                {verifiedInfo.transactionId}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Order ID
              </span>
              <p className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">
                {verifiedInfo.orderId}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Timestamp
              </span>
              <p className="mt-0.5 font-medium text-[var(--text-secondary)]">
                {formatDateTime(verifiedInfo.paidAt)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDoneAfterPayment}
            className="portal-btn-primary w-full !py-3 text-sm font-bold"
          >
            <Check className="h-4 w-4" />
            Payment Saved · View Receipt &amp; Continue
          </button>
        </div>
      )}

      {/* ───────── FAILED / CANCELLED STATE ───────── */}
      {(phase === "failed" || phase === "cancelled") && (
        <div className="space-y-4 py-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-500/15 text-rose-500 ring-2 ring-rose-500/30">
            <XCircle className="h-9 w-9" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold text-rose-500">
              {phase === "failed" ? "Payment Failed" : "Payment Cancelled"}
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {error || "The transaction did not complete. No amount was recorded."}
            </p>
          </div>
          <div className="flex gap-2.5">
            <button type="button" onClick={onClose} className="portal-btn-secondary flex-1">
              Close
            </button>
            <button type="button" onClick={handleRetryPayment} className="portal-btn-primary flex-1">
              <RefreshCw className="h-4 w-4" />
              Retry Payment
            </button>
          </div>
        </div>
      )}

      {/* ───────── CHECKOUT / PENDING STATE ───────── */}
      {(phase === "checkout" || phase === "pending") && (
        <>
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-500">
                Payable Amount
              </p>
              <p className="text-2xl font-extrabold text-[var(--text-primary)]">
                {formatINR(amountInr)}
              </p>
            </div>
            <div className="text-right text-[11px] text-[var(--text-secondary)]">
              <p className="font-mono font-semibold text-sky-400">
                {order?.orderId ?? application.id}
              </p>
              <p>
                {isCashfreeLive
                  ? `Verified Cashfree (${order?.cashfreeEnv === "sandbox" ? "Sandbox" : "Live"})`
                  : isTouchDevice
                    ? "Mobile / Tablet Checkout"
                    : "Desktop Checkout"}
              </p>
            </div>
          </div>

          {/* Pending verification spinner */}
          {phase === "pending" && (
            <div className="mb-4 rounded-2xl border border-sky-500/35 bg-sky-500/10 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sky-600 dark:text-sky-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying payment...</span>
                </div>
                <button
                  type="button"
                  onClick={() => void checkOrderStatus(order?.orderId, true)}
                  disabled={isCheckingStatus}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-sky-500/30 bg-[var(--bg-surface-strong)] px-2.5 text-[11px] font-bold text-sky-600 dark:text-sky-300"
                >
                  <RefreshCw className={`h-3 w-3 ${isCheckingStatus ? "animate-spin" : ""}`} />
                  Check Status
                </button>
              </div>
              {statusMessage && (
                <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">{statusMessage}</p>
              )}
            </div>
          )}

          {/* Desktop/Laptop: Verified Cashfree CTA banner */}
          {!isTouchDevice && isCashfreeLive && (
            <div className="mb-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-center">
              <p className="flex items-center justify-center gap-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                Verified Merchant Checkout (Cashfree)
              </p>
              <button
                type="button"
                onClick={() => void handleLaunchCashfreeCheckout()}
                disabled={launchingGateway || isGeneratingQR}
                className="portal-btn-primary mt-2.5 w-full !py-2.5 text-sm font-bold"
              >
                {launchingGateway ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Opening Verified Checkout...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Pay {formatINR(amountInr)} via Cashfree (UPI / Cards / Net Banking)
                  </>
                )}
              </button>
            </div>
          )}

          {/* Honest Notice When Cashfree Credentials Are Not Yet Added in Vercel */}
          {!isGeneratingQR && order && !isCashfreeLive && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-left text-[11px] text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <p className="font-bold">
                  Cashfree Merchant Gateway Not Yet Connected (Unsigned UPI Links Disabled)
                </p>
                <p className="mt-0.5 leading-relaxed opacity-90">
                  Direct <code className="font-mono">upi://</code> / <code className="font-mono">phonepe://</code>{" "}
                  links are disabled because PhonePe &amp; Google Pay decline unsigned personal links
                  for security reasons. Add{" "}
                  <code className="font-mono font-bold">CASHFREE_APP_ID</code>,{" "}
                  <code className="font-mono font-bold">CASHFREE_SECRET_KEY</code>, and{" "}
                  <code className="font-mono font-bold">CASHFREE_ENV=production</code> in Vercel to
                  activate verified merchant UPI Intent checkout automatically.
                </p>
              </div>
            </div>
          )}

          {/* Seamless Fallback Tabs: QR / UPI ID, Net Banking, Card */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: "UPI",
                  label: isTouchDevice && isCashfreeLive ? "UPI Apps / QR" : "QR / UPI ID",
                  icon: isTouchDevice && isCashfreeLive ? (
                    <Smartphone className="h-4 w-4" />
                  ) : (
                    <QrCode className="h-4 w-4" />
                  ),
                },
                { id: "Net Banking", label: "Net Banking", icon: <Building2 className="h-4 w-4" /> },
                {
                  id: "Debit/Credit Card",
                  label: "Card",
                  icon: <CreditCard className="h-4 w-4" />,
                },
              ] as Array<{ id: PaymentMethod; label: string; icon: React.ReactNode }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMethod(item.id);
                  setError("");
                }}
                className={`flex flex-col items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  method === item.id
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-sky-500/40"
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
            {method === "UPI" && (
              <div className="flex flex-col items-center space-y-3 text-center">
                {/* Mobile / Tablet WITH Verified Cashfree UPI Apps: Apps FIRST, OR divider, Static QR BELOW */}
                {isTouchDevice && isCashfreeLive && (
                  <>
                    <div className="w-full space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                      <p className="flex items-center justify-center gap-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-300">
                        <ShieldCheck className="h-4 w-4" />
                        Pay Directly via Verified UPI Apps
                      </p>
                      <div className="grid grid-cols-3 gap-2 text-[11px] font-bold text-[var(--text-primary)]">
                        <div className="flex flex-col items-center gap-1 rounded-lg border border-[#5f259f]/30 bg-[#5f259f]/10 py-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#5f259f] text-[10px] font-extrabold text-white">
                            Pe
                          </span>
                          <span>PhonePe</span>
                        </div>
                        <div className="flex flex-col items-center gap-1 rounded-lg border border-[#4285F4]/30 bg-[#4285F4]/10 py-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-[#4285F4] ring-1 ring-slate-200">
                            G
                          </span>
                          <span>GPay</span>
                        </div>
                        <div className="flex flex-col items-center gap-1 rounded-lg border border-[#00BAF2]/30 bg-[#00BAF2]/10 py-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#002970] text-[9px] font-extrabold text-[#00BAF2]">
                            Pay
                          </span>
                          <span>Paytm</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleLaunchCashfreeCheckout()}
                        disabled={launchingGateway || isGeneratingQR}
                        className="portal-btn-primary w-full !py-2.5 text-sm font-bold"
                      >
                        {launchingGateway ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Opening Verified UPI Apps...
                          </>
                        ) : (
                          <>
                            <Smartphone className="h-4 w-4" />
                            Pay {formatINR(amountInr)} Securely
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex w-full items-center gap-3 py-0.5">
                      <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        OR scan QR code
                      </span>
                      <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                    </div>
                  </>
                )}

                {/* Stable, memoized 220x220 QR Code (never regenerates/flickers during polling) */}
                <div ref={qrContainerRef}>
                  <MemoizedQrBox
                    value={stableQrPayload}
                    isGenerating={isGeneratingQR}
                    errorText={error}
                    onRetry={handleRetryPayment}
                  />
                </div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Scan QR Code with PhonePe, Google Pay, Paytm, or BHIM
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyVpa}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface-strong)] px-3 py-1.5 font-mono text-xs text-emerald-500 transition hover:opacity-85"
                    title="Copy merchant UPI ID"
                  >
                    <span>{merchantVpa}</span>
                    {copiedVpa ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    className="portal-btn-secondary !min-h-[32px] !px-3 !py-1 !text-[11px]"
                  >
                    Save QR Image
                  </button>
                </div>

                {!isCashfreeLive && (
                  <div className="w-full space-y-2.5 border-t border-[var(--border-subtle)] pt-3 text-left">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Your UPI ID (optional)
                      </label>
                      <input
                        value={upiIdInput}
                        onChange={(e) => setUpiIdInput(e.target.value)}
                        placeholder="yourname@okicici / 9876543210@ybl"
                        className="portal-input !py-2 !text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[var(--text-primary)]">
                        12-Digit UTR / Transaction Reference Number
                      </label>
                      <input
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value.replace(/\s+/g, ""))}
                        placeholder="e.g. 436128904512"
                        maxLength={22}
                        className="portal-input !py-2 font-mono !text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {method === "Net Banking" && (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Select Your Bank
                </label>
                <select
                  value={selectedBank}
                  onChange={(e) => setSelectedBank(e.target.value)}
                  className="portal-input"
                >
                  {BANK_OPTIONS.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {isCashfreeLive
                    ? "Use the Pay Securely button above for live Net Banking via Cashfree."
                    : "Manual bank fallback records payment after verification."}
                </p>
              </div>
            )}

            {method === "Debit/Credit Card" && (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    Card Number
                  </label>
                  <input
                    inputMode="numeric"
                    maxLength={19}
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value.replace(/[^\d\s]/g, ""))}
                    placeholder="4532 8910 2345 6789"
                    className="portal-input font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    Cardholder Name
                  </label>
                  <input
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="Name printed on card"
                    className="portal-input"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Expiry (MM/YY)
                    </label>
                    <input
                      maxLength={5}
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                      placeholder="09/29"
                      className="portal-input font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      CVV
                    </label>
                    <input
                      type="password"
                      maxLength={4}
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value.replace(/\D/g, ""))}
                      placeholder="•••"
                      className="portal-input font-mono"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              {isCashfreeLive
                ? "Verified Cashfree Merchant Checkout"
                : "No unsigned UPI deep links"}
            </span>
            {isCashfreeLive ? (
              <button
                type="button"
                onClick={() => void checkOrderStatus(order?.orderId, true)}
                disabled={isCheckingStatus || isGeneratingQR}
                className="portal-btn-secondary !px-4 !py-2 text-xs font-bold"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCheckingStatus ? "animate-spin" : ""}`} />
                Check Payment Status
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConfirmFallbackPayment()}
                disabled={isCheckingStatus || isGeneratingQR || !order}
                className="portal-btn-primary !px-5 !py-2.5"
              >
                {isCheckingStatus ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    {method === "UPI" ? "Verify UTR & Confirm" : `Confirm ${formatINR(amountInr)}`}
                  </>
                )}
              </button>
            )}
          </div>
        </>
      )}
    </ModalShell>
  );
}
