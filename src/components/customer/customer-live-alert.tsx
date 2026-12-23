"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  MessageSquare,
  Minimize2,
  Send,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { ApplicationRecord } from "@/lib/types";

export function CustomerLiveAlert() {
  const { state, sendCustomerReply, markTaskMessagesRead } = usePortal();
  const user = state.currentUser;
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);
  const [replyText, setReplyText] = useState("");

  // Find applications belonging to this customer that have unread messages from an Owner
  const alertApps = useMemo(() => {
    if (!user || user.role !== "customer") return [];
    const emailLower = user.email.toLowerCase();
    return state.applications
      .filter(
        (app) =>
          app.customerId === user.id || app.customerEmail.toLowerCase() === emailLower
      )
      .filter((app) => {
        const unreadOwnerMsgs = (app.messages ?? []).filter(
          (m) => m.senderRole === "owner" && !m.isReadByCustomer
        );
        if (unreadOwnerMsgs.length === 0) return false;
        const latestKey = `${app.id}:${unreadOwnerMsgs[unreadOwnerMsgs.length - 1].id}`;
        return !dismissedKeys.includes(latestKey);
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [state.applications, user, dismissedKeys]);

  // Also keep popup visible if the customer is actively chatting on a selected app
  const activeChatApp: ApplicationRecord | null = useMemo(() => {
    if (!selectedAppId) return alertApps[0] ?? null;
    return (
      alertApps.find((a) => a.id === selectedAppId) ??
      alertApps[0] ??
      null
    );
  }, [alertApps, selectedAppId]);

  useEffect(() => {
    if (alertApps.length > 0) {
      setMinimized(false);
      if (!selectedAppId || !alertApps.some((a) => a.id === selectedAppId)) {
        setSelectedAppId(alertApps[0].id);
      }
    }
  }, [alertApps, selectedAppId]);

  if (!user || user.role !== "customer" || !activeChatApp) return null;

  const messages = activeChatApp.messages ?? [];
  const unreadMsgs = messages.filter(
    (m) => m.senderRole === "owner" && !m.isReadByCustomer
  );
  const latestMsg = unreadMsgs[unreadMsgs.length - 1] ?? messages[messages.length - 1];
  const isCompletedNotice =
    activeChatApp.status === "Completed" || latestMsg?.templateTag === "completed";

  const handleDismiss = () => {
    if (latestMsg) {
      setDismissedKeys((prev) => [...prev, `${activeChatApp.id}:${latestMsg.id}`]);
    }
    markTaskMessagesRead(activeChatApp.id, "customer");
    setReplyText("");
  };

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed) return;
    if (sendCustomerReply(activeChatApp.id, trimmed)) {
      setReplyText("");
    }
  };

  if (minimized) {
    return (
      <div className="fixed right-4 bottom-16 z-50 no-print sm:right-6">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="inline-flex items-center gap-2.5 rounded-full border border-emerald-400/60 bg-[#0f274a] px-4 py-2.5 text-xs font-bold text-white shadow-xl transition hover:scale-[1.03]"
        >
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-90" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400" />
          </span>
          <span>
            {unreadMsgs.length} Live Update{unreadMsgs.length === 1 ? "" : "s"} · {activeChatApp.id}
          </span>
        </button>
      </div>
    );
  }

  return (
    <aside
      role="alert"
      aria-live="polite"
      className="fixed right-4 bottom-16 z-50 w-[min(370px,calc(100vw-2rem))] overflow-hidden rounded-2xl border-2 border-[#0f274a]/20 bg-white shadow-2xl animate-fade-up dark:border-emerald-500/40 dark:bg-slate-900 no-print sm:right-6"
    >
      {/* Blinking Header Bar */}
      <div
        className={`flex items-center justify-between gap-2 px-4 py-3 text-white ${
          isCompletedNotice ? "bg-emerald-600" : "bg-[#0f274a]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Blinking Indicator Light */}
          <span className="relative flex h-3.5 w-3.5 shrink-0">
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-90 ${
                isCompletedNotice ? "bg-white" : "bg-emerald-400"
              }`}
            />
            <span
              className={`relative inline-flex h-3.5 w-3.5 rounded-full ring-2 ring-white/40 ${
                isCompletedNotice ? "bg-amber-300" : "bg-emerald-400"
              }`}
            />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold tracking-wide">
              {isCompletedNotice ? "Work Completed Alert" : "Live Operator Message"}
            </p>
            <p className="truncate font-mono text-[10px] text-white/80">
              {activeChatApp.id} · {activeChatApp.serviceTitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Minimize notification"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss and mark read"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Multi-application unread switcher */}
      {alertApps.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto border-b border-[var(--border-subtle)] bg-slate-50 px-3 py-2 dark:bg-slate-800/70">
          {alertApps.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => setSelectedAppId(app.id)}
              className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold transition ${
                app.id === activeChatApp.id
                  ? "bg-[#0f274a] text-white"
                  : "border border-slate-200 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {app.id}
            </button>
          ))}
        </div>
      )}

      {/* Message Thread */}
      <div className="max-h-52 space-y-2 overflow-y-auto bg-slate-50/70 p-3.5 dark:bg-slate-950/60">
        {isCompletedNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Your work has been completed.</span>
          </div>
        )}

        {messages.slice(-5).map((m) => {
          const isOwner = m.senderRole === "owner";
          return (
            <div
              key={m.id}
              className={`rounded-xl px-3 py-2 text-xs shadow-2xs ${
                isOwner
                  ? "mr-auto max-w-[90%] border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  : "ml-auto max-w-[90%] bg-orange-500 text-white"
              }`}
            >
              <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] opacity-75">
                <span className="font-bold">
                  {isOwner ? m.senderName : "You"}
                </span>
                <span>{formatDateTime(m.createdAt)}</span>
              </div>
              <p className="leading-snug">{m.body}</p>
            </div>
          );
        })}
      </div>

      {/* Inline Two-Way Reply Form */}
      <form
        onSubmit={handleReplySubmit}
        className="flex items-center gap-2 border-t border-[var(--border-subtle)] bg-white p-3 dark:bg-slate-900"
      >
        <div className="relative flex-1">
          <MessageSquare className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Reply directly to operator..."
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-2.5 pl-8 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
        <button
          type="submit"
          aria-label="Send reply"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-orange-500 px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-orange-600 active:scale-95"
        >
          <Send className="h-3.5 w-3.5" />
          Reply
        </button>
      </form>
    </aside>
  );
}
