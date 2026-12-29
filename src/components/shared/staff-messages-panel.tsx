"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Inbox,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { formatDateTime } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";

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

export function StaffMessagesPanel({
  viewerRole,
  onUnreadChange,
}: {
  viewerRole: "owner" | "super_admin";
  onUnreadChange?: (count: number) => void;
}) {
  const { state, pushToast } = usePortal();
  const user = state.currentUser;

  const [messages, setMessages] = useState<ServerDirectMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "mine" | "unread">("all");
  const [replyTarget, setReplyTarget] = useState<ServerDirectMessage | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [sending, setSending] = useState(false);

  const fetchMessages = useCallback(
    async (manual = false) => {
      if (!user) return;
      if (manual) setRefreshing(true);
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
          unreadCount?: number;
        };
        if (data.ok && Array.isArray(data.messages)) {
          setMessages(data.messages);
          onUnreadChange?.(data.unreadCount ?? 0);

          const unreadIds = data.messages
            .filter((m) => m.status !== "Read" && m.recipientRole === viewerRole)
            .map((m) => m.id);
          if (unreadIds.length > 0) {
            void fetch("/api/messages", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ids: unreadIds,
                viewerRole,
                viewerId: user.id,
                viewerEmail: user.email,
              }),
            })
              .then(() => {
                onUnreadChange?.(0);
              })
              .catch(() => {
                // ignore non-fatal
              });
          }
        }
      } catch {
        // transient network error
      } finally {
        setLoading(false);
        if (manual) setRefreshing(false);
      }
    },
    [user, viewerRole, onUnreadChange]
  );

  useEffect(() => {
    void fetchMessages(false);
    const id = window.setInterval(() => {
      void fetchMessages(false);
    }, 6000);
    return () => window.clearInterval(id);
  }, [fetchMessages]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !replyTarget) return;
    const text = replyDraft.trim();
    if (!text) return;

    setSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: user.id,
          senderName: user.name,
          senderEmail: user.email,
          senderPhone: user.phone,
          senderRole: viewerRole,
          recipientId: replyTarget.senderId,
          recipientName: replyTarget.senderName,
          recipientEmail: replyTarget.senderEmail,
          recipientRole: "customer",
          applicationId: replyTarget.applicationId,
          subject: replyTarget.subject ? `Re: ${replyTarget.subject}` : "Reply from MSN Portal",
          body: text,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: ServerDirectMessage };
      if (res.ok && data.ok && data.message) {
        setMessages((prev) => [data.message!, ...prev]);
        setReplyDraft("");
        setReplyTarget(null);
        pushToast("Reply Sent", `Delivered live to ${replyTarget.senderName}.`, "success");
      } else {
        pushToast("Send Failed", "Could not send reply. Please retry.", "error");
      }
    } catch {
      pushToast("Network Error", "Could not reach messaging server.", "error");
    } finally {
      setSending(false);
    }
  };

  const visibleMessages = messages.filter((m) => {
    if (filterMode === "unread") return m.status !== "Read" && m.recipientRole !== "customer";
    if (filterMode === "mine" && user) {
      return (
        m.recipientId === user.id ||
        m.recipientEmail.toLowerCase() === user.email.toLowerCase() ||
        m.senderId === user.id
      );
    }
    return true;
  });

  return (
    <section className="locker-section-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--locker-divider)] pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <Inbox className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-extrabold text-[var(--text-primary)] sm:text-lg">
              Customer Messages
            </h2>
            <p className="truncate text-xs text-[var(--text-muted)]">
              {viewerRole === "super_admin"
                ? "Live messages addressed to Super Admins & oversight across Owners"
                : "Live messages sent directly to your Owner account by customers"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-[11px] font-bold">
            {(["all", "mine", "unread"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`rounded-lg px-2.5 py-1 capitalize transition ${
                  filterMode === mode
                    ? "pill-nav-active"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {mode === "mine" ? "Direct to Me" : mode}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void fetchMessages(true)}
            disabled={refreshing}
            className="portal-btn-secondary !min-h-[34px] !rounded-xl !px-3 !py-1 !text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {loading && messages.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-10 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading customer messages...</span>
        </div>
      ) : visibleMessages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-10 text-center text-xs text-[var(--text-muted)]">
          No customer messages in this view yet. Messages sent from the Customer Outbox appear here
          live within seconds.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleMessages.map((msg) => {
            const isCustomerSender = msg.senderRole === "customer";
            const badgeClass =
              msg.recipientRole === "super_admin"
                ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                : msg.recipientRole === "owner"
                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                  : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300";
            const recipientLabel =
              msg.recipientRole === "super_admin"
                ? "Super Admin"
                : msg.recipientRole === "owner"
                  ? "Owner"
                  : "Customer";

            return (
              <article
                key={msg.id}
                className={`rounded-2xl border p-3.5 text-xs transition sm:p-4 ${
                  msg.status !== "Read" && msg.recipientRole === viewerRole
                    ? "border-emerald-500/45 bg-emerald-500/8"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-[var(--text-primary)]">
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
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}
                      >
                        {msg.recipientRole === "super_admin" ? (
                          <ShieldCheck className="h-2.5 w-2.5" />
                        ) : (
                          <UserCheck className="h-2.5 w-2.5" />
                        )}
                        To: {msg.recipientName} ({recipientLabel})
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                      {msg.senderEmail || "No email"}
                      {msg.senderPhone ? ` · ${msg.senderPhone}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10.5px] font-semibold text-[var(--text-muted)]">
                    {formatDateTime(msg.createdAt)}
                  </span>
                </div>

                {(msg.applicationId || msg.subject) && (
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

                {isCustomerSender && (
                  <div className="mt-2.5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTarget(msg);
                        setReplyDraft("");
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 text-[11px] font-bold text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <Send className="h-3 w-3" />
                      <span>Reply to {msg.senderName}</span>
                    </button>
                  </div>
                )}

                {replyTarget?.id === msg.id && (
                  <form
                    onSubmit={(e) => void handleSendReply(e)}
                    className="mt-2.5 space-y-2 rounded-xl border border-sky-500/30 bg-[var(--bg-surface-strong)] p-3"
                  >
                    <textarea
                      rows={2}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder={`Write a reply to ${msg.senderName}...`}
                      className="portal-input resize-none !text-xs"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyTarget(null)}
                        className="portal-btn-secondary !min-h-[32px] !px-3 !py-1 !text-[11px]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={sending || !replyDraft.trim()}
                        className="portal-btn-primary !min-h-[32px] !px-3 !py-1 !text-[11px]"
                      >
                        {sending ? "Sending..." : "Send Reply"}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
