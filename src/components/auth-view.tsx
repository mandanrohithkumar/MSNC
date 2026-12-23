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
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Moon,
  Phone,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
} from "lucide-react";
import { META_APP_ID, SUPPORT_HOTLINE, isValidMobile } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type {
  GenderOption,
  Language,
  RegisteredCustomerCredential,
  UserRole,
} from "@/lib/types";
import { AuthWhatsAppPaymentFlow } from "./auth-whatsapp-payment-flow";
import { MsnBrandLogo } from "./msn-brand-logo";

type AuthMode = "whatsapp_otp" | "login" | "signup";

const ROLE_BUTTON_LABEL: Record<UserRole, string> = {
  customer: "CUSTOMER",
  owner: "OWNER",
  admin: "SUPER ADMIN",
};

const GENDER_OPTIONS: GenderOption[] = ["Male", "Female", "Other"];

export function AuthView() {
  const {
    state,
    signIn,
    registerCustomer,
    findRegisteredAccount,
    authenticateStaff,
    verifyCustomerResetOtp,
    resetCustomerPasswordWithOtp,
    toggleTheme,
    setLanguage,
  } = usePortal();

  const [mode, setMode] = useState<AuthMode>("whatsapp_otp");
  const [rolePanelOpen, setRolePanelOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>("customer");

  // Login State
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [signupNotice, setSignupNotice] = useState("");

  // Customer Password Login -> Mandatory WhatsApp OTP 2-Step State
  const [pendingLoginCustomer, setPendingLoginCustomer] =
    useState<RegisteredCustomerCredential | null>(null);
  const [loginOtpChallengeId, setLoginOtpChallengeId] = useState("");
  const [loginOtpMaskedPhone, setLoginOtpMaskedPhone] = useState("");
  const [loginOtpDeliveryMode, setLoginOtpDeliveryMode] = useState<"whatsapp" | "sandbox">(
    "whatsapp"
  );
  const [loginOtpNotice, setLoginOtpNotice] = useState("");
  const [loginSandboxOtp, setLoginSandboxOtp] = useState<string | null>(null);
  const [loginOtpInput, setLoginOtpInput] = useState("");
  const [loginOtpExpiresAtMs, setLoginOtpExpiresAtMs] = useState(0);
  const [loginOtpResendCooldown, setLoginOtpResendCooldown] = useState(0);
  const [loginOtpNowMs, setLoginOtpNowMs] = useState(() => Date.now());
  const [loginOtpCopied, setLoginOtpCopied] = useState(false);
  const [loginOtpMetaAppId, setLoginOtpMetaAppId] = useState(META_APP_ID);

  useEffect(() => {
    if (!pendingLoginCustomer) return;
    setLoginOtpNowMs(Date.now());
    const id = window.setInterval(() => {
      setLoginOtpNowMs(Date.now());
      setLoginOtpResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [pendingLoginCustomer]);

  const clearPendingLoginOtp = () => {
    setPendingLoginCustomer(null);
    setLoginOtpChallengeId("");
    setLoginOtpMaskedPhone("");
    setLoginOtpNotice("");
    setLoginSandboxOtp(null);
    setLoginOtpInput("");
    setLoginOtpExpiresAtMs(0);
    setLoginOtpResendCooldown(0);
    setLoginError("");
  };

  const sendOtpForCustomerLogin = async (registered: RegisteredCustomerCredential) => {
    setLoginBusy(true);
    setLoginError("");
    try {
      const phoneDigits = registered.phone.replace(/\D/g, "").slice(-10);
      const res = await fetch("/api/auth/whatsapp/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phoneDigits,
          name: registered.account.name,
          email: registered.email,
          gender: registered.gender,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        challengeId?: string;
        maskedPhone?: string;
        deliveryMode?: "whatsapp" | "sandbox";
        expiresAt?: string;
        resendAfterSeconds?: number;
        sandboxOtp?: string;
        notice?: string;
        metaAppId?: string;
      };
      if (!res.ok || !data.ok || !data.challengeId) {
        setLoginError(data.error ?? "Failed to send WhatsApp login OTP.");
        return;
      }

      setPendingLoginCustomer(registered);
      setLoginOtpChallengeId(data.challengeId);
      setLoginOtpMaskedPhone(data.maskedPhone ?? `+91 ••••••${phoneDigits.slice(-4)}`);
      setLoginOtpDeliveryMode(data.deliveryMode ?? "whatsapp");
      setLoginOtpNotice(data.notice ?? "");
      setLoginSandboxOtp(data.sandboxOtp ?? null);
      setLoginOtpMetaAppId(data.metaAppId ?? META_APP_ID);
      setLoginOtpInput("");
      setLoginOtpExpiresAtMs(
        data.expiresAt ? new Date(data.expiresAt).getTime() : Date.now() + 5 * 60 * 1000
      );
      setLoginOtpResendCooldown(data.resendAfterSeconds ?? 30);
      setLoginOtpNowMs(Date.now());
    } catch {
      setLoginError("Network error sending WhatsApp OTP. Please try again.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingLoginCustomer) return;
    setLoginError("");

    const cleanOtp = loginOtpInput.replace(/\D/g, "");
    if (cleanOtp.length !== 6) {
      setLoginError("Please enter the complete 6-digit OTP sent to your WhatsApp.");
      return;
    }

    setLoginBusy(true);
    try {
      const phoneDigits = pendingLoginCustomer.phone.replace(/\D/g, "").slice(-10);
      const res = await fetch("/api/auth/whatsapp/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: loginOtpChallengeId,
          phone: phoneDigits,
          otp: cleanOtp,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setLoginError(data.error ?? "Invalid OTP. Access remains locked.");
        return;
      }

      const verifiedCustomer = pendingLoginCustomer;
      clearPendingLoginOtp();
      signIn(
        { ...verifiedCustomer.account, provider: "whatsapp_otp" },
        "Customer Sign In (Password + WhatsApp OTP)"
      );
    } catch {
      setLoginError("Network error verifying WhatsApp OTP.");
    } finally {
      setLoginBusy(false);
    }
  };

  // Forgot Password / 6-Digit Support OTP Reset State
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotOtpVerified, setForgotOtpVerified] = useState(false);
  const [forgotVerifiedName, setForgotVerifiedName] = useState("");
  const [forgotNewPass, setForgotNewPass] = useState("");
  const [forgotConfirmPass, setForgotConfirmPass] = useState("");
  const [showForgotNewPass, setShowForgotNewPass] = useState(false);
  const [showForgotConfirmPass, setShowForgotConfirmPass] = useState(false);
  const [forgotError, setForgotError] = useState("");

  // Sign Up State
  const [signupEmail, setSignupEmail] = useState("");
  const [signupGender, setSignupGender] = useState<GenderOption>("Male");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");
  const [showCreatePass, setShowCreatePass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [signupError, setSignupError] = useState("");

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    const trimmed = loginEmail.trim();
    if (!trimmed) {
      setLoginError("Please enter your registered Email ID or 10-digit mobile number.");
      return;
    }
    if (!loginPassword.trim()) {
      setLoginError("Please enter your password.");
      return;
    }

    // Strict Registered Customer check + mandatory WhatsApp OTP 2-step verification
    if (selectedRole === "customer") {
      const registered = findRegisteredAccount(trimmed);
      if (!registered) {
        setLoginError(
          "No active customer account found for this Email ID or Mobile. Use WhatsApp OTP or Sign Up First."
        );
        return;
      }
      if (!registered.password) {
        setLoginError(
          "This account uses WhatsApp OTP & Payment sign-in. Switch to the WhatsApp OTP tab above."
        );
        return;
      }
      if (registered.password !== loginPassword) {
        setLoginError("Incorrect password for this registered customer account.");
        return;
      }
      await sendOtpForCustomerLogin(registered);
      return;
    }

    // Strict Registered Owner / Super Admin check — ONLY created staff + Permanent Root Super Admin
    const staffAuth = authenticateStaff({
      role: selectedRole,
      identifier: trimmed,
      password: loginPassword,
    });
    if (!staffAuth.ok || !staffAuth.account) {
      setLoginError(
        staffAuth.error ??
          `Unauthorized credentials for ${ROLE_BUTTON_LABEL[selectedRole]}. Only registered accounts created by Super Admin can sign in.`
      );
      return;
    }

    signIn(staffAuth.account, `${ROLE_BUTTON_LABEL[selectedRole]} Sign In`);
  };

  const openForgotPassword = () => {
    setLoginError("");
    setSignupNotice("");
    setForgotIdentifier(loginEmail.trim());
    setForgotOtp("");
    setForgotOtpVerified(false);
    setForgotVerifiedName("");
    setForgotNewPass("");
    setForgotConfirmPass("");
    setForgotError("");
    setShowForgotNewPass(false);
    setShowForgotConfirmPass(false);
    setForgotMode(true);
  };

  const closeForgotPassword = () => {
    setForgotMode(false);
    setForgotError("");
    setForgotOtp("");
    setForgotOtpVerified(false);
    setForgotVerifiedName("");
    setForgotNewPass("");
    setForgotConfirmPass("");
  };

  const handleVerifyForgotOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError("");

    if (!forgotIdentifier.trim()) {
      setForgotOtpVerified(false);
      setForgotError("Please enter your registered Email ID or 10-digit Phone Number.");
      return;
    }

    const res = verifyCustomerResetOtp(forgotIdentifier, forgotOtp);
    if (!res.ok || !res.customer) {
      setForgotOtpVerified(false);
      setForgotVerifiedName("");
      setForgotError(
        res.error ?? `Invalid or expired OTP. Please call ${SUPPORT_HOTLINE} for a valid OTP.`
      );
      return;
    }

    setForgotOtpVerified(true);
    setForgotVerifiedName(res.customer.account.name);
    setForgotError("");
  };

  const handleResetPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError("");

    if (!forgotOtpVerified) {
      setForgotError(`Please verify your 6-digit OTP first. Call ${SUPPORT_HOTLINE} for support.`);
      return;
    }
    if (forgotNewPass.length < 6) {
      setForgotError("Create New Password must be at least 6 characters long.");
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotError("Confirm New Password does not match Create New Password.");
      return;
    }

    const res = resetCustomerPasswordWithOtp({
      identifier: forgotIdentifier,
      otp: forgotOtp,
      newPassword: forgotNewPass,
    });
    if (!res.ok) {
      setForgotOtpVerified(false);
      setForgotError(
        res.error ?? `Invalid or expired OTP. Please call ${SUPPORT_HOTLINE} for a valid OTP.`
      );
      return;
    }

    const updatedEmail = res.email ?? forgotIdentifier.trim();
    setLoginEmail(updatedEmail);
    setLoginPassword("");
    closeForgotPassword();
    setSignupNotice(
      `Password reset successful for ${updatedEmail}. Sign in below with your new password.`
    );
  };

  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError("");

    const emailTrimmed = signupEmail.trim();
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed);
    if (!emailOk) {
      setSignupError("Please enter a valid Email ID.");
      return;
    }

    const phoneDigits = signupPhone.replace(/\D/g, "");
    if (phoneDigits.length !== 10 || !isValidMobile(phoneDigits)) {
      setSignupError("Phone Number must be a valid 10-digit mobile number.");
      return;
    }

    if (signupPassword.length < 6) {
      setSignupError("Create Password must be at least 6 characters long.");
      return;
    }

    if (signupPassword !== signupConfirm) {
      setSignupError("Confirm Password does not match Create Password.");
      return;
    }

    const result = registerCustomer({
      email: emailTrimmed,
      gender: signupGender,
      phone: phoneDigits,
      password: signupPassword,
    });

    if (!result.ok) {
      setSignupError(result.error ?? "Unable to register account.");
      return;
    }

    // Clear sign-up inputs and switch smoothly back to Citizen Log In with Email prefilled
    setLoginEmail(emailTrimmed);
    setLoginPassword("");
    setSelectedRole("customer");
    setSignupEmail("");
    setSignupPhone("");
    setSignupPassword("");
    setSignupConfirm("");
    setSignupError("");
    setSignupNotice(
      `Account created for ${emailTrimmed}. Enter your password below to sign in.`
    );
    setMode("login");
  };

  const switchMode = (nextMode: AuthMode) => {
    if (selectedRole !== "customer" && nextMode === "signup") {
      setMode("login");
      return;
    }
    setMode(nextMode);
    setForgotMode(false);
    clearPendingLoginOtp();
    setLoginError("");
    setSignupError("");
    setForgotError("");
    if (nextMode === "signup") {
      setSignupNotice("");
    }
  };

  const isCustomerRole = selectedRole === "customer";
  const effectiveMode: AuthMode = isCustomerRole ? mode : "login";

  const activeBadgeStyle =
    selectedRole === "customer"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
      : selectedRole === "owner"
        ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
        : "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30";

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-x-hidden pb-safe">
      {/* Minimal top-right Theme & Language utility bar */}
      <div className="pt-safe-nav mx-auto flex w-full max-w-[1280px] items-center justify-end gap-2 px-4 sm:px-6">
        <select
          aria-label="Language"
          value={state.language}
          onChange={(e) => setLanguage(e.target.value as Language)}
          className="portal-input !w-auto !rounded-full !py-1.5 !px-3 !text-xs font-semibold"
        >
          <option value="en">EN</option>
          <option value="te">తెలుగు</option>
          <option value="hi">हिंदी</option>
        </select>
        <button
          type="button"
          onClick={toggleTheme}
          className="portal-btn-secondary !h-9 !w-9 !rounded-full !p-0"
          aria-label={
            state.theme === "dark"
              ? "Switch to Total White theme"
              : "Switch to Total Black theme"
          }
          title={
            state.theme === "dark"
              ? "Total Black active — Switch to Total White (#FFFFFF)"
              : "Total White active — Switch to Total Black (#000000)"
          }
        >
          {state.theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-slate-600" />
          )}
        </button>
      </div>

      {/* Single Centered Authentication Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <div
          className="w-full max-w-[460px] rounded-3xl border p-6 shadow-xl transition-colors sm:p-8 animate-fade-up"
          style={{
            background: "var(--auth-card-bg)",
            borderColor: "var(--auth-card-border)",
          }}
        >
          {/* Top Logo & Header (Clickable Role Switcher) */}
          <div className="flex flex-col items-center text-center">
            <button
              type="button"
              onClick={() => setRolePanelOpen((v) => !v)}
              aria-expanded={rolePanelOpen}
              aria-label="Toggle user access role switcher"
              title="Click to reveal or switch access roles"
              className="group relative flex h-16 w-16 cursor-pointer items-center justify-center rounded-2xl border border-slate-100 bg-white p-1 shadow-md transition-transform duration-150 hover:scale-[1.04] active:scale-95 dark:border-slate-700/60"
            >
              <MsnBrandLogo className="h-full w-full" rounded="rounded-xl" />
              <span
                className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-[#22C55E] ring-2 ring-white dark:ring-slate-900"
                aria-hidden="true"
              />
            </button>

            <h1 className="mt-4 text-xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              MSN COMMUNICATION
            </h1>
            <p className="mt-1 text-xs font-medium text-[var(--text-muted)] sm:text-sm">
              Official Citizen &amp; Customer Services Sign-In
            </p>
            <button
              type="button"
              onClick={() => setRolePanelOpen((v) => !v)}
              className="mt-1.5 cursor-pointer text-[11px] font-medium text-sky-600 transition hover:underline dark:text-sky-400"
            >
              Tip: Click the MSN logo above to reveal / switch access roles
            </button>
          </div>

          {/* Hidden Role Switcher Panel */}
          {rolePanelOpen && (
            <div
              className="mt-5 rounded-2xl border border-[var(--border-subtle)] p-3.5 animate-fade-up"
              style={{ background: "var(--auth-role-box-bg)" }}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  SELECT USER ACCESS ROLE
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${activeBadgeStyle}`}
                >
                  {ROLE_BUTTON_LABEL[selectedRole]}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {/* 1. Customer */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRole("customer");
                    setLoginError("");
                  }}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition active:scale-[0.97] ${selectedRole === "customer"
                    ? "border-emerald-400 bg-emerald-50/70 shadow-sm dark:border-emerald-500/70 dark:bg-emerald-500/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] hover:border-emerald-300"
                    }`}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300">
                    <User className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)]">Customer</span>
                </button>

                {/* 2. Owner */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRole("owner");
                    setMode("login");
                    setForgotMode(false);
                    setLoginError("");
                    setForgotError("");
                  }}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition active:scale-[0.97] ${selectedRole === "owner"
                    ? "border-amber-400 bg-amber-50/70 shadow-sm dark:border-amber-500/70 dark:bg-amber-500/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] hover:border-amber-300"
                    }`}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300">
                    <Shield className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)]">Owner</span>
                </button>

                {/* 3. Super Admin */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRole("admin");
                    setMode("login");
                    setForgotMode(false);
                    setLoginError("");
                    setForgotError("");
                  }}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition active:scale-[0.97] ${selectedRole === "admin"
                    ? "border-indigo-400 bg-indigo-50/70 shadow-sm dark:border-indigo-500/70 dark:bg-indigo-500/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] hover:border-indigo-300"
                    }`}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)]">Super Admin</span>
                </button>
              </div>
            </div>
          )}

          {/* Segmented Mode Toggle (WhatsApp OTP vs. Password Login vs. Sign Up) — visible ONLY for Customer */}
          {isCustomerRole && (
            <div
              className="mt-5 grid grid-cols-3 gap-1 rounded-2xl p-1.5"
              style={{ background: "var(--auth-segment-bg)" }}
            >
              <button
                type="button"
                onClick={() => switchMode("whatsapp_otp")}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-center transition ${effectiveMode === "whatsapp_otp" ? "shadow-sm" : "opacity-80 hover:opacity-100"
                  }`}
                style={
                  effectiveMode === "whatsapp_otp"
                    ? { background: "var(--auth-segment-active)" }
                    : undefined
                }
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full ${effectiveMode === "whatsapp_otp"
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                </span>
                <span className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                  WhatsApp OTP
                </span>
              </button>

              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-center transition ${effectiveMode === "login" ? "shadow-sm" : "opacity-80 hover:opacity-100"
                  }`}
                style={
                  effectiveMode === "login"
                    ? { background: "var(--auth-segment-active)" }
                    : undefined
                }
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full ${effectiveMode === "login"
                    ? "bg-slate-900 text-white dark:bg-sky-500"
                    : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                </span>
                <span className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                  Password
                </span>
              </button>

              <button
                type="button"
                onClick={() => switchMode("signup")}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-center transition ${effectiveMode === "signup" ? "shadow-sm" : "opacity-80 hover:opacity-100"
                  }`}
                style={
                  effectiveMode === "signup"
                    ? { background: "var(--auth-segment-active)" }
                    : undefined
                }
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full ${effectiveMode === "signup"
                    ? "bg-amber-500 text-white"
                    : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <span className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                  Sign Up
                </span>
              </button>
            </div>
          )}

          {/* VIEW 0: WhatsApp OTP + Fixed-Price Web Payments (Customer Default) */}
          {isCustomerRole && effectiveMode === "whatsapp_otp" && <AuthWhatsAppPaymentFlow />}

          {/* VIEW A: Log In */}
          {effectiveMode === "login" && !forgotMode && !pendingLoginCustomer && (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-5 space-y-4 animate-fade-up">
              {/* Soft Blue Info Callout Bar — visible ONLY for Customer */}
              {isCustomerRole && (
                <div
                  className="rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed"
                  style={{
                    background: "var(--auth-info-bg)",
                    borderColor: "var(--auth-info-border)",
                    color: "var(--auth-info-text)",
                  }}
                >
                  • Sign-In Mode: Enter registered email or mobile to access services &amp; personal
                  vault.
                </div>
              )}

              {isCustomerRole && signupNotice && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{signupNotice}</span>
                </div>
              )}

              {/* Email ID / Mobile */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  {isCustomerRole ? "Email ID" : "Registered Email ID or Mobile"}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={loginEmail}
                    onChange={(e) => {
                      setLoginEmail(e.target.value);
                      setLoginError("");
                    }}
                    placeholder={
                      isCustomerRole
                        ? "Enter your registered Email ID"
                        : "Enter registered Email ID or 10-digit mobile"
                    }
                    className="portal-input !h-11 !rounded-xl !pr-10"
                  />
                  <Mail className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Password
                  </label>
                  {isCustomerRole && (
                    <button
                      type="button"
                      onClick={openForgotPassword}
                      className="text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showLoginPass ? "text" : "password"}
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      setLoginError("");
                    }}
                    placeholder={`Enter your ${selectedRole === "customer"
                      ? "customer"
                      : selectedRole === "owner"
                        ? "operator"
                        : "admin"
                      } password`}
                    className="portal-input !h-11 !rounded-xl !pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                    aria-label={showLoginPass ? "Hide password" : "Show password"}
                  >
                    {showLoginPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {loginError && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
                  {loginError}
                </p>
              )}

              {/* Primary Warm Orange-to-Amber Button */}
              <button
                type="submit"
                disabled={loginBusy}
                className="app-submit-pill w-full !rounded-xl disabled:opacity-65"
              >
                {loginBusy
                  ? "Sending WhatsApp OTP..."
                  : isCustomerRole
                    ? "Verify Password & Send WhatsApp OTP"
                    : `Sign in as ${ROLE_BUTTON_LABEL[selectedRole]}`}
                <ArrowRight className="h-4 w-4" />
              </button>

              {/* Bottom Footer Link — visible ONLY for Customer */}
              {isCustomerRole && (
                <p className="pt-1 text-center text-xs text-[var(--text-muted)]">
                  Prefer WhatsApp verification?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("whatsapp_otp")}
                    className="font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    Sign in with WhatsApp OTP
                  </button>
                </p>
              )}
            </form>
          )}

          {/* VIEW A-1: Customer Password Login — Mandatory WhatsApp OTP Verification */}
          {isCustomerRole && effectiveMode === "login" && !forgotMode && pendingLoginCustomer && (() => {
            const remSec = Math.max(0, Math.ceil((loginOtpExpiresAtMs - loginOtpNowMs) / 1000));
            const mm = Math.floor(remSec / 60);
            const ss = String(remSec % 60).padStart(2, "0");
            return (
              <form
                onSubmit={(e) => void handleVerifyLoginOtp(e)}
                className="mt-5 space-y-4 animate-fade-up"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={clearPendingLoginOtp}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to Password</span>
                  </button>
                  <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                    {loginOtpMaskedPhone}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                    <MessageCircle className="h-3.5 w-3.5" />
                    Meta App ID: <span className="font-mono">{loginOtpMetaAppId}</span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      loginOtpDeliveryMode === "whatsapp"
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-200"
                        : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {loginOtpDeliveryMode === "whatsapp" ? "WhatsApp Sent" : "Sandbox Mode"}
                  </span>
                </div>

                {loginOtpDeliveryMode === "sandbox" ? (
                  <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/12 p-3 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                      <span>{loginOtpNotice}</span>
                    </div>
                    {loginSandboxOtp && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-[var(--bg-surface-strong)] px-3 py-2">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            Localhost Sandbox OTP
                          </p>
                          <p className="font-mono text-lg font-extrabold tracking-[0.25em] text-amber-600 dark:text-amber-300">
                            {loginSandboxOtp}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(loginSandboxOtp);
                            } catch {
                              // ignore
                            }
                            setLoginOtpCopied(true);
                            window.setTimeout(() => setLoginOtpCopied(false), 1800);
                          }}
                          className="portal-btn-secondary !h-8 !rounded-lg !px-2.5 !text-[11px]"
                        >
                          {loginOtpCopied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{loginOtpCopied ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {loginOtpNotice ||
                        "Enter the 6-digit OTP sent to your WhatsApp number to complete sign in."}
                    </span>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[var(--text-secondary)]">
                      Enter 6-Digit Login OTP <span className="text-rose-500">*</span>
                    </label>
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        remSec === 0 ? "text-rose-500" : "text-emerald-500"
                      }`}
                    >
                      {remSec === 0 ? "Expired" : `Expires ${mm}:${ss}`}
                    </span>
                  </div>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={loginOtpInput}
                    onChange={(e) => {
                      setLoginOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6));
                      setLoginError("");
                    }}
                    placeholder="••••••"
                    className="portal-input !h-12 !rounded-xl text-center font-mono text-xl font-extrabold tracking-[0.45em]"
                  />
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-muted)]">Didn&apos;t receive the OTP?</span>
                  <button
                    type="button"
                    disabled={loginBusy || loginOtpResendCooldown > 0}
                    onClick={() => void sendOtpForCustomerLogin(pendingLoginCustomer)}
                    className="inline-flex items-center gap-1 font-bold text-amber-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-amber-400"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>
                      {loginOtpResendCooldown > 0
                        ? `Resend in ${loginOtpResendCooldown}s`
                        : "Resend OTP"}
                    </span>
                  </button>
                </div>

                {loginError && (
                  <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loginBusy || loginOtpInput.length !== 6 || remSec === 0}
                  className="app-submit-pill w-full !rounded-xl disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{loginBusy ? "Verifying OTP..." : "Verify OTP & Sign In"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            );
          })()}

          {/* VIEW A-2: Customer Forgot Password — Support Hotline 6-Digit OTP Verification */}
          {isCustomerRole && effectiveMode === "login" && forgotMode && (
            <div className="mt-5 space-y-4 animate-fade-up">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={closeForgotPassword}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Citizen Log In</span>
                </button>
                <span className="otp-hotline-pill inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                  <Phone className="h-3 w-3" />
                  Hotline: {SUPPORT_HOTLINE}
                </span>
              </div>

              <div className="otp-generator-banner rounded-2xl p-3.5 text-xs leading-relaxed">
                <p className="font-bold text-[var(--text-primary)]">
                  Verified Support Hotline Password Reset
                </p>
                <p className="mt-1 text-[var(--text-secondary)]">
                  To reset your password, please call{" "}
                  <a
                    href={`tel:${SUPPORT_HOTLINE}`}
                    className="font-extrabold text-amber-600 underline dark:text-amber-400"
                  >
                    Support Hotline: {SUPPORT_HOTLINE}
                  </a>{" "}
                  to receive your verified 6-digit OTP from the administrator.
                </p>
              </div>

              <form onSubmit={handleVerifyForgotOtp} className="space-y-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    Registered Email ID or 10-Digit Phone Number{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={forgotIdentifier}
                      onChange={(e) => {
                        setForgotIdentifier(e.target.value);
                        setForgotOtpVerified(false);
                        setForgotVerifiedName("");
                        setForgotError("");
                      }}
                      placeholder="Registered Email ID or 10-digit mobile"
                      className="portal-input !h-11 !rounded-xl !pr-10"
                    />
                    <Mail className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[var(--text-secondary)]">
                      6-Digit Support OTP <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {forgotOtp.length}/6 digits
                    </span>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={forgotOtp}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                        setForgotOtp(digits);
                        setForgotOtpVerified(false);
                        setForgotVerifiedName("");
                        setForgotError("");
                      }}
                      placeholder="Enter 6-digit OTP"
                      className="portal-input !h-11 flex-1 !rounded-xl font-mono text-base font-bold tracking-[0.25em]"
                    />
                    <button
                      type="submit"
                      className="portal-btn-primary !h-11 shrink-0 !rounded-xl !px-4 !text-xs font-bold"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Verify OTP</span>
                    </button>
                  </div>
                </div>
              </form>

              {forgotError && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
                  {forgotError}
                </p>
              )}

              {/* Strict Conditional Unlock: ONLY render password creation fields when OTP is strictly verified */}
              {forgotOtpVerified && (
                <form
                  onSubmit={handleResetPasswordSubmit}
                  className="space-y-3.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 animate-fade-up"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>6-Digit OTP Verified for {forgotVerifiedName}</span>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Create New Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        required
                        type={showForgotNewPass ? "text" : "password"}
                        value={forgotNewPass}
                        onChange={(e) => {
                          setForgotNewPass(e.target.value);
                          setForgotError("");
                        }}
                        placeholder="At least 6 characters"
                        className="portal-input !h-11 !rounded-xl !pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotNewPass((v) => !v)}
                        className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                        aria-label={showForgotNewPass ? "Hide new password" : "Show new password"}
                      >
                        {showForgotNewPass ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Confirm New Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        required
                        type={showForgotConfirmPass ? "text" : "password"}
                        value={forgotConfirmPass}
                        onChange={(e) => {
                          setForgotConfirmPass(e.target.value);
                          setForgotError("");
                        }}
                        placeholder="Re-enter new password"
                        className={`portal-input !h-11 !rounded-xl !pr-10 ${
                          forgotConfirmPass && forgotConfirmPass !== forgotNewPass
                            ? "!border-rose-400 focus:!border-rose-500"
                            : ""
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotConfirmPass((v) => !v)}
                        className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                        aria-label={
                          showForgotConfirmPass
                            ? "Hide confirm new password"
                            : "Show confirm new password"
                        }
                      >
                        {showForgotConfirmPass ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {forgotConfirmPass && forgotConfirmPass !== forgotNewPass && (
                      <p className="mt-1 text-[11px] font-medium text-rose-500">
                        Passwords do not match.
                      </p>
                    )}
                  </div>

                  <button type="submit" className="app-submit-pill w-full !rounded-xl">
                    Reset Password
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>
          )}

          {/* VIEW B: 2. Sign Up (New Registration — Customer only) */}
          {isCustomerRole && effectiveMode === "signup" && (
            <form onSubmit={handleSignupSubmit} className="mt-5 space-y-3.5 animate-fade-up">
              {/* Email ID */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Email ID <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    required
                    type="email"
                    value={signupEmail}
                    onChange={(e) => {
                      setSignupEmail(e.target.value);
                      setSignupError("");
                    }}
                    placeholder="citizen@example.com"
                    className="portal-input !h-11 !rounded-xl !pr-10"
                  />
                  <Mail className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                </div>
              </div>

              {/* Gender */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  Gender <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {GENDER_OPTIONS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSignupGender(g)}
                      className={`h-10 rounded-xl border text-xs font-semibold transition ${signupGender === g
                        ? "pill-nav-active shadow-sm"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-amber-400/60"
                        }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* Phone Number (strictly numeric, exactly 10 digits only) */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <span
                    className={`text-[11px] font-semibold ${signupPhone.length === 10
                      ? "text-emerald-500"
                      : "text-[var(--text-muted)]"
                      }`}
                  >
                    {signupPhone.length}/10 digits
                  </span>
                </div>
                <div className="relative">
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="\d{10}"
                    value={signupPhone}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 10);
                      setSignupPhone(digitsOnly);
                      setSignupError("");
                    }}
                    placeholder="10-digit mobile number"
                    className="portal-input !h-11 !rounded-xl !pr-10 font-mono"
                  />
                  <Phone className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                </div>
              </div>

              {/* Create Password */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Create Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    required
                    type={showCreatePass ? "text" : "password"}
                    value={signupPassword}
                    onChange={(e) => {
                      setSignupPassword(e.target.value);
                      setSignupError("");
                    }}
                    placeholder="At least 6 characters"
                    className="portal-input !h-11 !rounded-xl !pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePass((v) => !v)}
                    className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                    aria-label={showCreatePass ? "Hide create password" : "Show create password"}
                  >
                    {showCreatePass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Confirm Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    required
                    type={showConfirmPass ? "text" : "password"}
                    value={signupConfirm}
                    onChange={(e) => {
                      setSignupConfirm(e.target.value);
                      setSignupError("");
                    }}
                    placeholder="Re-enter password"
                    className={`portal-input !h-11 !rounded-xl !pr-10 ${signupConfirm && signupConfirm !== signupPassword
                      ? "!border-rose-400 focus:!border-rose-500"
                      : ""
                      }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass((v) => !v)}
                    className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                    aria-label={showConfirmPass ? "Hide confirm password" : "Show confirm password"}
                  >
                    {showConfirmPass ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {signupConfirm && signupConfirm !== signupPassword && (
                  <p className="mt-1 text-[11px] font-medium text-rose-500">
                    Passwords do not match.
                  </p>
                )}
              </div>

              {signupError && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
                  {signupError}
                </p>
              )}

              <button type="submit" className="app-submit-pill mt-1 w-full !rounded-xl">
                Sign Up / Create Customer Account
              </button>

              <p className="pt-1 text-center text-xs text-[var(--text-muted)]">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="font-bold text-amber-600 hover:underline dark:text-amber-400"
                >
                  Sign In
                </button>
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
