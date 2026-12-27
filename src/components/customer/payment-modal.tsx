"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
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
  onClose: () => void;
  onSuccessReceipt: (txn: TransactionRecord) => void;
}

type PaymentDeviceType = "android" | "ios" | "ipados" | "desktop";
type PaymentPhase = "checkout" | "pending" | "paid" | "failed" | "cancelled";

interface ActiveOrderState {
  orderId: string;
  amountInr: number;
  merchantVpa: string;
  merchantName: string;
  upiQuery: string;
  upiUri: string;
  gatewayMode: "cashfree" | "upi_direct";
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

function detectPaymentDevice(): PaymentDeviceType {
  if (typeof window === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  if (/iPad/i.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1)) {
    return "ipados";
  }
  if (/iPhone|iPod/i.test(ua)) {
    return "ios";
  }
  if (/Android/i.test(ua)) {
    return "android";
  }
  // Fallback for touch-first tablets reporting desktop UA
  if (window.matchMedia("(max-width: 1024px) and (pointer: coarse)").matches) {
    return "android";
  }
  return "desktop";
}

function buildUpiAppUrl(
  device: PaymentDeviceType,
  app: "phonepe" | "gpay" | "paytm" | "navi" | "generic",
  upiQuery: string
): string {
  if (app === "generic") {
    return `upi://pay?${upiQuery}`;
  }
  if (device === "android") {
    const pkgMap: Record<"phonepe" | "gpay" | "paytm" | "navi", string> = {
      phonepe: "com.phonepe.app",
      gpay: "com.google.android.apps.nbu.paisa.user",
      paytm: "net.one97.paytm",
      navi: "com.naviapp",
    };
    return `intent://pay?${upiQuery}#Intent;scheme=upi;package=${pkgMap[app]};end`;
  }
  // iOS / iPadOS native schemes (fallback to generic upi:// for Navi)
  if (app === "phonepe") return `phonepe://pay?${upiQuery}`;
  if (app === "gpay") return `tez://upi/pay?${upiQuery}`;
  if (app === "paytm") return `paytmmp://pay?${upiQuery}`;
  return `upi://pay?${upiQuery}`;
}

export function PaymentModal({
  application,
  onClose,
  onSuccessReceipt,
}: PaymentModalProps) {
  const { recordPayment, pushToast } = usePortal();
  const [device, setDevice] = useState<PaymentDeviceType>("desktop");
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [selectedBank, setSelectedBank] = useState(BANK_OPTIONS[0]);
  const [upiIdInput, setUpiIdInput] = useState("");
  const [utrInput, setUtrInput] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");

  const [order, setOrder] = useState<ActiveOrderState | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [phase, setPhase] = useState<PaymentPhase>("checkout");
  const [verifiedInfo, setVerifiedInfo] = useState<VerifiedPaymentInfo | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [showQrFallback, setShowQrFallback] = useState(false);
  const [appLaunchFailedNotice, setAppLaunchFailedNotice] = useState(false);
  const [copiedVpa, setCopiedVpa] = useState(false);

  const recordedTxnRef = useRef<TransactionRecord | null>(null);
  const launchTimerRef = useRef<number | null>(null);
  const appLeftRef = useRef(false);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);

  const isMobileOrTablet = device !== "desktop";

  useEffect(() => {
    setDevice(detectPaymentDevice());
  }, []);

  const createOrderForApp = useCallback(async (app: ApplicationRecord) => {
    setOrderLoading(true);
    setError("");
    setStatusMessage("");
    setAppLaunchFailedNotice(false);
    setPhase("checkout");
    setVerifiedInfo(null);
    recordedTxnRef.current = null;

    try {
      const res = await fetch("/api/payments/service-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: app.id,
          serviceTitle: app.serviceTitle,
          amountInr: app.fee,
          customerPhone: app.customerPhone,
          customerName: app.customerName,
          customerEmail: app.customerEmail,
        }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        orderId?: string;
        amountInr?: number;
        merchantVpa?: string;
        merchantName?: string;
        upiQuery?: string;
        upiUri?: string;
        gatewayMode?: "cashfree" | "upi_direct";
        cashfreePaymentSessionId?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.orderId && data.upiQuery && data.upiUri) {
        setOrder({
          orderId: data.orderId,
          amountInr: data.amountInr ?? app.fee,
          merchantVpa: data.merchantVpa ?? CENTER_SUPPORT.upiId,
          merchantName: data.merchantName ?? "MSN COMMUNICATIONS",
          upiQuery: data.upiQuery,
          upiUri: data.upiUri,
          gatewayMode: data.gatewayMode ?? "upi_direct",
          cashfreePaymentSessionId: data.cashfreePaymentSessionId,
        });
        return;
      }
    } catch {
      // fallback to client-generated UPI query using merchant VPA
    } finally {
      setOrderLoading(false);
    }

    const fallbackVpa = CENTER_SUPPORT.upiId;
    const fallbackName = "MSN COMMUNICATIONS";
    const fallbackQuery = `pa=${encodeURIComponent(fallbackVpa)}&pn=${encodeURIComponent(
      fallbackName
    )}&am=${app.fee.toFixed(2)}&cu=INR&tr=${encodeURIComponent(
      app.id
    )}&tn=${encodeURIComponent(`${app.serviceTitle} - ${app.id}`)}`;
    setOrder({
      orderId: app.id,
      amountInr: app.fee,
      merchantVpa: fallbackVpa,
      merchantName: fallbackName,
      upiQuery: fallbackQuery,
      upiUri: `upi://pay?${fallbackQuery}`,
      gatewayMode: "upi_direct",
    });
  }, []);

  // Create fresh tracked payment order whenever modal opens for an application
  useEffect(() => {
    if (!application) {
      setOrder(null);
      setPhase("checkout");
      setVerifiedInfo(null);
      setError("");
      setUtrInput("");
      setUpiIdInput("");
      setShowQrFallback(false);
      setAppLaunchFailedNotice(false);
      recordedTxnRef.current = null;
      return;
    }
    void createOrderForApp(application);
  }, [application, createOrderForApp]);

  // Finalize & persist verified payment once (never double-charge or double-record)
  const finalizePaidState = useCallback(
    (info: VerifiedPaymentInfo) => {
      setVerifiedInfo(info);
      setPhase("paid");
      setVerifying(false);
      setError("");
      setStatusMessage("");

      if (!recordedTxnRef.current && application) {
        const txn = recordPayment({
          applicationId: application.id,
          method: info.method,
          detail: info.detail,
        });
        if (txn) {
          recordedTxnRef.current = txn;
        }
      }
    },
    [application, recordPayment]
  );

  // Live backend status check (GET /api/payments/status?orderId=...)
  const checkOrderStatus = useCallback(
    async (manual = false) => {
      if (!order || phase === "paid") return;
      if (manual) setVerifying(true);
      try {
        const res = await fetch(
          `/api/payments/status?orderId=${encodeURIComponent(order.orderId)}`,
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
            orderId: order.orderId,
            transactionId: data.transactionId || `TXN-${order.orderId}`,
            amountInr: data.amountInr ?? order.amountInr,
            method: resolvedMethod,
            detail: data.utrNumber
              ? `UPI Ref: ${data.utrNumber}`
              : data.upiId || order.merchantVpa,
            paidAt: data.paidAt || new Date().toISOString(),
          });
        } else if (data.status === "FAILED") {
          setPhase("failed");
          setError(data.failureReason || "Payment failed. Please retry.");
        } else if (data.status === "CANCELLED" || data.status === "EXPIRED") {
          setPhase("cancelled");
          setError(data.failureReason || "Payment was cancelled or expired. Please retry.");
        } else if (manual) {
          setStatusMessage(
            order.gatewayMode === "cashfree"
              ? "Payment still pending at bank. Keep waiting or retry."
              : "Waiting for confirmation. If money was debited, enter your 12-digit UTR below to confirm instantly."
          );
        }
      } catch {
        // transient network error; keep polling
      } finally {
        if (manual) setVerifying(false);
      }
    },
    [order, phase, finalizePaidState]
  );

  // Automatic polling + visibilitychange verification whenever returning from UPI app / bank
  useEffect(() => {
    if (!application || !order || phase !== "pending") return;

    const intervalId = window.setInterval(() => {
      void checkOrderStatus(false);
    }, 2500);

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        appLeftRef.current = true;
        if (launchTimerRef.current !== null) {
          window.clearTimeout(launchTimerRef.current);
          launchTimerRef.current = null;
        }
      } else if (document.visibilityState === "visible") {
        void checkOrderStatus(true);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [application, order, phase, checkOrderStatus]);

  useEffect(() => {
    return () => {
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
      }
    };
  }, []);

  if (!application) return null;

  const merchantVpa = order?.merchantVpa ?? CENTER_SUPPORT.upiId;
  const amountInr = order?.amountInr ?? application.fee;
  const upiQuery =
    order?.upiQuery ??
    `pa=${encodeURIComponent(merchantVpa)}&pn=${encodeURIComponent(
      "MSN COMMUNICATIONS"
    )}&am=${amountInr.toFixed(2)}&cu=INR&tr=${encodeURIComponent(
      application.id
    )}&tn=${encodeURIComponent(`${application.serviceTitle} - ${application.id}`)}`;
  const upiUri = order?.upiUri ?? `upi://pay?${upiQuery}`;

  const handleLaunchUpiApp = (app: "phonepe" | "gpay" | "paytm" | "navi" | "generic") => {
    setError("");
    setAppLaunchFailedNotice(false);
    appLeftRef.current = false;
    setPhase("pending");
    setStatusMessage("Opening UPI app — return here after paying to verify automatically.");

    const targetUrl = buildUpiAppUrl(device, app, upiQuery);

    // If page remains visible after 2.6s, assume app isn't installed or scheme blocked → reveal QR fallback!
    if (launchTimerRef.current !== null) {
      window.clearTimeout(launchTimerRef.current);
    }
    launchTimerRef.current = window.setTimeout(() => {
      if (!appLeftRef.current && document.visibilityState === "visible") {
        setAppLaunchFailedNotice(true);
        setShowQrFallback(true);
      }
    }, 2600);

    window.location.href = targetUrl;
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

  const handleConfirmDirectPayment = async (opts?: { isUtrOnly?: boolean }) => {
    setError("");
    if (!order) return;

    let apiMethod: "UPI" | "UPI QR" | "UPI ID" | "Net Banking" | "Debit/Credit Card" = "UPI";
    let detail = merchantVpa;
    const cleanUtr = utrInput.replace(/\s+/g, "").trim();

    if (opts?.isUtrOnly || method === "UPI") {
      apiMethod = upiIdInput.trim() ? "UPI ID" : "UPI";
      if (upiIdInput.trim() && !/^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/.test(upiIdInput.trim())) {
        setError("Enter a valid UPI ID (e.g., name@okicici or 9876543210@ybl).");
        return;
      }
      if (!/^[A-Za-z0-9]{10,22}$/.test(cleanUtr)) {
        setError(
          "Enter the 12-digit UPI UTR / Reference Number shown in PhonePe, GPay, Paytm, or Navi after paying."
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

    setVerifying(true);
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
        amountInr: data.amountInr ?? amountInr,
        method,
        detail,
        paidAt: data.paidAt || new Date().toISOString(),
      });
    } catch {
      setError("Network error while verifying payment. Please try again.");
    } finally {
      setVerifying(false);
    }
  };

  const handleRetryPayment = () => {
    setError("");
    setStatusMessage("");
    setUtrInput("");
    setAppLaunchFailedNotice(false);
    void createOrderForApp(application);
  };

  const handleDoneAfterPayment = () => {
    const txn = recordedTxnRef.current;
    onClose();
    if (txn) onSuccessReceipt(txn);
  };

  const upiApps: Array<{
    id: "phonepe" | "gpay" | "paytm" | "navi";
    label: string;
    badge: string;
    bgClass: string;
    borderClass: string;
    badgeClass: string;
  }> = [
    {
      id: "phonepe",
      label: "PhonePe",
      badge: "Pe",
      bgClass: "bg-[#5f259f]/10 hover:bg-[#5f259f]/20",
      borderClass: "border-[#5f259f]/35",
      badgeClass: "bg-[#5f259f] text-white",
    },
    {
      id: "gpay",
      label: "GPay",
      badge: "G",
      bgClass: "bg-[#4285F4]/10 hover:bg-[#4285F4]/20",
      borderClass: "border-[#4285F4]/35",
      badgeClass: "bg-white text-[#4285F4] ring-1 ring-slate-200",
    },
    {
      id: "paytm",
      label: "Paytm",
      badge: "Pay",
      bgClass: "bg-[#00BAF2]/10 hover:bg-[#00BAF2]/20",
      borderClass: "border-[#00BAF2]/35",
      badgeClass: "bg-[#002970] text-[#00BAF2]",
    },
    {
      id: "navi",
      label: "Navi",
      badge: "N",
      bgClass: "bg-emerald-500/10 hover:bg-emerald-500/20",
      borderClass: "border-emerald-500/35",
      badgeClass: "bg-emerald-600 text-white",
    },
  ];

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
              Your payment is verified and locked to prevent duplicate charges.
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
                {order?.gatewayMode === "cashfree"
                  ? "Cashfree Live Checkout"
                  : isMobileOrTablet
                    ? device === "ipados"
                      ? "iPad UPI Checkout"
                      : device === "ios"
                        ? "iPhone UPI Checkout"
                        : "Android UPI Checkout"
                    : "Desktop Checkout"}
              </p>
            </div>
          </div>

          {/* Pending verification banner when waiting for return from UPI app */}
          {phase === "pending" && (
            <div className="mb-4 rounded-2xl border border-sky-500/35 bg-sky-500/10 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sky-600 dark:text-sky-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying payment...</span>
                </div>
                <button
                  type="button"
                  onClick={() => void checkOrderStatus(true)}
                  disabled={verifying}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-sky-500/30 bg-[var(--bg-surface-strong)] px-2.5 text-[11px] font-bold text-sky-600 dark:text-sky-300"
                >
                  <RefreshCw className={`h-3 w-3 ${verifying ? "animate-spin" : ""}`} />
                  Check Status
                </button>
              </div>
              {statusMessage && (
                <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">{statusMessage}</p>
              )}
            </div>
          )}

          {/* Payment Method Selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: "UPI",
                  label: isMobileOrTablet ? "UPI Apps / QR" : "UPI / QR",
                  icon: isMobileOrTablet ? (
                    <Smartphone className="h-4 w-4" />
                  ) : (
                    <QrCode className="h-4 w-4" />
                  ),
                },
                {
                  id: "Net Banking",
                  label: "Net Banking",
                  icon: <Building2 className="h-4 w-4" />,
                },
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
              <div className="flex flex-col items-center text-center">
                {/* Mobile Phones & Tablets (Android / iOS / iPadOS): Direct UPI App Intents + QR Fallback */}
                {isMobileOrTablet ? (
                  <div className="w-full space-y-3">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Tap a UPI app to pay {formatINR(amountInr)} directly
                    </p>
                    <div className="grid w-full grid-cols-4 gap-2">
                      {upiApps.map((app) => (
                        <button
                          key={app.id}
                          type="button"
                          disabled={orderLoading}
                          onClick={() => handleLaunchUpiApp(app.id)}
                          className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2.5 text-center transition active:scale-[0.96] disabled:opacity-60 ${app.bgClass} ${app.borderClass}`}
                        >
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-extrabold shadow-sm ${app.badgeClass}`}
                          >
                            {app.badge}
                          </span>
                          <span className="text-[11px] font-bold text-[var(--text-primary)]">
                            {app.label}
                          </span>
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={orderLoading}
                      onClick={() => handleLaunchUpiApp("generic")}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-xs font-bold text-[var(--text-primary)] transition hover:border-emerald-500/40 active:scale-[0.98]"
                    >
                      <Smartphone className="h-4 w-4 text-emerald-500" />
                      Open Any Installed UPI App ({formatINR(amountInr)})
                    </button>

                    {appLaunchFailedNotice && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-left text-[11px] text-amber-700 dark:text-amber-300">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          App didn&apos;t open automatically? Scan or save the QR code below using
                          any UPI app on your phone or another device.
                        </span>
                      </div>
                    )}

                    {/* Automatic QR Code Fallback Toggle on Mobile & Tablet */}
                    <div className="border-t border-[var(--border-subtle)] pt-3">
                      <button
                        type="button"
                        onClick={() => setShowQrFallback((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 hover:underline dark:text-sky-400"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {showQrFallback
                          ? "Hide QR Code Fallback"
                          : "No UPI app installed? Scan QR Code to Pay"}
                      </button>

                      {showQrFallback && (
                        <div className="mt-3 flex flex-col items-center gap-2">
                          <div ref={qrContainerRef} className="rounded-2xl bg-white p-3 shadow-md">
                            <QRCodeSVG value={upiUri} size={148} level="M" includeMargin={false} />
                          </div>
                          <button
                            type="button"
                            onClick={handleDownloadQr}
                            className="portal-btn-secondary !min-h-[34px] !px-3 !py-1.5 !text-xs"
                          >
                            Save QR Code Image
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Desktop / Laptop: Dynamic QR Code + UPI ID Entry */
                  <div className="w-full space-y-3">
                    <div className="flex flex-col items-center">
                      <div ref={qrContainerRef} className="rounded-2xl bg-white p-3 shadow-md">
                        <QRCodeSVG value={upiUri} size={156} level="M" includeMargin={false} />
                      </div>
                      <p className="mt-2.5 text-xs font-semibold text-[var(--text-primary)]">
                        Scan with PhonePe, Google Pay, Paytm, Navi, or BHIM
                      </p>
                      <button
                        type="button"
                        onClick={handleDownloadQr}
                        className="mt-1.5 text-[11px] font-bold text-sky-600 hover:underline dark:text-sky-400"
                      >
                        Download QR Image
                      </button>
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-3 text-left">
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Or enter your UPI ID (optional)
                      </label>
                      <input
                        value={upiIdInput}
                        onChange={(e) => setUpiIdInput(e.target.value)}
                        placeholder="yourname@okicici / 9876543210@ybl"
                        className="portal-input !py-2 !text-xs"
                      />
                    </div>
                  </div>
                )}

                {/* Merchant VPA Copy Pill */}
                <button
                  type="button"
                  onClick={handleCopyVpa}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface-strong)] px-3 py-1.5 font-mono text-xs text-emerald-500 transition hover:opacity-85"
                  title="Click to copy merchant UPI ID"
                >
                  <span>{merchantVpa}</span>
                  {copiedVpa ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>

                {/* Direct UPI UTR Confirmation (active whenever gatewayMode !== cashfree) */}
                {order?.gatewayMode !== "cashfree" && (
                  <div className="mt-3 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] p-3 text-left">
                    <label className="mb-1 block text-[11px] font-bold text-[var(--text-primary)]">
                      Paid via UPI? Enter 12-Digit UTR / Reference No.
                    </label>
                    <input
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value.replace(/\s+/g, ""))}
                      placeholder="e.g. 436128904512"
                      maxLength={22}
                      inputMode="text"
                      className="portal-input !py-2 font-mono !text-xs"
                    />
                    <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                      Found in PhonePe / GPay / Paytm / Navi transaction receipt after paying{" "}
                      {formatINR(amountInr)}.
                    </p>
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
                  Completes verified bank checkout and records transaction receipt immediately.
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
              {order?.gatewayMode === "cashfree"
                ? "Verified Cashfree Gateway"
                : "Order-locked UPI verification"}
            </span>
            <button
              type="button"
              onClick={() =>
                method === "UPI" && order?.gatewayMode === "cashfree"
                  ? void checkOrderStatus(true)
                  : void handleConfirmDirectPayment({ isUtrOnly: method === "UPI" })
              }
              disabled={verifying || orderLoading}
              className="portal-btn-primary !px-5 !py-2.5"
            >
              {verifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying Payment...
                </>
              ) : method === "UPI" && order?.gatewayMode === "cashfree" ? (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Check Payment Status
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  {method === "UPI" ? "Verify & Confirm Payment" : `Pay ${formatINR(amountInr)}`}
                </>
              )}
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}
