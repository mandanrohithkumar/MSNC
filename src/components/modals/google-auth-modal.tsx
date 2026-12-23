"use client";

import { ArrowRight } from "lucide-react";
import { GOOGLE_PRESET_ACCOUNTS, ROLE_META } from "@/lib/constants";
import type { UserAccount } from "@/lib/types";
import { ModalShell } from "./modal-shell";

interface GoogleAuthModalProps {
  open: boolean;
  onClose: () => void;
  onSelectAccount: (account: UserAccount) => void;
}

export function GoogleAuthModal({
  open,
  onClose,
  onSelectAccount,
}: GoogleAuthModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Choose a Google Account"
      subtitle="Simulated OAuth account chooser for MSN Communication & MeeSeva Portal"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-2.5">
        {GOOGLE_PRESET_ACCOUNTS.map((acc) => {
          const role = ROLE_META[acc.role];
          return (
            <button
              key={acc.email}
              type="button"
              onClick={() => onSelectAccount(acc)}
              className="group flex w-full items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-left transition hover:border-sky-500/45 hover:bg-sky-500/10"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-sky-500 text-sm font-bold text-white">
                {acc.avatarInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {acc.name}
                  </p>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${role.badgeClass}`}>
                    {role.label}
                  </span>
                </div>
                <p className="truncate text-xs text-[var(--text-muted)]">{acc.email}</p>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:text-sky-400" />
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-center text-[11px] text-[var(--text-muted)]">
        Production deployments replace this popup with Google OAuth 2.0 / OIDC server flow.
      </p>
    </ModalShell>
  );
}
