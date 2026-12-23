"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { META_APP_ID } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { GenderOption } from "@/lib/types";

type FlowStep = "phone" | "otp";

interface PublicConfig {
  metaAppId: string;
  whatsappConfigured: boolean;
  tokenConfigured?: boolean;
  phoneNumberIdConfigured?: boolean;
  templateConfigured?: boolean;
  missingEnvKeys?: string[];
  deliveryMode: "whatsapp" | "sandbox" | "unconfigured";
  otpExpirySeconds: number;
  resendCooldownSeconds: number;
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

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/whatsapp/config", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<PublicConfig>) : null))
      .then((cfgData) => {
        if (active && cfgData) setConfig(cfgData);
      })
      .catch(() => {
        // leave defaults
      });
    return () => {
      active = false;
    };
  }, []);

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
      setError("Network error contacting OTP API.");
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
      const phoneDigits = phone.replace(/\D/g, "");
      const res = await fetch("/api/auth/whatsapp/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          phone: phoneDigits,
          otp: cleanOtp,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        customerId?: string;
        name?: string;
        email?: string;
        gender?: GenderOption;
        phone?: string;
        verifiedAt?: string;
        metaAppId?: string;
      };

      if (!res.ok || !data.ok) {
        setError(data.error ?? "Invalid OTP. Access remains locked.");
        return;
      }

      const verifiedAt = data.verifiedAt ?? new Date().toISOString();
      const resolvedPhone = data.phone ?? phoneDigits;
      const resolvedEmail = data.email ?? (email.trim() || `${resolvedPhone}@whatsapp.msnportal.local`);
      const resolvedName =
        data.name ?? (name.trim() || `Citizen ${resolvedPhone.slice(-4)}`);

      completeWhatsAppOtpLogin({
        customerLogin: {
          id: data.customerId ?? `USR-WA-${resolvedPhone}`,
          name: resolvedName,
          email: resolvedEmail,
          phone: resolvedPhone,
          gender: data.gender ?? gender,
          authProvider: "whatsapp_otp",
          metaAppId: data.metaAppId ?? config.metaAppId,
          phoneVerified: true,
          phoneVerifiedAt: verifiedAt,
          paymentStatus: "Paid",
          paidAmountInr: 0,
          paymentMethod: "UPI QR",
          lastOrderId: "",
          lastTransactionId: "",
          paidAt: verifiedAt,
          totalLogins: 1,
          createdAt: verifiedAt,
          lastLoginAt: verifiedAt,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify OTP.");
    } finally {
      setBusy(false);
    }
  };

  const resetToPhone = async () => {
    setError("");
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

  const copySandboxOtp = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // ignore clipboard errors
    }
    setCopiedSandbox(true);
    window.setTimeout(() => setCopiedSandbox(false), 1800);
  };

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

      {/* 2-Step Indicator */}
      <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold uppercase tracking-wider">
        {(
          [
            { id: "phone", label: "1. Phone" },
            { id: "otp", label: "2. OTP" },
          ] as Array<{ id: FlowStep; label: string }>
        ).map((item, idx) => {
          const stepIndex = step === "phone" ? 0 : 1;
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
              Access is locked until you verify the <strong>6-digit WhatsApp OTP</strong> sent to
              your mobile number.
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

      {/* STEP 2: OTP Verification -> Direct Sign In */}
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
                    onClick={() => void copySandboxOtp(sandboxOtp)}
                    className="portal-btn-secondary !h-8 !rounded-lg !px-2.5 !text-[11px]"
                  >
                    {copiedSandbox ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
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
            <span>{busy ? "Verifying OTP..." : "Verify OTP & Sign In"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );
}
