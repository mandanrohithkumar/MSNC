"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Phone,
  Shield,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { usePortal } from "@/lib/portal-store";

type SelectableStaffRole = "owner" | "super_admin";

interface AddRoleModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (role: "owner" | "admin") => void;
  anchorRef?: React.RefObject<HTMLDivElement | null>;
}

export function AddRoleModal({ open, onClose, onCreated, anchorRef }: AddRoleModalProps) {
  const { createStaffAccount } = usePortal();

  const [selectedRole, setSelectedRole] = useState<SelectableStaffRole>("owner");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Reset form strictly when popover opens (never on parent re-renders)
  useEffect(() => {
    if (!open) return;
    setSelectedRole("owner");
    setFullName("");
    setPhone("");
    setEmail("");
    setPassword("");
    setShowPass(false);
    setError("");
  }, [open]);

  // Dismiss cleanly on Escape or click outside without any full-screen overlay
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (anchorRef?.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open, anchorRef]);

  if (!open) return null;

  const isOwnerSelected = selectedRole === "owner";
  const isSuperAdminSelected = selectedRole === "super_admin";

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setError("");

    const fd = new FormData(e.currentTarget);
    const nameVal = (fullName || String(fd.get("fullName") ?? "")).trim();
    const rawPhoneVal = (phone || String(fd.get("phone") ?? "")).trim();
    const phoneDigits = rawPhoneVal.replace(/\D/g, "");
    const emailVal = (email || String(fd.get("email") ?? "")).trim().toLowerCase();
    const passwordVal = password || String(fd.get("password") ?? "");
    const storeRole: "owner" | "admin" = selectedRole === "super_admin" ? "admin" : "owner";

    if (nameVal.length < 2) {
      setError("Full Name must be at least 2 characters.");
      return;
    }
    if (phoneDigits.length !== 10 || /[^\d\s\-+()]/.test(rawPhoneVal)) {
      setError("Phone Number must be exactly 10 digits.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      setError("Please enter a valid Email ID (e.g. operator@msnportal.in).");
      return;
    }
    if (passwordVal.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    const res = createStaffAccount({
      role: storeRole,
      name: nameVal,
      phone: phoneDigits,
      email: emailVal,
      password: passwordVal,
    });

    if (!res.ok) {
      setError(res.error ?? "Unable to create account. Check inputs and try again.");
      return;
    }

    setSelectedRole("owner");
    setFullName("");
    setPhone("");
    setEmail("");
    setPassword("");
    setShowPass(false);
    setError("");
    onCreated?.(storeRole);
    onClose();
  };

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-modal="false"
      aria-label="+ Add New Role & User Account"
      style={{ marginTop: "8px", zIndex: 50 }}
      className="modal-float-card absolute top-full left-0 w-[min(490px,calc(100vw-2.5rem))] overflow-hidden rounded-2xl animate-fade-up lg:right-0 lg:left-auto"
    >
      {/* Compact Popover Header */}
      <div className="flex items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
            style={{
              background: "var(--otp-key-bg)",
              color: "var(--otp-key-color)",
            }}
          >
            <UserPlus className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
              + Add New Role &amp; User Account
            </h3>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              Create credentials and assign administrative permissions
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Compact Form Body */}
      <form onSubmit={handleSubmit} noValidate className="space-y-2.5 px-4 py-3">
        {/* Select Role * Interactive Tabs */}
        <div>
          <label className="mb-1.5 block text-[11px] font-bold text-[var(--text-secondary)]">
            Select Role <span className="text-rose-500">*</span>
          </label>
          <div
            role="tablist"
            aria-label="Select Role"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {/* Tab 1: Owner */}
            <button
              type="button"
              role="tab"
              data-role="owner"
              aria-selected={isOwnerSelected}
              onClick={() => {
                setSelectedRole("owner");
                setError("");
              }}
              className={`relative flex cursor-pointer items-start gap-2 rounded-xl border-2 p-2.5 text-left transition ${
                isOwnerSelected
                  ? "border-amber-500 bg-amber-500/14 shadow-xs"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-amber-400/60"
              }`}
            >
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  isOwnerSelected
                    ? "bg-amber-500/25 text-amber-500"
                    : "bg-[var(--bg-surface)] text-amber-500/80"
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 pr-4">
                <p className="text-xs font-extrabold text-[var(--text-primary)]">Owner</p>
                <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-secondary)]">
                  Local MSN kiosk operator with task &amp; verification controls.
                </p>
              </div>
              {isOwnerSelected && (
                <span className="absolute top-2 right-2 text-emerald-500" aria-hidden="true">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </span>
              )}
            </button>

            {/* Tab 2: Super Admin */}
            <button
              type="button"
              role="tab"
              data-role="super_admin"
              aria-selected={isSuperAdminSelected}
              onClick={() => {
                setSelectedRole("super_admin");
                setError("");
              }}
              className={`relative flex cursor-pointer items-start gap-2 rounded-xl border-2 p-2.5 text-left transition ${
                isSuperAdminSelected
                  ? "border-indigo-500 bg-indigo-500/14 shadow-xs"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-indigo-400/60"
              }`}
            >
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  isSuperAdminSelected
                    ? "bg-indigo-500/25 text-indigo-400"
                    : "bg-[var(--bg-surface)] text-indigo-400/80"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 pr-4">
                <p className="text-xs font-extrabold text-[var(--text-primary)]">Super Admin</p>
                <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-secondary)]">
                  Full root privilege for catalog, pricing, users &amp; audit vaults.
                </p>
              </div>
              {isSuperAdminSelected && (
                <span className="absolute top-2 right-2 text-emerald-500" aria-hidden="true">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Compact 2×2 Input Fields Grid */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="add-role-fullname"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Full Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="add-role-fullname"
                name="fullName"
                required
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setError("");
                }}
                placeholder={isSuperAdminSelected ? "e.g. Suresh Admin" : "e.g. Ramesh Naidu"}
                className="portal-input !h-9 !rounded-xl !pr-8 !text-xs"
              />
              <User className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="add-role-phone"
                className="text-[11px] font-semibold text-[var(--text-secondary)]"
              >
                Phone Number <span className="text-rose-500">*</span>
              </label>
              <span
                className={`text-[10px] font-bold ${
                  phone.length === 10 ? "text-emerald-500" : "text-[var(--text-muted)]"
                }`}
              >
                {phone.length}/10
              </span>
            </div>
            <div className="relative">
              <input
                id="add-role-phone"
                name="phone"
                required
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                  setError("");
                }}
                placeholder="10-digit mobile number"
                className="portal-input !h-9 !rounded-xl !pr-8 font-mono !text-xs"
              />
              <Phone className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            </div>
          </div>

          <div>
            <label
              htmlFor="add-role-email"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Email ID <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="add-role-email"
                name="email"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                placeholder={
                  isSuperAdminSelected ? "admin2@msnportal.gov.in" : "operator@msnportal.in"
                }
                className="portal-input !h-9 !rounded-xl !pr-8 !text-xs"
              />
              <Mail className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            </div>
          </div>

          <div>
            <label
              htmlFor="add-role-password"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="add-role-password"
                name="password"
                required
                minLength={6}
                autoComplete="new-password"
                type={showPass ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                placeholder="Minimum 6 characters"
                className="portal-input !h-9 !rounded-xl !pr-8 !text-xs"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label={showPass ? "Hide password" : "Show password"}
              >
                {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Compact Helper Note */}
        <p className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
          User can use this Email/Phone and Password to log in directly from the sign-in page as{" "}
          <strong className="text-[var(--text-primary)]">
            {isSuperAdminSelected ? "Super Admin" : "Owner"}
          </strong>
          .
        </p>

        {error && (
          <p
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-500"
          >
            {error}
          </p>
        )}

        {/* Compact Footer Buttons */}
        <div className="flex flex-col-reverse gap-2 border-t border-[var(--border-subtle)] pt-2.5 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="portal-btn-secondary !h-9 !rounded-xl !px-4 !text-xs font-bold"
          >
            Cancel
          </button>
          <button type="submit" className="app-submit-pill !h-9 !min-h-[36px] !rounded-xl !px-4 !text-xs">
            <Check className="h-3.5 w-3.5" />
            <span>Create &amp; Register Role</span>
          </button>
        </div>
      </form>
    </div>
  );
}
