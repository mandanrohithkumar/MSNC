"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Inbox,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from "lucide-react";
import { formatDateTime } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { InboxMessage } from "@/lib/types";
import { ModalShell } from "./modal-shell";

interface ServerDirectMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  senderRole: "customer" | "owner" | "super_admin";
  recipientId: string;
  recipientName: string;
  recipientEmail: string;
  recipientRole: "customer" | "owner" | "super_admin";
  applicationId?: string;
  subject?: string;
  body: string;
  status: "Sent" | "Delivered" | "Read";
  createdAt: string;
  readAt?: string;
}

export function InboxModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, markInboxRead, pushToast } = usePortal();
  const user = state.currentUser;
  const isStaff = user?.role === "admin" || user?.role === "owner";

  const [tab, setTab] = useState<"direct" | "alerts">(isStaff ? "direct" : "alerts");
  const [directMessages, setDirectMessages] = useState<ServerDirectMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ServerDirectMessage | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(isStaff ? "direct" : "alerts");
      markInboxRead();
    } else {
      setReplyingTo(null);
      setReplyDraft("");
    }
  }, [open, isStaff, markInboxRead]);

  const fetchDirectMessages = useCallback(
    async (manual = false) => {
      if (!user) return;
      if (manual) setRefreshing(true);
      const viewerRole =
        user.role === "admin" ? "super_admin" : user.role === "owner" ? "owner" : "customer";
      const params = new URLSearchParams({
        viewerRole,
        viewerId: user.id,
        viewerEmail: user.email,
      });
      try {
        const res = await fetch(`/api/messages?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          messages?: ServerDirectMessage[];
        };
        if (data.ok && Array.isArray(data.messages)) {
          setDirectMessages(data.messages);
          const unreadIds = data.messages
            .filter((m) => {
              if (m.status === "Read") return false;
              if (viewerRole === "super_admin") return m.recipientRole === "super_admin";
              if (viewerRole === "owner") return m.recipientRole === "owner";
              return m.recipientRole === "customer";
            })
            .map((m) => m.id);
          if (unreadIds.length > 0 && open) {
            void fetch("/api/messages", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ids: unreadIds,
                viewerRole,
                viewerId: user.id,
                viewerEmail: user.email,
              }),
            }).catch(() => {
              // ignore non-fatal read receipt error
            });
          }
        }
      } catch {
        // non-fatal network error
      } finally {
        setLoading(false);
        if (manual) setRefreshing(false);
      }
    },
    [user, open]
  );

  // Live poll every 6s while Inbox is open
  useEffect(() => {
    if (!open || !user) return;
    setLoading(true);
    void fetchDirectMessages(false);
    const id = window.setInterval(() => {
      void fetchDirectMessages(false);
    }, 6000);
    return () => window.clearInterval(id);
  }, [open, user, fetchDirectMessages]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !replyingTo) return;
    const text = replyDraft.trim();
    if (!text) return;

    setSendingReply(true);
    try {
      const senderRole = user.role === "admin" ? "super_admin" : "owner";
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: user.id,
          senderName: user.name,
          senderEmail: user.email,
          senderPhone: user.phone,
          senderRole,
          recipientId: replyingTo.senderId,
          recipientName: replyingTo.senderName,
          recipientEmail: replyingTo.senderEmail,
          recipientRole: "customer",
          applicationId: replyingTo.applicationId,
          subject: replyingTo.subject ? `Re: ${replyingTo.subject}` : "Reply from MSN Portal",
          body: text,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: ServerDirectMessage };
      if (res.ok && data.ok && data.message) {
        setDirectMessages((prev) => [data.message!, ...prev]);
        setReplyDraft("");
        setReplyingTo(null);
        pushToast("Reply Sent", `Delivered to ${replyingTo.senderName}.`, "success");
      } else {
        pushToast("Send Failed", "Could not deliver reply. Please retry.", "error");
      }
    } catch {
      pushToast("Network Error", "Could not reach messaging server.", "error");
    } finally {
      setSendingReply(false);
    }
  };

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

  const directInboxCount = directMessages.length;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={isStaff ? "Messages & SMS Alerts" : "Inbox & SMS Alerts"}
      subtitle={
        isStaff
          ? "Live customer messages addressed to Owners & Super Admins, plus system alerts"
          : "Submission receipts, payment confirmations, operator updates, and replies"
      }
      maxWidthClass="max-w-2xl"
      headerRight={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchDirectMessages(true)}
            disabled={refreshing}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)] transition hover:border-sky-500/50 hover:text-[var(--text-primary)]"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <span className="hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400 sm:inline-flex">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Live
          </span>
        </div>
      }
    >
      {/* Tab Switcher */}
      <div className="mb-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab("direct")}
          className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
            tab === "direct"
              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500"
              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Inbox className="h-3.5 w-3.5" />
          <span>Customer Messages</span>
          <span className="rounded-full bg-[var(--bg-surface-strong)] px-1.5 py-0.5 text-[10px]">
            {directInboxCount}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab("alerts")}
          className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
            tab === "alerts"
              ? "border-sky-500/50 bg-sky-500/15 text-sky-500"
              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          <span>System Alerts</span>
          <span className="rounded-full bg-[var(--bg-surface-strong)] px-1.5 py-0.5 text-[10px]">
            {state.inbox.length}
          </span>
        </button>
      </div>

      {tab === "direct" ? (
        <div className="space-y-3">
          {loading && directMessages.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-10 text-xs text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading messages...</span>
            </div>
          ) : directMessages.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-10 text-center text-xs text-[var(--text-muted)]">
              No direct messages yet. Messages sent from the Customer Outbox will appear here live.
            </div>
          ) : (
            directMessages.map((msg) => {
              const isCustomerSender = msg.senderRole === "customer";
              const roleBadgeClass =
                msg.recipientRole === "super_admin"
                  ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                  : msg.recipientRole === "owner"
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300";
              const roleLabel =
                msg.recipientRole === "super_admin"
                  ? "Super Admin"
                  : msg.recipientRole === "owner"
                    ? "Owner"
                    : "Customer";

              return (
                <article
                  key={msg.id}
                  className={`rounded-2xl border p-3.5 text-xs transition sm:p-4 ${
                    msg.status !== "Read" && msg.recipientRole !== "customer"
                      ? "border-emerald-500/40 bg-emerald-500/8"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[var(--text-primary)]">
                          {msg.senderName}
                        </span>
                        <span className="rounded-full bg-[var(--bg-surface-strong)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                          {msg.senderRole === "super_admin"
                            ? "Super Admin"
                            : msg.senderRole === "owner"
                              ? "Owner"
                              : "Customer"}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${roleBadgeClass}`}
                        >
                          {msg.recipientRole === "super_admin" ? (
                            <ShieldCheck className="h-2.5 w-2.5" />
                          ) : (
                            <UserCheck className="h-2.5 w-2.5" />
                          )}
                          To: {msg.recipientName} ({roleLabel})
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                        {msg.senderEmail || "No email"}
                        {msg.senderPhone ? ` · ${msg.senderPhone}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-[var(--text-muted)]">
                      {formatDateTime(msg.createdAt)}
                    </span>
                  </div>

                  {(msg.subject || msg.applicationId) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      {msg.applicationId && (
                        <span className="rounded bg-[var(--bg-surface-strong)] px-1.5 py-0.5 font-mono font-semibold text-sky-500">
                          {msg.applicationId}
                        </span>
                      )}
                      {msg.subject && (
                        <span className="font-semibold text-[var(--text-primary)]">
                          {msg.subject}
                        </span>
                      )}
                    </div>
                  )}

                  <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-[var(--bg-surface-strong)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)]">
                    {msg.body}
                  </p>

                  {isStaff && isCustomerSender && (
                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo(msg);
                          setReplyDraft("");
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 text-[11px] font-bold text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                      >
                        <Send className="h-3 w-3" />
                        <span>Reply to {msg.senderName}</span>
                      </button>
                    </div>
                  )}

                  {replyingTo?.id === msg.id && (
                    <form
                      onSubmit={(e) => void handleSendReply(e)}
                      className="mt-2.5 space-y-2 rounded-xl border border-sky-500/30 bg-[var(--bg-surface-strong)] p-3"
                    >
                      <textarea
                        rows={2}
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder={`Write reply to ${msg.senderName}...`}
                        className="portal-input resize-none !text-xs"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReplyingTo(null)}
                          className="portal-btn-secondary !min-h-[32px] !px-3 !py-1 !text-[11px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={sendingReply || !replyDraft.trim()}
                          className="portal-btn-primary !min-h-[32px] !px-3 !py-1 !text-[11px]"
                        >
                          {sendingReply ? "Sending..." : "Send Reply"}
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })
          )}
        </div>
      ) : state.inbox.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-10 text-center text-sm text-[var(--text-muted)]">
          No system alerts yet.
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
