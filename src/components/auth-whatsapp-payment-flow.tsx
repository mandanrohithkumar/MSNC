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
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
} from "lucide-react";
import { META_APP_ID } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { RegisteredCustomerCredential } from "@/lib/types";

type FlowStep = "phone" | "create_account" | "otp";

interface PublicConfig {
  appEnv?: string;
  metaAppId: string;
  whatsappConfigured: boolean;
  smsConfigured?: boolean;
  supportPhone?: string;
  supportEmail?: string;
  deliveryMode: "whatsapp" | "sms" | "sandbox" | "unconfigured";
  otpExpirySeconds: number;
  resendCooldownSeconds: number;
}

interface SendOtpParams {
  phoneDigits: string;
  fullName: string;
  emailAddress: string;
  existingFlow: boolean;
  confirmedSwitch?: boolean;
  channel?: "auto" | "whatsapp" | "sms";
}

interface OtpErrorInfo {
  message: string;
  metaErrorCode?: number;
  isAllowedListError?: boolean;
  appEnv?: string;
  supportPhone?: string;
  supportEmail?: string;
  lastParams?: SendOtpParams;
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

export function AuthWhatsAppPaymentFlow() {
  const { completeWhatsAppOtpLogin, findCustomerByPhone } = usePortal();

  const [config, setConfig] = useState<PublicConfig>({
    metaAppId: META_APP_ID,
    whatsappConfigured: false,
    deliveryMode: "whatsapp",
    otpExpirySeconds: 300,
    resendCooldownSeconds: 30,
  });

  const [step, setStep] = useState<FlowStep>("phone");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [isExistingUserFlow, setIsExistingUserFlow] = useState(false);

  // Phone-to-Email conflict confirmation state
  const [emailConflict, setEmailConflict] = useState<EmailConflictState | null>(null);
  const [switchEmailConfirmed, setSwitchEmailConfirmed] = useState(false);

  // OTP challenge state
  const [challengeId, setChallengeId] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<"whatsapp" | "sms" | "sandbox">("whatsapp");
  const [deliveryNotice, setDeliveryNotice] = useState("");
  const [sandboxOtp, setSandboxOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [otpExpiresAtMs, setOtpExpiresAtMs] = useState<number>(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedSandbox, setCopiedSandbox] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [otpErrorInfo, setOtpErrorInfo] = useState<OtpErrorInfo | null>(null);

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

  const sendOtp = async (params: SendOtpParams) => {
    setBusy(true);
    setError("");
    setOtpErrorInfo(null);
    try {
      const res = await fetch("/api/auth/whatsapp/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: params.phoneDigits,
          name: params.fullName,
          email: params.emailAddress,
          channel: params.channel ?? "auto",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        appEnv?: string;
        deliveryMode?: "whatsapp" | "sms" | "sandbox";
        challengeId?: string;
        maskedPhone?: string;
        expiresAt?: string;
        resendAfterSeconds?: number;
        messageId?: string;
        sandboxOtp?: string;
        notice?: string;
        metaErrorCode?: number;
        isAllowedListError?: boolean;
        supportPhone?: string;
        supportEmail?: string;
      };

      const dispatchConfirmed =
        data.deliveryMode === "sandbox"
          ? Boolean(data.sandboxOtp)
          : Boolean(data.messageId && data.messageId !== "unknown");

      if (!res.ok || !data.ok || !data.challengeId || !dispatchConfirmed) {
        const errMsg =
          data.error ?? "Failed to confirm OTP message dispatch via WhatsApp Business API.";
        setError(errMsg);
        setOtpErrorInfo({
          message: errMsg,
          metaErrorCode: data.metaErrorCode,
          isAllowedListError: Boolean(data.isAllowedListError || data.metaErrorCode === 131030),
          appEnv: data.appEnv ?? config.appEnv,
          supportPhone: data.supportPhone ?? config.supportPhone,
          supportEmail: data.supportEmail ?? config.supportEmail,
          lastParams: params,
        });
        return;
      }

      setIsExistingUserFlow(params.existingFlow);
      if (params.confirmedSwitch) setSwitchEmailConfirmed(true);
      setChallengeId(data.challengeId);
      setMaskedPhone(data.maskedPhone ?? `+91 ••••••${params.phoneDigits.slice(-4)}`);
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
      const netMsg = "Network error contacting OTP API.";
      setError(netMsg);
      setOtpErrorInfo({
        message: netMsg,
        appEnv: config.appEnv,
        lastParams: params,
      });
    } finally {
      setBusy(false);
    }
  };

  // STEP 1: Phone Number Check -> Smart Route (Existing -> OTP directly | New -> Create Account)
  const handleContinuePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const phoneDigits = phone.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      setError("Enter a valid 10-digit Indian mobile number starting with 6–9.");
      return;
    }

    const existing = findCustomerByPhone(phoneDigits);
    if (existing) {
      // Existing phone number -> skip Create Account, go straight to OTP verification
      setName(existing.account.name);
      setEmail(existing.email);
      setSwitchEmailConfirmed(false);
      await sendOtp({
        phoneDigits,
        fullName: existing.account.name,
        emailAddress: isPlaceholderEmail(existing.email) ? "" : existing.email,
        existingFlow: true,
      });
      return;
    }

    // New phone number -> show Create Account screen (Full Name + Email ID only)
    setName("");
    setEmail("");
    setIsExistingUserFlow(false);
    setSwitchEmailConfirmed(false);
    setEmailConflict(null);
    setStep("create_account");
  };

  // STEP 2: New Number -> Create Account Submit (Full Name + Email ID) -> Send OTP
  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const phoneDigits = phone.replace(/\D/g, "");
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError("Please enter your Full Name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid Email ID.");
      return;
    }

    // Guard: if this phone number is already paired with a different email, block overwrite & warn
    const existing = findCustomerByPhone(phoneDigits);
    if (
      existing &&
      !isPlaceholderEmail(existing.email) &&
      existing.email.trim().toLowerCase() !== cleanEmail &&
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

    await sendOtp({
      phoneDigits,
      fullName: cleanName,
      emailAddress: cleanEmail,
      existingFlow: Boolean(existing),
      confirmedSwitch: switchEmailConfirmed,
    });
  };

  const handleConfirmSwitchEmail = async () => {
    if (!emailConflict) return;
    const phoneDigits = phone.replace(/\D/g, "");
    const entered = emailConflict.enteredEmail;
    setEmailConflict(null);
    setSwitchEmailConfirmed(true);
    await sendOtp({
      phoneDigits,
      fullName: name.trim() || emailConflict.existingCustomer.account.name,
      emailAddress: entered,
      existingFlow: true,
      confirmedSwitch: true,
    });
  };

  const handleUseOtherEmail = () => {
    setEmailConflict(null);
    setSwitchEmailConfirmed(false);
  };

  // STEP 3: OTP Verification -> Login (existing) or Create Account + Login (new)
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
        (isExistingUserFlow
          ? existingByPhone?.account.name
          : name.trim()) ||
        existingByPhone?.account.name ||
        data.name ||
        `Citizen ${resolvedPhone.slice(-4)}`;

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
    setOtpErrorInfo(null);
    setOtpInput("");
    setChallengeId("");
    setSandboxOtp(null);
    setEmailConflict(null);
    setSwitchEmailConfirmed(false);
    setIsExistingUserFlow(false);
    setStep("phone");
    try {
      await fetch("/api/auth/whatsapp/session", { method: "DELETE" });
    } catch {
      // ignore
    }
  };

  const renderOtpDispatchError = () => {
    if (!error && !otpErrorInfo) return null;

    if (otpErrorInfo?.isAllowedListError && otpErrorInfo.appEnv !== "production") {
      return (
        <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/12 p-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="space-y-1">
              <p className="font-bold">
                Developer / Test Mode Notice (Meta Error #131030)
              </p>
              <p className="text-[11px] leading-relaxed">
                Recipient <span className="font-mono font-semibold">+91 {phone}</span> is not in
                the allowed list. Add this number in{" "}
                <strong>
                  Meta App {config.metaAppId} &rarr; WhatsApp &rarr; API Setup &rarr; Recipient phone
                  number list
                </strong>
                , then retry.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {otpErrorInfo.lastParams && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendOtp(otpErrorInfo.lastParams!)}
                className="portal-btn-secondary !h-8 !rounded-lg !px-3 !text-[11px] font-bold"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void resetToPhone()}
              className="portal-btn-secondary !h-8 !rounded-lg !px-3 !text-[11px] font-bold"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Change Number</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-500">
        <p>{otpErrorInfo?.message ?? error}</p>
        {otpErrorInfo?.lastParams && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendOtp(otpErrorInfo.lastParams!)}
              className="portal-btn-secondary !h-7 !rounded-lg !px-2.5 !text-[11px] font-bold text-[var(--text-primary)]"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </button>
            {step !== "phone" && (
              <button
                type="button"
                onClick={() => void resetToPhone()}
                className="portal-btn-secondary !h-7 !rounded-lg !px-2.5 !text-[11px] font-bold text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Change Number</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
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
    <div className="mt-6 space-y-4 animate-fade-up">
      {/* INITIAL SCREEN: Phone Number Check Only */}
      {step === "phone" && (
        <form onSubmit={(e) => void handleContinuePhone(e)} className="space-y-4 animate-fade-up">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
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
              <span className="flex h-12 shrink-0 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 font-mono text-sm font-bold text-[var(--text-secondary)]">
                +91
              </span>
              <div className="relative flex-1">
                <input
                  required
                  autoFocus
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                    setError("");
                  }}
                  placeholder="Enter 10-digit WhatsApp number"
                  className="portal-input !h-12 !rounded-xl !pr-10 font-mono text-sm"
                />
                <Smartphone className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              </div>
            </div>
          </div>

          {renderOtpDispatchError()}

          <button
            type="submit"
            disabled={busy}
            className="app-submit-pill w-full !rounded-xl disabled:opacity-65"
          >
            <span>{busy ? "Checking & Sending OTP..." : "Continue"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* NEW NUMBER: Create Account (Title + Full Name + Email ID + Submit) */}
      {step === "create_account" && (
        <form
          onSubmit={(e) => void handleCreateAccountSubmit(e)}
          className="space-y-4 animate-fade-up"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void resetToPhone()}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Change Number</span>
            </button>
            <span className="font-mono text-xs font-semibold text-[var(--text-muted)]">
              +91 {phone}
            </span>
          </div>

          <div className="text-center">
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
              Create Account
            </h2>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                required
                autoFocus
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

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Email ID <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                required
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

          {renderOtpDispatchError()}

          <button
            type="submit"
            disabled={busy}
            className="app-submit-pill w-full !rounded-xl disabled:opacity-65"
          >
            <span>{busy ? "Sending OTP..." : "Submit"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* OTP VERIFICATION STEP (Direct for existing number, or after Submit for new number) */}
      {step === "otp" && (
        <form onSubmit={(e) => void handleVerifyOtpSubmit(e)} className="space-y-4 animate-fade-up">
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
              +91 {phone}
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
                      Localhost Sandbox OTP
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
              <span>
                {deliveryNotice ||
                  (deliveryMode === "sms"
                    ? `Enter the 6-digit OTP sent via SMS to ${maskedPhone}.`
                    : `Enter the 6-digit OTP sent to ${maskedPhone} on WhatsApp.`)}
              </span>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                6-Digit OTP <span className="text-rose-500">*</span>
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
              autoFocus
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

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              disabled={busy || resendCooldown > 0}
              onClick={() =>
                void sendOtp({
                  phoneDigits: phone.replace(/\D/g, ""),
                  fullName: name.trim(),
                  emailAddress: isPlaceholderEmail(email) ? "" : email.trim().toLowerCase(),
                  existingFlow: isExistingUserFlow,
                  confirmedSwitch: switchEmailConfirmed,
                  channel: "sms",
                })
              }
              className="font-semibold text-sky-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-sky-400"
            >
              No WhatsApp? Send SMS OTP
            </button>
            <button
              type="button"
              disabled={busy || resendCooldown > 0}
              onClick={() =>
                void sendOtp({
                  phoneDigits: phone.replace(/\D/g, ""),
                  fullName: name.trim(),
                  emailAddress: isPlaceholderEmail(email) ? "" : email.trim().toLowerCase(),
                  existingFlow: isExistingUserFlow,
                  confirmedSwitch: switchEmailConfirmed,
                  channel: "auto",
                })
              }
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
            <span>
              {busy
                ? "Verifying OTP..."
                : isExistingUserFlow
                  ? "Verify OTP & Sign In"
                  : "Verify OTP & Create Account"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* Phone-to-Email Conflict & Data-Loss Warning Modal */}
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
                  . Continuing with a different email may cause data loss.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={() => void handleConfirmSwitchEmail()}
                className="app-submit-pill !h-10 flex-1 !rounded-xl !text-xs"
              >
                Yes, Continue / Switch Email
              </button>
              <button
                type="button"
                onClick={handleUseOtherEmail}
                className="portal-btn-secondary !h-10 flex-1 !rounded-xl !text-xs font-bold"
              >
                Use Other Email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
