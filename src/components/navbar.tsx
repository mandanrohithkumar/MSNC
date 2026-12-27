"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  HeadphonesIcon,
  Languages,
  LayoutDashboard,
  LogOut,
  MessageSquareWarning,
  Moon,
  MoreVertical,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Sun,
  User,
  Users,
} from "lucide-react";
import { CENTER_SUPPORT, ROLE_META } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type {
  CustomerTab,
  Language,
  OwnerNavSection,
  TransactionRecord,
  UserRole,
} from "@/lib/types";
import { CustomerMenuDropdown } from "./customer/customer-menu-dropdown";
import { MsnBrandLogo } from "./msn-brand-logo";

interface NavbarProps {
  customerTab: CustomerTab;
  onSelectCustomerTab: (tab: CustomerTab) => void;
  ownerSection?: OwnerNavSection;
  onSelectOwnerSection?: (section: OwnerNavSection) => void;
  ownerWorkspaceView?: "owner" | "customer" | "admin";
  onSwitchOwnerWorkspace?: (view: "owner" | "customer") => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenInbox: () => void;
  onOpenProfile: () => void;
  onOpenSupport: () => void;
  onOpenGrievance: () => void;
  onOpenSecurity: () => void;
  onOpenAdminConsole: () => void;
  onViewReceipt?: (txn: TransactionRecord) => void;
}

export function Navbar({
  customerTab,
  onSelectCustomerTab,
  ownerSection = "all",
  onSelectOwnerSection,
  ownerWorkspaceView = "owner",
  onSwitchOwnerWorkspace,
  searchQuery,
  onSearchChange,
  onOpenInbox,
  onOpenProfile,
  onOpenSupport,
  onOpenGrievance,
  onOpenSecurity,
  onOpenAdminConsole,
  onViewReceipt,
}: NavbarProps) {
  const {
    state,
    t,
    unreadInboxCount,
    toggleTheme,
    setLanguage,
    switchRole,
    signOut,
    resetDemoData,
    addSearchHistory,
  } = usePortal();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [barHovered, setBarHovered] = useState(false);
  const [hoveredItemKey, setHoveredItemKey] = useState<string | null>(null);
  const [glider, setGlider] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    visible: boolean;
    variant: "hover" | "active";
  }>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    visible: false,
    variant: "active",
  });
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pillBarRef = useRef<HTMLDivElement | null>(null);
  const navItemsRef = useRef<Map<string, HTMLElement>>(new Map());
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const registerNavItem = useCallback((key: string) => {
    return (el: HTMLElement | null) => {
      if (el) {
        navItemsRef.current.set(key, el);
      } else {
        navItemsRef.current.delete(key);
      }
    };
  }, []);

  const user = state.currentUser;

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (target instanceof Element && target.closest('[data-customer-flyout="true"]')) {
        return;
      }
      if (menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (!searchExpanded) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target.isConnected &&
        searchBoxRef.current &&
        !searchBoxRef.current.contains(target)
      ) {
        const clickedInteractive = Boolean(
          target.closest("button, a, input, select, textarea, label")
        );
        setSearchExpanded(false);
        if (!clickedInteractive) {
          onSearchChange("");
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        if (searchExpanded) {
          onSearchChange("");
          setSearchExpanded(false);
        }
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [searchExpanded, onSearchChange]);

  useEffect(() => {
    if (searchExpanded) {
      const id = window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [searchExpanded]);

  // Record debounced search queries in Customer View search history
  useEffect(() => {
    if (!user) return;
    const view: UserRole = user.role === "customer" ? "customer" : ownerWorkspaceView;
    if (view !== "customer") return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      addSearchHistory(trimmed);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [user, ownerWorkspaceView, searchQuery, addSearchHistory]);

  if (!user) return null;

  const tabs: Array<{ id: CustomerTab; label: string; mobileLabel: string }> = [
    {
      id: "meeseva",
      label: state.language === "en" ? "Meeseva" : t.navMeeseva,
      mobileLabel: state.language === "en" ? "MeeSeva" : t.navMeeseva,
    },
    {
      id: "online",
      label: state.language === "en" ? "online works" : t.navOnline,
      mobileLabel: state.language === "en" ? "Online" : t.navOnline,
    },
    {
      id: "locker",
      label: state.language === "en" ? "documents" : t.navLocker,
      mobileLabel: state.language === "en" ? "Documents" : t.navLocker,
    },
  ];

  const effectiveView: UserRole =
    user.role === "customer" ? "customer" : ownerWorkspaceView;

  const languages: Array<{ code: Language; label: string }> = [
    { code: "en", label: "EN" },
    { code: "te", label: "తెలుగు" },
    { code: "hi", label: "हिन्दी" },
  ];

  const roles: Array<{ role: UserRole; label: string }> = [
    { role: "customer", label: "Customer" },
    { role: "owner", label: "Owner (Operator)" },
    { role: "admin", label: "Super Admin" },
  ];

  const roleMeta = ROLE_META[user.role];
  const isOwnerSession = user.role === "owner";
  const canSeeRoleSwitcher = user.role === "owner" || user.role === "admin";

  const ownerTabs: Array<{ id: OwnerNavSection; label: string; mobileLabel: string }> = [
    { id: "meeseva", label: "MeeSeva", mobileLabel: "MeeSeva" },
    { id: "online", label: "Online Works", mobileLabel: "Online" },
    { id: "documents", label: "Documents", mobileLabel: "Documents" },
  ];

  const isInlineSearchOpen = (effectiveView === "customer" || effectiveView === "owner") && searchExpanded;

  const activeNavKey =
    effectiveView === "customer"
      ? `tab-${customerTab}`
      : effectiveView === "owner" && ownerSection !== "all"
        ? `owner-${ownerSection}`
        : null;

  const updateGliderPosition = useCallback(
    (overrideKey?: string | null) => {
      const bar = pillBarRef.current;
      if (!bar || isInlineSearchOpen) {
        setGlider((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }

      const targetKey = overrideKey !== undefined ? overrideKey : hoveredItemKey ?? activeNavKey;
      if (!targetKey) {
        setGlider((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }

      const el = navItemsRef.current.get(targetKey);
      if (!el) {
        setGlider((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }

      const barRect = bar.getBoundingClientRect();
      const itemRect = el.getBoundingClientRect();
      if (itemRect.width === 0 || itemRect.height === 0) return;

      const isActiveTarget = targetKey === activeNavKey;
      const next = {
        x: itemRect.left - barRect.left,
        y: itemRect.top - barRect.top,
        width: itemRect.width,
        height: itemRect.height,
        visible: true,
        variant: (isActiveTarget ? "active" : "hover") as "active" | "hover",
      };

      setGlider((prev) => {
        if (
          prev.visible === next.visible &&
          prev.variant === next.variant &&
          Math.abs(prev.x - next.x) < 0.5 &&
          Math.abs(prev.y - next.y) < 0.5 &&
          Math.abs(prev.width - next.width) < 0.5 &&
          Math.abs(prev.height - next.height) < 0.5
        ) {
          return prev;
        }
        return next;
      });
    },
    [hoveredItemKey, activeNavKey, isInlineSearchOpen]
  );

  // Sync glass glider on tab, view, language, search toggle, resize, or nav scroll
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => updateGliderPosition());
    const bar = pillBarRef.current;
    const navEl = searchBoxRef.current;

    const ro =
      typeof ResizeObserver !== "undefined" && bar
        ? new ResizeObserver(() => updateGliderPosition())
        : null;
    if (ro && bar) ro.observe(bar);

    const onScrollOrResize = () => updateGliderPosition();
    window.addEventListener("resize", onScrollOrResize);
    navEl?.addEventListener("scroll", onScrollOrResize, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", onScrollOrResize);
      navEl?.removeEventListener("scroll", onScrollOrResize);
    };
  }, [updateGliderPosition, state.language, customerTab, ownerSection, effectiveView, isInlineSearchOpen]);

  const handleBarMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = pillBarRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    const yPct = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
    bar.style.setProperty("--sheen-x", `${xPct.toFixed(1)}%`);
    bar.style.setProperty("--sheen-y", `${yPct.toFixed(1)}%`);
  };

  const handleBarMouseLeave = () => {
    setBarHovered(false);
    setHoveredItemKey(null);
    updateGliderPosition(activeNavKey);
  };

  const handleItemEnter = (key: string) => {
    setBarHovered(true);
    setHoveredItemKey(key);
    updateGliderPosition(key);
  };

  return (
    <header className="fixed-top-navbar sm:px-6 no-print">
      <div
        ref={pillBarRef}
        data-hovered={barHovered ? "true" : "false"}
        onMouseEnter={() => setBarHovered(true)}
        onMouseMove={handleBarMouseMove}
        onMouseLeave={handleBarMouseLeave}
        className={`floating-pill-nav mobile-dynamic-nav mx-auto flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1.5 transition-all duration-200 sm:gap-2 sm:px-3 sm:py-1.5 ${isInlineSearchOpen ? "max-w-lg" : "max-w-full"
          }`}
      >
        {/* Clipped glass sheen + sliding spotlight pill layer (keeps dropdown unclipped) */}
        <div className="floating-pill-effects" aria-hidden="true">
          <div className="floating-pill-sheen" />
          <div
            className="floating-pill-glider"
            data-variant={glider.variant}
            style={{
              width: `${glider.width}px`,
              height: `${glider.height}px`,
              transform: `translate3d(${glider.x}px, ${glider.y}px, 0)`,
              opacity: glider.visible ? 1 : 0,
            }}
          />
        </div>

        {/* Left Controls: Circular Brand Logo Badge + Theme Toggle */}
        <div className="relative z-10 flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            ref={registerNavItem("logo")}
            type="button"
            onMouseEnter={() => handleItemEnter("logo")}
            onClick={() => {
              if (effectiveView === "customer") onSelectCustomerTab("meeseva");
              if (effectiveView === "owner") onSelectOwnerSection?.("all");
            }}
            className="mobile-nav-icon-btn group relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-sm ring-1 ring-slate-200/80 transition-transform duration-150 hover:scale-[1.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 dark:ring-white/25"
            aria-label={CENTER_SUPPORT.brandName}
            title={`${CENTER_SUPPORT.brandName} (${roleMeta.label})`}
          >
            <MsnBrandLogo className="h-full w-full" rounded="rounded-full" />
          </button>

          <button
            ref={registerNavItem("theme")}
            type="button"
            onMouseEnter={() => handleItemEnter("theme")}
            onClick={toggleTheme}
            className="mobile-nav-icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)] active:scale-95"
            aria-label={
              state.theme === "dark"
                ? "Switch to Total White theme"
                : "Switch to Total Black theme"
            }
            title={
              state.theme === "dark"
                ? "Total Black active — Switch to Total White (#FFFFFF)"
                : "Total White active — Switch to Total Black (#000000)"
            }
          >
            {state.theme === "dark" ? (
              <Sun className="h-[18px] w-[18px] text-amber-400" />
            ) : (
              <Moon className="h-[18px] w-[18px] text-slate-600" />
            )}
          </button>
        </div>

        {/* Center: Search Icon + Compact Navigation Pill Group OR Compact Inline Expanded Search */}
        <nav
          ref={searchBoxRef}
          aria-label="Primary navigation"
          className={`mobile-dynamic-nav-center relative z-10 flex min-w-0 items-center gap-1 transition-all duration-200 ${isInlineSearchOpen ? "" : "overflow-hidden sm:overflow-x-auto no-scrollbar"
            }`}
        >
          {effectiveView === "customer" || effectiveView === "owner" ? (
            isInlineSearchOpen ? (
              <div className="navbar-inline-search flex h-9 w-[min(240px,calc(100vw-160px))] items-center gap-2 px-3 transition-all duration-200 sm:w-[270px] md:w-[300px]">
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange("");
                    setSearchExpanded(false);
                  }}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#F59E0B] transition hover:bg-amber-500/10 active:scale-95"
                  aria-label="Close search"
                  title="Close search"
                >
                  <Search className="h-4 w-4" />
                </button>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && effectiveView === "customer") {
                      const trimmed = searchQuery.trim();
                      if (trimmed.length >= 2) {
                        addSearchHistory(trimmed);
                      }
                    }
                  }}
                  placeholder={
                    effectiveView === "owner"
                      ? "Search App ID, citizen, service, or document..."
                      : "Search services, applications, or documents..."
                  }
                  aria-label="Search services, applications, or documents"
                  className="min-w-0 flex-1 bg-transparent text-base font-medium text-[var(--text-primary)] placeholder:text-[#94A3B8] focus:outline-none sm:text-[13px]"
                />
              </div>
            ) : (
              <div className="mobile-dynamic-nav-group flex min-w-0 flex-1 items-center gap-1">
                <button
                  ref={registerNavItem("search")}
                  type="button"
                  onMouseEnter={() => handleItemEnter("search")}
                  onClick={() => setSearchExpanded(true)}
                  className="mobile-nav-icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)] active:scale-95"
                  aria-label="Open search"
                  title="Search services, applications, or documents"
                >
                  <Search className="h-[18px] w-[18px]" />
                </button>

                <span
                  className="hidden h-4 w-px shrink-0 bg-[var(--border-subtle)] sm:block"
                  aria-hidden="true"
                />

                {effectiveView === "customer"
                  ? tabs.map((tab) => {
                    const active = customerTab === tab.id;
                    const key = `tab-${tab.id}`;
                    return (
                      <button
                        key={tab.id}
                        ref={registerNavItem(key)}
                        type="button"
                        onMouseEnter={() => handleItemEnter(key)}
                        onClick={() => onSelectCustomerTab(tab.id)}
                        aria-current={active ? "page" : undefined}
                        className={`mobile-nav-tab inline-flex min-h-[34px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold transition-all duration-200 ease-out active:scale-[0.97] sm:px-3.5 ${active
                          ? "pill-nav-active shadow-sm"
                          : "border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                      >
                        <span className="truncate sm:hidden">{tab.mobileLabel}</span>
                        <span className="hidden sm:inline">{tab.label}</span>
                      </button>
                    );
                  })
                  : ownerTabs.map((tab) => {
                    const active = ownerSection === tab.id;
                    const key = `owner-${tab.id}`;
                    return (
                      <button
                        key={tab.id}
                        ref={registerNavItem(key)}
                        type="button"
                        onMouseEnter={() => handleItemEnter(key)}
                        onClick={() =>
                          onSelectOwnerSection?.(ownerSection === tab.id && tab.id !== "documents" ? "all" : tab.id)
                        }
                        aria-current={active ? "page" : undefined}
                        className={`mobile-nav-tab inline-flex min-h-[34px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold transition-all duration-200 ease-out active:scale-[0.97] sm:px-3.5 ${active
                          ? "pill-nav-active shadow-sm"
                          : "border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                      >
                        <span className="truncate sm:hidden">{tab.mobileLabel}</span>
                        <span className="hidden sm:inline">{tab.label}</span>
                      </button>
                    );
                  })}
              </div>
            )
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] sm:flex">
                <Search className="h-[18px] w-[18px]" />
              </span>
              <span className="pill-nav-active inline-flex min-h-[34px] items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {t.heroTitleAdmin}
              </span>
            </div>
          )}
        </nav>

        {/* Right Control: Three-Dots Menu (Single Entry Point) */}
        <div ref={menuRef} className="relative z-30 shrink-0">
          <button
            ref={registerNavItem("menu")}
            type="button"
            onMouseEnter={() => handleItemEnter("menu")}
            onClick={() => setMenuOpen((v) => !v)}
            className={`mobile-nav-icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-150 active:scale-95 ${menuOpen
              ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            aria-label="Open portal menu"
            aria-expanded={menuOpen}
            title="More options"
          >
            <MoreVertical className="h-[18px] w-[18px]" />
          </button>

            {menuOpen &&
              (effectiveView === "customer" ? (
                <CustomerMenuDropdown
                  user={user}
                  menuOpen={menuOpen}
                  onCloseAll={() => setMenuOpen(false)}
                  onRunSearch={(q) => {
                    onSearchChange(q);
                    setSearchExpanded(true);
                  }}
                  onViewReceipt={onViewReceipt}
                  onSwitchBackToOwner={
                    (isOwnerSession || user.role === "admin") && onSwitchOwnerWorkspace
                      ? () => onSwitchOwnerWorkspace("owner")
                      : undefined
                  }
                  onOpenAdminConsole={
                    user.role === "admin" ? onOpenAdminConsole : undefined
                  }
                  onOpenInboxAlert={
                    user.role === "admin" || isOwnerSession ? onOpenInbox : undefined
                  }
                />
              ) : (
              <div className="glass-panel-strong absolute right-0 mt-3 w-64 max-w-[calc(100vw-24px)] rounded-2xl p-2 shadow-2xl animate-fade-up">
                <div className="mb-2 border-b border-[var(--border-subtle)] px-3 pb-2.5 pt-1">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-[var(--text-muted)]">{user.email}</p>
                  <span
                    className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
                  >
                    {roleMeta.label} · {roleMeta.subtitle}
                  </span>
                </div>

                {/* Language Selector */}
                <div className="mb-2 border-b border-[var(--border-subtle)] px-2 pb-2">
                  <p className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <Languages className="h-3.5 w-3.5" />
                    Language
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {languages.map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setLanguage(lang.code)}
                        className={`whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition ${state.language === lang.code
                          ? "pill-nav-active"
                          : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Authorized Owner Workspace Switcher: Customer View <-> Owner View (keeps session intact) */}
                {isOwnerSession && onSwitchOwnerWorkspace && (
                  <div className="mb-2 border-b border-[var(--border-subtle)] pb-2">
                    <p className="mb-1.5 flex items-center gap-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      <Shield className="h-3 w-3 text-sky-400" />
                      Workspace View
                    </p>
                    <div className="grid grid-cols-2 gap-1 px-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSwitchOwnerWorkspace("owner");
                        }}
                        className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                          ownerWorkspaceView === "owner"
                            ? "pill-nav-active"
                            : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        Owner View
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSwitchOwnerWorkspace("customer");
                        }}
                        className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                          ownerWorkspaceView === "customer"
                            ? "pill-nav-active"
                            : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        Customer View
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-0.5">
                  <MenuItem
                    icon={<LayoutDashboard className="h-4 w-4 text-amber-500" />}
                    label="Admin Console"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAdminConsole();
                    }}
                  />
                  <MenuItem
                    icon={<Bell className="h-4 w-4 text-emerald-400" />}
                    label={t.inbox}
                    badge={unreadInboxCount > 0 ? unreadInboxCount : undefined}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenInbox();
                    }}
                  />
                  <MenuItem
                    icon={<User className="h-4 w-4" />}
                    label={t.profile}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenProfile();
                    }}
                  />
                  <MenuItem
                    icon={<HeadphonesIcon className="h-4 w-4" />}
                    label={t.support}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSupport();
                    }}
                  />
                  <MenuItem
                    icon={<MessageSquareWarning className="h-4 w-4" />}
                    label={t.complaint}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenGrievance();
                    }}
                  />
                  <MenuItem
                    icon={<ShieldCheck className="h-4 w-4" />}
                    label={t.security}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSecurity();
                    }}
                  />
                </div>

                {canSeeRoleSwitcher && (
                  <div className="my-2 border-t border-[var(--border-subtle)] pt-2">
                    <p className="flex items-center gap-1.5 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <Users className="h-3.5 w-3.5" />
                      {t.switchRole}
                    </p>
                    <div className="grid grid-cols-1 gap-0.5">
                      {roles.map((r) => (
                        <button
                          key={r.role}
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            switchRole(r.role);
                          }}
                          className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs font-medium transition ${user.role === r.role
                            ? "pill-nav-active"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                            }`}
                        >
                          <span>{r.label}</span>
                          {user.role === r.role && (
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-[var(--border-subtle)] pt-1.5">
                  <MenuItem
                    icon={<RotateCcw className="h-4 w-4 text-amber-400" />}
                    label={t.resetDemo}
                    onClick={() => {
                      setMenuOpen(false);
                      if (
                        window.confirm(
                          "Reset all demo data and clear uploaded locker documents?"
                        )
                      ) {
                        void resetDemoData();
                      }
                    }}
                  />
                  <MenuItem
                    icon={<LogOut className="h-4 w-4 text-rose-400" />}
                    label={t.signOut}
                    danger
                    onClick={() => {
                      setMenuOpen(false);
                      signOut();
                    }}
                  />
                </div>
              </div>
              ))}
        </div>
      </div>
    </header>
  );
}

function MenuItem({
  icon,
  label,
  badge,
  onClick,
  danger = false,
}: {
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${danger
        ? "text-rose-400 hover:bg-rose-500/10"
        : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        }`}
    >
      <span className="flex items-center gap-2.5">
        {icon}
        <span>{label}</span>
      </span>
      {badge !== undefined && (
        <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </button>
  );
}
