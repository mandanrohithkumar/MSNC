"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  FolderOpen,
  Inbox,
  Info,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Printer,
  Radio,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  User,
} from "lucide-react";
import {
  doesTaskBelongToOwner,
  formatDateTime,
  formatFileSize,
  formatINR,
  formatShortDate,
  getOperatorDisplayLabel,
  isTaskActiveStatus,
  isTaskAvailableStatus,
  isTaskCompletedStatus,
  isTaskUnassigned,
} from "@/lib/constants";
import { getFormatLabel } from "@/lib/document-kind";
import { usePortal } from "@/lib/portal-store";
import type {
  ApplicationRecord,
  OwnerNavSection,
  RegisteredCustomerCredential,
  TaskMessage,
  UploadedFileRef,
} from "@/lib/types";
import {
  ApplicationDocumentModal,
  downloadApplicationDoc,
  printApplicationDoc,
} from "../modals/app-document-modal";
import { StaffMessagesPanel } from "../shared/staff-messages-panel";

type WorkbenchTab = "available" | "active" | "completed" | "messages";
type CategoryFilter = "all" | "online" | "meeseva";

interface OwnerDashboardProps {
  navSection?: OwnerNavSection;
  searchQuery?: string;
  onChangeNavSection?: (section: OwnerNavSection) => void;
}

const QUICK_TEMPLATES: Array<{
  tag: string;
  label: string;
  text: string;
  iconKind: "check" | "warn" | "info" | "star";
}> = [
  {
    tag: "docs_verified",
    label: "✓ Docs verified",
    text: "All submitted statutory documents have been verified successfully.",
    iconKind: "check",
  },
  {
    tag: "clearer_scan",
    label: "⚠ Request clearer scan",
    text: "Please upload a clearer scan of your supporting documents for verification.",
    iconKind: "warn",
  },
  {
    tag: "accepted",
    label: "i Application accepted",
    text: "Your application has been accepted and queued with the official department portal.",
    iconKind: "info",
  },
  {
    tag: "ready",
    label: "★ Certificate ready",
    text: "Your certificate/receipt is ready for collection or digital download at MSN Center.",
    iconKind: "star",
  },
];

function extractJurisdiction(app: ApplicationRecord): {
  district: string;
  mandal: string;
  colonyStreet: string;
  pincode: string;
} {
  const fd = app.formData ?? {};
  const parts = app.customerAddress
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const pinMatch = app.customerAddress.match(/\b(5\d{5})\b/);
  return {
    district:
      fd.district || fd.District || (parts.length >= 2 ? parts[parts.length - 2].replace(/Telangana.*/i, "").trim() : "Hyderabad") || "Telangana",
    mandal:
      fd.mandal || fd.Mandal || (parts.length >= 3 ? parts[parts.length - 3] : "—") || "—",
    colonyStreet:
      fd.colonyStreet || fd.colony || fd.address || parts[0] || app.customerAddress || "—",
    pincode: fd.pinCode || fd.pincode || fd.PIN || pinMatch?.[1] || "—",
  };
}

function findCustomerProfile(
  accounts: RegisteredCustomerCredential[],
  app: ApplicationRecord
): {
  memberSince: string;
  totalVisits: number;
  verified: boolean;
} {
  const match = accounts.find(
    (acc) =>
      acc.account.id === app.customerId ||
      acc.email.toLowerCase() === app.customerEmail.toLowerCase()
  );
  if (match) {
    return {
      memberSince: formatShortDate(match.account.createdAt),
      totalVisits: Math.max(1, match.totalLogins ?? 1),
      verified: true,
    };
  }
  return {
    memberSince: formatShortDate(app.createdAt),
    totalVisits: 1,
    verified: true,
  };
}

function humanizeFieldKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase())
    .trim();
}

export function OwnerDashboard({
  navSection = "all",
  searchQuery = "",
  onChangeNavSection,
}: OwnerDashboardProps) {
  const {
    state,
    acceptTaskIntoMyQueue,
    updateTaskStatus,
    requestTaskDocs,
    sendOperatorMessage,
    markTaskMessagesRead,
    completeTask,
    pushToast,
  } = usePortal();

  const owner = state.currentUser;
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("available");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [claimingTaskId, setClaimingTaskId] = useState<string | null>(null);
  const [pendingActiveTaskId, setPendingActiveTaskId] = useState<string | null>(null);
  const [inspectTarget, setInspectTarget] = useState<{
    doc: UploadedFileRef;
    app: ApplicationRecord;
  } | null>(null);
  const [unreadDirectMsgs, setUnreadDirectMsgs] = useState(0);

  // Live poll unread direct customer messages addressed to this Owner
  useEffect(() => {
    if (!owner) return;
    const fetchUnread = async () => {
      try {
        const params = new URLSearchParams({
          viewerRole: "owner",
          viewerId: owner.id,
          viewerEmail: owner.email,
        });
        const res = await fetch(`/api/messages?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; unreadCount?: number };
        if (data.ok && typeof data.unreadCount === "number") {
          setUnreadDirectMsgs(data.unreadCount);
        }
      } catch {
        // non-fatal
      }
    };
    void fetchUnread();
    const id = window.setInterval(() => void fetchUnread(), 8000);
    return () => window.clearInterval(id);
  }, [owner?.id, owner?.email]);

  // Sync top navbar "MeeSeva" / "Online Works" pills into local category filter
  useEffect(() => {
    if (navSection === "meeseva") {
      setCategoryFilter("meeseva");
    } else if (navSection === "online") {
      setCategoryFilter("online");
    } else if (navSection === "all") {
      setCategoryFilter("all");
    }
  }, [navSection]);

  const queryLower = searchQuery.trim().toLowerCase();
  const matchesSearch = (app: ApplicationRecord) => {
    if (!queryLower) return true;
    return (
      app.id.toLowerCase().includes(queryLower) ||
      app.serviceTitle.toLowerCase().includes(queryLower) ||
      app.categoryName.toLowerCase().includes(queryLower) ||
      app.customerName.toLowerCase().includes(queryLower) ||
      app.customerPhone.toLowerCase().includes(queryLower) ||
      app.customerEmail.toLowerCase().includes(queryLower) ||
      (app.completedBy ?? "").toLowerCase().includes(queryLower)
    );
  };

  // Strict Shared Available Pool (available/pending & unassigned)
  const allAvailablePool = useMemo(
    () =>
      state.applications
        .filter((a) => isTaskAvailableStatus(a.status) && isTaskUnassigned(a))
        .filter(matchesSearch),
    [state.applications, queryLower]
  );

  const availableOnlineCount = useMemo(
    () => allAvailablePool.filter((a) => a.serviceGroup === "online").length,
    [allAvailablePool]
  );
  const availableMeesevaCount = useMemo(
    () => allAvailablePool.filter((a) => a.serviceGroup === "meeseva").length,
    [allAvailablePool]
  );

  const filteredAvailable = useMemo(() => {
    if (categoryFilter === "all") return allAvailablePool;
    return allAvailablePool.filter((a) => a.serviceGroup === categoryFilter);
  }, [allAvailablePool, categoryFilter]);

  // Strict Private Active Pipeline — ONLY tasks accepted by THIS exact normalized owner!
  const myActiveTasks = useMemo(
    () =>
      state.applications
        .filter((a) => isTaskActiveStatus(a.status) && doesTaskBelongToOwner(a, owner))
        .filter(matchesSearch)
        .filter((a) => categoryFilter === "all" || a.serviceGroup === categoryFilter),
    [state.applications, owner, queryLower, categoryFilter]
  );

  const myActiveTotalCount = useMemo(
    () =>
      state.applications.filter(
        (a) => isTaskActiveStatus(a.status) && doesTaskBelongToOwner(a, owner)
      ).length,
    [state.applications, owner]
  );

  // Unread customer replies across this owner's active tasks
  const unreadCustomerRepliesCount = useMemo(
    () =>
      state.applications
        .filter((a) => doesTaskBelongToOwner(a, owner) && !isTaskCompletedStatus(a.status))
        .reduce(
          (sum, a) =>
            sum +
            (a.messages ?? []).filter(
              (m) => m.senderRole === "customer" && !m.isReadByOwner
            ).length,
          0
        ),
    [state.applications, owner]
  );

  // Shared Completed Archive — visible to ALL owners
  const completedArchive = useMemo(
    () =>
      state.applications
        .filter((a) => isTaskCompletedStatus(a.status))
        .filter(matchesSearch)
        .filter((a) => categoryFilter === "all" || a.serviceGroup === categoryFilter),
    [state.applications, queryLower, categoryFilter]
  );

  const completedTotalCount = useMemo(
    () => state.applications.filter((a) => isTaskCompletedStatus(a.status)).length,
    [state.applications]
  );

  // Documents Repository View (triggered by "Documents" link in Owner Navbar)
  const accessibleDocs = useMemo(() => {
    const allowedApps = state.applications.filter(
      (a) =>
        (isTaskAvailableStatus(a.status) && isTaskUnassigned(a)) ||
        doesTaskBelongToOwner(a, owner) ||
        isTaskCompletedStatus(a.status)
    );
    const items: Array<{ doc: UploadedFileRef; app: ApplicationRecord }> = [];
    for (const app of allowedApps) {
      if (!matchesSearch(app) && !app.uploadedDocs.some((d) => d.docLabel.toLowerCase().includes(queryLower) || d.fileName.toLowerCase().includes(queryLower))) {
        continue;
      }
      for (const doc of app.uploadedDocs) {
        if (
          queryLower &&
          !matchesSearch(app) &&
          !doc.docLabel.toLowerCase().includes(queryLower) &&
          !doc.fileName.toLowerCase().includes(queryLower)
        ) {
          continue;
        }
        items.push({ doc, app });
      }
    }
    return items;
  }, [state.applications, owner, queryLower]);

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // ignore clipboard restrictions
    }
    pushToast(`${label} Copied`, value, "info");
  };

  const handleAcceptTask = (app: ApplicationRecord) => {
    if (claimingTaskId) return;
    setClaimingTaskId(app.id);
    const res = acceptTaskIntoMyQueue(app.id);
    if (res.ok) {
      if (categoryFilter !== "all" && categoryFilter !== app.serviceGroup) {
        setCategoryFilter("all");
        onChangeNavSection?.("all");
      }
      setPendingActiveTaskId(app.id);
    } else {
      setClaimingTaskId(null);
    }
  };

  // Switch to Active Pipeline ONLY after the accepted task actually commits into myActiveTasks
  useEffect(() => {
    if (!pendingActiveTaskId) return;
    const existsInPipeline = myActiveTasks.some((t) => t.id === pendingActiveTaskId);
    if (existsInPipeline) {
      setActiveTab("active");
      setPendingActiveTaskId(null);
      setClaimingTaskId(null);
    }
  }, [myActiveTasks, pendingActiveTaskId]);

  if (navSection === "documents") {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => onChangeNavSection?.("all")}
              className="back-pill-btn group shrink-0"
            >
              <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
              Workbench
            </button>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#0f274a] dark:text-slate-100">
                Citizen Statutory Documents
              </h1>
              <p className="text-xs text-[var(--text-muted)] sm:text-sm">
                Inspect, download, and print attached verification records across active, pending,
                and completed submissions.
              </p>
            </div>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
            <FileCheck2 className="h-3.5 w-3.5" />
            {accessibleDocs.length} Statutory Files
          </span>
        </div>

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--category-card-bg)] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-5 py-3.5">Document</th>
                  <th className="px-4 py-3.5">Application</th>
                  <th className="px-4 py-3.5">Citizen</th>
                  <th className="px-4 py-3.5">Type / Size</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {accessibleDocs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                      No matching statutory documents found.
                    </td>
                  </tr>
                ) : (
                  accessibleDocs.map(({ doc, app }) => (
                    <tr key={`${app.id}-${doc.id}`} className="transition hover:bg-[var(--bg-elevated)]/55">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                            <FileText className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[var(--text-primary)]">{doc.docLabel}</p>
                            <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">{doc.fileName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono font-bold text-[#0f274a] dark:text-sky-300">{app.id}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{app.serviceTitle}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                        <p className="font-semibold text-[var(--text-primary)]">{app.customerName}</p>
                        <p className="text-[11px]">{app.customerPhone}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                        <p className="uppercase">{getFormatLabel(doc.fileName, doc.mimeType)}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{formatFileSize(doc.sizeBytes)}</p>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectTarget({ doc, app })}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-[#0f274a] hover:text-[#0f274a] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Eye className="h-3 w-3" />
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadApplicationDoc(doc, app, state.locker).then((ok) => {
                                if (!ok) {
                                  pushToast(
                                    "No File Attached",
                                    `${doc.fileName} is a demo record — no binary file was uploaded.`,
                                    "warning"
                                  );
                                }
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Download className="h-3 w-3" />
                            Download
                          </button>
                          <button
                            type="button"
                            onClick={() => void printApplicationDoc(doc, app, state.locker)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Printer className="h-3 w-3" />
                            Print
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <ApplicationDocumentModal
          doc={inspectTarget?.doc ?? null}
          app={inspectTarget?.app ?? null}
          locker={state.locker}
          onClose={() => setInspectTarget(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header Section: Shield + Title + Subtitle + 3-Tab Segmented Control */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--category-card-bg)] p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0f274a] text-white shadow-md sm:h-14 sm:w-14">
              <Shield className="h-6 w-6 sm:h-7 sm:w-7" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight text-[#0f274a] dark:text-slate-50 sm:text-2xl">
                  Official Owner Workbench
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Live Multi-Owner Sync
                </span>
              </div>
              <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                Unified processing of all citizen submissions across Online Works and MeeSeva Works
                with real-time pricing and document actions.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Lock className="h-3 w-3 text-[#0f274a] dark:text-sky-400" />
                  Atomic Lock Enabled
                </span>
                <span>•</span>
                <span>
                  Operator:{" "}
                  <strong className="text-[var(--text-primary)]">
                    {getOperatorDisplayLabel(owner)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Right-side 3-tab Segmented Control with Live Counters */}
          <div
            role="tablist"
            aria-label="Owner Workbench Views"
            className="grid w-full grid-cols-1 gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 sm:grid-cols-3 xl:w-auto xl:shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "available"}
              onClick={() => setActiveTab("available")}
              className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-[13px] ${
                activeTab === "available"
                  ? "bg-[#0f274a] text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:bg-[var(--category-card-bg)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>Available Tasks</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  activeTab === "available"
                    ? "bg-orange-500 text-white"
                    : "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300"
                }`}
              >
                {allAvailablePool.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "active"}
              onClick={() => setActiveTab("active")}
              className={`relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-[13px] ${
                activeTab === "active"
                  ? "bg-[#0f274a] text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:bg-[var(--category-card-bg)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>Active Pipeline</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  activeTab === "active"
                    ? "bg-sky-400 text-[#0f274a]"
                    : "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
                }`}
              >
                {myActiveTotalCount}
              </span>
              {unreadCustomerRepliesCount > 0 && (
                <span
                  title={`${unreadCustomerRepliesCount} unread customer reply(s)`}
                  className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-extrabold text-white ring-2 ring-white"
                >
                  {unreadCustomerRepliesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "completed"}
              onClick={() => setActiveTab("completed")}
              className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-[13px] ${
                activeTab === "completed"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:bg-[var(--category-card-bg)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>Completed</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  activeTab === "completed"
                    ? "bg-white/25 text-white"
                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                }`}
              >
                {completedTotalCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "messages"}
              onClick={() => setActiveTab("messages")}
              className={`relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-[13px] ${
                activeTab === "messages"
                  ? "bg-sky-600 text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:bg-[var(--category-card-bg)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              <span>Messages</span>
              {unreadDirectMsgs > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    activeTab === "messages"
                      ? "bg-white/25 text-white"
                      : "bg-rose-500 text-white"
                  }`}
                >
                  {unreadDirectMsgs}
                </span>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* TAB 1: AVAILABLE TASKS (SHARED POOL) */}
      {activeTab === "available" && (
        <section className="space-y-5">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <FilterPill
                active={categoryFilter === "all"}
                label={`All Submissions (${allAvailablePool.length})`}
                tone="navy"
                onClick={() => {
                  setCategoryFilter("all");
                  onChangeNavSection?.("all");
                }}
              />
              <FilterPill
                active={categoryFilter === "online"}
                label={`Online Works (${availableOnlineCount})`}
                tone="navy"
                onClick={() => {
                  setCategoryFilter("online");
                  onChangeNavSection?.("online");
                }}
              />
              <FilterPill
                active={categoryFilter === "meeseva"}
                label={`MeeSeva Works (${availableMeesevaCount})`}
                tone="orange"
                onClick={() => {
                  setCategoryFilter("meeseva");
                  onChangeNavSection?.("meeseva");
                }}
              />
            </div>

            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Radio className="h-3.5 w-3.5 text-emerald-500" />
              Shared pool · Open two tabs as different owners to test atomic locking
            </p>
          </div>

          {filteredAvailable.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--category-card-bg)] p-12 text-center">
              <Layers className="mx-auto mb-3 h-10 w-10 text-[var(--text-muted)] opacity-50" />
              <p className="text-sm font-bold text-[var(--text-primary)]">
                No pending citizen submissions in this view
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                New customer applications appear here instantly for all online owners via real-time
                sync.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {filteredAvailable.map((app) => (
                <AvailableTaskCard
                  key={app.id}
                  app={app}
                  claiming={claimingTaskId === app.id}
                  profileMeta={findCustomerProfile(state.registeredAccounts, app)}
                  onCopy={handleCopyText}
                  onInspectDoc={(doc) => setInspectTarget({ doc, app })}
                  onAccept={() => handleAcceptTask(app)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: ACTIVE PIPELINE (STRICTLY PRIVATE PER OWNER) */}
      {activeTab === "active" && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs font-medium text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
            <span className="inline-flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>
                Private queue exclusively for <strong>{owner?.name}</strong> — other logged-in
                owners cannot view or modify these active tasks.
              </span>
            </span>
          </div>

          {myActiveTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--category-card-bg)] p-12 text-center">
              <FolderOpen className="mx-auto mb-3 h-10 w-10 text-[var(--text-muted)] opacity-50" />
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Your Active Pipeline is currently empty
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Click &ldquo;Accept Task into My Queue&rdquo; on any request in Available Tasks to
                lock it privately.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("available")}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-orange-600"
              >
                Browse Available Tasks
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {myActiveTasks.map((app) => (
                <ActivePipelineCard
                  key={app.id}
                  app={app}
                  profileMeta={findCustomerProfile(state.registeredAccounts, app)}
                  locker={state.locker}
                  onCopy={handleCopyText}
                  onInspectDoc={(doc) => setInspectTarget({ doc, app })}
                  onDownloadDoc={(doc) =>
                    void downloadApplicationDoc(doc, app, state.locker).then((ok) => {
                      if (!ok) {
                        pushToast(
                          "No File Attached",
                          `${doc.fileName} is a demo record — no binary file was uploaded.`,
                          "warning"
                        );
                      }
                    })
                  }
                  onSendMessage={(text, tag) => sendOperatorMessage(app.id, text, tag)}
                  onMarkRead={() => markTaskMessagesRead(app.id, "owner")}
                  onMarkInProgress={() => updateTaskStatus(app.id, "In Progress")}
                  onRequestDocs={() => requestTaskDocs(app.id)}
                  onComplete={() => {
                    if (completeTask(app.id)) {
                      setActiveTab("completed");
                    }
                  }}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: COMPLETED (SHARED ARCHIVE) */}
      {activeTab === "completed" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#0f274a] dark:text-slate-100">
                Shared Completed Archive
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Visible to all logged-in owners with full operator accountability.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {completedArchive.length} Completed
            </span>
          </div>

          {completedArchive.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--category-card-bg)] p-12 text-center text-sm text-[var(--text-muted)]">
              No completed applications in the shared archive yet.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {completedArchive.map((app) => (
                <article
                  key={app.id}
                  className="rounded-2xl border border-emerald-200/80 bg-[var(--category-card-bg)] p-5 shadow-sm transition hover:shadow-md dark:border-emerald-500/30"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#0f274a] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                        {app.id}
                      </span>
                      <CategoryBadge group={app.serviceGroup} />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#0f274a] dark:text-slate-100">
                        {formatINR(app.fee)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Completed
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-3 text-lg font-extrabold text-[#0f274a] dark:text-slate-50">
                    {app.serviceTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Applicant: <strong className="text-[var(--text-primary)]">{app.customerName}</strong>{" "}
                    ({app.customerPhone}) · {app.categoryName}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3.5 py-2.5 text-xs dark:border-emerald-500/25 dark:bg-emerald-500/10">
                    <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      Completed by: {app.completedBy || app.ownerName || "MSN Operator"}
                    </span>
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {formatDateTime(app.completedAt || app.updatedAt)}
                    </span>
                  </div>

                  {app.uploadedDocs.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {app.uploadedDocs.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setInspectTarget({ doc, app })}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:border-[#0f274a] hover:text-[#0f274a]"
                        >
                          <FileText className="h-3 w-3 text-emerald-600" />
                          {doc.docLabel}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: LIVE DIRECT CUSTOMER MESSAGES */}
      {activeTab === "messages" && (
        <StaffMessagesPanel
          viewerRole="owner"
          onUnreadChange={setUnreadDirectMsgs}
        />
      )}

      {/* Document Inspect Modal */}
      <ApplicationDocumentModal
        doc={inspectTarget?.doc ?? null}
        app={inspectTarget?.app ?? null}
        locker={state.locker}
        onClose={() => setInspectTarget(null)}
      />
    </div>
  );
}

function AvailableTaskCard({
  app,
  claiming = false,
  profileMeta,
  onCopy,
  onInspectDoc,
  onAccept,
}: {
  app: ApplicationRecord;
  claiming?: boolean;
  profileMeta: { memberSince: string; totalVisits: number; verified: boolean };
  onCopy: (val: string, label: string) => void;
  onInspectDoc: (doc: UploadedFileRef) => void;
  onAccept: () => void;
}) {
  const isMeeseva = app.serviceGroup === "meeseva";
  const jurisdiction = extractJurisdiction(app);
  const capturedFields = [
    "Full Name",
    "Phone",
    ...Object.keys(app.formData ?? {}).map(humanizeFieldKey),
  ].slice(0, 8);

  return (
    <article className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--category-card-bg)] shadow-sm transition hover:border-slate-300 hover:shadow-md dark:hover:border-slate-600">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-slate-50/80 px-5 py-3 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-[#0f274a] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
            {app.id}
          </span>
          <CategoryBadge group={app.serviceGroup} />
          <span className="rounded-full border border-[var(--border-subtle)] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {app.categoryName}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Real-Time Sync
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5" />
            {formatDateTime(app.createdAt)}
          </span>
          <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
            {formatINR(app.fee)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
            Waiting for Owner
          </span>
        </div>
      </div>

      {/* Main Card Body */}
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-extrabold tracking-tight text-[#0f274a] dark:text-slate-50">
            {app.serviceTitle}
          </h2>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            ETA: <strong className="text-[var(--text-primary)]">{app.waitingTime}</strong> · Payment:{" "}
            <strong
              className={
                app.paymentStatus === "Paid" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
              }
            >
              {app.paymentStatus}
            </strong>
          </span>
        </div>

        {/* 2-Column Middle Grid */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Left: CUSTOMER PROFILE DETAILS */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0f274a] dark:text-slate-200">
                CUSTOMER PROFILE DETAILS
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Verified Citizen Account
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Full Name</p>
                <p className="mt-0.5 font-bold text-[var(--text-primary)]">{app.customerName}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Account Ref ID
                </p>
                <p className="mt-0.5 font-mono font-semibold text-sky-700 dark:text-sky-400">
                  {app.customerId}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Phone Number
                </p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <Phone className="h-3 w-3 text-emerald-600" />
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    {app.customerPhone}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopy(app.customerPhone, "Phone Number")}
                    className="rounded p-0.5 text-[var(--text-muted)] hover:bg-white hover:text-[#0f274a] dark:hover:bg-slate-700"
                    title="Copy phone number"
                    aria-label="Copy phone number"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Email Address
                </p>
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                  <Mail className="h-3 w-3 shrink-0 text-sky-600" />
                  <span className="truncate font-semibold text-[var(--text-primary)]">
                    {app.customerEmail}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopy(app.customerEmail, "Email Address")}
                    className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:bg-white hover:text-[#0f274a] dark:hover:bg-slate-700"
                    title="Copy email address"
                    aria-label="Copy email address"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Member Since
                </p>
                <p className="mt-0.5 font-semibold text-[var(--text-secondary)]">
                  {profileMeta.memberSince}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Total Portal Visits
                </p>
                <p className="mt-0.5 font-semibold text-[var(--text-secondary)]">
                  {profileMeta.totalVisits} Visits
                </p>
              </div>
            </div>
          </div>

          {/* Right: CUSTOMER SERVICE INSTRUCTIONS */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs">
            <div className="space-y-2.5">
              <div className="border-b border-[var(--border-subtle)] pb-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0f274a] dark:text-slate-200">
                  CUSTOMER SERVICE INSTRUCTIONS
                </span>
              </div>

              <p className="rounded-lg border border-amber-200/70 bg-amber-50/70 px-3 py-2 italic text-slate-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-slate-200">
                &ldquo;{app.notes || "No special instructions provided by applicant."}&rdquo;
              </p>

              <p className="flex items-start gap-1.5 text-[var(--text-secondary)]">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
                <span>
                  <strong className="text-[var(--text-primary)]">{jurisdiction.district}</strong>
                  {jurisdiction.mandal !== "—" ? ` · ${jurisdiction.mandal}` : ""}
                  {jurisdiction.pincode !== "—" ? ` — ${jurisdiction.pincode}` : ""}
                </span>
              </p>
            </div>

            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Form Captured Fields
              </p>
              <div className="flex flex-wrap gap-1.5">
                {capturedFields.map((field) => (
                  <span
                    key={field}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {field}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Bottom Box: REQUIRED STATUTORY DOCUMENTS BOX */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-50/60 p-4 dark:bg-slate-900/40">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0f274a] dark:text-slate-200">
              REQUIRED STATUTORY DOCUMENTS BOX
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              <FileCheck2 className="h-3 w-3" />
              {app.uploadedDocs.length} Files Attached
            </span>
          </div>

          {app.uploadedDocs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No files attached yet.</p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {app.uploadedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2.5 dark:bg-slate-800/80"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                      <FileText className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {doc.docLabel}
                      </p>
                      <p className="truncate text-[10px] text-[var(--text-muted)]">
                        {getFormatLabel(doc.fileName, doc.mimeType)} ·{" "}
                        {formatFileSize(doc.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectDoc(doc)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-[#0f274a] transition hover:border-[#0f274a] hover:bg-[#0f274a] hover:text-white dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Eye className="h-3 w-3" />
                    Inspect
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Card Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-slate-50/70 px-5 py-3.5 dark:bg-slate-900/50">
        <span className="text-xs font-medium text-[var(--text-muted)]">
          {isMeeseva
            ? "MeeSeva Official Dept Processing · Atomic Queue Lock"
            : "Online Digital Portal Processing · Atomic Queue Lock"}
        </span>
        <button
          type="button"
          disabled={claiming}
          onClick={onAccept}
          className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-orange-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
        >
          <Lock className="h-3.5 w-3.5" />
          {claiming ? "Accepting..." : "Accept Task into My Queue"}
        </button>
      </div>
    </article>
  );
}

function ActivePipelineCard({
  app,
  profileMeta,
  locker,
  onCopy,
  onInspectDoc,
  onDownloadDoc,
  onSendMessage,
  onMarkRead,
  onMarkInProgress,
  onRequestDocs,
  onComplete,
}: {
  app: ApplicationRecord;
  profileMeta: { memberSince: string; totalVisits: number; verified: boolean };
  locker: ReturnType<typeof usePortal>["state"]["locker"];
  onCopy: (val: string, label: string) => void;
  onInspectDoc: (doc: UploadedFileRef) => void;
  onDownloadDoc: (doc: UploadedFileRef) => void;
  onSendMessage: (body: string, templateTag?: string) => boolean;
  onMarkRead: () => void;
  onMarkInProgress: () => void;
  onRequestDocs: () => void;
  onComplete: () => void;
}) {
  const [draftMsg, setDraftMsg] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | undefined>(undefined);
  const [showHistory, setShowHistory] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const jurisdiction = extractJurisdiction(app);
  const messages: TaskMessage[] = app.messages ?? [];
  const unreadReplies = messages.filter(
    (m) => m.senderRole === "customer" && !m.isReadByOwner
  ).length;

  const handleToggleHistory = () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next && unreadReplies > 0) {
      onMarkRead();
    }
  };

  const handleSubmitMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftMsg.trim()) return;
    if (onSendMessage(draftMsg, selectedTag)) {
      setDraftMsg("");
      setSelectedTag(undefined);
      setShowHistory(true);
    }
  };

  const applyTemplate = (text: string, tag: string) => {
    setDraftMsg(text);
    setSelectedTag(tag);
    inputRef.current?.focus();
  };

  return (
    <article className="overflow-hidden rounded-2xl border-2 border-[#0f274a]/15 bg-[var(--category-card-bg)] shadow-md dark:border-sky-500/30">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[#0f274a] px-5 py-4 text-white">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
              {app.id}
            </span>
            <CategoryBadge group={app.serviceGroup} inverted />
            <span className="text-[11px] text-sky-200">
              Updated {formatDateTime(app.updatedAt)}
            </span>
          </div>
          <h2 className="mt-1.5 text-xl font-extrabold tracking-tight">{app.serviceTitle}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-extrabold text-white">
            {formatINR(app.fee)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-white shadow-sm">
            <Check className="h-3.5 w-3.5" />
            Accepted
          </span>
          {app.status === "In Progress" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-400 px-2.5 py-1 text-xs font-bold text-[#0f274a]">
              In Progress
            </span>
          )}
          {app.docsRequested && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-bold text-slate-900">
              Docs Requested
            </span>
          )}
        </div>
      </div>

      <div className="space-y-4 p-5">
        {/* 2-Column Top Grid */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Customer Profile */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0f274a] dark:text-slate-200">
                CUSTOMER PROFILE DETAILS
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <User className="h-3 w-3" />
                {profileMeta.totalVisits} Visits
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Full Name</p>
                <p className="mt-0.5 font-bold text-[var(--text-primary)]">{app.customerName}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Ref ID</p>
                <p className="mt-0.5 font-mono font-semibold text-sky-600 dark:text-sky-400">
                  {app.customerId}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Phone</p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    {app.customerPhone}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopy(app.customerPhone, "Phone")}
                    className="rounded p-0.5 text-[var(--text-muted)] hover:text-[#0f274a]"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Email</p>
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-semibold text-[var(--text-primary)]">
                    {app.customerEmail}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopy(app.customerEmail, "Email")}
                    className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[#0f274a]"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Location & Jurisdiction */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0f274a] dark:text-slate-200">
                CUSTOMER LOCATION &amp; JURISDICTION
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Telangana Verified
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">District</p>
                <p className="mt-0.5 font-bold text-[var(--text-primary)]">{jurisdiction.district}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Mandal</p>
                <p className="mt-0.5 font-semibold text-[var(--text-primary)]">{jurisdiction.mandal}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Colony / Street
                </p>
                <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {jurisdiction.colonyStreet}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Pincode</p>
                <p className="mt-0.5 font-mono font-bold text-[#0f274a] dark:text-sky-300">
                  {jurisdiction.pincode}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* CUSTOMER FORM APPLICATION DATA */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--category-card-bg)] p-4">
          <div className="mb-3 border-b border-[var(--border-subtle)] pb-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0f274a] dark:text-slate-200">
              CUSTOMER FORM APPLICATION DATA
            </span>
          </div>
          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(app.formData ?? {}).map(([k, v]) => (
              <div
                key={k}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
              >
                <dt className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  {humanizeFieldKey(k)}
                </dt>
                <dd className="mt-0.5 break-words font-semibold text-[var(--text-primary)]">
                  {v || "—"}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* REQUIRED STATUTORY DOCUMENTS BOX (Inspect, Download, Print) */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-50/60 p-4 dark:bg-slate-900/40">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0f274a] dark:text-slate-200">
              REQUIRED STATUTORY DOCUMENTS BOX
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              {app.uploadedDocs.length} Files Attached
            </span>
          </div>
          {app.uploadedDocs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No documents attached yet.</p>
          ) : (
            <div className="space-y-2">
              {app.uploadedDocs.map((doc) => {
                const isCleanedSignature =
                  doc.docLabel.toLowerCase().includes("signature") &&
                  Boolean(doc.dataUrl) &&
                  (doc.mimeType.startsWith("image/") ||
                    doc.fileName.toLowerCase().endsWith(".png"));

                return (
                <div
                  key={doc.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-white p-3 dark:bg-slate-800/80"
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                      <FileText className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {doc.docLabel}
                      </p>
                      <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                        {doc.fileName} · {formatFileSize(doc.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectDoc(doc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-[#0f274a] transition hover:bg-[#0f274a] hover:text-white dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadDoc(doc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-sky-700 transition hover:bg-sky-600 hover:text-white dark:border-slate-600 dark:bg-slate-900 dark:text-sky-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => void printApplicationDoc(doc, app, locker)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-600 hover:text-white dark:border-slate-600 dark:bg-slate-900 dark:text-emerald-300"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </button>
                  </div>
                  </div>

                  {isCleanedSignature && doc.dataUrl && (
                    <div className="flex justify-center rounded-lg border border-dashed border-slate-200 bg-white px-4 py-3 text-center">
                      <div className="w-full max-w-[210px] text-center">
                        <div className="flex h-[44px] w-full items-end justify-center overflow-hidden pb-[2px]">
                          <img
                            src={doc.dataUrl}
                            alt="Applicant Signature"
                            className="block h-auto w-auto max-h-[38px] max-w-[164px] border-0 bg-transparent object-contain shadow-none outline-none"
                          />
                        </div>
                        <div className="border-t border-[#111] pt-1 text-center text-[12px] font-extrabold text-[#111]">
                          Applicant&apos;s Signature
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SEND MESSAGE TO CUSTOMER (Live Two-Way Channel) */}
        <div className="rounded-xl border border-orange-200/80 bg-orange-50/40 p-4 dark:border-orange-500/30 dark:bg-orange-500/5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <MessageSquare className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0f274a] dark:text-slate-100">
                SEND MESSAGE TO CUSTOMER
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live Two-Way Channel
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleHistory}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                unreadReplies > 0
                  ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                  : "border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:bg-slate-800"
              }`}
            >
              {unreadReplies > 0 && (
                <span className="h-2 w-2 rounded-full bg-rose-500" />
              )}
              {messages.length} Messages ({showHistory ? "Hide History" : "Show History"})
              {showHistory ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {/* Quick Template Buttons */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.tag}
                type="button"
                onClick={() => applyTemplate(tpl.text, tpl.tag)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 shadow-xs transition hover:border-orange-400 hover:text-orange-600 dark:bg-slate-800 dark:text-slate-200"
              >
                {tpl.iconKind === "check" && <CheckCircle2 className="h-3 w-3 text-emerald-500" />}
                {tpl.iconKind === "warn" && <AlertTriangle className="h-3 w-3 text-amber-500" />}
                {tpl.iconKind === "info" && <Info className="h-3 w-3 text-sky-500" />}
                {tpl.iconKind === "star" && <Star className="h-3 w-3 text-orange-500" />}
                <span>{tpl.label}</span>
              </button>
            ))}
          </div>

          {/* Text Input + Send Button */}
          <form onSubmit={handleSubmitMessage} className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={inputRef}
              type="text"
              value={draftMsg}
              onChange={(e) => setDraftMsg(e.target.value)}
              placeholder={`Type a live message to ${app.customerName}...`}
              className="portal-input !h-10 flex-1 !rounded-xl !text-xs"
            />
            <button
              type="submit"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-orange-600 active:scale-[0.98]"
            >
              <Send className="h-3.5 w-3.5" />
              Send Message to Customer
            </button>
          </form>

          {/* Collapsible Two-Way Message History */}
          {showHistory && (
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-white p-3 dark:bg-slate-900/70">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-[var(--text-muted)]">
                  No messages exchanged on this application yet.
                </p>
              ) : (
                messages.map((m) => {
                  const isOwner = m.senderRole === "owner";
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col rounded-xl px-3 py-2 text-xs ${
                        isOwner
                          ? "ml-auto max-w-[88%] bg-[#0f274a] text-white"
                          : "mr-auto max-w-[88%] border border-emerald-200 bg-emerald-50 text-slate-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-slate-100"
                      }`}
                    >
                      <div className="mb-0.5 flex items-center justify-between gap-3 text-[10px] opacity-80">
                        <span className="font-bold">
                          {isOwner ? `You (${m.senderName})` : `Citizen: ${m.senderName}`}
                        </span>
                        <span>{formatDateTime(m.createdAt)}</span>
                      </div>
                      <p className="leading-relaxed">{m.body}</p>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Action Footer Bar */}
      <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] bg-slate-50/80 px-5 py-3.5 dark:bg-slate-900/60 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={app.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0f274a] transition hover:border-[#0f274a] hover:bg-[#0f274a] hover:text-white dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Official Dept Portal
          </a>
          <button
            type="button"
            onClick={() => inputRef.current?.focus()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-white px-3.5 py-2 text-xs font-bold text-orange-600 transition hover:bg-orange-50 dark:border-orange-500/40 dark:bg-slate-800 dark:text-orange-300"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Message Customer
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onMarkInProgress}
            disabled={app.status === "In Progress"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-800 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Mark In Progress
          </button>
          <button
            type="button"
            onClick={onRequestDocs}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Request Docs
          </button>
          <button
            type="button"
            onClick={onComplete}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Mark Completed
          </button>
        </div>
      </div>
    </article>
  );
}

function CategoryBadge({
  group,
  inverted = false,
}: {
  group: "meeseva" | "online";
  inverted?: boolean;
}) {
  if (group === "meeseva") {
    return (
      <span
        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wide ${
          inverted
            ? "bg-orange-500 text-white"
            : "bg-orange-100 text-orange-800 ring-1 ring-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:ring-orange-500/35"
        }`}
      >
        MEESEVA WORKS
      </span>
    );
  }
  return (
    <span
      className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wide ${
        inverted
          ? "bg-sky-400 text-[#0f274a]"
          : "bg-[#e8eff8] text-[#0f274a] ring-1 ring-[#c5d7ee] dark:bg-sky-500/20 dark:text-sky-300 dark:ring-sky-500/35"
      }`}
    >
      ONLINE WORKS
    </span>
  );
}

function FilterPill({
  active,
  label,
  tone,
  onClick,
}: {
  active: boolean;
  label: string;
  tone: "navy" | "orange";
  onClick: () => void;
}) {
  const activeClass =
    tone === "orange"
      ? "bg-orange-500 text-white border-orange-500 shadow-sm"
      : "bg-[#0f274a] text-white border-[#0f274a] shadow-sm";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
        active
          ? activeClass
          : "border-[var(--border-subtle)] bg-[var(--category-card-bg)] text-[var(--text-secondary)] hover:border-slate-300 hover:text-[var(--text-primary)]"
      }`}
    >
      {label}
    </button>
  );
}
