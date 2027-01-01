"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  FileText,
  KeyRound,
  Lock,
  MessageCircle,
  Phone,
  RefreshCw,
  ScanFace,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import {
  META_APP_ID,
  ROOT_SUPER_ADMIN_EMAIL,
  SUPPORT_HOTLINE,
  formatDateTime,
  formatINR,
  normalizeStaffRole,
} from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type {
  RegisteredCustomerCredential,
  ServerCustomerLoginRecord,
  StaffDirectoryAccount,
} from "@/lib/types";
import { ModalShell } from "../modals/modal-shell";
import { AddRoleModal } from "./add-role-modal";

type DirectoryRoleFilter = "customers" | "owners" | "admins";

function deriveIsCustomerOnline(cust: RegisteredCustomerCredential): boolean {
  const toMs = (iso?: string | null) => {
    if (!iso) return 0;
    const t = new Date(iso).getTime();
    return Number.isFinite(t) ? t : 0;
  };
  const loginMs = toMs(cust.lastLoginAt);
  const logoutMs = toMs(cust.lastLogoutAt);
  const logs = cust.activityLogs ?? [];
  const latestLog = logs.reduce<{ event: "login" | "logout"; timestamp: string } | null>(
    (best, cur) => {
      if (!cur?.timestamp) return best;
      if (!best) return cur;
      return toMs(cur.timestamp) >= toMs(best.timestamp) ? cur : best;
    },
    null
  );
  const logMs = toMs(latestLog?.timestamp);
  if (logMs > 0 && logMs >= Math.max(loginMs, logoutMs)) {
    return latestLog?.event === "login";
  }
  if (loginMs > 0 || logoutMs > 0) {
    return loginMs >= logoutMs;
  }
  return Boolean(cust.isOnline);
}

function isPhoneOrOtpProvider(cust: RegisteredCustomerCredential): boolean {
  const ap = String(cust.authProvider ?? "").trim().toLowerCase();
  const up = String(cust.account.provider ?? "").trim().toLowerCase();
  const matches = (p: string) =>
    p === "whatsapp_otp" ||
    p === "whatsapp" ||
    p === "phone" ||
    p === "phone_otp" ||
    p === "otp" ||
    p === "sms" ||
    p === "sms_otp";
  return Boolean(cust.phoneVerified) || matches(ap) || matches(up);
}

function getPhoneColumnBadgeLabel(cust: RegisteredCustomerCredential): string {
  const ap = String(cust.authProvider ?? "").trim().toLowerCase();
  const up = String(cust.account.provider ?? "").trim().toLowerCase();
  if (ap === "whatsapp_otp" || up === "whatsapp_otp") return "WhatsApp OTP";
  if (ap === "sms" || up === "sms" || ap === "otp" || up === "otp" || ap === "phone" || up === "phone") {
    return "Phone / OTP";
  }
  if (ap === "biometric" || up === "biometric") return "Biometric";
  if (cust.phoneVerified) return "Phone / OTP";
  return "Email / Phone";
}

function formatCountdown(expiresAtIso: string, nowMs: number): { label: string; expired: boolean } {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (diffMs <= 0) {
    return { label: "Expired — Generate a new OTP", expired: true };
  }
  const totalSec = Math.ceil(diffMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return {
    label: `Active · Expires in ${mins}m ${String(secs).padStart(2, "0")}s`,
    expired: false,
  };
}

function formatCompactDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d
    .toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" })
    .replace(/-/g, " ");
}

function formatCompactTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function AccountsMgmtTab() {
  const {
    state,
    generateCustomerResetOtp,
    removeCustomerAccount,
    removeStaffAccount,
    refreshDirectory,
    syncServerCustomerLogins,
  } = usePortal();

  const [selectedOtpCustomerId, setSelectedOtpCustomerId] = useState<string>(
    () => state.registeredAccounts[0]?.account.id ?? ""
  );
  const [copiedOtpCustomerId, setCopiedOtpCustomerId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [directoryRole, setDirectoryRole] = useState<DirectoryRoleFilter>("customers");
  const [searchQuery, setSearchQuery] = useState("");
  const [googlePage, setGooglePage] = useState(1);
  const [phonePage, setPhonePage] = useState(1);
  const CUSTOMERS_PER_PAGE = 5;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [addRoleOpen, setAddRoleOpen] = useState(false);
  const [staffRoleFilter, setStaffRoleFilter] = useState<"all" | "owner" | "admin">("all");
  const [staffToRemove, setStaffToRemove] = useState<StaffDirectoryAccount | null>(null);
  const addRoleAnchorRef = useRef<HTMLDivElement | null>(null);

  const fetchServerLogins = useCallback(async (bustCache = false) => {
    try {
      const url = bustCache
        ? `/api/admin/customer-logins?_t=${Date.now()}`
        : "/api/admin/customer-logins";
      const res = await fetch(url, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
        },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        records?: ServerCustomerLoginRecord[];
      };
      if (data.ok && Array.isArray(data.records)) {
        syncServerCustomerLogins(data.records);
      }
    } catch {
      // ignore offline error
    }
  }, [syncServerCustomerLogins]);

  useEffect(() => {
    void fetchServerLogins();
  }, [fetchServerLogins, directoryRole]);

  // Live auto-refresh when Customer View is open or browser tab regains focus
  useEffect(() => {
    if (directoryRole !== "customers") return;
    const onFocus = () => {
      void fetchServerLogins();
    };
    window.addEventListener("focus", onFocus);
    const id = window.setInterval(() => {
      void fetchServerLogins();
    }, 10000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(id);
    };
  }, [directoryRole, fetchServerLogins]);

  // Keep selected customer aligned when accounts change (e.g., Sign Up or Remove)
  useEffect(() => {
    if (state.registeredAccounts.length === 0) {
      setSelectedOtpCustomerId("");
      return;
    }
    const stillExists = state.registeredAccounts.some(
      (c) => c.account.id === selectedOtpCustomerId
    );
    if (!stillExists) {
      setSelectedOtpCustomerId(state.registeredAccounts[0].account.id);
    }
  }, [state.registeredAccounts, selectedOtpCustomerId]);

  // Tick OTP expiry countdown once per second while any OTP exists
  const hasAnyOtp = Object.keys(state.passwordResetOtps).length > 0;
  useEffect(() => {
    if (!hasAnyOtp) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasAnyOtp]);

  const activeOtpList = useMemo(
    () =>
      Object.values(state.passwordResetOtps).sort(
        (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()
      ),
    [state.passwordResetOtps]
  );

  const selectedOtpRecord = selectedOtpCustomerId
    ? state.passwordResetOtps[selectedOtpCustomerId] ?? null
    : null;

  const owners = useMemo(
    () => state.staffAccounts.filter((s) => normalizeStaffRole(s.role) === "owner"),
    [state.staffAccounts]
  );
  const admins = useMemo(
    () => state.staffAccounts.filter((s) => normalizeStaffRole(s.role) === "admin"),
    [state.staffAccounts]
  );

  // Per-customer work & uploaded doc count computed live
  const customerWorksMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const cust of state.registeredAccounts) {
      const custId = cust.account.id;
      const emailLower = cust.email.toLowerCase();
      const matchingApps = state.applications.filter(
        (app) => app.customerId === custId || app.customerEmail.toLowerCase() === emailLower
      );
      const docCountInApps = matchingApps.reduce((sum, app) => sum + app.uploadedDocs.length, 0);
      const lockerExtra =
        state.currentUser?.role === "customer" &&
        (state.currentUser.id === custId || state.currentUser.email.toLowerCase() === emailLower)
          ? Math.max(cust.worksUploadedCount ?? 0, Object.keys(state.locker).length)
          : cust.worksUploadedCount ?? 0;
      map.set(custId, matchingApps.length + docCountInApps + lockerExtra);
    }
    return map;
  }, [state.applications, state.currentUser, state.locker, state.registeredAccounts]);

  // 4 Top Summary Stats
  const liveCustomersCount = useMemo(
    () => state.registeredAccounts.filter((c) => deriveIsCustomerOnline(c)).length,
    [state.registeredAccounts]
  );
  const liveStaffCount = useMemo(
    () => state.staffAccounts.filter((s) => s.isOnline).length,
    [state.staffAccounts]
  );
  const whatsappOtpCount = useMemo(
    () => state.registeredAccounts.filter((c) => isPhoneOrOtpProvider(c)).length,
    [state.registeredAccounts]
  );
  const whatsappPaidCount = useMemo(
    () =>
      state.registeredAccounts.filter(
        (c) => isPhoneOrOtpProvider(c) && c.paymentStatus === "Paid"
      ).length,
    [state.registeredAccounts]
  );
  const totalWorksAndUploadsCount = useMemo(() => {
    const appDocs = state.applications.reduce((sum, app) => sum + app.uploadedDocs.length, 0);
    const customerRecordedLocker = state.registeredAccounts.reduce(
      (sum, c) => sum + (c.worksUploadedCount ?? 0),
      0
    );
    return (
      state.applications.length +
      appDocs +
      Math.max(Object.keys(state.locker).length, customerRecordedLocker)
    );
  }, [state.applications, state.locker, state.registeredAccounts]);

  // Split ALL genuine registered customers cleanly into Google vs Phone / OTP (zero records dropped)
  const isGoogleAccount = (cust: RegisteredCustomerCredential): boolean => {
    const up = String(cust.account.provider ?? "").trim().toLowerCase();
    const ap = String(cust.authProvider ?? "").trim().toLowerCase();
    return (
      up === "google" ||
      ap === "google" ||
      up === "google_oauth" ||
      ap === "google_oauth" ||
      String(cust.account.id ?? "").startsWith("USR-G-")
    );
  };

  const allGoogleCustomers = useMemo(
    () => state.registeredAccounts.filter(isGoogleAccount),
    [state.registeredAccounts]
  );
  const allPhoneCustomers = useMemo(
    () => state.registeredAccounts.filter((cust) => !isGoogleAccount(cust)),
    [state.registeredAccounts]
  );

  // Filtered collections for Customers / Owners / Super Admins search bar
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.registeredAccounts;
    return state.registeredAccounts.filter((cust) => {
      const uname = (cust.username ?? "").toLowerCase();
      return (
        uname.includes(q) ||
        cust.account.name.toLowerCase().includes(q) ||
        cust.email.toLowerCase().includes(q) ||
        cust.phone.toLowerCase().includes(q) ||
        cust.account.id.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, state.registeredAccounts]);

  const filteredGoogleCustomers = useMemo(
    () => filteredCustomers.filter(isGoogleAccount),
    [filteredCustomers]
  );
  const filteredPhoneCustomers = useMemo(
    () => filteredCustomers.filter((cust) => !isGoogleAccount(cust)),
    [filteredCustomers]
  );

  // Reset pagination when search or active directory tab changes
  useEffect(() => {
    setGooglePage(1);
    setPhonePage(1);
  }, [searchQuery, directoryRole]);

  const googleTotalPages = Math.max(1, Math.ceil(filteredGoogleCustomers.length / CUSTOMERS_PER_PAGE));
  const phoneTotalPages = Math.max(1, Math.ceil(filteredPhoneCustomers.length / CUSTOMERS_PER_PAGE));
  const safeGooglePage = Math.min(Math.max(1, googlePage), googleTotalPages);
  const safePhonePage = Math.min(Math.max(1, phonePage), phoneTotalPages);

  useEffect(() => {
    if (googlePage !== safeGooglePage) setGooglePage(safeGooglePage);
  }, [googlePage, safeGooglePage]);

  useEffect(() => {
    if (phonePage !== safePhonePage) setPhonePage(safePhonePage);
  }, [phonePage, safePhonePage]);

  const pagedGoogleCustomers = useMemo(() => {
    const start = (safeGooglePage - 1) * CUSTOMERS_PER_PAGE;
    return filteredGoogleCustomers.slice(start, start + CUSTOMERS_PER_PAGE);
  }, [filteredGoogleCustomers, safeGooglePage]);

  const pagedPhoneCustomers = useMemo(() => {
    const start = (safePhonePage - 1) * CUSTOMERS_PER_PAGE;
    return filteredPhoneCustomers.slice(start, start + CUSTOMERS_PER_PAGE);
  }, [filteredPhoneCustomers, safePhonePage]);

  const filteredOwners = useMemo(
    () => filterStaffList(owners, searchQuery),
    [owners, searchQuery]
  );
  const filteredAdmins = useMemo(
    () => filterStaffList(admins, searchQuery),
    [admins, searchQuery]
  );

  const visibleStaffDirectory = useMemo(() => {
    if (staffRoleFilter === "owner") return owners;
    if (staffRoleFilter === "admin") return admins;
    return state.staffAccounts;
  }, [admins, owners, staffRoleFilter, state.staffAccounts]);

  const totalMultiTenantAccounts = state.registeredAccounts.length + state.staffAccounts.length;
  const totalActiveNow = liveCustomersCount + liveStaffCount;

  const confirmRemoveStaffAction = () => {
    if (!staffToRemove) return;
    removeStaffAccount(staffToRemove.id);
    setStaffToRemove(null);
  };

  const handleGenerateOtp = () => {
    if (!selectedOtpCustomerId) return;
    setNowMs(Date.now());
    generateCustomerResetOtp(selectedOtpCustomerId);
  };

  const handleCopyOtp = async (otp: string, customerId: string) => {
    try {
      await navigator.clipboard.writeText(otp);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedOtpCustomerId(customerId);
    window.setTimeout(() => {
      setCopiedOtpCustomerId((cur) => (cur === customerId ? null : cur));
    }, 2000);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setGooglePage(1);
    setPhonePage(1);
    setNowMs(Date.now());
    refreshDirectory();
    void fetchServerLogins(true).finally(() => {
      window.setTimeout(() => setRefreshing(false), 350);
    });
  };

  const allFilteredSelected =
    filteredCustomers.length > 0 &&
    filteredCustomers.every((c) => selectedIds.includes(c.account.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredCustomers.map((c) => c.account.id));
    }
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleRemoveCustomer = (customerId: string) => {
    setSelectedIds((prev) => prev.filter((id) => id !== customerId));
    removeCustomerAccount(customerId);
  };

  const handleRemoveSelected = () => {
    for (const id of selectedIds) {
      removeCustomerAccount(id);
    }
    setSelectedIds([]);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* 0. Accounts Management & Multi-Tenant Analytics Header Card */}
      <section
        className={`locker-section-card relative flex flex-col gap-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between ${
          addRoleOpen ? "z-30" : "z-10"
        }`}
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)] sm:text-xl">
              Accounts Management &amp; Multi-Tenant Analytics
            </h2>
            <span className="badge-amber inline-flex items-center rounded-full px-3 py-1 text-xs font-bold">
              {totalMultiTenantAccounts} Accounts
            </span>
            <span className="service-price-pill inline-flex items-center gap-1.5 !px-3 !py-1 !text-xs">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              {totalActiveNow} Active / Logged In Now
            </span>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
            Isolated multi-tenant accounts, real-time session duration tracking, audit trails, and
            OTP verification.
          </p>
        </div>

        <div ref={addRoleAnchorRef} className="relative flex shrink-0 items-center self-start lg:self-auto">
          <button
            type="button"
            aria-expanded={addRoleOpen}
            aria-haspopup="dialog"
            onClick={() => setAddRoleOpen((v) => !v)}
            className="app-submit-pill !h-11 !rounded-full !px-5 !text-xs sm:!text-sm"
          >
            <UserPlus className="h-4 w-4" />
            <span>+ Add New Role</span>
          </button>

          {/* Anchored Popover rendered directly at click location with zero dimmed/blurred backdrop */}
          <AddRoleModal
            open={addRoleOpen}
            onClose={() => setAddRoleOpen(false)}
            onCreated={(createdRole) => {
              setStaffRoleFilter("all");
              setDirectoryRole(createdRole === "owner" ? "owners" : "admins");
            }}
            anchorRef={addRoleAnchorRef}
          />
        </div>
      </section>

      {/* 0B. Registered Owners & Super Admins List directly below Header Box */}
      <section className="locker-section-card !p-0 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--locker-divider)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                background: "var(--stat-amber-bg)",
                color: "var(--stat-amber-text)",
              }}
            >
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                  Registered Owners &amp; Super Admins
                </h3>
                <span className="locker-progress-pill">
                  {state.staffAccounts.length} Administrative Account(s)
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Strict credential access control — only listed accounts and the Permanent Root
                Super Admin can log in under Owner or Super Admin roles.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All (${state.staffAccounts.length})` },
                { id: "owner", label: `Owners (${owners.length})` },
                { id: "admin", label: `Super Admins (${admins.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStaffRoleFilter(opt.id)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  staffRoleFilter === opt.id
                    ? "pill-nav-active shadow-xs"
                    : "border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <StaffDirectoryTable
          staff={visibleStaffDirectory}
          emptyMessage="No Owner or Super Admin accounts in this filter yet. Click '+ Add New Role' above to register one."
          onRequestRemove={(member) => setStaffToRemove(member)}
        />
      </section>

      {/* 1. Customer Password Reset OTP Generator Banner */}
      <section className="otp-generator-banner rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Left: Orange Key Badge + Title + Yellow Hotline Pill + Subtitle */}
          <div className="flex items-start gap-3.5 sm:gap-4">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm"
              style={{
                background: "var(--otp-key-bg)",
                color: "var(--otp-key-color)",
              }}
            >
              <KeyRound className="h-6 w-6" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-extrabold tracking-tight text-[var(--text-primary)] sm:text-lg">
                  Customer Password Reset OTP Generator
                </h2>
                <span className="otp-hotline-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shadow-xs">
                  <Phone className="h-3.5 w-3.5" />
                  Support Hotline: {SUPPORT_HOTLINE}
                </span>
              </div>
              <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                Issue verified 6-digit numeric OTPs for customer password reset requests received via
                phone support.
              </p>
            </div>
          </div>

          {/* Right: Customer Selector Dropdown + Amber ✨ Generate 6-Digit OTP Button */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:shrink-0">
            <select
              aria-label="Select registered customer for password reset OTP"
              value={selectedOtpCustomerId}
              onChange={(e) => setSelectedOtpCustomerId(e.target.value)}
              disabled={state.registeredAccounts.length === 0}
              className="portal-input !h-11 min-w-[230px] !rounded-xl !text-xs font-semibold sm:w-64"
            >
              {state.registeredAccounts.length === 0 ? (
                <option value="">No registered customers</option>
              ) : (
                state.registeredAccounts.map((cust) => (
                  <option key={cust.account.id} value={cust.account.id}>
                    {cust.account.name} ({cust.phone})
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={handleGenerateOtp}
              disabled={!selectedOtpCustomerId}
              className="app-submit-pill !h-11 !rounded-xl !px-5 !text-xs sm:!text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>Generate 6-Digit OTP</span>
            </button>
          </div>
        </div>

        {/* Active OTP Display Next to Selected Customer (and other active OTPs) */}
        {selectedOtpRecord && (
          <IssuedOtpCard
            record={selectedOtpRecord}
            nowMs={nowMs}
            copied={copiedOtpCustomerId === selectedOtpRecord.customerId}
            onCopy={() => handleCopyOtp(selectedOtpRecord.otp, selectedOtpRecord.customerId)}
          />
        )}

        {activeOtpList.length > (selectedOtpRecord ? 1 : 0) && (
          <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              All Active Support OTPs Issued ({activeOtpList.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {activeOtpList.map((item) => {
                const status = formatCountdown(item.expiresAt, nowMs);
                return (
                  <button
                    key={item.customerId}
                    type="button"
                    onClick={() => setSelectedOtpCustomerId(item.customerId)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition ${
                      item.customerId === selectedOtpCustomerId
                        ? "border-amber-400 bg-amber-500/15 font-bold text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-amber-400/60"
                    }`}
                  >
                    <span>{item.customerName}</span>
                    <span className="font-mono font-extrabold text-emerald-500">{item.otp}</span>
                    <span
                      className={`text-[10px] font-semibold ${
                        status.expired ? "text-rose-400" : "text-emerald-500"
                      }`}
                    >
                      {status.expired ? "Expired" : "Active"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 2. Top 4 Summary Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DirectoryStatCard
          label="REGISTERED CUSTOMERS"
          value={String(state.registeredAccounts.length)}
          caption={`${allGoogleCustomers.length} Google · ${allPhoneCustomers.length} Phone / OTP`}
          icon={<Users className="h-5 w-5" />}
          iconBgVar="--stat-purple-bg"
          iconTextVar="--stat-purple-text"
        />
        <DirectoryStatCard
          label="LOGGED IN LIVE NOW"
          value={String(liveCustomersCount)}
          caption={`${liveStaffCount} Owner/Admin session(s) online`}
          icon={<Activity className="h-5 w-5" />}
          iconBgVar="--stat-green-bg"
          iconTextVar="--stat-green-text"
          livePulse
        />
        <DirectoryStatCard
          label="LOGGED OUT / OFFLINE"
          value={String(Math.max(0, state.registeredAccounts.length - liveCustomersCount))}
          caption="Accounts saved & persistent"
          icon={<Clock className="h-5 w-5" />}
          iconBgVar="--stat-amber-bg"
          iconTextVar="--stat-amber-text"
        />
        <DirectoryStatCard
          label="WORKS & UPLOADS COUNT"
          value={String(totalWorksAndUploadsCount)}
          caption="Applications & document records"
          icon={<FileText className="h-5 w-5" />}
          iconBgVar="--stat-navy-bg"
          iconTextVar="--stat-navy-text"
        />
      </div>

      {/* 3. Customer View / Live Accounts Directory Card */}
      <section className="locker-section-card !p-0 overflow-hidden">
        {/* Card Header Bar */}
        <div className="flex flex-col gap-4 border-b border-[var(--locker-divider)] p-5 sm:p-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="locker-header-icon flex shrink-0 items-center justify-center">
                <ScanFace className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                    Customer View
                  </h3>
                  <span className="service-price-pill inline-flex items-center gap-1.5 !px-3 !py-1 !text-[11px]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Super Admin RBAC Protected
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-3 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                    <MessageCircle className="h-3.5 w-3.5" />
                    {whatsappOtpCount} Phone / OTP · {whatsappPaidCount} Paid (App {META_APP_ID})
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  BIOMETRIC LOG &amp; CUSTOMER OPERATIONS
                </p>
              </div>
            </div>

            {/* Customers | Owners | Super Admins Switcher */}
            <div
              role="tablist"
              aria-label="Account role directory switcher"
              className="inline-flex w-full flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 sm:w-auto"
            >
              <RoleSwitcherPill
                active={directoryRole === "customers"}
                label="Customers"
                count={state.registeredAccounts.length}
                hasOnline={liveCustomersCount > 0}
                onClick={() => setDirectoryRole("customers")}
              />
              <RoleSwitcherPill
                active={directoryRole === "owners"}
                label="Owners"
                count={owners.length}
                hasOnline={owners.some((o) => o.isOnline)}
                onClick={() => setDirectoryRole("owners")}
              />
              <RoleSwitcherPill
                active={directoryRole === "admins"}
                label="Super Admins"
                count={admins.length}
                hasOnline={admins.some((a) => a.isOnline)}
                onClick={() => setDirectoryRole("admins")}
              />
            </div>
          </div>

          {/* Search Bar & Refresh Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by username, full name, email or phone..."
                className="portal-input !h-10 !rounded-xl !pl-10 !text-xs sm:!text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {directoryRole === "customers" && selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveSelected}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 text-xs font-bold text-rose-500 transition hover:bg-rose-500/20"
                >
                  <UserX className="h-3.5 w-3.5" />
                  Remove Selected ({selectedIds.length})
                </button>
              )}

              <button
                type="button"
                onClick={handleRefresh}
                className="portal-btn-secondary !h-10 !rounded-xl !px-4 !text-xs font-semibold"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>

        {/* Customers Directory — Side-by-Side Split View (Google | Phone Number), Zero Horizontal Scroll */}
        {directoryRole === "customers" && (
          <div className="w-full overflow-hidden">
            {/* Combined Select-All Bar */}
            {filteredCustomers.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Select all customers"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 cursor-pointer rounded accent-emerald-500"
                  />
                  <span>
                    Select All ({filteredCustomers.length} shown ·{" "}
                    {state.registeredAccounts.length} total)
                  </span>
                </label>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {filteredGoogleCustomers.length} Google · {filteredPhoneCustomers.length} Phone / OTP
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] xl:grid-cols-2 xl:divide-x xl:divide-y-0">
              {/* LEFT SIDE: Continue with Google */}
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-white shadow-xs">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                        />
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <h4 className="truncate text-xs font-extrabold tracking-tight text-[var(--text-primary)] sm:text-sm">
                        Continue with Google
                      </h4>
                      <p className="truncate text-[10px] text-[var(--text-muted)]">
                        Google OAuth verified customer accounts
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/12 px-2.5 py-0.5 text-[11px] font-bold text-sky-600 dark:text-sky-300">
                    {filteredGoogleCustomers.length}
                  </span>
                </div>

                {filteredGoogleCustomers.length === 0 ? (
                  <p className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                    {allGoogleCustomers.length === 0
                      ? "No Google Sign-In customers yet."
                      : "No Google customers matched your search."}
                  </p>
                ) : (
                  <>
                    <div
                      key={`google-page-${safeGooglePage}`}
                      className="divide-y divide-[var(--border-subtle)] overflow-x-hidden animate-fade-up"
                    >
                      {pagedGoogleCustomers.map((cust) => {
                        const otpEntry = state.passwordResetOtps[cust.account.id];
                        const hasLiveOtp =
                          otpEntry && new Date(otpEntry.expiresAt).getTime() > nowMs;
                        return (
                          <CustomerSplitCard
                            key={cust.account.id}
                            cust={cust}
                            variant="google"
                            checked={selectedIds.includes(cust.account.id)}
                            worksCount={customerWorksMap.get(cust.account.id) ?? 0}
                            hasLiveOtp={Boolean(hasLiveOtp)}
                            liveOtpCode={otpEntry?.otp}
                            onToggleSelect={() => toggleRowSelect(cust.account.id)}
                            onRemove={() => handleRemoveCustomer(cust.account.id)}
                          />
                        );
                      })}
                    </div>
                    <CustomerPaginationBar
                      page={safeGooglePage}
                      totalPages={googleTotalPages}
                      totalItems={filteredGoogleCustomers.length}
                      pageSize={CUSTOMERS_PER_PAGE}
                      onPrev={() => setGooglePage((p) => Math.max(1, p - 1))}
                      onNext={() => setGooglePage((p) => Math.min(googleTotalPages, p + 1))}
                    />
                  </>
                )}
              </div>

              {/* RIGHT SIDE: Continue with Phone Number */}
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                      <Phone className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <h4 className="truncate text-xs font-extrabold tracking-tight text-[var(--text-primary)] sm:text-sm">
                        Continue with Phone Number
                      </h4>
                      <p className="truncate text-[10px] text-[var(--text-muted)]">
                        Phone / WhatsApp OTP &amp; registered accounts
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                    {filteredPhoneCustomers.length}
                  </span>
                </div>

                {filteredPhoneCustomers.length === 0 ? (
                  <p className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                    {allPhoneCustomers.length === 0
                      ? "No Phone / OTP customers registered yet."
                      : "No Phone / OTP customers matched your search."}
                  </p>
                ) : (
                  <>
                    <div
                      key={`phone-page-${safePhonePage}`}
                      className="divide-y divide-[var(--border-subtle)] overflow-x-hidden animate-fade-up"
                    >
                      {pagedPhoneCustomers.map((cust) => {
                        const otpEntry = state.passwordResetOtps[cust.account.id];
                        const hasLiveOtp =
                          otpEntry && new Date(otpEntry.expiresAt).getTime() > nowMs;
                        return (
                          <CustomerSplitCard
                            key={cust.account.id}
                            cust={cust}
                            variant="phone"
                            checked={selectedIds.includes(cust.account.id)}
                            worksCount={customerWorksMap.get(cust.account.id) ?? 0}
                            hasLiveOtp={Boolean(hasLiveOtp)}
                            liveOtpCode={otpEntry?.otp}
                            onToggleSelect={() => toggleRowSelect(cust.account.id)}
                            onRemove={() => handleRemoveCustomer(cust.account.id)}
                          />
                        );
                      })}
                    </div>
                    <CustomerPaginationBar
                      page={safePhonePage}
                      totalPages={phoneTotalPages}
                      totalItems={filteredPhoneCustomers.length}
                      pageSize={CUSTOMERS_PER_PAGE}
                      onPrev={() => setPhonePage((p) => Math.max(1, p - 1))}
                      onNext={() => setPhonePage((p) => Math.min(phoneTotalPages, p + 1))}
                    />
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Owners Directory Table */}
        {directoryRole === "owners" && (
          <StaffDirectoryTable
            staff={filteredOwners}
            emptyMessage="No Owner operators registered yet. Click '+ Add New Role' above to create an Owner account."
            onRequestRemove={(member) => setStaffToRemove(member)}
          />
        )}

        {/* Super Admins Directory Table */}
        {directoryRole === "admins" && (
          <StaffDirectoryTable
            staff={filteredAdmins}
            emptyMessage="No Super Admin accounts matched your search."
            onRequestRemove={(member) => setStaffToRemove(member)}
          />
        )}
      </section>

      {/* Modal: Confirm Staff Removal */}

      <ModalShell
        open={Boolean(staffToRemove)}
        onClose={() => setStaffToRemove(null)}
        title="Confirm Account Removal"
        subtitle={
          staffToRemove
            ? `${staffToRemove.name} · ${
                staffToRemove.role === "owner" ? "Owner" : "Super Admin"
              }`
            : ""
        }
        maxWidthClass="max-w-md"
      >
        {staffToRemove && (
          <div className="space-y-4">
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Are you sure you want to remove{" "}
              <strong className="text-[var(--text-primary)]">{staffToRemove.name}</strong> (
              <span className="font-mono">{staffToRemove.email}</span>)? This immediately revokes
              their active session and deletes their credentials so they can no longer log in.
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setStaffToRemove(null)}
                className="portal-btn-secondary !h-10 !rounded-xl !px-4 !text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRemoveStaffAction}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-rose-500 active:scale-95"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Confirm Remove</span>
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

function IssuedOtpCard({
  record,
  nowMs,
  copied,
  onCopy,
}: {
  record: {
    otp: string;
    customerId: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    generatedAt: string;
    expiresAt: string;
  };
  nowMs: number;
  copied: boolean;
  onCopy: () => void;
}) {
  const status = formatCountdown(record.expiresAt, nowMs);
  return (
    <div
      className="mt-4 flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
      style={{
        background: "var(--otp-code-bg)",
        borderColor: status.expired ? "rgba(244, 63, 94, 0.4)" : "var(--otp-code-border)",
      }}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-[var(--text-primary)]">
            {record.customerName}
          </span>
          <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
            {record.customerPhone}
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">{record.customerEmail}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              status.expired ? "text-rose-500" : "text-emerald-500"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                status.expired ? "bg-rose-500" : "animate-pulse bg-emerald-500"
              }`}
            />
            {status.label}
          </span>
          <span className="text-[var(--text-muted)]">
            · Issued {formatDateTime(record.generatedAt)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            OTP
          </span>
          <span className="font-mono text-lg font-extrabold tracking-[0.22em] text-emerald-500">
            {record.otp}
          </span>
        </div>

        <button
          type="button"
          onClick={onCopy}
          className="portal-btn-secondary !h-10 !rounded-xl !px-3.5 !text-xs font-semibold"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              <span className="text-emerald-500">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy OTP</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function DirectoryStatCard({
  label,
  value,
  caption,
  icon,
  iconBgVar,
  iconTextVar,
  livePulse = false,
}: {
  label: string;
  value: string;
  caption: string;
  icon: React.ReactNode;
  iconBgVar: string;
  iconTextVar: string;
  livePulse?: boolean;
}) {
  return (
    <div className="locker-section-card !rounded-2xl !p-4 sm:!p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {value}
          </p>
          <p className="mt-1 truncate text-[11px] font-medium text-[var(--text-secondary)]">
            {caption}
          </p>
        </div>

        <div
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-xs"
          style={{
            background: `var(${iconBgVar})`,
            color: `var(${iconTextVar})`,
          }}
        >
          {icon}
          {livePulse && (
            <span
              className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 animate-ping"
              aria-hidden="true"
            />
          )}
          {livePulse && (
            <span
              className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white"
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function RoleSwitcherPill({
  active,
  label,
  count,
  hasOnline,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  hasOnline: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
        active
          ? "pill-nav-active shadow-xs"
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
      }`}
    >
      {hasOnline && <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />}
      <span>{label}</span>
      <span
        className={`rounded-full px-1.5 py-0.5 text-[10px] ${
          active
            ? "bg-white/60 text-current"
            : "bg-[var(--bg-surface)] text-[var(--text-muted)]"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

function CustomerPaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPrev,
  onNext,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3 py-2 text-[11px] sm:px-4 sm:py-2.5">
      <button
        type="button"
        disabled={page <= 1}
        onClick={onPrev}
        className="portal-btn-secondary !h-8 cursor-pointer !rounded-lg !px-2.5 !text-[11px] font-bold transition hover:border-sky-500/60 hover:bg-sky-500/10 hover:text-sky-600 active:scale-95 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 dark:hover:text-sky-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Prev</span>
      </button>

      <span className="font-semibold text-[var(--text-secondary)]">
        Showing {start}–{end} of {totalItems} · Page {page} of {totalPages}
      </span>

      <button
        type="button"
        disabled={page >= totalPages}
        onClick={onNext}
        className="portal-btn-secondary !h-8 cursor-pointer !rounded-lg !px-2.5 !text-[11px] font-bold transition hover:border-sky-500/60 hover:bg-sky-500/10 hover:text-sky-600 active:scale-95 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 dark:hover:text-sky-300"
      >
        <span>Next</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function CustomerSplitCard({
  cust,
  variant,
  checked,
  worksCount,
  hasLiveOtp,
  liveOtpCode,
  onToggleSelect,
  onRemove,
}: {
  cust: RegisteredCustomerCredential;
  variant: "google" | "phone";
  checked: boolean;
  worksCount: number;
  hasLiveOtp: boolean;
  liveOtpCode?: string;
  onToggleSelect: () => void;
  onRemove: () => void;
}) {
  const [logOpen, setLogOpen] = useState(false);
  const rawUsername = cust.username ?? cust.email.split("@")[0];
  const displayHandle = rawUsername
    ? rawUsername.startsWith("@")
      ? rawUsername
      : `@${rawUsername}`
    : "";
  const phone10 = cust.phone.replace(/\D/g, "").slice(-10);
  const emailDisplay =
    cust.email && !cust.email.endsWith("@whatsapp.msnportal.local") ? cust.email : "";
  const contactParts = [
    cust.account.id,
    emailDisplay,
    phone10 ? `+91 ${phone10}` : "",
  ].filter(Boolean);
  const logs = cust.activityLogs ?? [];
  const totalLogins = cust.totalLogins ?? 0;
  const totalLogouts = cust.totalLogouts ?? 0;

  return (
    <div className="space-y-1 px-3 py-2 transition hover:bg-[var(--bg-elevated)]/55">
      {/* Row 1: Single tight header row */}
      <div className="flex min-w-0 items-center gap-2">
        <input
          type="checkbox"
          aria-label={`Select ${cust.account.name}`}
          checked={checked}
          onChange={onToggleSelect}
          className="h-3.5 w-3.5 shrink-0 cursor-pointer rounded accent-emerald-500"
        />
        <CustomerAvatar
          name={cust.account.name}
          initials={cust.account.avatarInitials}
          photoUrl={
            cust.account.avatarUrl ||
            (cust.faceVerified ? cust.faceSnapshotUrl : undefined)
          }
        />
        <div className="flex min-w-0 flex-1 items-baseline gap-1.5 overflow-hidden">
          <p
            title={cust.account.name}
            className="min-w-0 truncate whitespace-nowrap text-xs font-extrabold text-[var(--text-primary)]"
          >
            {cust.account.name}
          </p>
          {displayHandle && (
            <span
              title={displayHandle}
              className="hidden min-w-0 shrink truncate whitespace-nowrap font-mono text-[10px] font-medium text-[var(--text-muted)] sm:inline"
            >
              {displayHandle}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {variant === "google" ? (
            <span className="inline-flex items-center rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-600 dark:text-sky-300">
              Google
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-300">
              <Phone className="h-2.5 w-2.5" />
              {getPhoneColumnBadgeLabel(cust)}
            </span>
          )}
          {deriveIsCustomerOnline(cust) ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-500">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-muted)]">
              <Clock className="h-2.5 w-2.5" />
              Logged Out
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Single subtle ID + contact line */}
      <div className="flex min-w-0 items-center justify-between gap-2 text-[11px] leading-tight sm:pl-[62px]">
        <p
          title={contactParts.join(" · ")}
          className="min-w-0 truncate whitespace-nowrap text-[var(--text-secondary)]"
        >
          <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            {cust.account.id}
          </span>
          {emailDisplay && (
            <>
              <span className="mx-1 text-[var(--text-muted)]">·</span>
              <span>{emailDisplay}</span>
            </>
          )}
          {phone10 && (
            <>
              <span className="mx-1 text-[var(--text-muted)]">·</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                +91 {phone10}
              </span>
            </>
          )}
        </p>
        {(cust.phoneVerified ||
          (hasLiveOtp && liveOtpCode) ||
          (cust.paymentStatus === "Paid" &&
            typeof cust.paidAmountInr === "number" &&
            cust.paidAmountInr > 0)) && (
          <div className="flex shrink-0 items-center gap-1">
            {cust.phoneVerified && (
              <span
                title="WhatsApp Verified"
                className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-300"
              >
                <MessageCircle className="h-2.5 w-2.5" />
                WA
              </span>
            )}
            {hasLiveOtp && liveOtpCode && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-500">
                <KeyRound className="h-2.5 w-2.5" />
                {liveOtpCode}
              </span>
            )}
            {cust.paymentStatus === "Paid" &&
              typeof cust.paidAmountInr === "number" &&
              cust.paidAmountInr > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-600 dark:text-sky-300">
                  <CreditCard className="h-2.5 w-2.5" />
                  {formatINR(cust.paidAmountInr)}
                </span>
              )}
          </div>
        )}
      </div>

      {/* Row 3: Compact inline TIMING strip with merged Docs badge & Remove button */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2 py-1 text-[11px] leading-tight">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[var(--text-secondary)]">
          <span>
            <span className="font-semibold text-[var(--text-muted)]">Joined:</span>{" "}
            {formatCompactDate(cust.account.createdAt)}
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">
            •
          </span>
          <span>
            <span className="font-semibold text-[var(--text-muted)]">In:</span>{" "}
            <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
              {totalLogins}
            </span>
            {cust.lastLoginAt && (
              <span className="text-[var(--text-muted)]">
                {" "}
                (Latest: {formatCompactTime(cust.lastLoginAt)})
              </span>
            )}
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">
            •
          </span>
          <span>
            <span className="font-semibold text-[var(--text-muted)]">Out:</span>{" "}
            <span className="font-mono font-bold text-[var(--text-primary)]">
              {totalLogouts}
            </span>
            {cust.lastLogoutAt && (
              <span className="text-[var(--text-muted)]">
                {" "}
                (Latest: {formatCompactTime(cust.lastLogoutAt)})
              </span>
            )}
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">
            •
          </span>
          <button
            type="button"
            onClick={() => setLogOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-0.5 font-bold text-sky-600 hover:underline dark:text-sky-400"
          >
            <span>{logOpen ? "Hide Log" : "View Log"}</span>
            {logOpen ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <span
            title="Works Uploaded"
            className="rounded bg-purple-500/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-purple-500"
          >
            Docs {worksCount}
          </span>
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex h-5 cursor-pointer items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 text-[10px] font-bold text-rose-500 transition hover:bg-rose-500 hover:text-white"
            title="Revoke active session and remove customer"
          >
            <Trash2 className="h-2.5 w-2.5" />
            <span>Remove</span>
          </button>
        </div>
      </div>

      {/* Expandable Activity Log (only shown when explicitly toggled) */}
      {logOpen && (
        <div className="max-h-36 space-y-0.5 overflow-y-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-2 py-1.5 [scrollbar-width:thin]">
          {logs.length === 0 ? (
            <p className="text-[10px] text-[var(--text-muted)]">
              No individual login/logout events recorded yet.
            </p>
          ) : (
            logs.map((entry, idx) => (
              <div
                key={`${entry.event}-${entry.timestamp}-${idx}`}
                className="flex items-center justify-between gap-2 text-[10px]"
              >
                <span
                  className={`inline-flex items-center gap-1 font-bold uppercase ${
                    entry.event === "login"
                      ? "text-emerald-500"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      entry.event === "login" ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                  />
                  {entry.event === "login" ? "Login" : "Logout"}
                </span>
                <span className="font-mono text-[var(--text-secondary)]">
                  {formatDateTime(entry.timestamp)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function CustomerRow({
  cust,
  checked,
  worksCount,
  hasLiveOtp,
  liveOtpCode,
  onToggleSelect,
  onRemove,
}: {
  cust: RegisteredCustomerCredential;
  checked: boolean;
  worksCount: number;
  hasLiveOtp: boolean;
  liveOtpCode?: string;
  onToggleSelect: () => void;
  onRemove: () => void;
}) {
  const username = cust.username || `@${cust.email.split("@")[0]}`;
  return (
    <tr className="transition hover:bg-[var(--bg-elevated)]/55">
      <td className="px-2.5 py-3 align-top">
        <input
          type="checkbox"
          aria-label={`Select ${cust.account.name}`}
          checked={checked}
          onChange={onToggleSelect}
          className="mt-1 h-4 w-4 cursor-pointer rounded accent-emerald-500"
        />
      </td>
      <td className="px-2.5 py-3 align-top">
        <div className="flex items-start gap-2.5">
          <CustomerAvatar
            name={cust.account.name}
            initials={cust.account.avatarInitials}
            photoUrl={
              cust.account.avatarUrl ||
              (cust.faceVerified ? cust.faceSnapshotUrl : undefined)
            }
          />
          <div className="min-w-0">
            <p className="break-words font-bold text-[var(--text-primary)]">{cust.account.name}</p>
            <p className="truncate font-mono text-[10px] font-semibold text-sky-500">{username}</p>
            <p className="truncate text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              {cust.account.id}
            </p>
          </div>
        </div>
      </td>
      <td className="px-2.5 py-3 align-top">
        <p className="break-all text-[11px] text-[var(--text-secondary)]">{cust.email}</p>
        <p className="mt-0.5 font-mono text-[11px] font-bold text-[var(--text-primary)]">
          {cust.phone.replace(/\D/g, "").slice(-10)
            ? `+91 ${cust.phone.replace(/\D/g, "").slice(-10)}`
            : "—"}
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {cust.phoneVerified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-300">
              <MessageCircle className="h-2.5 w-2.5" />
              WA Verified
            </span>
          )}
          {cust.account.provider === "google" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-600 dark:text-sky-300">
              Google
            </span>
          )}
          {hasLiveOtp && liveOtpCode && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-500">
              <KeyRound className="h-2.5 w-2.5" />
              {liveOtpCode}
            </span>
          )}
          {cust.paymentStatus === "Paid" && typeof cust.paidAmountInr === "number" && cust.paidAmountInr > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-600 dark:text-sky-300">
              <CreditCard className="h-2.5 w-2.5" />
              {formatINR(cust.paidAmountInr)}
            </span>
          )}
        </div>
      </td>
      <td className="px-2.5 py-3 align-top">
        <div className="space-y-0.5 text-[10px]">
          {cust.isOnline ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <Clock className="h-2.5 w-2.5" />
              Logged Out
            </span>
          )}
          <p className="text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-muted)]">Created:</span>{" "}
            {cust.account.createdAt ? formatDateTime(cust.account.createdAt) : "—"}
          </p>
          <p className="text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-muted)]">In:</span>{" "}
            {cust.lastLoginAt ? formatDateTime(cust.lastLoginAt) : "Never"}
          </p>
          <p className="text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-muted)]">Out:</span>{" "}
            {cust.lastLogoutAt ? formatDateTime(cust.lastLogoutAt) : "—"}
          </p>
        </div>
      </td>
      <td className="px-2.5 py-3 text-center align-top">
        <div className="flex flex-wrap items-center justify-center gap-1 text-[10px] font-bold">
          <span title="Total Logins" className="rounded bg-sky-500/12 px-1.5 py-0.5 font-mono text-sky-500">
            In {cust.totalLogins ?? 0}
          </span>
          <span title="Total Logouts" className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[var(--text-secondary)]">
            Out {cust.totalLogouts ?? 0}
          </span>
          <span title="Works Uploaded" className="rounded bg-purple-500/12 px-1.5 py-0.5 font-mono text-purple-500">
            Docs {worksCount}
          </span>
        </div>
      </td>
      <td className="px-2.5 py-3 text-right align-top">
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/12 px-2.5 py-1.5 text-[11px] font-bold text-rose-500 transition hover:bg-rose-500 hover:text-white active:scale-95"
          title="Revoke active session and remove customer login access"
        >
          <UserX className="h-3.5 w-3.5" />
          <span>Remove</span>
        </button>
      </td>
    </tr>
  );
}

function StaffDirectoryTable({
  staff,
  emptyMessage,
  onRequestRemove,
}: {
  staff: StaffDirectoryAccount[];
  emptyMessage: string;
  onRequestRemove: (member: StaffDirectoryAccount) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <th className="px-5 py-3.5">FULL NAME</th>
            <th className="px-4 py-3.5">ROLE</th>
            <th className="px-4 py-3.5">EMAIL ID</th>
            <th className="px-4 py-3.5">PHONE NUMBER</th>
            <th className="px-4 py-3.5">STATUS</th>
            <th className="px-4 py-3.5 text-center">SESSIONS</th>
            <th className="px-4 py-3.5">LAST ACCESS</th>
            <th className="px-5 py-3.5 text-right">ACTIONS</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {staff.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-6 py-8 text-center text-sm text-[var(--text-muted)]">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            staff.map((member) => {
              const isProtectedRoot =
                Boolean(member.isPermanent) ||
                member.email.toLowerCase() === ROOT_SUPER_ADMIN_EMAIL.toLowerCase();

              return (
                <tr key={`${member.role}-${member.id}`} className="transition hover:bg-[var(--bg-elevated)]/55">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                          member.role === "owner" ? "badge-amber" : "badge-sky"
                        }`}
                      >
                        {member.avatarInitials}
                      </span>
                      <div>
                        <p className="font-bold text-[var(--text-primary)]">{member.name}</p>
                        <p className="font-mono text-[10px] text-[var(--text-muted)]">
                          {member.username} · {member.id}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    {member.role === "owner" ? (
                      <span className="badge-amber inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                        <UserCheck className="h-3 w-3" />
                        Owner
                      </span>
                    ) : (
                      <span className="badge-sky inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                        <ShieldCheck className="h-3 w-3" />
                        Super Admin
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-[var(--text-secondary)]">{member.email}</td>
                  <td className="px-4 py-3.5 font-mono font-semibold text-[var(--text-primary)]">
                    {member.phone}
                  </td>
                  <td className="px-4 py-3.5">
                    {member.isOnline ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-500">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                        Active / Online
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
                        <User className="h-3 w-3" />
                        Registered
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span className="inline-flex min-w-[32px] justify-center rounded-lg bg-indigo-500/12 px-2.5 py-1 font-mono font-bold text-indigo-400">
                      {member.sessionCount}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-[11px] text-[var(--text-secondary)]">
                    {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : "Not signed in yet"}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {isProtectedRoot ? (
                      <span
                        title="Permanent Root Super Admin account cannot be removed"
                        className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/12 px-2.5 py-1 text-[11px] font-bold text-indigo-400"
                      >
                        <Lock className="h-3 w-3" />
                        <span>Permanent · Protected</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRequestRemove(member)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-xs font-bold text-rose-500 transition hover:bg-rose-500 hover:text-white active:scale-95"
                        title={`Remove ${member.name} and revoke access`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

function CustomerAvatar({
  name,
  initials,
  photoUrl,
}: {
  name: string;
  initials: string;
  photoUrl?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={`${name} profile photo`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-8 w-8 shrink-0 rounded-lg border border-emerald-400/60 object-cover shadow-xs"
      />
    );
  }

  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-bold text-[var(--text-muted)]">
      {initials}
    </span>
  );
}

function filterStaffList(staff: StaffDirectoryAccount[], query: string): StaffDirectoryAccount[] {
  const q = query.trim().toLowerCase();
  if (!q) return staff;
  return staff.filter(
    (m) =>
      m.username.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q)
  );
}
