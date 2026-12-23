"use client";

import { useEffect } from "react";
import { Bell, CheckCircle2, CreditCard, MessageSquare, ShieldAlert, Smartphone } from "lucide-react";
import { formatDateTime } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { InboxMessage } from "@/lib/types";
import { ModalShell } from "./modal-shell";

export function InboxModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, markInboxRead } = usePortal();

  useEffect(() => {
    if (open) {
      markInboxRead();
    }
  }, [open, markInboxRead]);

  const iconForType = (type: InboxMessage["type"]) => {
    switch (type) {
      case "sms_alert":
        return <Smartphone className="h-4 w-4 text-emerald-400" />;
      case "payment":
        return <CreditCard className="h-4 w-4 text-sky-400" />;
      case "operator_note":
        return <MessageSquare className="h-4 w-4 text-indigo-400" />;
      case "grievance_reply":
        return <ShieldAlert className="h-4 w-4 text-amber-400" />;
      default:
        return <Bell className="h-4 w-4 text-sky-400" />;
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Inbox & SMS Alerts"
      subtitle="Submission receipts, payment confirmations, operator updates, and admin grievance replies"
      maxWidthClass="max-w-2xl"
      headerRight={
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          All caught up
        </span>
      }
    >
      {state.inbox.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-10 text-center text-sm text-[var(--text-muted)]">
          No inbox messages yet.
        </div>
      ) : (
        <div className="space-y-3">
          {state.inbox.map((msg) => (
            <div
              key={msg.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)]">
                    {iconForType(msg.type)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{msg.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {msg.body}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>From: {msg.senderName}</span>
                      {msg.applicationId && (
                        <span className="rounded-md bg-[var(--bg-surface-strong)] px-1.5 py-0.5 font-mono text-[10px] text-sky-400">
                          {msg.applicationId}
                        </span>
                      )}
                      <span>• {formatDateTime(msg.createdAt)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  );
}
