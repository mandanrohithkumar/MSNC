"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  CENTER_SUPPORT,
  DEFAULT_PORTAL_ACCESS_FEE_INR,
  META_APP_ID,
  formatINR,
} from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { GenderOption, ServerCustomerLoginRecord } from "@/lib/types";

type FlowStep = "phone" | "otp" | "payment";
type CheckoutTab = "upi_qr" | "upi_id" | "web_payment";

interface PublicConfig {
  metaAppId: string;
  whatsappConfigured: boolean;
  tokenConfigured?: boolean;
  phoneNumberIdConfigured?: boolean;
  templateConfigured?: boolean;
  missingEnvKeys?: string[];
  deliveryMode: "whatsapp" | "sandbox" | "unconfigured";
  fixedFeeInr: number;
  merchantVpa: string;
  merchantName: string;
  otpExpirySeconds: number;
  resendCooldownSeconds: number;
}

interface PaymentOrderView {
  orderId: string;
  amountInr: number;
  currency: "INR";
  merchantVpa: string;
  merchantName: string;
  upiUri: string;
  expiresAt: string;
}

interface ConfirmPaymentPayload {
  customerLogin: ServerCustomerLoginRecord;
  transaction: {
    id: string;
    orderId: string;
    amountInr: number;
    currency: "INR";
    method: "UPI QR" | "UPI ID" | "Web Payments";
    upiId?: string;
    utrNumber?: string;
    merchantVpa: string;
    paidAt: string;
  };
}

const GENDER_OPTIONS: GenderOption[] = ["Male", "Female", "Other"];

function formatSeconds(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function AuthWhatsAppPaymentFlow() {
  const { completeWhatsAppOtpLogin } = usePortal();

  const [config, setConfig] = useState<PublicConfig>({
    metaAppId: META_APP_ID,
    whatsappConfigured: false,
    deliveryMode: "sandbox",
    fixedFeeInr: DEFAULT_PORTAL_ACCESS_FEE_INR,
    merchantVpa: CENTER_SUPPORT.upiId,
    merchantName: "MSN Communication",
    otpExpirySeconds: 300,
    resendCooldownSeconds: 30,
  });

  const [step, setStep] = useState<FlowStep>("phone");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<GenderOption>("Male");
  const [phone, setPhone] = useState("");

  // OTP challenge state
  const [challengeId, setChallengeId] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<"whatsapp" | "sandbox">("sandbox");
  const [deliveryNotice, setDeliveryNotice] = useState("");
  const [sandboxOtp, setSandboxOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [otpExpiresAtMs, setOtpExpiresAtMs] = useState<number>(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedSandbox, setCopiedSandbox] = useState(false);

  // Verified phone & payment order state
  const [order, setOrder] = useState<PaymentOrderView | null>(null);
  const [checkoutTab, setCheckoutTab] = useState<CheckoutTab>("upi_qr");
  const [customerUpiId, setCustomerUpiId] = useState("");
  const [utrNumber, setUtrNumber] = useState("");
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [webPaySupported, setWebPaySupported] = useState(false);
  const [webPayStatus, setWebPayStatus] = useState<string>("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resuming, setResuming] = useState(true);

  const createOrder = useCallback(async () => {
    setError("");
    const res = await fetch("/api/payments/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    const data = (await res.json().catch(() => ({}))) as Partial<PaymentOrderView> & {
      ok?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.orderId || !data.upiUri) {
      throw new Error(data.error ?? "Unable to create fixed-price payment order.");
    }
    setOrder({
      orderId: data.orderId,
      amountInr: data.amountInr ?? DEFAULT_PORTAL_ACCESS_FEE_INR,
      currency: "INR",
      merchantVpa: data.merchantVpa ?? CENTER_SUPPORT.upiId,
      merchantName: data.merchantName ?? "MSN Communication",
      upiUri: data.upiUri,
      expiresAt: data.expiresAt ?? new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
  }, []);

  // Load non-secret config, detect Web Payment API support, and resume pending OTP-verified checkout if present
  useEffect(() => {
    setWebPaySupported(typeof window !== "undefined" && "PaymentRequest" in window);
    let active = true;

    (async () => {
      try {
        const [cfgRes, sessRes] = await Promise.all([
          fetch("/api/auth/whatsapp/config", { cache: "no-store" }),
          fetch("/api/auth/whatsapp/session", { cache: "no-store" }),
        ]);

        if (active && cfgRes.ok) {
          const cfgData = (await cfgRes.json()) as PublicConfig;
          setConfig(cfgData);
        }

        if (active && sessRes.ok) {
          const sessData = (await sessRes.json()) as {
            phoneVerified?: boolean;
            paymentVerified?: boolean;
            phone?: string;
            maskedPhone?: string;
            name?: string;
            email?: string;
            gender?: GenderOption;
          };
          if (sessData.phoneVerified && !sessData.paymentVerified && sessData.phone) {
            setPhone(sessData.phone);
            setMaskedPhone(sessData.maskedPhone ?? `+91 ••••••${sessData.phone.slice(-4)}`);
            if (sessData.name) setName(sessData.name);
            if (sessData.email) setEmail(sessData.email);
            if (sessData.gender) setGender(sessData.gender);
            setStep("payment");
            try {
              await createOrder();
            } catch (err) {
              if (active) {
                setError(err instanceof Error ? err.message : "Failed to initialize payment order.");
              }
            }
          }
        }
      } catch {
        // leave defaults
      } finally {
        if (active) setResuming(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [createOrder]);

  // Live countdown ticker while on OTP step
  useEffect(() => {
    if (step !== "otp") return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [step]);

  const otpRemainingSec = Math.max(0, Math.ceil((otpExpiresAtMs - nowMs) / 1000));

  const requestOtp = async () => {
    setError("");
    const phoneDigits = phone.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      setError("Enter a valid 10-digit Indian mobile number starting with 6–9.");
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid Email ID or leave it blank.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/whatsapp/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phoneDigits,
          name: name.trim(),
          email: email.trim(),
          gender,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        deliveryMode?: "whatsapp" | "sandbox";
        challengeId?: string;
        maskedPhone?: string;
        expiresAt?: string;
        resendAfterSeconds?: number;
        sandboxOtp?: string;
        notice?: string;
      };

      if (!res.ok || !data.ok || !data.challengeId) {
        setError(data.error ?? "Failed to send OTP via WhatsApp Business API.");
        return;
      }

      setChallengeId(data.challengeId);
      setMaskedPhone(data.maskedPhone ?? `+91 ••••••${phoneDigits.slice(-4)}`);
      setDeliveryMode(data.deliveryMode ?? "sandbox");
      setDeliveryNotice(data.notice ?? "");
      setSandboxOtp(data.sandboxOtp ?? null);
      setOtpInput("");
      setOtpExpiresAtMs(
        data.expiresAt ? new Date(data.expiresAt).getTime() : Date.now() + 5 * 60 * 1000
      );
      setResendCooldown(data.resendAfterSeconds ?? config.resendCooldownSeconds);
      setNowMs(Date.now());
      setStep("otp");
    } catch {
      setError("Network error contacting localhost OTP API.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void requestOtp();
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanOtp = otpInput.replace(/\D/g, "");
    if (cleanOtp.length !== 6) {
      setError("Please enter the complete 6-digit OTP to continue.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/whatsapp/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          phone: phone.replace(/\D/g, ""),
          otp: cleanOtp,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        name?: string;
        email?: string;
        gender?: GenderOption;
        maskedPhone?: string;
      };

      if (!res.ok || !data.ok) {
        setError(data.error ?? "Invalid OTP. Access remains locked.");
        return;
      }

      if (data.name) setName(data.name);
      if (data.email) setEmail(data.email);
      if (data.gender) setGender(data.gender);
      if (data.maskedPhone) setMaskedPhone(data.maskedPhone);

      await createOrder();
      setStep("payment");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to verify OTP or create payment order."
      );
    } finally {
      setBusy(false);
    }
  };

  const finalizePayment = async (payload: {
    method: CheckoutTab;
    upiId?: string;
    utrNumber?: string;
    webPaymentResponse?: Record<string, unknown>;
  }) => {
    if (!order) {
      setError("Missing payment order. Please regenerate QR/order.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/payments/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.orderId,
          method: payload.method,
          upiId: payload.upiId,
          utrNumber: payload.utrNumber,
          webPaymentResponse: payload.webPaymentResponse,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<ConfirmPaymentPayload> & {
        ok?: boolean;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.customerLogin || !data.transaction) {
        setError(data.error ?? "Payment verification failed. Sign-in remains locked.");
        return;
      }

      completeWhatsAppOtpLogin({
        customerLogin: data.customerLogin,
        transaction: data.transaction,
      });
    } catch {
      setError("Network error confirming payment.");
    } finally {
      setBusy(false);
    }
  };

  const handleManualPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (checkoutTab === "upi_id") {
      if (!/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(customerUpiId.trim())) {
        setError("Enter a valid UPI ID (e.g., name@okicici or 9876543210@ybl).");
        return;
      }
    }
    const cleanUtr = utrNumber.replace(/\D/g, "");
    if (!/^\d{12}$/.test(cleanUtr)) {
      setError(
        "Enter the 12-digit UPI UTR / Transaction Reference Number after completing payment."
      );
      return;
    }
    void finalizePayment({
      method: checkoutTab,
      upiId: checkoutTab === "upi_id" ? customerUpiId.trim() : undefined,
      utrNumber: cleanUtr,
    });
  };

  const handleWebPaymentRequest = async () => {
    if (!order) return;
    setError("");
    setWebPayStatus("");

    if (typeof window === "undefined" || !("PaymentRequest" in window)) {
      setWebPayStatus(
        "This browser does not expose the W3C PaymentRequest API. Use the UPI QR Code or UPI ID tab instead."
      );
      return;
    }

    try {
      const supportedInstruments: PaymentMethodData[] = [
        {
          supportedMethods: "https://tez.google.com/pay",
          data: {
            pa: order.merchantVpa,
            pn: order.merchantName,
            tr: order.orderId,
            mc: "0000",
            url: window.location.origin,
            tn: `MSN Portal Verification ${order.orderId}`,
          },
        },
        {
          supportedMethods: "https://p2p.upi.npci.org.in",
          data: {
            pa: order.merchantVpa,
            pn: order.merchantName,
            tr: order.orderId,
            am: order.amountInr.toFixed(2),
            cu: "INR",
          },
        },
      ];

      const details: PaymentDetailsInit = {
        total: {
          label: "MSN Portal Verification & Access Fee (Fixed)",
          amount: {
            currency: "INR",
            value: order.amountInr.toFixed(2),
          },
        },
        displayItems: [
          {
            label: `Order ${order.orderId}`,
            amount: {
              currency: "INR",
              value: order.amountInr.toFixed(2),
            },
          },
        ],
      };

      const request = new PaymentRequest(supportedInstruments, details);
      const canPay = await request.canMakePayment().catch(() => false);
      if (!canPay) {
        setWebPayStatus(
          "No UPI handler is registered in this desktop browser for Web Payments API. Scan the UPI QR Code or pay via UPI ID tab, then enter your 12-digit UTR."
        );
        return;
      }

      const response = await request.show();
      const detailsPayload =
        response.details && typeof response.details === "object"
          ? (response.details as Record<string, unknown>)
          : { methodName: response.methodName, requestId: response.requestId };
      await response.complete("success");

      await finalizePayment({
        method: "web_payment",
        webPaymentResponse: {
          methodName: response.methodName,
          requestId: response.requestId,
          details: detailsPayload,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Web Payment cancelled or unavailable.";
      if (msg.toLowerCase().includes("abort") || msg.toLowerCase().includes("cancel")) {
        setWebPayStatus("Web Payment sheet was cancelled. You can retry or use UPI QR / UPI ID.");
      } else {
        setWebPayStatus(
          `Web Payment handler unavailable on this browser (${msg}). Use UPI QR Code or UPI ID to complete the fixed ${formatINR(
            order.amountInr
          )} transaction.`
        );
      }
    }
  };

  const resetToPhone = async () => {
    setError("");
    setWebPayStatus("");
    setOrder(null);
    setOtpInput("");
    setChallengeId("");
    setSandboxOtp(null);
    setStep("phone");
    try {
      await fetch("/api/auth/whatsapp/session", { method: "DELETE" });
    } catch {
      // ignore
    }
  };

  const copyText = async (value: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // ignore clipboard errors
    }
    setter(true);
    window.setTimeout(() => setter(false), 1800);
  };

  const activeAmount = order?.amountInr ?? config.fixedFeeInr;
  const activeVpa = order?.merchantVpa ?? config.merchantVpa;

  if (resuming) {
    return (
      <div className="mt-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-6 text-center text-xs font-medium text-[var(--text-muted)]">
        Checking verification session...
      </div>
    );
  }

  return (
    <div className="mt-5 space-y-4 animate-fade-up">
      {/* Meta App ID & Delivery Mode Banner */}
      <div className="space-y-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
            Meta App ID: <span className="font-mono">{config.metaAppId}</span>
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              config.whatsappConfigured
                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-200"
                : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
            }`}
          >
            {config.whatsappConfigured ? "WhatsApp Cloud API Live" : "Localhost Sandbox Mode"}
          </span>
        </div>
        {!config.whatsappConfigured && config.missingEnvKeys && config.missingEnvKeys.length > 0 && (
          <p className="text-[10px] leading-snug text-amber-800 dark:text-amber-200">
            {config.tokenConfigured ? "Authorization token loaded. " : ""}
            Add <span className="font-mono font-semibold">{config.missingEnvKeys.join(", ")}</span>{" "}
            in <span className="font-mono">.env.local</span> to activate live WhatsApp sending.
          </p>
        )}
      </div>

      {/* 3-Step Indicator */}
      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold uppercase tracking-wider">
        {(
          [
            { id: "phone", label: "1. Phone" },
            { id: "otp", label: "2. OTP" },
            { id: "payment", label: `3. Pay ${formatINR(activeAmount)}` },
          ] as Array<{ id: FlowStep; label: string }>
        ).map((item, idx) => {
          const stepIndex = step === "phone" ? 0 : step === "otp" ? 1 : 2;
          const isDone = idx < stepIndex;
          const isCurrent = item.id === step;
          return (
            <div
              key={item.id}
              className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition ${
                isCurrent
                  ? "border-amber-400 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : isDone
                    ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
              }`}
            >
              {isDone && <CheckCircle2 className="h-3 w-3 shrink-0" />}
              <span className="truncate">{item.label}</span>
            </div>
          );
        })}
      </div>

      {/* STEP 1: Phone Submission */}
      {step === "phone" && (
        <form onSubmit={handleSendOtpSubmit} className="space-y-3.5 animate-fade-up">
          <div
            className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed"
            style={{
              background: "var(--auth-info-bg)",
              borderColor: "var(--auth-info-border)",
              color: "var(--auth-info-text)",
            }}
          >
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Access is locked until you verify the <strong>6-digit WhatsApp OTP</strong> and
              complete the fixed <strong>{formatINR(activeAmount)}</strong> verification payment.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Full Name <span className="text-[var(--text-muted)]">(Optional)</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Rohith Kumar"
                className="portal-input !h-10 !rounded-xl !text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Email ID <span className="text-[var(--text-muted)]">(Optional)</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                placeholder="you@example.com"
                className="portal-input !h-10 !rounded-xl !text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Gender
            </label>
            <div className="grid grid-cols-3 gap-2">
              {GENDER_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`h-9 rounded-xl border text-xs font-semibold transition ${
                    gender === g
                      ? "pill-nav-active shadow-xs"
                      : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-amber-400/60"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                WhatsApp Mobile Number <span className="text-rose-500">*</span>
              </label>
              <span
                className={`text-[11px] font-semibold ${
                  phone.length === 10 ? "text-emerald-500" : "text-[var(--text-muted)]"
                }`}
              >
                {phone.length}/10 digits
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex h-11 shrink-0 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-mono text-xs font-bold text-[var(--text-secondary)]">
                +91
              </span>
              <div className="relative flex-1">
                <input
                  required
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                    setError("");
                  }}
                  placeholder="Enter 10-digit WhatsApp number"
                  className="portal-input !h-11 !rounded-xl !pr-10 font-mono"
                />
                <Smartphone className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              </div>
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="app-submit-pill w-full !rounded-xl disabled:opacity-65"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{busy ? "Sending WhatsApp OTP..." : "Send OTP via WhatsApp"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* STEP 2: OTP Verification (Strictly blocks proceeding until matched) */}
      {step === "otp" && (
        <form onSubmit={handleVerifyOtpSubmit} className="space-y-3.5 animate-fade-up">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void resetToPhone()}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Change Number</span>
            </button>
            <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
              {maskedPhone}
            </span>
          </div>

          {deliveryMode === "sandbox" ? (
            <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/12 p-3 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <span>{deliveryNotice}</span>
              </div>
              {sandboxOtp && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-[var(--bg-surface-strong)] px-3 py-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Localhost Sandbox OTP (enter below)
                    </p>
                    <p className="font-mono text-lg font-extrabold tracking-[0.25em] text-amber-600 dark:text-amber-300">
                      {sandboxOtp}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(sandboxOtp, setCopiedSandbox)}
                    className="portal-btn-secondary !h-8 !rounded-lg !px-2.5 !text-[11px]"
                  >
                    {copiedSandbox ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedSandbox ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{deliveryNotice || "OTP delivered to your WhatsApp messages."}</span>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Enter 6-Digit WhatsApp OTP <span className="text-rose-500">*</span>
              </label>
              <span
                className={`font-mono text-[11px] font-bold ${
                  otpRemainingSec === 0 ? "text-rose-500" : "text-emerald-500"
                }`}
              >
                {otpRemainingSec === 0 ? "Expired" : `Expires ${formatSeconds(otpRemainingSec)}`}
              </span>
            </div>
            <input
              required
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpInput}
              onChange={(e) => {
                setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              placeholder="••••••"
              className="portal-input !h-12 !rounded-xl text-center font-mono text-xl font-extrabold tracking-[0.45em]"
            />
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--text-muted)]">Didn&apos;t receive the code?</span>
            <button
              type="button"
              disabled={busy || resendCooldown > 0}
              onClick={() => void requestOtp()}
              className="inline-flex items-center gap-1 font-bold text-amber-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-amber-400"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}</span>
            </button>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || otpInput.length !== 6 || otpRemainingSec === 0}
            className="app-submit-pill w-full !rounded-xl disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{busy ? "Verifying OTP..." : "Verify OTP & Continue to Payment"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* STEP 3: Fixed-Price Web Payments (QR Code + UPI ID + Web Payment Request API) */}
      {step === "payment" && (
        <div className="space-y-3.5 animate-fade-up">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              WhatsApp Verified ({maskedPhone})
            </span>
            <button
              type="button"
              onClick={() => void resetToPhone()}
              className="text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Switch Number
            </button>
          </div>

          {/* Server-Locked Fixed Price Banner */}
          <div className="flex items-center justify-between rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                Fixed Verification Fee (Locked)
              </p>
              <p className="text-2xl font-extrabold text-[var(--text-primary)]">
                {formatINR(activeAmount)}
              </p>
            </div>
            <div className="text-right text-[11px] text-[var(--text-secondary)]">
              <p className="font-mono font-bold text-sky-500">
                {order?.orderId ?? "Generating..."}
              </p>
              <p className="text-[10px] text-[var(--text-muted)]">Non-editable · INR</p>
            </div>
          </div>

          {/* Payment Method Switcher */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "upi_qr", label: "UPI QR", icon: <QrCode className="h-4 w-4" /> },
                { id: "upi_id", label: "UPI ID", icon: <Smartphone className="h-4 w-4" /> },
                { id: "web_payment", label: "Web Pay", icon: <Wallet className="h-4 w-4" /> },
              ] as Array<{ id: CheckoutTab; label: string; icon: React.ReactNode }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCheckoutTab(item.id);
                  setError("");
                  setWebPayStatus("");
                }}
                className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-bold transition ${
                  checkoutTab === item.id
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-sky-500/40"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {!order ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-center">
              <p className="text-xs text-[var(--text-muted)]">
                Could not load payment order yet.
              </p>
              <button
                type="button"
                onClick={() => {
                  createOrder().catch((err) =>
                    setError(err instanceof Error ? err.message : "Order creation failed.")
                  );
                }}
                className="portal-btn-secondary mt-3 !rounded-xl !px-4 !py-2 !text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Order
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              {checkoutTab === "upi_qr" && (
                <form onSubmit={handleManualPaymentSubmit} className="space-y-3.5">
                  <div className="flex flex-col items-center text-center">
                    <div className="rounded-2xl bg-white p-3 shadow-md">
                      <QRCodeSVG value={order.upiUri} size={156} level="M" includeMargin={false} />
                    </div>
                    <p className="mt-2.5 text-xs font-semibold text-[var(--text-primary)]">
                      Scan &amp; pay exactly {formatINR(order.amountInr)} using PhonePe, GPay, Paytm or BHIM
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                      <span className="rounded-lg bg-[var(--bg-surface-strong)] px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-500">
                        {activeVpa}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyText(activeVpa, setCopiedVpa)}
                        className="portal-btn-secondary !h-7 !rounded-lg !px-2 !text-[10px]"
                      >
                        {copiedVpa ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedVpa ? "Copied" : "Copy UPI"}</span>
                      </button>
                      <a
                        href={order.upiUri}
                        className="portal-btn-secondary !h-7 !rounded-lg !px-2 !text-[10px]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open App</span>
                      </a>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-semibold text-[var(--text-secondary)]">
                        12-Digit UPI UTR / Ref No. <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                        {utrNumber.length}/12 digits
                      </span>
                    </div>
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      value={utrNumber}
                      onChange={(e) => {
                        setUtrNumber(e.target.value.replace(/\D/g, "").slice(0, 12));
                        setError("");
                      }}
                      placeholder="Enter 12-digit UTR from payment receipt"
                      className="portal-input !h-10 !rounded-xl font-mono text-xs font-bold tracking-wider"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="app-submit-pill w-full !rounded-xl disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {busy
                        ? "Verifying Payment..."
                        : `Verify Payment & Sign In (${formatINR(order.amountInr)})`}
                    </span>
                  </button>
                </form>
              )}

              {checkoutTab === "upi_id" && (
                <form onSubmit={handleManualPaymentSubmit} className="space-y-3">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] p-3 text-[11px]">
                    <p className="font-semibold text-[var(--text-secondary)]">
                      Pay fixed amount{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatINR(order.amountInr)}
                      </strong>{" "}
                      to Merchant UPI ID:
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-emerald-500">{activeVpa}</span>
                      <button
                        type="button"
                        onClick={() => void copyText(activeVpa, setCopiedVpa)}
                        className="portal-btn-secondary !h-7 !rounded-lg !px-2 !text-[10px]"
                      >
                        {copiedVpa ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedVpa ? "Copied" : "Copy"}</span>
                      </button>
                      <a
                        href={order.upiUri}
                        className="portal-btn-secondary !h-7 !rounded-lg !px-2 !text-[10px]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Launch UPI App</span>
                      </a>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Your UPI ID (VPA) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="text"
                      value={customerUpiId}
                      onChange={(e) => {
                        setCustomerUpiId(e.target.value);
                        setError("");
                      }}
                      placeholder="yourname@okicici / 9876543210@ybl"
                      className="portal-input !h-10 !rounded-xl font-mono text-xs"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-semibold text-[var(--text-secondary)]">
                        12-Digit UPI UTR / Ref No. <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                        {utrNumber.length}/12 digits
                      </span>
                    </div>
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      value={utrNumber}
                      onChange={(e) => {
                        setUtrNumber(e.target.value.replace(/\D/g, "").slice(0, 12));
                        setError("");
                      }}
                      placeholder="Enter 12-digit UTR after paying"
                      className="portal-input !h-10 !rounded-xl font-mono text-xs font-bold tracking-wider"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="app-submit-pill w-full !rounded-xl disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {busy
                        ? "Verifying Payment..."
                        : `Confirm UPI Payment (${formatINR(order.amountInr)})`}
                    </span>
                  </button>
                </form>
              )}

              {checkoutTab === "web_payment" && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-3 py-2.5">
                    <span className="font-semibold text-[var(--text-primary)]">
                      W3C Web Payment Request API
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        webPaySupported
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-amber-500/15 text-amber-500"
                      }`}
                    >
                      {webPaySupported ? "API Available" : "Not Supported"}
                    </span>
                  </div>

                  <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    Launches your browser&apos;s native Web Payment sheet with the fixed{" "}
                    <strong>{formatINR(order.amountInr)} INR</strong> total targeting Google Pay /
                    NPCI UPI handlers.
                  </p>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleWebPaymentRequest()}
                    className="app-submit-pill w-full !rounded-xl disabled:opacity-60"
                  >
                    <Wallet className="h-4 w-4" />
                    <span>
                      {busy
                        ? "Processing..."
                        : `Pay ${formatINR(order.amountInr)} via Web Payments`}
                    </span>
                  </button>

                  {webPayStatus && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                      {webPayStatus}
                    </div>
                  )}
                </div>
              )}

              <p className="mt-3 border-t border-[var(--border-subtle)] pt-2.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
                Localhost mode validates order lock, fixed {formatINR(order.amountInr)} amount, and
                UPI/UTR format on the server. Connect a payment gateway webhook (Razorpay /
                PhonePe / Cashfree) for live automated bank settlement in production.
              </p>
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
