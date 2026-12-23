"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  HeadphonesIcon,
  IndianRupee,
  Languages,
  Layers,
  LayoutGrid,
  LogOut,
  MessageSquareWarning,
  Moon,
  Printer,
  RotateCcw,
  Search,
  Settings,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import {
  APPLICATION_STATUS_OPTIONS,
  CENTER_SUPPORT,
  ROLE_META,
  SUPPORT_HOTLINE,
  formatDateTime,
  formatINR,
} from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type {
  AdminTab,
  ApplicationStatus,
  GrievanceRecord,
  Language,
  ServiceItem,
  TransactionRecord,
  UserRole,
} from "@/lib/types";
import { ModalShell } from "../modals/modal-shell";
import { PaymentBadge, StatusBadge } from "../status-badge";
import { AccountsMgmtTab } from "./accounts-mgmt-tab";
import { ServiceConfigView } from "./service-config-view";

interface AdminDashboardProps {
  onViewReceipt: (txn: TransactionRecord) => void;
  onOpenProfile?: () => void;
  onOpenSupport?: () => void;
  onOpenSecurity?: () => void;
  resetSignal?: number;
}

const OFFICIAL_DEPT_SHORTCUTS = [
  { name: "TS MeeSeva 2.0", dept: "Revenue & Citizen Services", url: "https://ts.meeseva.telangana.gov.in/" },
  { name: "UIDAI myAadhaar", dept: "Aadhaar & Biometric", url: "https://myaadhaar.uidai.gov.in/" },
  { name: "Passport Seva", dept: "Ministry of External Affairs", url: "https://www.passportindia.gov.in/" },
  { name: "TS RTA Parivahan", dept: "Transport & Driving", url: "https://transport.telangana.gov.in/" },
  { name: "TS IGRS / Dharani", dept: "Registration & Stamps", url: "https://registration.telangana.gov.in/" },
  { name: "Voter ECI Portal", dept: "Election Commission", url: "https://voters.eci.gov.in/" },
  { name: "TS Police e-Challan", dept: "Police & Traffic", url: "https://echallan.tspolice.gov.in/" },
  { name: "Civil Supplies / EPDS", dept: "Ration & FSC Cards", url: "https://epds.telangana.gov.in/" },
];

export function AdminDashboard({
  onViewReceipt,
  onOpenProfile,
  onOpenSupport,
  onOpenSecurity,
  resetSignal = 0,
}: AdminDashboardProps) {
  const {
    state,
    t,
    updateService,
    overrideApplicationStatus,
    resolveGrievance,
    clearAuditLogs,
    toggleTheme,
    setLanguage,
    switchRole,
    signOut,
    resetDemoData,
  } = usePortal();

  const [tab, setTab] = useState<AdminTab>("services");
  const [configuringServiceId, setConfiguringServiceId] = useState<string | null>(null);
  const [svcSearch, setSvcSearch] = useState("");
  const [svcGroupFilter, setSvcGroupFilter] = useState<"all" | "meeseva" | "online">("all");

  const [replyTarget, setReplyTarget] = useState<GrievanceRecord | null>(null);
  const [replyText, setReplyText] = useState("");

  // Reset sub-views whenever navbar Admin Console is explicitly triggered
  useEffect(() => {
    if (resetSignal > 0) {
      setConfiguringServiceId(null);
      setTab("services");
    }
  }, [resetSignal]);

  const configuringService: ServiceItem | null = useMemo(
    () => state.services.find((s) => s.id === configuringServiceId) ?? null,
    [configuringServiceId, state.services]
  );

  const meesevaCount = useMemo(
    () => state.services.filter((s) => s.group === "meeseva").length,
    [state.services]
  );
  const onlineCount = useMemo(
    () => state.services.filter((s) => s.group === "online").length,
    [state.services]
  );
  const pendingCount = useMemo(
    () => state.applications.filter((a) => a.status === "Pending").length,
    [state.applications]
  );
  const completedCount = useMemo(
    () => state.applications.filter((a) => a.status === "Completed").length,
    [state.applications]
  );
  const totalPayments = useMemo(
    () => state.transactions.reduce((sum, tx) => sum + tx.amount, 0),
    [state.transactions]
  );
  const openGrievancesCount = useMemo(
    () => state.grievances.filter((g) => g.status === "Open").length,
    [state.grievances]
  );

  const filteredServices = useMemo(() => {
    const q = svcSearch.trim().toLowerCase();
    return state.services.filter((s) => {
      const grpOk = svcGroupFilter === "all" || s.group === svcGroupFilter;
      const qOk =
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.categoryName.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.officialUrl.toLowerCase().includes(q);
      return grpOk && qOk;
    });
  }, [state.services, svcSearch, svcGroupFilter]);

  const uniquePortalDomains = useMemo(() => {
    const map = new Map<
      string,
      { url: string; categories: Set<string>; count: number; sampleServiceId: string }
    >();
    for (const svc of state.services) {
      const existing = map.get(svc.officialUrl);
      if (existing) {
        existing.count += 1;
        existing.categories.add(svc.group === "meeseva" ? "MeeSeva" : svc.categoryName);
      } else {
        map.set(svc.officialUrl, {
          url: svc.officialUrl,
          categories: new Set([svc.group === "meeseva" ? "MeeSeva" : svc.categoryName]),
          count: 1,
          sampleServiceId: svc.id,
        });
      }
    }
    return Array.from(map.values());
  }, [state.services]);

  const handleResolveGrievance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTarget || !replyText.trim()) return;
    resolveGrievance(replyTarget.id, replyText);
    setReplyTarget(null);
    setReplyText("");
  };

  // Dedicated full-page Service Configuration view when "Edit" in Details is clicked
  if (configuringService) {
    return (
      <ServiceConfigView
        service={configuringService}
        onBack={() => setConfiguringServiceId(null)}
      />
    );
  }

  const sidebarItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: "services",
      label: "Services Catalog",
      icon: <LayoutGrid className="h-4 w-4" />,
      badge: state.services.length,
    },
    {
      id: "applications",
      label: "Applications",
      icon: <FileSpreadsheet className="h-4 w-4" />,
      badge: state.applications.length,
    },
    {
      id: "payments",
      label: "Revenue & Ledger",
      icon: <CreditCard className="h-4 w-4" />,
      badge: state.transactions.length,
    },
    {
      id: "grievances",
      label: "Grievances",
      icon: <MessageSquareWarning className="h-4 w-4" />,
      badge: openGrievancesCount,
    },
    {
      id: "logs",
      label: "Audit Logs",
      icon: <Activity className="h-4 w-4" />,
      badge: state.auditLogs.length,
    },
    {
      id: "accounts",
      label: "Accounts Mgmt",
      icon: <Users className="h-4 w-4" />,
      badge: state.registeredAccounts.length + state.staffAccounts.length,
    },
    {
      id: "portals",
      label: "Govt Portals",
      icon: <Globe className="h-4 w-4" />,
      badge: uniquePortalDomains.length,
    },
    {
      id: "settings",
      label: "User Settings",
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start">
        {/* LEFT SIDEBAR: Super Admin Console Navigation */}
        <aside className="locker-section-card !p-3.5 lg:sticky lg:top-24">
          <div className="mb-3 flex items-center gap-2.5 border-b border-[var(--locker-divider)] px-2 pb-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                Admin Console
              </p>
              <p className="truncate text-[10px] font-semibold text-[var(--text-muted)]">
                Super Admin Controls
              </p>
            </div>
          </div>

          <nav
            aria-label="Super Admin Console sidebar"
            className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0 no-scrollbar"
          >
            {sidebarItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                    active
                      ? "pill-nav-active shadow-xs"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active
                          ? "bg-white/60 text-current"
                          : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="hidden border-t border-[var(--locker-divider)] pt-2 lg:block" />

            <button
              type="button"
              onClick={signOut}
              className="flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-rose-500 transition hover:bg-rose-500/12"
            >
              <LogOut className="h-4 w-4" />
              <span className="whitespace-nowrap">Logout</span>
            </button>
          </nav>
        </aside>

        {/* RIGHT MAIN WORKSPACE */}
        <div className="min-w-0 space-y-6">
          {/* Top Console Header with Meeseva / Online / Revenue Pills */}
          <section className="hero-surface rounded-3xl p-5 sm:p-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-0.5 text-[11px] font-semibold text-amber-500">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Super Admin Control Console
                </span>
                <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  {t.heroTitleAdmin}
                </h1>
                <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                  {t.heroSubtitleAdmin}
                </p>
              </div>

              {/* Top Header Pills: Meeseva / Online / Revenue */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTab("services");
                    setSvcGroupFilter("meeseva");
                  }}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                    tab === "services" && svcGroupFilter === "meeseva"
                      ? "pill-nav-active shadow-xs"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-[var(--text-primary)] hover:border-amber-400/60"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 text-amber-500" />
                  <span>Meeseva</span>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] text-amber-500">
                    {meesevaCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab("services");
                    setSvcGroupFilter("online");
                  }}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                    tab === "services" && svcGroupFilter === "online"
                      ? "pill-nav-active shadow-xs"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-[var(--text-primary)] hover:border-sky-400/60"
                  }`}
                >
                  <Globe className="h-3.5 w-3.5 text-sky-500" />
                  <span>Online</span>
                  <span className="rounded-full bg-sky-500/15 px-2 py-0.5 font-mono text-[11px] text-sky-500">
                    {onlineCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab("payments")}
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-xs font-bold text-emerald-500 transition hover:bg-emerald-500/20"
                >
                  <IndianRupee className="h-3.5 w-3.5" />
                  <span>Revenue</span>
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px]">
                    {formatINR(totalPayments)}
                  </span>
                </button>
              </div>
            </div>

            {/* 5 KPI Summary Cards */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              <KpiCard
                icon={<Users className="h-4 w-4 text-sky-400" />}
                label="Total Customers"
                value={String(state.registeredAccounts.length)}
              />
              <KpiCard
                icon={<UserCheck className="h-4 w-4 text-indigo-400" />}
                label="Registered Owners"
                value={String(state.staffAccounts.filter((s) => s.role === "owner").length)}
              />
              <KpiCard
                icon={<Clock className="h-4 w-4 text-amber-400" />}
                label="Pending Tasks"
                value={String(pendingCount)}
              />
              <KpiCard
                icon={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                label="Completed Tasks"
                value={String(completedCount)}
              />
              <KpiCard
                icon={<IndianRupee className="h-4 w-4 text-emerald-400" />}
                label="Total Payments"
                value={formatINR(totalPayments)}
                highlight
              />
            </div>
          </section>

          {/* TAB: Services Catalog (Official Dept Shortcuts + All Catalog Services Table) */}
          {tab === "services" && (
            <div className="space-y-6 animate-fade-up">
              {/* Official Dept Shortcuts */}
              <section className="locker-section-card space-y-3.5 !p-4 sm:!p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                      Official Dept Shortcuts
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      One-click official Telangana &amp; citizen department portals
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("portals")}
                    className="portal-btn-secondary !h-8 !rounded-full !px-3.5 !text-[11px] font-bold"
                  >
                    <Globe className="h-3.5 w-3.5 text-sky-500" />
                    <span>Manage Govt Portals</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {OFFICIAL_DEPT_SHORTCUTS.map((portal) => (
                    <a
                      key={portal.name}
                      href={portal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 transition hover:border-sky-400/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                          {portal.name}
                        </p>
                        <p className="truncate text-[10px] text-[var(--text-muted)]">
                          {portal.dept}
                        </p>
                      </div>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-sky-500 transition group-hover:translate-x-0.5" />
                    </a>
                  ))}
                </div>
              </section>

              {/* All Catalog Services Table */}
              <section className="glass-panel overflow-hidden rounded-2xl">
                <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="mr-1 text-sm font-extrabold text-[var(--text-primary)]">
                      All Catalog Services
                    </h2>
                    {(["all", "meeseva", "online"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setSvcGroupFilter(g)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                          svcGroupFilter === g
                            ? "border border-sky-500/35 bg-sky-500/20 text-sky-400"
                            : "border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {g === "all"
                          ? `All (${state.services.length})`
                          : g === "meeseva"
                          ? `MeeSeva (${meesevaCount})`
                          : `Online Works (${onlineCount})`}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      value={svcSearch}
                      onChange={(e) => setSvcSearch(e.target.value)}
                      placeholder="Search service, category, URL..."
                      className="portal-input !py-1.5 !pl-9 !text-xs"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        <th className="px-4 py-3">Service</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Fee &amp; ETA</th>
                        <th className="px-4 py-3">Official Website URL</th>
                        <th className="px-4 py-3">Active</th>
                        <th className="px-4 py-3 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {filteredServices.map((svc) => {
                        const docsCount = svc.requiredDocs.length;
                        const customCount = svc.customBoxes?.length ?? 0;

                        return (
                          <tr key={svc.id} className="transition hover:bg-[var(--bg-elevated)]/55">
                            <td className="max-w-[230px] px-4 py-3">
                              <p className="font-semibold text-[var(--text-primary)]">{svc.title}</p>
                              <p className="truncate text-[11px] text-[var(--text-muted)]">
                                {svc.description}
                              </p>
                              <span className="mt-1 inline-block rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                                {svc.id}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-[var(--text-secondary)]">
                              <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold">
                                {svc.group === "meeseva" ? "MeeSeva" : svc.categoryName}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-emerald-400">{formatINR(svc.price)}</p>
                              <p className="text-[11px] text-[var(--text-secondary)]">
                                {svc.waitingTime}
                              </p>
                            </td>
                            <td className="max-w-[210px] px-4 py-3">
                              <a
                                href={svc.officialUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex max-w-full items-center gap-1 truncate text-sky-400 hover:underline"
                              >
                                <span className="truncate">{svc.officialUrl}</span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </a>
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={svc.isActive}
                                onClick={() => updateService({ id: svc.id, isActive: !svc.isActive })}
                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                                  svc.isActive ? "bg-emerald-500" : "bg-slate-600"
                                }`}
                                title={
                                  svc.isActive ? "Active (click to hide)" : "Inactive (click to activate)"
                                }
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                                    svc.isActive ? "translate-x-4.5" : "translate-x-1"
                                  }`}
                                />
                              </button>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex flex-col items-end gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/75 px-3 py-2 text-right">
                                <div className="flex flex-wrap items-center justify-end gap-1">
                                  <span className="rounded-full bg-[var(--bg-surface-strong)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                                    {docsCount} Docs Required • Basic Info
                                  </span>
                                  {customCount > 0 && (
                                    <span className="badge-amber rounded-full px-2 py-0.5 text-[10px] font-bold">
                                      +{customCount} Box{customCount > 1 ? "es" : ""}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setConfiguringServiceId(svc.id)}
                                  className="text-[11px] font-medium text-sky-400 hover:underline"
                                >
                                  View / Configure Details
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfiguringServiceId(svc.id)}
                                  className="portal-btn-primary !h-7 !rounded-lg !px-3 !text-[11px] font-bold"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Edit</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB: Accounts Mgmt */}
          {tab === "accounts" && <AccountsMgmtTab />}

          {/* TAB: Applications */}
          {tab === "applications" && (
            <section className="glass-panel overflow-hidden rounded-2xl animate-fade-up">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="px-4 py-3">App ID</th>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Citizen</th>
                      <th className="px-4 py-3">Operator</th>
                      <th className="px-4 py-3">Payment</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Override Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {state.applications.map((app) => (
                      <tr key={app.id}>
                        <td className="px-4 py-3 font-mono font-semibold text-sky-400">{app.id}</td>
                        <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                          {app.serviceTitle}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {app.customerName}
                          <p className="text-[11px] text-[var(--text-muted)]">{app.customerPhone}</p>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {app.ownerName ?? "Unassigned"}
                        </td>
                        <td className="px-4 py-3">
                          <PaymentBadge status={app.paymentStatus} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={app.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <select
                            aria-label={`Override status for ${app.id}`}
                            value={app.status}
                            onChange={(e) =>
                              overrideApplicationStatus(app.id, e.target.value as ApplicationStatus)
                            }
                            className="portal-input !w-auto !py-1 !text-[11px]"
                          >
                            {APPLICATION_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB: Revenue & Ledger */}
          {tab === "payments" && (
            <section className="glass-panel overflow-hidden rounded-2xl animate-fade-up">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="px-4 py-3">Txn ID</th>
                      <th className="px-4 py-3">App ID</th>
                      <th className="px-4 py-3">Citizen</th>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {state.transactions.map((txn) => (
                      <tr key={txn.id}>
                        <td className="px-4 py-3 font-mono font-semibold text-emerald-400">
                          {txn.id}
                        </td>
                        <td className="px-4 py-3 font-mono text-sky-400">{txn.applicationId}</td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {txn.customerName}
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                          {txn.serviceTitle}
                        </td>
                        <td className="px-4 py-3 font-bold text-[var(--text-primary)]">
                          {formatINR(txn.amount)}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {txn.method}
                          <p className="text-[10px] text-[var(--text-muted)]">{txn.detail}</p>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {formatDateTime(txn.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onViewReceipt(txn)}
                            className="portal-btn-secondary !px-2.5 !py-1 !text-[11px]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB: Grievances */}
          {tab === "grievances" && (
            <section className="space-y-3 animate-fade-up">
              {state.grievances.length === 0 ? (
                <div className="glass-panel rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
                  No citizen grievances submitted.
                </div>
              ) : (
                state.grievances.map((grv) => (
                  <article key={grv.id} className="glass-panel rounded-2xl p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-amber-400">
                            {grv.id}
                          </span>
                          <span className="badge-slate rounded-full px-2 py-0.5 text-[10px] font-semibold">
                            {grv.category}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              grv.status === "Resolved" ? "badge-emerald" : "badge-rose"
                            }`}
                          >
                            {grv.status}
                          </span>
                        </div>
                        <h3 className="mt-2 text-sm font-bold text-[var(--text-primary)]">
                          {grv.subject}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {grv.message}
                        </p>
                        <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                          By {grv.customerName} ({grv.customerPhone}) ·{" "}
                          {formatDateTime(grv.createdAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTarget(grv);
                          setReplyText(grv.adminReply ?? "");
                        }}
                        className={
                          grv.status === "Resolved"
                            ? "portal-btn-secondary !px-3 !py-1.5 !text-xs"
                            : "portal-btn-primary !px-3 !py-1.5 !text-xs"
                        }
                      >
                        {grv.status === "Resolved" ? "Update Reply" : "Respond / Resolve"}
                      </button>
                    </div>
                    {grv.adminReply && (
                      <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs">
                        <p className="font-semibold text-emerald-400">Admin Response:</p>
                        <p className="mt-0.5 text-[var(--text-secondary)]">{grv.adminReply}</p>
                      </div>
                    )}
                  </article>
                ))
              )}
            </section>
          )}

          {/* TAB: Audit Logs */}
          {tab === "logs" && (
            <section className="glass-panel overflow-hidden rounded-2xl animate-fade-up">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Showing {state.auditLogs.length} / 100 latest security &amp; activity events
                </p>
                <button
                  type="button"
                  onClick={clearAuditLogs}
                  disabled={state.auditLogs.length === 0}
                  className="portal-btn-secondary !px-3 !py-1.5 !text-xs text-rose-400 hover:!border-rose-500/40 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Logs
                </button>
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {state.auditLogs.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[var(--text-muted)]">
                    Audit log is empty.
                  </p>
                ) : (
                  state.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-col gap-1 px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              log.severity === "success"
                                ? "bg-emerald-400"
                                : log.severity === "warning"
                                ? "bg-amber-400"
                                : "bg-sky-400"
                            }`}
                          />
                          <span className="font-bold text-[var(--text-primary)]">{log.action}</span>
                          <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-sky-400">
                            {log.target}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            by {log.actorName} ({log.actorRole})
                          </span>
                        </div>
                        <p className="mt-0.5 pl-4 text-[11px] text-[var(--text-secondary)]">
                          {log.details}
                        </p>
                      </div>
                      <span className="shrink-0 pl-4 text-[11px] text-[var(--text-muted)] sm:pl-0">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* TAB: Govt Portals Directory */}
          {tab === "portals" && (
            <section className="locker-section-card space-y-4 animate-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--locker-divider)] pb-3.5">
                <div>
                  <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                    Official Govt Portals Directory
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    All verified official Telangana &amp; Central Government department portal endpoints
                    linked across {state.services.length} services.
                  </p>
                </div>
                <span className="locker-progress-pill">{uniquePortalDomains.length} Active Endpoints</span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {uniquePortalDomains.map((portal) => (
                  <div
                    key={portal.url}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="badge-sky rounded-full px-2.5 py-0.5 text-[10px] font-bold">
                          {portal.count} Linked Service{portal.count > 1 ? "s" : ""}
                        </span>
                        <a
                          href={portal.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-sky-400 hover:underline"
                        >
                          <span>Launch</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                      <p className="break-all font-mono text-xs font-bold text-[var(--text-primary)]">
                        {portal.url}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Departments: {Array.from(portal.categories).slice(0, 3).join(", ")}
                        {portal.categories.size > 3 ? ` +${portal.categories.size - 3} more` : ""}
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfiguringServiceId(portal.sampleServiceId)}
                        className="portal-btn-secondary !h-8 !rounded-lg !px-3 !text-[11px] font-semibold"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        <span>Configure Sample Service</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TAB: User Settings */}
          {tab === "settings" && (
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-2 animate-fade-up">
              <div className="locker-section-card space-y-4">
                <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                  Super Admin Profile &amp; Preferences
                </h2>
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs">
                  <p className="font-bold text-[var(--text-primary)]">{state.currentUser?.name}</p>
                  <p className="text-[var(--text-secondary)]">{state.currentUser?.email}</p>
                  <p className="mt-1 font-mono text-[var(--text-muted)]">
                    Support Hotline: {SUPPORT_HOTLINE} · Center Phone: {CENTER_SUPPORT.phone}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
                    <div className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
                      {state.theme === "dark" ? (
                        <Sun className="h-4 w-4 text-amber-400" />
                      ) : (
                        <Moon className="h-4 w-4 text-slate-600" />
                      )}
                      <span>Appearance Mode ({state.theme === "dark" ? "Dark" : "Light"})</span>
                    </div>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="portal-btn-secondary !h-8 !rounded-lg !px-3 !text-xs font-bold"
                    >
                      Toggle Theme
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
                    <div className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Languages className="h-4 w-4 text-sky-500" />
                      <span>Portal Language</span>
                    </div>
                    <div className="flex gap-1.5">
                      {(["en", "te", "hi"] as Language[]).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setLanguage(lang)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                            state.language === lang
                              ? "pill-nav-active"
                              : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {lang === "en" ? "EN" : lang === "te" ? "తెలుగు" : "हिंदी"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="locker-section-card space-y-4">
                <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                  Workspace Role Switch &amp; System Controls
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(["customer", "owner", "admin"] as UserRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => switchRole(role)}
                      className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                        state.currentUser?.role === role
                          ? "pill-nav-active"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-sky-400"
                      }`}
                    >
                      <p>{ROLE_META[role].label}</p>
                      <p className="mt-0.5 text-[10px] font-normal opacity-80">
                        {ROLE_META[role].subtitle}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  {onOpenProfile && (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="portal-btn-secondary !text-xs font-semibold"
                    >
                      View Account Profile
                    </button>
                  )}
                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={onOpenSupport}
                      className="portal-btn-secondary !text-xs font-semibold"
                    >
                      <HeadphonesIcon className="h-3.5 w-3.5" />
                      Help &amp; Support
                    </button>
                  )}
                  {onOpenSecurity && (
                    <button
                      type="button"
                      onClick={onOpenSecurity}
                      className="portal-btn-secondary !text-xs font-semibold"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Production Security
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Reset all demo data, custom boxes, and uploaded locker documents?"
                        )
                      ) {
                        void resetDemoData();
                      }
                    }}
                    className="portal-btn-secondary !text-xs font-semibold text-amber-500"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Demo Data
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Respond / Resolve Grievance Modal */}
      <ModalShell
        open={Boolean(replyTarget)}
        onClose={() => setReplyTarget(null)}
        title="Respond & Resolve Grievance"
        subtitle={replyTarget ? `${replyTarget.id} · ${replyTarget.customerName}` : ""}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleResolveGrievance} className="space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">{replyTarget?.subject}:</strong>{" "}
            {replyTarget?.message}
          </div>
          <textarea
            rows={4}
            required
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write resolution message (delivered directly to citizen's Inbox)..."
            className="portal-input resize-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="portal-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="portal-btn-primary">
              Send Reply &amp; Mark Resolved
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  highlight = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-3.5 ${
        highlight
          ? "border-emerald-500/35 bg-emerald-500/10"
          : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-[var(--text-muted)]">{label}</span>
        {icon}
      </div>
      <p className="mt-1.5 text-lg font-extrabold text-[var(--text-primary)] sm:text-xl">{value}</p>
    </div>
  );
}
