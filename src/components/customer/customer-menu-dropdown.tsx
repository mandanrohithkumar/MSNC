"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  Copy,
  CreditCard,
  HeadphonesIcon,
  History,
  Inbox,
  Languages,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Receipt,
  Search,
  Send,
  Shield,
  Trash2,
  User,
  UserCheck,
  X,
} from "lucide-react";
import {
  CUSTOMER_HELP_SUPPORT,
  ROLE_META,
  formatDateTime,
  formatINR,
  getCanonicalOwnerId,
  isTaskUnassigned,
  normalizeOwnerKey,
} from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type {
  ApplicationRecord,
  CustomerOutboxRecord,
  Language,
  TransactionRecord,
  UserAccount,
} from "@/lib/types";

type FlyoutKey = "profile" | "inbox" | "language" | "support" | "history";

const FLYOUT_WIDTH = 352;
const FLYOUT_HEIGHT = 440;
const CLOSE_GRACE_MS = 120;
const VIEWPORT_MARGIN = 12;
const GAP = 10;

interface FlyoutPosition {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface CustomerMenuDropdownProps {
  user: UserAccount;
  menuOpen: boolean;
  onCloseAll: () => void;
  onRunSearch: (query: string) => void;
  onViewReceipt?: (txn: TransactionRecord) => void;
  onSwitchBackToOwner?: () => void;
  onOpenAdminConsole?: () => void;
  onOpenInboxAlert?: () => void;
}

const LANGUAGE_OPTIONS: Array<{
  code: Language;
  nativeLabel: string;
  englishLabel: string;
}> = [
  { code: "te", nativeLabel: "తెలుగు", englishLabel: "Telugu" },
  { code: "hi", nativeLabel: "हिन्दी", englishLabel: "Hindi" },
  { code: "en", nativeLabel: "English", englishLabel: "English" },
];

export function CustomerMenuDropdown({
  user,
  menuOpen,
  onCloseAll,
  onRunSearch,
  onViewReceipt,
  onSwitchBackToOwner,
  onOpenAdminConsole,
  onOpenInboxAlert,
}: CustomerMenuDropdownProps) {
  const {
    state,
    t,
    setLanguage,
    switchRole,
    signOut,
    sendCustomerReply,
    sendCustomerSupportMessage,
    markTaskMessagesRead,
    deleteSearchHistoryItem,
    clearSearchHistory,
    pushToast,
  } = usePortal();

  const [activeKey, setActiveKey] = useState<FlyoutKey | null>(null);
  const [pinnedKey, setPinnedKey] = useState<FlyoutKey | null>(null);
  const [position, setPosition] = useState<FlyoutPosition>({
    top: 64,
    left: 12,
    width: FLYOUT_WIDTH,
    height: FLYOUT_HEIGHT,
  });
  const [mounted, setMounted] = useState(false);

  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<FlyoutKey, HTMLButtonElement | null>>({
    profile: null,
    inbox: null,
    language: null,
    support: null,
    history: null,
  });
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Reset flyouts whenever menu closes
  useEffect(() => {
    if (!menuOpen) {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setActiveKey(null);
      setPinnedKey(null);
    }
  }, [menuOpen]);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setActiveKey((current) => (pinnedKey && current === pinnedKey ? current : null));
    }, CLOSE_GRACE_MS);
  }, [clearCloseTimer, pinnedKey]);

  const computePosition = useCallback((key: FlyoutKey) => {
    const btnEl = itemRefs.current[key];
    const menuEl = menuContainerRef.current;
    if (!btnEl || !menuEl || typeof window === "undefined") return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(FLYOUT_WIDTH, vw - VIEWPORT_MARGIN * 2);
    const height = Math.min(FLYOUT_HEIGHT, vh - VIEWPORT_MARGIN * 2);

    const menuRect = menuEl.getBoundingClientRect();
    const btnRect = btnEl.getBoundingClientRect();

    // Default to the LEFT of the menu (near right edge of viewport),
    // automatically flip RIGHT if left space is insufficient.
    let left = menuRect.left - width - GAP;
    if (left < VIEWPORT_MARGIN) {
      const rightCandidate = menuRect.right + GAP;
      if (rightCandidate + width <= vw - VIEWPORT_MARGIN) {
        left = rightCandidate;
      } else {
        // On narrow mobile screens, keep cleanly inside viewport bounds
        left = Math.max(VIEWPORT_MARGIN, Math.min(menuRect.right - width, vw - width - VIEWPORT_MARGIN));
      }
    }

    const desiredTop = btnRect.top - 16;
    const top = Math.max(VIEWPORT_MARGIN, Math.min(desiredTop, vh - height - VIEWPORT_MARGIN));

    setPosition({ top, left, width, height });
  }, []);

  // Recompute position on active flyout change, resize, or scroll
  useEffect(() => {
    if (!menuOpen || !activeKey) return;
    computePosition(activeKey);
    const handleReposition = () => computePosition(activeKey);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [menuOpen, activeKey, computePosition]);

  // Close flyout / menu when clicking outside both dropdown and portal flyout
  useEffect(() => {
    if (!menuOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (flyoutRef.current?.contains(target)) return;
      if (menuContainerRef.current?.contains(target)) return;
      // Let parent navbar menuRef handle clicks on the trigger button itself
      const parentMenuWrap = menuContainerRef.current?.parentElement;
      if (parentMenuWrap?.contains(target)) return;
      setActiveKey(null);
      setPinnedKey(null);
      onCloseAll();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveKey(null);
        setPinnedKey(null);
        onCloseAll();
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, onCloseAll]);

  // Customer applications & unread owner replies count
  const customerApps = useMemo(() => {
    const emailLower = user.email.toLowerCase();
    return state.applications.filter(
      (app) => app.customerId === user.id || app.customerEmail.toLowerCase() === emailLower
    );
  }, [state.applications, user.id, user.email]);

  const ownerLinkedThreads = useMemo(() => {
    return customerApps
      .filter(
        (app) =>
          !isTaskUnassigned(app) || Boolean(app.ownerName?.trim() || app.ownerEmail?.trim())
      )
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [customerApps]);

  const unreadOwnerMsgCount = useMemo(() => {
    return ownerLinkedThreads.reduce((sum, app) => {
      const count = (app.messages ?? []).filter(
        (m) => m.senderRole === "owner" && !m.isReadByCustomer
      ).length;
      return sum + count;
    }, 0);
  }, [ownerLinkedThreads]);

  const userKey = user.id || user.email.toLowerCase();
  const searchHistory = state.searchHistoryByUser?.[userKey] ?? [];

  const customerTransactions = useMemo(() => {
    const appIds = new Set(customerApps.map((a) => a.id));
    return state.transactions
      .filter((txn) => txn.customerId === user.id || appIds.has(txn.applicationId))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.transactions, customerApps, user.id]);

  const roleMeta = ROLE_META[user.role];

  const handleHoverEnter = (key: FlyoutKey) => {
    clearCloseTimer();
    if (activeKey !== key) {
      // Hovering another item closes any stale pinned flyout and switches cleanly
      setPinnedKey(null);
      setActiveKey(key);
    }
    computePosition(key);
  };

  const handleItemClick = (key: FlyoutKey) => {
    clearCloseTimer();
    if (pinnedKey === key) {
      setPinnedKey(null);
      setActiveKey(null);
    } else {
      setActiveKey(key);
      setPinnedKey(key);
      computePosition(key);
    }
  };

  const menuItems: Array<{
    key: FlyoutKey;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      key: "profile",
      label: t.profile,
      icon: <User className="h-4 w-4 text-sky-500" />,
    },
    {
      key: "inbox",
      label: t.inboxOutbox,
      icon: <Inbox className="h-4 w-4 text-emerald-500" />,
      badge: unreadOwnerMsgCount > 0 ? unreadOwnerMsgCount : undefined,
    },
    {
      key: "language",
      label: t.languageLabel,
      icon: <Languages className="h-4 w-4 text-indigo-500" />,
    },
    {
      key: "support",
      label: t.support,
      icon: <HeadphonesIcon className="h-4 w-4 text-amber-500" />,
    },
    {
      key: "history",
      label: t.historyMenu,
      icon: <History className="h-4 w-4 text-cyan-500" />,
    },
  ];

  const copyValue = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast("Copied", `${label} copied to clipboard.`, "success");
    } catch {
      pushToast("Copy Failed", "Could not copy to clipboard.", "error");
    }
  };

  if (!menuOpen) return null;

  return (
    <>
      <div
        ref={menuContainerRef}
        className="glass-panel-strong absolute right-0 mt-3 w-64 max-w-[calc(100vw-24px)] rounded-2xl p-2 shadow-2xl animate-fade-up"
      >
        {/* Customer Header Block (Name, Email, Role Badge) */}
        <div className="mb-2 border-b border-[var(--border-subtle)] px-3 pb-2.5 pt-1">
          <p
            data-no-translate="true"
            className="truncate text-sm font-semibold text-[var(--text-primary)]"
          >
            {user.name}
          </p>
          <p
            data-no-translate="true"
            className="truncate text-xs text-[var(--text-muted)]"
          >
            {user.email}
          </p>
          <span
            className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              user.isGuest
                ? "border border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : roleMeta.badgeClass
            }`}
          >
            {user.isGuest
              ? "Guest Mode · Preview Only"
              : `${roleMeta.label} · ${roleMeta.subtitle}`}
          </span>
        </div>

        {/* Exact 5 Customer Menu Items */}
        <div className="space-y-0.5">
          {menuItems.map((item) => {
            const isActive = activeKey === item.key;
            return (
              <button
                key={item.key}
                ref={(el) => {
                  itemRefs.current[item.key] = el;
                }}
                type="button"
                onMouseEnter={() => handleHoverEnter(item.key)}
                onMouseLeave={scheduleClose}
                onClick={() => handleItemClick(item.key)}
                aria-expanded={isActive}
                aria-haspopup="dialog"
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition ${
                  isActive
                    ? "pill-nav-active shadow-2xs"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <ChevronLeft
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      isActive ? "translate-x-0 opacity-90" : "opacity-40"
                    }`}
                    aria-hidden="true"
                  />
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {item.badge > 9 ? "9+" : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Super Admin / Owner Extra Menu Controls (keeps Language, Profile, Inbox & Outbox intact) */}
        {(user.role === "admin" || user.role === "owner") && (
          <div className="mt-2 space-y-0.5 border-t border-[var(--border-subtle)] pt-1.5">
            {user.role === "admin" && onOpenAdminConsole && (
              <button
                type="button"
                onClick={() => {
                  onCloseAll();
                  onOpenAdminConsole();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-amber-500 transition hover:bg-amber-500/10"
              >
                <UserCheck className="h-4 w-4 shrink-0" />
                <span>Admin Controls</span>
              </button>
            )}
            {onOpenInboxAlert && (
              <button
                type="button"
                onClick={() => {
                  onCloseAll();
                  onOpenInboxAlert();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-emerald-500 transition hover:bg-emerald-500/10"
              >
                <MessageSquare className="h-4 w-4 shrink-0" />
                <span>Message Alert / SMS Alert</span>
              </button>
            )}
            <div className="px-3 pt-1">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Switch Role
              </p>
              <div className="grid grid-cols-[1fr_0.9fr_1.4fr] gap-1">
                {(["customer", "owner", "admin"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      onCloseAll();
                      switchRole(r);
                    }}
                    className={`whitespace-nowrap rounded-md px-1.5 py-1 text-[10px] font-bold transition ${
                      user.role === r
                        ? "pill-nav-active"
                        : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {r === "admin" ? "Super Admin" : r === "owner" ? "Owner" : "Customer"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Sign Out / Sign In (Guest Mode) */}
        <div className="mt-2 border-t border-[var(--border-subtle)] pt-1.5">
          <button
            type="button"
            onClick={() => {
              onCloseAll();
              signOut();
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
              user.isGuest
                ? "text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
                : "text-rose-400 hover:bg-rose-500/10"
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{user.isGuest ? "Sign In (Exit Guest Mode)" : t.signOut}</span>
          </button>

          {/* Explicit View Entry placed BELOW Sign Out */}
          {user.role === "admin" && onOpenAdminConsole && (
            <button
              type="button"
              onClick={() => {
                onCloseAll();
                onOpenAdminConsole();
              }}
              className="mt-0.5 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-sky-500 transition hover:bg-sky-500/10"
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span>Super Admin View</span>
            </button>
          )}
          {user.role === "owner" && onSwitchBackToOwner && (
            <button
              type="button"
              onClick={() => {
                onCloseAll();
                onSwitchBackToOwner();
              }}
              className="mt-0.5 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-sky-500 transition hover:bg-sky-500/10"
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span>Open Owner View</span>
            </button>
          )}
        </div>
      </div>

      {/* Equal-Sized Side-by-Side Flyout Popup rendered in portal to avoid backdrop-filter clipping */}
      {mounted &&
        activeKey &&
        createPortal(
          <div
            ref={flyoutRef}
            data-customer-flyout="true"
            role="dialog"
            aria-label={menuItems.find((i) => i.key === activeKey)?.label ?? "Details"}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            style={{
              position: "fixed",
              top: `${position.top}px`,
              left: `${position.left}px`,
              width: `${position.width}px`,
              height: `${position.height}px`,
              zIndex: 70,
            }}
            className="glass-panel-strong flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] p-4 shadow-2xl animate-fade-up"
          >
            {/* Uniform Flyout Close Button on Header */}
            {activeKey === "profile" && (
              <ProfileFlyoutContent
                user={user}
                onCopy={copyValue}
                onClose={() => {
                  setPinnedKey(null);
                  setActiveKey(null);
                }}
              />
            )}

            {activeKey === "inbox" && (
              <InboxOutboxFlyoutContent
                user={user}
                threads={ownerLinkedThreads}
                supportOutbox={state.customerOutboxMessages ?? []}
                staffAccounts={state.staffAccounts}
                onSendReply={sendCustomerReply}
                onSendSupportMessage={sendCustomerSupportMessage}
                onMarkRead={(appId) => markTaskMessagesRead(appId, "customer")}
                onClose={() => {
                  setPinnedKey(null);
                  setActiveKey(null);
                }}
              />
            )}

            {activeKey === "language" && (
              <LanguageFlyoutContent
                currentLanguage={state.language}
                onSelectLanguage={(lang) => setLanguage(lang)}
                onClose={() => {
                  setPinnedKey(null);
                  setActiveKey(null);
                }}
              />
            )}

            {activeKey === "support" && (
              <SupportFlyoutContent
                onCopy={copyValue}
                onClose={() => {
                  setPinnedKey(null);
                  setActiveKey(null);
                }}
              />
            )}

            {activeKey === "history" && (
              <HistoryFlyoutContent
                searchHistory={searchHistory}
                transactions={customerTransactions}
                onRunSearch={(q) => {
                  onRunSearch(q);
                  setPinnedKey(null);
                  setActiveKey(null);
                  onCloseAll();
                }}
                onDeleteSearchItem={deleteSearchHistoryItem}
                onClearSearchHistory={clearSearchHistory}
                onViewReceipt={(txn) => {
                  onViewReceipt?.(txn);
                  setPinnedKey(null);
                  setActiveKey(null);
                  onCloseAll();
                }}
                onClose={() => {
                  setPinnedKey(null);
                  setActiveKey(null);
                }}
              />
            )}
          </div>,
          document.body
        )}
    </>
  );
}

function FlyoutHeader({
  icon,
  title,
  subtitle,
  onClose,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onClose: () => void;
}) {
  return (
    <div className="mb-3 flex shrink-0 items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          {icon}
        </div>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">{title}</h3>
          {subtitle && (
            <p className="truncate text-[11px] text-[var(--text-muted)]">{subtitle}</p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function ProfileFlyoutContent({
  user,
  onCopy,
  onClose,
}: {
  user: UserAccount;
  onCopy: (label: string, value: string) => void;
  onClose: () => void;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (key: string, label: string, value: string) => {
    if (!value) return;
    onCopy(label, value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1400);
  };

  const fields = [
    {
      key: "name",
      label: "Name",
      value: user.name || "",
      icon: <User className="h-4 w-4 text-sky-500" />,
    },
    {
      key: "phone",
      label: "Phone Number",
      value: user.phone || "",
      icon: <Phone className="h-4 w-4 text-emerald-500" />,
    },
    {
      key: "email",
      label: "Email ID",
      value: user.email || "",
      icon: <Mail className="h-4 w-4 text-amber-500" />,
    },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <FlyoutHeader
        icon={<User className="h-4 w-4 text-sky-500" />}
        title="Profile"
        subtitle="Authenticated customer session"
        onClose={onClose}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 text-base font-extrabold text-white shadow-md">
            <span data-no-translate="true">{user.avatarInitials || "CU"}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p
              data-no-translate="true"
              className="truncate text-sm font-bold text-[var(--text-primary)]"
            >
              {user.name || "Not provided"}
            </p>
            <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Active Session
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          {fields.map((f) => (
            <div
              key={f.key}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <div className="mt-0.5 shrink-0">{f.icon}</div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)]">{f.label}</p>
                  {f.value ? (
                    <p
                      data-no-translate="true"
                      className="mt-0.5 break-all text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {f.value}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                      Not provided
                    </p>
                  )}
                </div>
              </div>
              {f.value && (
                <button
                  type="button"
                  onClick={() => handleCopy(f.key, f.label, f.value)}
                  aria-label="Copy"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-[var(--text-secondary)] transition hover:border-sky-500/40 hover:text-[var(--text-primary)]"
                >
                  {copiedKey === f.key ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function InboxOutboxFlyoutContent({
  user,
  threads,
  supportOutbox,
  staffAccounts,
  onSendReply,
  onSendSupportMessage,
  onMarkRead,
  onClose,
}: {
  user: UserAccount;
  threads: ApplicationRecord[];
  supportOutbox: CustomerOutboxRecord[];
  staffAccounts: Array<{ id: string; name: string; email: string }>;
  onSendReply: (applicationId: string, body: string, subject?: string) => boolean;
  onSendSupportMessage: (body: string, subject?: string) => boolean;
  onMarkRead: (applicationId: string) => void;
  onClose: () => void;
}) {
  const SUPPORT_TARGET = "__general_support__";
  const [activeBox, setActiveBox] = useState<"inbox" | "outbox">("inbox");
  const [recipientId, setRecipientId] = useState<string>(threads[0]?.id ?? SUPPORT_TARGET);
  const [subject, setSubject] = useState("");
  const [draft, setDraft] = useState("");
  // Keep initial unread message IDs highlighted briefly before marking read
  const [recentlyUnreadIds, setRecentlyUnreadIds] = useState<string[]>([]);

  useEffect(() => {
    if (threads.length === 0) {
      setRecipientId(SUPPORT_TARGET);
      return;
    }
    if (recipientId !== SUPPORT_TARGET && !threads.some((t) => t.id === recipientId)) {
      setRecipientId(threads[0].id);
    }
  }, [threads, recipientId]);

  const resolveOwner = useCallback(
    (app: ApplicationRecord) => {
      const matched = staffAccounts.find(
        (s) =>
          (app.ownerEmail && s.email.toLowerCase() === app.ownerEmail.toLowerCase()) ||
          (app.ownerId && getCanonicalOwnerId(s) === normalizeOwnerKey(app.ownerId))
      );
      return {
        name: app.ownerName || matched?.name || "Assigned Owner",
        email: app.ownerEmail || matched?.email || "",
      };
    },
    [staffAccounts]
  );

  // Incoming messages strictly from assigned owners on this customer's accepted tasks
  const incomingItems = useMemo(() => {
    const list: Array<{
      id: string;
      appId: string;
      serviceTitle: string;
      senderName: string;
      ownerEmail: string;
      body: string;
      isUnread: boolean;
      createdAt: string;
    }> = [];
    for (const app of threads) {
      const owner = resolveOwner(app);
      for (const m of app.messages ?? []) {
        if (m.senderRole === "owner" || m.senderRole === "system") {
          list.push({
            id: m.id,
            appId: app.id,
            serviceTitle: app.serviceTitle,
            senderName: m.senderName || owner.name,
            ownerEmail: m.senderEmail || owner.email,
            body: m.body,
            isUnread: !m.isReadByCustomer,
            createdAt: m.createdAt,
          });
        }
      }
    }
    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [threads, resolveOwner]);

  const unreadCount = useMemo(
    () => incomingItems.filter((item) => item.isUnread).length,
    [incomingItems]
  );

  // Capture unread IDs and mark read shortly after viewing Inbox
  useEffect(() => {
    if (activeBox !== "inbox" || unreadCount === 0) return;
    const unreadIds = incomingItems.filter((i) => i.isUnread).map((i) => i.id);
    setRecentlyUnreadIds((prev) => Array.from(new Set([...prev, ...unreadIds])));
    const appIdsToMark = Array.from(
      new Set(incomingItems.filter((i) => i.isUnread).map((i) => i.appId))
    );
    const timer = window.setTimeout(() => {
      appIdsToMark.forEach((appId) => onMarkRead(appId));
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activeBox, unreadCount, incomingItems, onMarkRead]);

  // Sent messages strictly linked to the logged-in customer (task replies + support outbox)
  const sentItems = useMemo(() => {
    const emailLower = user.email.toLowerCase();
    const list: Array<{
      id: string;
      recipientName: string;
      recipientEmail: string;
      taskRef?: string;
      subject?: string;
      body: string;
      createdAt: string;
    }> = [];

    for (const app of threads) {
      const owner = resolveOwner(app);
      for (const m of app.messages ?? []) {
        if (m.senderRole !== "customer") continue;
        const belongsToUser =
          m.senderId === user.id ||
          (m.senderEmail && m.senderEmail.toLowerCase() === emailLower) ||
          app.customerId === user.id ||
          app.customerEmail.toLowerCase() === emailLower;
        if (!belongsToUser) continue;
        list.push({
          id: m.id,
          recipientName: owner.name,
          recipientEmail: m.recipientEmail || owner.email,
          taskRef: app.id,
          subject: m.templateTag,
          body: m.body,
          createdAt: m.createdAt,
        });
      }
    }

    for (const rec of supportOutbox) {
      const belongsToUser =
        rec.customerId === user.id || rec.customerEmail.toLowerCase() === emailLower;
      if (!belongsToUser) continue;
      list.push({
        id: rec.id,
        recipientName: rec.recipientName,
        recipientEmail: rec.recipientEmail,
        taskRef: rec.applicationId,
        subject: rec.subject,
        body: rec.body,
        createdAt: rec.createdAt,
      });
    }

    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [threads, supportOutbox, resolveOwner, user.id, user.email]);

  const selectedThread = useMemo(
    () =>
      recipientId === SUPPORT_TARGET
        ? null
        : threads.find((t) => t.id === recipientId) ?? threads[0] ?? null,
    [recipientId, threads]
  );

  const selectedOwner = selectedThread ? resolveOwner(selectedThread) : null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    const cleanSubject = subject.trim() || undefined;
    const ok =
      selectedThread && recipientId !== SUPPORT_TARGET
        ? onSendReply(selectedThread.id, trimmed, cleanSubject)
        : onSendSupportMessage(trimmed, cleanSubject);
    if (ok) {
      setDraft("");
      setSubject("");
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <FlyoutHeader
        icon={<Inbox className="h-4 w-4 text-emerald-500" />}
        title="Inbox / Outbox"
        subtitle="Assigned owner messaging"
        onClose={onClose}
      />

      {/* Two Separate Equal-Sized Clickable Boxes: Inbox & Outbox */}
      <div className="mb-2.5 grid shrink-0 grid-cols-2 gap-2">
        <button
          type="button"
          onMouseEnter={() => setActiveBox("inbox")}
          onClick={() => setActiveBox("inbox")}
          aria-pressed={activeBox === "inbox"}
          className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
            activeBox === "inbox"
              ? "border-emerald-500/60 bg-emerald-500/12 text-[var(--text-primary)] shadow-sm ring-1 ring-emerald-500/25"
              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-emerald-500/35 hover:text-[var(--text-primary)]"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold">
              <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span>Inbox</span>
            </span>
            {unreadCount > 0 && (
              <span
                data-no-translate="true"
                className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white"
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </div>
          <span className="mt-0.5 text-[10px] font-medium text-[var(--text-muted)]">
            {incomingItems.length} {incomingItems.length === 1 ? "Message" : "Messages"}
          </span>
        </button>

        <button
          type="button"
          onMouseEnter={() => setActiveBox("outbox")}
          onClick={() => setActiveBox("outbox")}
          aria-pressed={activeBox === "outbox"}
          className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
            activeBox === "outbox"
              ? "border-orange-500/60 bg-orange-500/12 text-[var(--text-primary)] shadow-sm ring-1 ring-orange-500/25"
              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-orange-500/35 hover:text-[var(--text-primary)]"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold">
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-orange-500" />
              <span>Outbox</span>
            </span>
          </div>
          <span className="mt-0.5 text-[10px] font-medium text-[var(--text-muted)]">
            {sentItems.length} Sent
          </span>
        </button>
      </div>

      {/* INBOX VIEW: Incoming Messages from Assigned Owner */}
      {activeBox === "inbox" ? (
        threads.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-center">
            <MessageSquare className="h-7 w-7 text-[var(--text-muted)]" />
            <p className="mt-2.5 text-xs font-medium leading-relaxed text-[var(--text-secondary)]">
              No owner has accepted a task yet. Incoming replies from your assigned owner will appear here.
            </p>
          </div>
        ) : incomingItems.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-center">
            <Inbox className="h-7 w-7 text-[var(--text-muted)]" />
            <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
              No incoming messages yet.
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
            {incomingItems.map((msg) => {
              const showNew = msg.isUnread || recentlyUnreadIds.includes(msg.id);
              return (
                <article
                  key={msg.id}
                  className={`rounded-xl border p-2.5 text-[11px] transition ${
                    msg.isUnread
                      ? "border-emerald-500/45 bg-emerald-500/8"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        data-no-translate="true"
                        className="truncate font-bold text-[var(--text-primary)]"
                      >
                        {msg.senderName}
                      </p>
                      {msg.ownerEmail && (
                        <p
                          data-no-translate="true"
                          className="truncate font-mono text-[9.5px] text-emerald-500"
                        >
                          {msg.ownerEmail}
                        </p>
                      )}
                    </div>
                    {showNew && (
                      <span className="shrink-0 rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                        New
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
                    <span
                      data-no-translate="true"
                      className="shrink-0 rounded-md bg-[var(--bg-surface-strong)] px-1.5 py-0.5 font-mono font-semibold text-sky-500"
                    >
                      {msg.appId}
                    </span>
                    <span className="truncate text-[var(--text-muted)]">
                      {msg.serviceTitle}
                    </span>
                  </div>

                  <p
                    data-no-translate="true"
                    className="mt-1.5 whitespace-pre-wrap break-words rounded-lg bg-[var(--bg-input)] px-2 py-1.5 text-[11px] leading-snug text-[var(--text-primary)]"
                  >
                    {msg.body}
                  </p>
                  <p className="mt-1 text-[9.5px] text-[var(--text-muted)]">
                    {formatDateTime(msg.createdAt)}
                  </p>
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* OUTBOX VIEW: Built-in Message Compose & Sent Log System */
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
          {/* Compose Form */}
          <form
            onSubmit={handleSend}
            className="shrink-0 space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
          >
            {/* Recipient Selector / Info Banner */}
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Recipient
              </p>
              {threads.length === 0 ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[10px]">
                  <p className="font-bold text-[var(--text-primary)]">
                    General Support ·{" "}
                    <span data-no-translate="true" className="font-mono text-amber-500">
                      {CUSTOMER_HELP_SUPPORT.email}
                    </span>
                  </p>
                  <p className="mt-0.5 leading-snug text-[var(--text-muted)]">
                    No owner assigned yet. Messages will be routed to general support.
                  </p>
                </div>
              ) : threads.length === 1 && selectedThread && selectedOwner ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1.5 text-[10px]">
                  <div className="min-w-0">
                    <p
                      data-no-translate="true"
                      className="truncate font-bold text-[var(--text-primary)]"
                    >
                      {selectedOwner.name}
                    </p>
                    <p
                      data-no-translate="true"
                      className="truncate font-mono text-[9.5px] text-emerald-500"
                    >
                      {selectedOwner.email || selectedThread.id}
                    </p>
                  </div>
                  <span
                    data-no-translate="true"
                    className="shrink-0 rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-500"
                  >
                    {selectedThread.id.replace("MSN-2026-", "#")}
                  </span>
                </div>
              ) : (
                <select
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[10.5px] font-semibold text-[var(--text-primary)] focus:border-orange-500 focus:outline-none"
                >
                  {threads.map((th) => {
                    const o = resolveOwner(th);
                    return (
                      <option key={th.id} value={th.id}>
                        {th.id.replace("MSN-2026-", "#")} · {o.name}
                        {o.email ? ` (${o.email})` : ""}
                      </option>
                    );
                  })}
                  <option value={SUPPORT_TARGET}>
                    General Support ({CUSTOMER_HELP_SUPPORT.email})
                  </option>
                </select>
              )}
            </div>

            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject / Task Tag (optional)"
              className="h-7.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-orange-500 focus:outline-none"
            />

            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write your message..."
              className="w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[11px] leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-orange-500 focus:outline-none"
            />

            <button
              type="submit"
              disabled={!draft.trim()}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-3 text-[11px] font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Message</span>
            </button>
          </form>

          {/* Sent Messages Log */}
          <div className="flex min-h-0 flex-1 flex-col gap-1.5">
            <div className="flex shrink-0 items-center justify-between px-0.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Sent Messages
              </p>
              <span
                data-no-translate="true"
                className="text-[10px] font-semibold text-[var(--text-muted)]"
              >
                {sentItems.length}
              </span>
            </div>

            {sentItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-4 text-center text-[11px] text-[var(--text-muted)]">
                No sent messages yet.
              </div>
            ) : (
              <div className="space-y-1.5 pb-1">
                {sentItems.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-[11px]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          data-no-translate="true"
                          className="truncate text-[10.5px] font-bold text-[var(--text-primary)]"
                        >
                          {item.recipientName}
                        </p>
                        <p
                          data-no-translate="true"
                          className="truncate font-mono text-[9.5px] text-orange-500"
                        >
                          {item.recipientEmail || "Assigned Owner"}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-500">
                        <Check className="h-2.5 w-2.5" />
                        Sent
                      </span>
                    </div>

                    {(item.taskRef || item.subject) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-[9.5px]">
                        {item.taskRef && (
                          <span
                            data-no-translate="true"
                            className="rounded bg-[var(--bg-surface-strong)] px-1.5 py-0.5 font-mono font-semibold text-sky-500"
                          >
                            {item.taskRef}
                          </span>
                        )}
                        {item.subject && (
                          <span
                            data-no-translate="true"
                            className="truncate rounded bg-[var(--bg-surface-strong)] px-1.5 py-0.5 font-medium text-[var(--text-secondary)]"
                          >
                            {item.subject}
                          </span>
                        )}
                      </div>
                    )}

                    <p
                      data-no-translate="true"
                      className="mt-1.5 whitespace-pre-wrap break-words rounded-lg bg-[var(--bg-input)] px-2 py-1.5 text-[11px] leading-snug text-[var(--text-primary)]"
                    >
                      {item.body}
                    </p>
                    <p className="mt-1 text-[9.5px] text-[var(--text-muted)]">
                      {formatDateTime(item.createdAt)}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function LanguageFlyoutContent({
  currentLanguage,
  onSelectLanguage,
  onClose,
}: {
  currentLanguage: Language;
  onSelectLanguage: (lang: Language) => void;
  onClose: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <FlyoutHeader
        icon={<Languages className="h-4 w-4 text-indigo-500" />}
        title="Language"
        subtitle="Select Portal Language"
        onClose={onClose}
      />

      <div className="flex min-h-0 flex-1 flex-col justify-between gap-3 overflow-y-auto">
        <div className="space-y-2.5">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = currentLanguage === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => onSelectLanguage(opt.code)}
                aria-pressed={active}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3.5 text-left transition ${
                  active
                    ? "border-orange-500/45 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-sm"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-sky-500/40"
                }`}
              >
                <div className="min-w-0">
                  <p
                    data-no-translate="true"
                    className="text-base font-bold leading-snug"
                  >
                    {opt.nativeLabel}
                  </p>
                  <p
                    data-no-translate="true"
                    className="text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    {opt.englishLabel}
                  </p>
                </div>
                {active ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-bold">
                    <Check className="h-3 w-3" />
                    Active
                  </span>
                ) : (
                  <span className="h-4 w-4 shrink-0 rounded-full border border-[var(--border-subtle)]" />
                )}
              </button>
            );
          })}
        </div>

        <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
          Changes apply across the customer portal and stay saved on reload.
        </p>
      </div>
    </div>
  );
}

function SupportFlyoutContent({
  onCopy,
  onClose,
}: {
  onCopy: (label: string, value: string) => void;
  onClose: () => void;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (key: string, label: string, value: string) => {
    onCopy(label, value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1400);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <FlyoutHeader
        icon={<HeadphonesIcon className="h-4 w-4 text-amber-500" />}
        title="Help & Support"
        subtitle="Direct Support Channels"
        onClose={onClose}
      />

      <div className="flex min-h-0 flex-1 flex-col justify-between gap-3 overflow-y-auto">
        <div className="space-y-2.5">
          {/* Owner Name */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-emerald-500">Owner Name</p>
                <p
                  data-no-translate="true"
                  className="mt-0.5 break-words text-xs font-extrabold text-[var(--text-primary)]"
                >
                  {CUSTOMER_HELP_SUPPORT.ownerName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                handleCopy("owner", "Owner Name", CUSTOMER_HELP_SUPPORT.ownerName)
              }
              aria-label="Copy"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-[var(--bg-surface-strong)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              {copiedKey === "owner" ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {/* Phone Number */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">Phone Number</p>
                <a
                  href={`tel:${CUSTOMER_HELP_SUPPORT.phone}`}
                  data-no-translate="true"
                  className="mt-0.5 block font-mono text-xs font-bold text-[var(--text-primary)] hover:text-sky-500 hover:underline"
                >
                  {CUSTOMER_HELP_SUPPORT.phone}
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy("phone", "Phone Number", CUSTOMER_HELP_SUPPORT.phone)}
              aria-label="Copy"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-[var(--text-secondary)] transition hover:border-sky-500/40 hover:text-[var(--text-primary)]"
            >
              {copiedKey === "phone" ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {/* Email ID */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">Email ID</p>
                <a
                  href={`mailto:${CUSTOMER_HELP_SUPPORT.email}`}
                  data-no-translate="true"
                  className="mt-0.5 block break-all text-xs font-bold text-[var(--text-primary)] hover:text-sky-500 hover:underline"
                >
                  {CUSTOMER_HELP_SUPPORT.email}
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy("email", "Email ID", CUSTOMER_HELP_SUPPORT.email)}
              aria-label="Copy"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-[var(--text-secondary)] transition hover:border-sky-500/40 hover:text-[var(--text-primary)]"
            >
              {copiedKey === "email" ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Reach out directly for application help or status queries.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={`tel:${CUSTOMER_HELP_SUPPORT.phone}`}
              className="portal-btn-primary !py-2 !text-xs"
            >
              <Phone className="h-3.5 w-3.5" />
              Call
            </a>
            <a
              href={`mailto:${CUSTOMER_HELP_SUPPORT.email}`}
              className="portal-btn-secondary !py-2 !text-xs"
            >
              <Mail className="h-3.5 w-3.5" />
              Mail
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function HistoryFlyoutContent({
  searchHistory,
  transactions,
  onRunSearch,
  onDeleteSearchItem,
  onClearSearchHistory,
  onViewReceipt,
  onClose,
}: {
  searchHistory: Array<{ id: string; query: string; createdAt: string }>;
  transactions: TransactionRecord[];
  onRunSearch: (query: string) => void;
  onDeleteSearchItem: (entryId: string) => void;
  onClearSearchHistory: () => void;
  onViewReceipt: (txn: TransactionRecord) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"search" | "payments">("search");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <FlyoutHeader
        icon={<History className="h-4 w-4 text-cyan-500" />}
        title="History"
        subtitle={
          tab === "search"
            ? `${searchHistory.length} Records`
            : `${transactions.length} Records`
        }
        onClose={onClose}
      />

      {/* Section Tabs */}
      <div className="mb-2.5 grid shrink-0 grid-cols-2 gap-1 rounded-xl bg-[var(--bg-elevated)] p-1 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setTab("search")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
            tab === "search"
              ? "pill-nav-active shadow-2xs"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          <span className="truncate">Search History</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("payments")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
            tab === "payments"
              ? "pill-nav-active shadow-2xs"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          <span className="truncate">Payment History</span>
        </button>
      </div>

      {tab === "search" ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {searchHistory.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-center">
                <Search className="h-6 w-6 text-[var(--text-muted)]" />
                <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                  No search history yet.
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Your recent catalog searches will appear here.
                </p>
              </div>
            ) : (
              searchHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 transition hover:border-sky-500/35"
                >
                  <button
                    type="button"
                    onClick={() => onRunSearch(entry.query)}
                    title="Run search"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0 flex-1">
                      <p
                        data-no-translate="true"
                        className="truncate text-xs font-semibold text-[var(--text-primary)]"
                      >
                        {entry.query}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {formatDateTime(entry.createdAt)}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSearchItem(entry.id)}
                    aria-label="Delete item"
                    title="Delete item"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {searchHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearSearchHistory}
              className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete History</span>
            </button>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
          {transactions.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-center">
              <CreditCard className="h-6 w-6 text-[var(--text-muted)]" />
              <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                No payment history yet.
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Completed transactions and receipts will appear here.
              </p>
            </div>
          ) : (
            transactions.map((txn) => (
              <div
                key={txn.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--text-primary)]">
                      {txn.serviceTitle}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {formatDateTime(txn.createdAt)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold text-[var(--text-primary)]">
                      {formatINR(txn.amount)}
                    </p>
                    <span
                      className={`mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[9px] font-bold ${
                        txn.status === "Success" ? "badge-emerald" : "badge-rose"
                      }`}
                    >
                      {txn.status}
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5 text-[10px]">
                  <span
                    data-no-translate="true"
                    className="truncate font-mono text-sky-500"
                  >
                    {txn.id} · {txn.applicationId}
                  </span>
                  <button
                    type="button"
                    onClick={() => onViewReceipt(txn)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-2 py-0.5 font-semibold text-[var(--text-secondary)] transition hover:border-sky-500/40 hover:text-[var(--text-primary)]"
                  >
                    <Receipt className="h-3 w-3 text-emerald-500" />
                    Receipt
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
