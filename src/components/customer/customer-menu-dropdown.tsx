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
          </div>
        )}

        {/* Sign Out / Sign In (Guest Mode) */}
        <div
          className={
            user.role === "admin" || user.role === "owner"
              ? "mt-0.5 pt-0.5"
              : "mt-2 border-t border-[var(--border-subtle)] pt-1.5"
          }
        >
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

interface DirectStaffRecipient {
  id: string;
  name: string;
  email: string;
  role: "owner" | "super_admin";
  avatarInitials: string;
  isOnline?: boolean;
}

interface ServerCustomerDirectMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderEmail: string;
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
}

function InboxOutboxFlyoutContent({
  user,
  threads,
  supportOutbox,
  staffAccounts,
  onMarkRead,
  onClose,
}: {
  user: UserAccount;
  threads: ApplicationRecord[];
  supportOutbox: CustomerOutboxRecord[];
  staffAccounts: Array<{
    id: string;
    name: string;
    email: string;
    role?: string;
    avatarInitials?: string;
    isOnline?: boolean;
  }>;
  onSendReply: (applicationId: string, body: string, subject?: string) => boolean;
  onSendSupportMessage: (body: string, subject?: string) => boolean;
  onMarkRead: (applicationId: string) => void;
  onClose: () => void;
}) {
  const [activeBox, setActiveBox] = useState<"inbox" | "outbox">("inbox");
  const [selectedRecipient, setSelectedRecipient] = useState<DirectStaffRecipient | null>(null);
  const [subject, setSubject] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [lastSentNotice, setLastSentNotice] = useState("");
  const [serverMessages, setServerMessages] = useState<ServerCustomerDirectMessage[]>([]);
  const [serverOwners, setServerOwners] = useState<DirectStaffRecipient[]>([]);
  const [serverAdmins, setServerAdmins] = useState<DirectStaffRecipient[]>([]);
  const [recentlyUnreadIds, setRecentlyUnreadIds] = useState<string[]>([]);

  const fetchCustomerMessages = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        viewerRole: "customer",
        viewerId: user.id,
        viewerEmail: user.email,
      });
      const res = await fetch(`/api/messages?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        messages?: ServerCustomerDirectMessage[];
        staff?: {
          owners?: DirectStaffRecipient[];
          superAdmins?: DirectStaffRecipient[];
        };
      };
      if (data.ok) {
        if (Array.isArray(data.messages)) setServerMessages(data.messages);
        if (Array.isArray(data.staff?.owners)) setServerOwners(data.staff.owners);
        if (Array.isArray(data.staff?.superAdmins)) setServerAdmins(data.staff.superAdmins);
      }
    } catch {
      // keep local fallback
    }
  }, [user.id, user.email]);

  useEffect(() => {
    void fetchCustomerMessages();
    const id = window.setInterval(() => {
      void fetchCustomerMessages();
    }, 6000);
    return () => window.clearInterval(id);
  }, [fetchCustomerMessages]);

  // Merge active Owners & Super Admins from server + local staff directory (deduplicated by email)
  const { activeOwners, activeSuperAdmins } = useMemo(() => {
    const ownerMap = new Map<string, DirectStaffRecipient>();
    const adminMap = new Map<string, DirectStaffRecipient>();

    const makeInitials = (name: string, existing?: string) =>
      existing ||
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? "")
        .join("") ||
      "MS";

    for (const s of [...serverOwners, ...serverAdmins]) {
      if (!s?.email) continue;
      const key = s.email.toLowerCase();
      if (s.role === "super_admin") {
        adminMap.set(key, { ...s, avatarInitials: makeInitials(s.name, s.avatarInitials) });
      } else {
        ownerMap.set(key, { ...s, avatarInitials: makeInitials(s.name, s.avatarInitials) });
      }
    }

    for (const s of staffAccounts) {
      if (!s?.email) continue;
      const key = s.email.toLowerCase();
      const rawRole = (s.role ?? "").toLowerCase();
      const isAdmin = rawRole === "admin" || rawRole === "super_admin";
      const entry: DirectStaffRecipient = {
        id: s.id,
        name: s.name,
        email: s.email,
        role: isAdmin ? "super_admin" : "owner",
        avatarInitials: makeInitials(s.name, s.avatarInitials),
        isOnline: Boolean(s.isOnline),
      };
      if (isAdmin) {
        if (!adminMap.has(key)) adminMap.set(key, entry);
      } else {
        if (!ownerMap.has(key)) ownerMap.set(key, entry);
      }
    }

    if (adminMap.size === 0) {
      adminMap.set(CUSTOMER_HELP_SUPPORT.email.toLowerCase(), {
        id: "ADMIN-ROOT-01",
        name: CUSTOMER_HELP_SUPPORT.ownerName,
        email: CUSTOMER_HELP_SUPPORT.email,
        role: "super_admin",
        avatarInitials: "MR",
        isOnline: false,
      });
    }

    return {
      activeOwners: Array.from(ownerMap.values()),
      activeSuperAdmins: Array.from(adminMap.values()),
    };
  }, [serverOwners, serverAdmins, staffAccounts]);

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

  // Incoming messages: combine server direct replies + accepted task owner messages
  const incomingItems = useMemo(() => {
    const seenIds = new Set<string>();
    const list: Array<{
      id: string;
      appId: string;
      serviceTitle: string;
      senderName: string;
      senderRoleLabel?: string;
      ownerEmail: string;
      body: string;
      isUnread: boolean;
      createdAt: string;
    }> = [];

    for (const m of serverMessages) {
      if (m.recipientRole !== "customer") continue;
      if (seenIds.has(m.id)) continue;
      seenIds.add(m.id);
      list.push({
        id: m.id,
        appId: m.applicationId || (m.senderRole === "super_admin" ? "Super Admin" : "Owner"),
        serviceTitle: m.subject || "Direct Reply",
        senderName: m.senderName,
        senderRoleLabel: m.senderRole === "super_admin" ? "Super Admin" : "Owner",
        ownerEmail: m.senderEmail,
        body: m.body,
        isUnread: m.status !== "Read",
        createdAt: m.createdAt,
      });
    }

    for (const app of threads) {
      const owner = resolveOwner(app);
      for (const m of app.messages ?? []) {
        if (m.senderRole === "owner" || m.senderRole === "system") {
          if (seenIds.has(m.id)) continue;
          seenIds.add(m.id);
          list.push({
            id: m.id,
            appId: app.id,
            serviceTitle: app.serviceTitle,
            senderName: m.senderName || owner.name,
            senderRoleLabel: m.senderRole === "owner" ? "Owner" : "System",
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
  }, [serverMessages, threads, resolveOwner]);

  const unreadCount = useMemo(
    () => incomingItems.filter((item) => item.isUnread).length,
    [incomingItems]
  );

  useEffect(() => {
    if (activeBox !== "inbox" || unreadCount === 0) return;
    const unreadIds = incomingItems.filter((i) => i.isUnread).map((i) => i.id);
    setRecentlyUnreadIds((prev) => Array.from(new Set([...prev, ...unreadIds])));
    const appIdsToMark = Array.from(
      new Set(
        incomingItems
          .filter((i) => i.isUnread && i.appId.startsWith("MSN-"))
          .map((i) => i.appId)
      )
    );
    const serverUnreadIds = serverMessages
      .filter((m) => m.recipientRole === "customer" && m.status !== "Read")
      .map((m) => m.id);
    const timer = window.setTimeout(() => {
      appIdsToMark.forEach((appId) => onMarkRead(appId));
      if (serverUnreadIds.length > 0) {
        void fetch("/api/messages", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ids: serverUnreadIds,
            viewerRole: "customer",
            viewerId: user.id,
            viewerEmail: user.email,
          }),
        }).catch(() => {
          // ignore
        });
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activeBox, unreadCount, incomingItems, serverMessages, onMarkRead, user.id, user.email]);

  // Sent messages: combine server direct messages + local task replies + support outbox
  const sentItems = useMemo(() => {
    const emailLower = user.email.toLowerCase();
    const seenIds = new Set<string>();
    const list: Array<{
      id: string;
      recipientName: string;
      recipientEmail: string;
      recipientRoleLabel: "Owner" | "Super Admin";
      status: "Sent" | "Delivered" | "Read";
      taskRef?: string;
      subject?: string;
      body: string;
      createdAt: string;
    }> = [];

    for (const m of serverMessages) {
      if (m.senderRole !== "customer") continue;
      seenIds.add(m.id);
      list.push({
        id: m.id,
        recipientName: m.recipientName,
        recipientEmail: m.recipientEmail,
        recipientRoleLabel: m.recipientRole === "super_admin" ? "Super Admin" : "Owner",
        status: m.status,
        taskRef: m.applicationId,
        subject: m.subject,
        body: m.body,
        createdAt: m.createdAt,
      });
    }

    for (const app of threads) {
      const owner = resolveOwner(app);
      for (const m of app.messages ?? []) {
        if (m.senderRole !== "customer" || seenIds.has(m.id)) continue;
        const belongsToUser =
          m.senderId === user.id ||
          (m.senderEmail && m.senderEmail.toLowerCase() === emailLower) ||
          app.customerId === user.id ||
          app.customerEmail.toLowerCase() === emailLower;
        if (!belongsToUser) continue;
        seenIds.add(m.id);
        list.push({
          id: m.id,
          recipientName: owner.name,
          recipientEmail: m.recipientEmail || owner.email,
          recipientRoleLabel: "Owner",
          status: "Sent",
          taskRef: app.id,
          subject: m.templateTag,
          body: m.body,
          createdAt: m.createdAt,
        });
      }
    }

    for (const rec of supportOutbox) {
      if (seenIds.has(rec.id)) continue;
      const belongsToUser =
        rec.customerId === user.id || rec.customerEmail.toLowerCase() === emailLower;
      if (!belongsToUser) continue;
      seenIds.add(rec.id);
      list.push({
        id: rec.id,
        recipientName: rec.recipientName,
        recipientEmail: rec.recipientEmail,
        recipientRoleLabel: "Super Admin",
        status: "Sent",
        taskRef: rec.applicationId,
        subject: rec.subject,
        body: rec.body,
        createdAt: rec.createdAt,
      });
    }

    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [serverMessages, threads, supportOutbox, resolveOwner, user.id, user.email]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError("");
    const trimmed = draft.trim();
    if (!trimmed || !selectedRecipient) return;
    const cleanSubject = subject.trim() || undefined;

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
          senderRole: "customer",
          recipientId: selectedRecipient.id,
          recipientName: selectedRecipient.name,
          recipientEmail: selectedRecipient.email,
          recipientRole: selectedRecipient.role,
          subject: cleanSubject,
          body: trimmed,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: ServerCustomerDirectMessage;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.message) {
        setSendError(data.error || "Could not send message. Please try again.");
        return;
      }
      setServerMessages((prev) => [data.message!, ...prev]);
      setDraft("");
      setSubject("");
      setLastSentNotice(`Sent to ${selectedRecipient.name}`);
      window.setTimeout(() => setLastSentNotice(""), 4000);
      setSelectedRecipient(null);
    } catch {
      setSendError("Network error. Please retry.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <FlyoutHeader
        icon={<Inbox className="h-4 w-4 text-emerald-500" />}
        title="Inbox / Outbox"
        subtitle="Direct Owner & Super Admin chat"
        onClose={onClose}
      />

      {/* Two Separate Equal-Sized Clickable Boxes: Inbox & Outbox */}
      <div className="mb-2.5 grid shrink-0 grid-cols-2 gap-2">
        <button
          type="button"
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

      {/* INBOX VIEW */}
      {activeBox === "inbox" ? (
        incomingItems.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-center">
            <Inbox className="h-7 w-7 text-[var(--text-muted)]" />
            <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
              No incoming messages yet.
            </p>
            <p className="mt-1 text-[10.5px] text-[var(--text-muted)]">
              Replies from Owners &amp; Super Admins appear here live.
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
                      {msg.senderRoleLabel || msg.appId}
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
        /* OUTBOX VIEW: Recipient Picker (Owners & Super Admins by Name) + Composer + Sent Log */
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
          {!selectedRecipient ? (
            <div className="shrink-0 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
              {/* Section A: Message to Owners */}
              <div>
                <p className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  <UserCheck className="h-3 w-3" />
                  <span>Message to Owners</span>
                </p>
                {activeOwners.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--border-subtle)] px-2 py-1.5 text-[10px] text-[var(--text-muted)]">
                    No active Owners available right now.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {activeOwners.map((owner) => (
                      <button
                        key={`owner-${owner.id}-${owner.email}`}
                        type="button"
                        onClick={() => {
                          setSelectedRecipient(owner);
                          setSendError("");
                        }}
                        className="flex w-full items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-2 py-1.5 text-left transition hover:border-amber-500/50 hover:bg-amber-500/10"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-[9.5px] font-extrabold text-amber-600 dark:text-amber-300">
                          {owner.avatarInitials}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-[var(--text-primary)]">
                          {owner.name}
                        </span>
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-600 dark:text-amber-300">
                          Owner
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Section B: Message to Super Admins */}
              <div>
                <p className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  <Shield className="h-3 w-3" />
                  <span>Message to Super Admins</span>
                </p>
                <div className="space-y-1">
                  {activeSuperAdmins.map((admin) => (
                    <button
                      key={`admin-${admin.id}-${admin.email}`}
                      type="button"
                      onClick={() => {
                        setSelectedRecipient(admin);
                        setSendError("");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-2 py-1.5 text-left transition hover:border-sky-500/50 hover:bg-sky-500/10"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-[9.5px] font-extrabold text-sky-600 dark:text-sky-300">
                        {admin.avatarInitials}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-bold text-[var(--text-primary)]">
                          {admin.name}
                        </span>
                        <span
                          className={`block text-[9px] font-semibold ${
                            admin.isOnline ? "text-emerald-500" : "text-amber-500"
                          }`}
                        >
                          {admin.isOnline ? "● Available" : "● Not available (message will be queued)"}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[8.5px] font-bold text-sky-600 dark:text-sky-300">
                        Super Admin
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Composer addressed specifically to selected Owner or Super Admin */
            <form
              onSubmit={(e) => void handleSend(e)}
              className="shrink-0 space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
            >
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9.5px] font-extrabold ${
                      selectedRecipient.role === "super_admin"
                        ? "bg-sky-500/20 text-sky-600 dark:text-sky-300"
                        : "bg-amber-500/20 text-amber-600 dark:text-amber-300"
                    }`}
                  >
                    {selectedRecipient.avatarInitials}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                      {selectedRecipient.name}
                    </p>
                    <p className="text-[9.5px] font-semibold text-[var(--text-muted)]">
                      {selectedRecipient.role === "super_admin" ? "Super Admin" : "Owner"}
                    </p>
                  </div>
                </div>
                {!(user.role === "customer" && selectedRecipient.role === "super_admin") && (
                  <button
                    type="button"
                    onClick={() => setSelectedRecipient(null)}
                    className="shrink-0 rounded-md border border-[var(--border-subtle)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Change
                  </button>
                )}
              </div>

              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject / Topic (optional)"
                className="h-7.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-orange-500 focus:outline-none"
              />

              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Write your message to ${selectedRecipient.name}...`}
                className="w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[11px] leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-orange-500 focus:outline-none"
              />

              {sendError && (
                <p className="text-[10px] font-semibold text-rose-500">{sendError}</p>
              )}

              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-3 text-[11px] font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sending ? "Sending..." : "Send Message"}</span>
              </button>
            </form>
          )}

          {lastSentNotice && (
            <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1.5 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>Sent — {lastSentNotice}</span>
            </div>
          )}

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
                No sent messages yet. Select an Owner or Super Admin above to send one.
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
                        <div className="flex flex-wrap items-center gap-1">
                          <p
                            data-no-translate="true"
                            className="truncate text-[10.5px] font-bold text-[var(--text-primary)]"
                          >
                            {item.recipientName}
                          </p>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-bold ${
                              item.recipientRoleLabel === "Super Admin"
                                ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                                : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                            }`}
                          >
                            {item.recipientRoleLabel}
                          </span>
                        </div>
                        <p
                          data-no-translate="true"
                          className="truncate font-mono text-[9.5px] text-orange-500"
                        >
                          {item.recipientEmail || item.recipientRoleLabel}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-500">
                        <Check className="h-2.5 w-2.5" />
                        {item.status}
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
