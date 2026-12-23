"use client";

import { CheckCircle2, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { ROLE_META, formatDateTime } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import { ModalShell } from "./modal-shell";

export function ProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = usePortal();
  const user = state.currentUser;
  if (!user) return null;
  const roleMeta = ROLE_META[user.role];

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Authenticated Profile"
      subtitle="Active session identity and workspace access details"
      maxWidthClass="max-w-md"
    >
      <div className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-500 text-xl font-extrabold text-white shadow-lg shadow-emerald-500/20">
          {user.avatarInitials}
        </div>
        <h4 className="mt-3 text-lg font-bold text-[var(--text-primary)]">{user.name}</h4>
        <div className="mt-1.5 flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}>
            {roleMeta.label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Active Session
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-2.5 text-xs">
        <InfoRow icon={<Mail className="h-4 w-4 text-sky-400" />} label="Email / Identifier" value={user.email} />
        <InfoRow icon={<Phone className="h-4 w-4 text-emerald-400" />} label="Mobile Number" value={user.phone} />
        <InfoRow icon={<MapPin className="h-4 w-4 text-amber-400" />} label="Registered Address" value={user.address} />
        <InfoRow
          icon={<ShieldCheck className="h-4 w-4 text-indigo-400" />}
          label="Auth Method"
          value={`${user.provider.toUpperCase()} · Created ${formatDateTime(user.createdAt)}`}
        />
      </div>
    </ModalShell>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-3">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-[var(--text-muted)]">{label}</p>
        <p className="mt-0.5 break-words text-sm font-medium text-[var(--text-primary)]">{value}</p>
      </div>
    </div>
  );
}
