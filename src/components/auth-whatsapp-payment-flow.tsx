"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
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
  metaAppId: string;
  whatsappConfigured: boolean;
  googleConfigured?: boolean;
  smsConfigured?: boolean;
  deliveryMode: "whatsapp" | "sms" | "sandbox" | "unconfigured";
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

export function AuthWhatsAppPaymentFlow({
  authMethod = "mail",
}: {
  authMethod?: "phone" | "mail";
}) {
  const {
    completeWhatsAppOtpLogin,
    completeGoogleLogin,
    findCustomerByPhone,
    findRegisteredAccount,
    signIn,
    signInAsGuest,
  } = usePortal();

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
  const [mailPassword, setMailPassword] = useState("");
  const [showMailPassword, setShowMailPassword] = useState(false);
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
  const [googleBusy, setGoogleBusy] = useState(false);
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

  // Complete Google OAuth redirect callback or display friendly error
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const googleAuth = params.get("google_auth");
    const authError = params.get("auth_error");
    if (!googleAuth && !authError) return;

    const cleanUrl = () => {
      const url = new URL(window.location.href);
      url.searchParams.delete("google_auth");
      url.searchParams.delete("auth_error");
      window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
    };

    if (authError) {
      const messages: Record<string, string> = {
        google_not_configured:
          "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local / Vercel.",
        google_denied: "Google Sign-In was canceled.",
        google_invalid_state: "Google Sign-In session expired. Please try again.",
        google_missing_code: "Google Sign-In did not return a valid authorization code.",
        google_token_failed: "Unable to complete Google Sign-In token exchange. Please check your Google OAuth redirect URI.",
        google_verify_failed: "Unable to verify your Google account email. Please try again.",
        google_failed: "Google Sign-In failed. Please try again.",
      };
      setError(messages[authError] ?? "Google Sign-In failed. Please try again.");
      cleanUrl();
      return;
    }

    if (googleAuth === "1") {
      setGoogleBusy(true);
      setError("");
      fetch("/api/auth/google/session", { cache: "no-store" })
        .then(async (res) => {
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            user?: {
              sub: string;
              name: string;
              email: string;
              picture?: string;
              verifiedAt: string;
            };
          };
          if (!res.ok || !data.ok || !data.user) {
            setError("Google Sign-In session could not be verified. Please try again.");
            return;
          }
          completeGoogleLogin(data.user);
        })
        .catch(() => {
          setError("Network error completing Google Sign-In.");
        })
        .finally(() => {
          setGoogleBusy(false);
          cleanUrl();
        });
    }
  }, [completeGoogleLogin]);

  useEffect(() => {
    if (step !== "otp") return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [step]);

  useEffect(() => {
    setError("");
    if (authMethod === "mail") {
      setEmailConflict(null);
      setStep("phone");
    }
  }, [authMethod]);

  const otpRemainingSec = Math.max(0, Math.ceil((otpExpiresAtMs - nowMs) / 1000));

  const sendOtp = async (params: {
    phoneDigits: string;
    fullName: string;
    emailAddress: string;
    existingFlow: boolean;
    confirmedSwitch?: boolean;
    channel?: "auto" | "whatsapp" | "sms";
  }) => {
    setBusy(true);
    setError("");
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
        deliveryMode?: "whatsapp" | "sms" | "sandbox";
        challengeId?: string;
        maskedPhone?: string;
        expiresAt?: string;
        resendAfterSeconds?: number;
        sandboxOtp?: string;
        notice?: string;
        messageId?: string;
        metaStatus?: number;
        metaErrorCode?: number;
        recipient?: string;
      };

      if (
        !res.ok ||
        !data.ok ||
        !data.challengeId ||
        (data.deliveryMode === "whatsapp" && !data.messageId)
      ) {
        const metaMeta =
          data.metaStatus || data.metaErrorCode !== undefined
            ? ` [Meta HTTP ${data.metaStatus ?? res.status}${
                data.metaErrorCode !== undefined ? ` / Code #${data.metaErrorCode}` : ""
              }${data.recipient ? ` / To ${data.recipient}` : ""}]`
            : "";
        setError(
          `${data.error ?? "Failed to send OTP via WhatsApp Business API."}${
            data.error && metaMeta && !data.error.includes("HTTP ") ? metaMeta : ""
          }`
        );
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
      setError("Network error contacting OTP API.");
    } finally {
      setBusy(false);
    }
  };

  // Guest Mode — bypasses phone/OTP verification and opens the catalog without WhatsApp API calls
  const handleGuestLogin = () => {
    setError("");
    signInAsGuest();
  };

  // Google OAuth 2.0 Sign-In — redirects to /api/auth/google
  const handleGoogleSignIn = () => {
    setError("");
    setGoogleBusy(true);
    window.location.href = "/api/auth/google";
  };

  // Strict Mail ID & Password Sign-In — checks registered accounts strictly
  const handleMailLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const phoneDigits = phone.replace(/\D/g, "");
    const cleanEmail = email.trim().toLowerCase();
    if (!phoneDigits || !cleanEmail || !mailPassword) {
      setError("Invalid Mail ID or Password. Please fill in all fields and try again.");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      setError("Please enter a valid 10-digit Phone Number starting with 6–9.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Invalid Mail ID or Password. Please try again.");
      return;
    }

    const registered = findRegisteredAccount(cleanEmail);
    if (
      !registered ||
      registered.email.trim().toLowerCase() !== cleanEmail ||
      !registered.password ||
      registered.password !== mailPassword
    ) {
      setError("Invalid Mail ID or Password. Please try again.");
      return;
    }

    const storedPhone = (registered.phone || registered.account.phone || "").replace(/\D/g, "").slice(-10);
    if (storedPhone && storedPhone.length === 10 && storedPhone !== phoneDigits) {
      setError("Invalid Mail ID, Phone Number, or Password. Please try again.");
      return;
    }

    signIn(
      {
        ...registered.account,
        phone: storedPhone || phoneDigits,
        provider: "credentials",
      },
      "Customer Sign In (Mail & Password)"
    );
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
      {/* MAIL & PASSWORD MODE */}
      {authMethod === "mail" && (
        <form onSubmit={handleMailLoginSubmit} noValidate className="space-y-4 animate-fade-up">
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
              <span className="flex h-11 shrink-0 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 font-mono text-sm font-bold text-[var(--text-secondary)]">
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
                  placeholder="Enter 10-digit mobile number"
                  className="portal-input !h-11 !rounded-xl !pr-10 font-mono text-sm"
                />
                <Smartphone className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Mail ID <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                placeholder="you@example.com"
                className="portal-input !h-11 !rounded-xl !pr-10 text-sm"
              />
              <Mail className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                required
                type={showMailPassword ? "text" : "password"}
                autoComplete="current-password"
                value={mailPassword}
                onChange={(e) => {
                  setMailPassword(e.target.value);
                  setError("");
                }}
                placeholder="Enter your password"
                className="portal-input !h-11 !rounded-xl !pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowMailPassword((v) => !v)}
                aria-label={showMailPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              >
                {showMailPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || googleBusy}
            className="app-submit-pill w-full !rounded-xl disabled:opacity-65"
          >
            <span>Continue</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="relative flex items-center py-0.5" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              or
            </span>
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy || googleBusy}
              onClick={handleGoogleSignIn}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-4 text-sm font-semibold text-[var(--text-primary)] shadow-xs transition hover:border-[var(--text-muted)]/50 hover:bg-[var(--bg-elevated)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>{googleBusy ? "Redirecting to Google..." : "Continue with Google"}</span>
            </button>

            <button
              type="button"
              disabled={busy || googleBusy}
              onClick={handleGuestLogin}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-transparent px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-muted)]/50 hover:bg-[var(--bg-elevated)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <User className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>Continue as Guest</span>
            </button>
          </div>
        </form>
      )}

      {/* PHONE NUMBER / OTP MODE: Initial Screen */}
      {authMethod === "phone" && step === "phone" && (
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
            <span>{busy ? "Checking & Sending OTP..." : "Continue"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="relative flex items-center py-0.5" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              or
            </span>
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy || googleBusy}
              onClick={handleGoogleSignIn}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-4 text-sm font-semibold text-[var(--text-primary)] shadow-xs transition hover:border-[var(--text-muted)]/50 hover:bg-[var(--bg-elevated)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>{googleBusy ? "Redirecting to Google..." : "Continue with Google"}</span>
            </button>

            <button
              type="button"
              disabled={busy || googleBusy}
              onClick={handleGuestLogin}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-transparent px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-muted)]/50 hover:bg-[var(--bg-elevated)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <User className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>Continue as Guest</span>
            </button>
          </div>
        </form>
      )}

      {/* NEW NUMBER: Create Account (Title + Full Name + Email ID + Submit) */}
      {authMethod === "phone" && step === "create_account" && (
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
            <span>{busy ? "Sending OTP..." : "Submit"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* OTP VERIFICATION STEP (Direct for existing number, or after Submit for new number) */}
      {authMethod === "phone" && step === "otp" && (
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
