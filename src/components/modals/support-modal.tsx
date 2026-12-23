"use client";

import { Clock, HeadphonesIcon, Mail, MapPin, MessageCircle, Phone, UserCheck } from "lucide-react";
import { CENTER_SUPPORT } from "@/lib/constants";
import { ModalShell } from "./modal-shell";

export function SupportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Help & Support Center"
      subtitle="Direct assistance from the authorized MSN Communication & MeeSeva operator"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Center Operator
            </p>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              {CENTER_SUPPORT.operatorName}
            </p>
          </div>
        </div>

        <SupportCard
          icon={<Phone className="h-4 w-4 text-sky-400" />}
          label="Helpline & WhatsApp"
          value={CENTER_SUPPORT.phone}
          href={`tel:${CENTER_SUPPORT.phone}`}
        />
        <SupportCard
          icon={<Mail className="h-4 w-4 text-amber-400" />}
          label="Official Support Email"
          value={CENTER_SUPPORT.email}
          href={`mailto:${CENTER_SUPPORT.email}`}
        />
        <SupportCard
          icon={<Clock className="h-4 w-4 text-emerald-400" />}
          label="Working Hours"
          value={CENTER_SUPPORT.hours}
        />
        <SupportCard
          icon={<MapPin className="h-4 w-4 text-rose-400" />}
          label="Center Address"
          value={CENTER_SUPPORT.address}
        />

        <div className="flex gap-2 pt-2">
          <a
            href={`https://wa.me/91${CENTER_SUPPORT.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="portal-btn-primary flex-1"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp Helpline
          </a>
          <a href={`tel:${CENTER_SUPPORT.phone}`} className="portal-btn-secondary flex-1">
            <HeadphonesIcon className="h-4 w-4" />
            Call Operator
          </a>
        </div>
      </div>
    </ModalShell>
  );
}

function SupportCard({
  icon,
  label,
  value,
  href,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  href?: string;
}) {
  const inner = (
    <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-3 transition hover:border-sky-500/40">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-[var(--text-muted)]">{label}</p>
        <p className="mt-0.5 break-words text-sm font-medium text-[var(--text-primary)]">{value}</p>
      </div>
    </div>
  );
  return href ? <a href={href}>{inner}</a> : inner;
}
