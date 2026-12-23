"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
} from "lucide-react";
import { META_APP_ID } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { RegisteredCustomerCredential } from "@/lib/types";

type FlowStep = "phone" | "otp";

interface PublicConfig {
  metaAppId: string;
  whatsappConfigured: boolean;
  deliveryMode: "whatsapp" | "sandbox" | "unconfigured";
  otpExpirySeconds: number;
  resendCooldownSeconds: number;
}

interface EmailConflictState {
  existingCustomer: RegisteredCustomerCredential;
  existingEmail: string;
  maskedEmail: string;
  enteredEmail: string;
}

function formatSeconds(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.trim().split("@");
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local.slice(0, 2)}${"*".repeat(Math.min(5, Math.max(2, local.length - 3)))}${local.slice(
    -1
  )}@${domain}`;
}

function isPlaceholderEmail(email: string): boolean {
  return !email.trim() || email.trim().toLowerCase().endsWith("@whatsapp.msnportal.local");
}

interface AuthWhatsAppPaymentFlowProps {
  intent?: "login" | "signup";
}

export function AuthWhatsAppPaymentFlow({ intent = "login" }: AuthWhatsAppPaymentFlowProps) {
  const { completeWhatsAppOtpLogin, findCustomerByPhone } = usePortal();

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
  const [phone, setPhone] = useState("");

  // Phone-to-Email conflict confirmation state
  const [emailConflict, setEmailConflict] = useState<EmailConflictState | null>(null);
  const [switchEmailConfirmed, setSwitchEmailConfirmed] = useState(false);

  // OTP challenge state
  const [challengeId, setChallengeId] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<"whatsapp" | "sandbox">("whatsapp");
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

  const requestOtp = async (confirmedSwitch = false) => {
    setError("");
    const phoneDigits = phone.replace(/\D/g, "");
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      setError("Enter a valid 10-digit Indian mobile number starting with 6–9.");
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid Email ID.");
      return;
    }

    // Phone-to-email conflict check (phone number is the primary account key)
    const existing = findCustomerByPhone(phoneDigits);
    if (
      existing &&
      cleanEmail &&
      !isPlaceholderEmail(existing.email) &&
      existing.email.trim().toLowerCase() !== cleanEmail &&
      !confirmedSwitch &&
      !switchEmailConfirmed
    ) {
      setEmailConflict({
        existingCustomer: existing,
        existingEmail: existing.email.trim().toLowerCase(),
        maskedEmail: maskEmailAddress(existing.email),
        enteredEmail: cleanEmail,
      });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/whatsapp/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phoneDigits,
          name: cleanName,
          email: cleanEmail,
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
      setDeliveryMode(data.deliveryMode ?? "whatsapp");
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
    void requestOtp(false);
  };

  const handleConfirmSwitchEmail = () => {
    setEmailConflict(null);
    setSwitchEmailConfirmed(true);
    void requestOtp(true);
  };

  const handleUseExistingOrOtherEmail = () => {
    setEmailConflict(null);
    setSwitchEmailConfirmed(false);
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
      const existingByPhone = findCustomerByPhone(resolvedPhone);
      const enteredEmail = email.trim().toLowerCase();
      const resolvedEmail =
        switchEmailConfirmed && enteredEmail
          ? enteredEmail
          : existingByPhone && !isPlaceholderEmail(existingByPhone.email)
            ? existingByPhone.email
            : enteredEmail || data.email || `${resolvedPhone}@whatsapp.msnportal.local`;
      const resolvedName =
        name.trim() || existingByPhone?.account.name || data.name || `Citizen ${resolvedPhone.slice(-4)}`;

      completeWhatsAppOtpLogin({
        switchEmailConfirmed,
        customerLogin: {
          id: existingByPhone?.account.id ?? data.customerId ?? `USR-WA-${resolvedPhone}`,
          name: resolvedName,
          email: resolvedEmail,
          phone: resolvedPhone,
          gender: existingByPhone?.gender ?? "Male",
          authProvider: "whatsapp_otp",
          metaAppId: data.metaAppId ?? config.metaAppId,
          phoneVerified: true,
          phoneVerifiedAt: verifiedAt,
          paymentStatus: "Paid",
          paidAmountInr: existingByPhone?.paidAmountInr ?? 0,
          paymentMethod: "UPI QR",
          lastOrderId: existingByPhone?.lastOrderId ?? "",
          lastTransactionId: existingByPhone?.lastTransactionId ?? "",
          paidAt: existingByPhone?.paidAt ?? verifiedAt,
          totalLogins: (existingByPhone?.totalLogins ?? 0) + 1,
          createdAt: existingByPhone?.account.createdAt ?? verifiedAt,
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
    setEmailConflict(null);
    setSwitchEmailConfirmed(false);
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
      {/* 2-Step Indicator: 1. PHONE -> 2. OTP */}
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

      {/* STEP 1: Minimal Fields Only (Full Name, Email ID, 10-digit Phone Number) */}
      {step === "phone" && (
        <form onSubmit={handleSendOtpSubmit} className="space-y-3.5 animate-fade-up">
          {/* Full Name */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Full Name
            </label>
            <div className="relative">
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                placeholder="Enter your full name"
                className="portal-input !h-11 !rounded-xl !pr-10"
              />
              <User className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            </div>
          </div>

          {/* Email ID */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Email ID
            </label>
            <div className="relative">
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSwitchEmailConfirmed(false);
                  setEmailConflict(null);
                  setError("");
                }}
                placeholder="you@example.com"
                className="portal-input !h-11 !rounded-xl !pr-10"
              />
              <Mail className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            </div>
          </div>

          {/* 10-digit Phone Number (+91) */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Phone Number <span className="text-rose-500">*</span>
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
                    setSwitchEmailConfirmed(false);
                    setEmailConflict(null);
                    setError("");
                  }}
                  placeholder="10-digit WhatsApp number"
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
            <span>
              {busy
                ? "Sending OTP..."
                : intent === "signup"
                  ? "Send OTP to Create Account"
                  : "Send OTP via WhatsApp"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* STEP 2: OTP Verification -> Restore or Create Account */}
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
                Enter 6-Digit OTP <span className="text-rose-500">*</span>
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
              onClick={() => void requestOtp(switchEmailConfirmed)}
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

      {/* Phone-to-Email Conflict & Data-Loss Confirmation Modal */}
      {emailConflict && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-conflict-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-amber-500/40 p-5 shadow-2xl animate-fade-up"
            style={{ background: "var(--bg-surface-strong)" }}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3
                  id="email-conflict-title"
                  className="text-sm font-extrabold text-[var(--text-primary)]"
                >
                  Mobile Number Already Linked
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  This mobile number is already linked to{" "}
                  <strong className="font-mono text-[var(--text-primary)]">
                    {emailConflict.maskedEmail}
                  </strong>
                  . Continuing with a different email (
                  <span className="font-mono">{emailConflict.enteredEmail}</span>) may cause data
                  loss or account mismatch.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={handleConfirmSwitchEmail}
                className="app-submit-pill !h-10 flex-1 !rounded-xl !text-xs"
              >
                Yes, Continue / Switch Email
              </button>
              <button
                type="button"
                onClick={handleUseExistingOrOtherEmail}
                className="portal-btn-secondary !h-10 flex-1 !rounded-xl !text-xs font-bold"
              >
                Use Existing / Other Email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
