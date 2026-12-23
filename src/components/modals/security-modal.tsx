"use client";

import { Database, KeyRound, Lock, ShieldCheck, Webhook } from "lucide-react";
import { ModalShell } from "./modal-shell";

const SECURITY_SPECS = [
  {
    icon: <KeyRound className="h-5 w-5 text-emerald-400" />,
    title: "Server-Side Redis OTPs & SMS Gateways",
    desc: "Generate CSPRNG 6-digit OTPs with 5-minute TTL in Redis, enforce per-phone/IP rate limits and attempt caps, and dispatch via DLT-compliant Indian SMS gateways (MSG91 / Twilio / Fast2SMS).",
  },
  {
    icon: <Lock className="h-5 w-5 text-sky-400" />,
    title: "Password Hashing (Argon2id / BCrypt)",
    desc: "Hash user passwords with per-user random salts using Argon2id (memory-hard) or BCrypt (cost >= 12). Never store plaintext passwords or expose hash fields in API responses.",
  },
  {
    icon: <ShieldCheck className="h-5 w-5 text-indigo-400" />,
    title: "HttpOnly / SameSite=Strict Session Cookies",
    desc: "Issue opaque rotating session tokens or short-lived JWTs stored strictly in Secure, HttpOnly, SameSite=Strict cookies with CSRF tokens and RBAC checks on every API route.",
  },
  {
    icon: <Database className="h-5 w-5 text-amber-400" />,
    title: "Atomic DB / Redis Task Locking",
    desc: "Prevent double-claiming of Pending citizen applications using SELECT ... FOR UPDATE, conditional SQL UPDATE WHERE status='Pending' AND owner_id IS NULL, or Redis SET NX EX locks.",
  },
  {
    icon: <Webhook className="h-5 w-5 text-rose-400" />,
    title: "Payment Webhook Signature Verification",
    desc: "Never trust client-reported success flags. Verify Razorpay/Cashfree HMAC-SHA256 webhook signatures server-side with idempotent transaction keys before marking orders Paid.",
  },
];

export function SecurityModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Production Security Architecture"
      subtitle="Reference blueprint for migrating from this local prototype to live GovTech deployment"
      maxWidthClass="max-w-2xl"
    >
      <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
        <strong className="text-amber-400">Prototype Notice:</strong> This local build simulates
        authentication, SMS OTP, atomic locks, and payment gateway confirmation using{" "}
        <code>localStorage</code> and <code>IndexedDB</code> for zero-setup exploration. Apply the
        controls below before accepting real citizen data.
      </div>
      <div className="space-y-3">
        {SECURITY_SPECS.map((spec) => (
          <div
            key={spec.title}
            className="flex items-start gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
          >
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)]">
              {spec.icon}
            </div>
            <div>
              <h4 className="text-sm font-bold text-[var(--text-primary)]">{spec.title}</h4>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{spec.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}
