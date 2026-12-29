"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Printer, Receipt, RefreshCw } from "lucide-react";
import { formatINR, formatShortDate } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { ApplicationRecord, TransactionRecord } from "@/lib/types";
import { StatusBadge } from "../status-badge";

interface HistoryPaymentsProps {
  searchQuery?: string;
  onPayApplication: (app: ApplicationRecord) => void;
  onViewReceipt: (txn: TransactionRecord) => void;
}

function formatISTDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })} IST`;
}

function paymentStatusRank(status: TransactionRecord["status"]): number {
  if (status === "Success") return 3;
  if (status === "Failed") return 2;
  return 1;
}

function PaymentStatusBadge({ status }: { status: TransactionRecord["status"] }) {
  if (status === "Success") {
    return (
      <span className="badge-emerald inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold">
        Success
      </span>
    );
  }
  if (status === "Pending") {
    return (
      <span className="badge-amber inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold">
        Pending
      </span>
    );
  }
  return (
    <span className="badge-rose inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold">
      Failed
    </span>
  );
}

export function HistoryPayments({
  searchQuery = "",
  onPayApplication,
  onViewReceipt,
}: HistoryPaymentsProps) {
  const { state, t } = usePortal();
  const user = state.currentUser;
  const q = searchQuery.trim().toLowerCase();

  const [serverTxns, setServerTxns] = useState<TransactionRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const fetchServerTransactions = useCallback(
    async (manual = false) => {
      if (!user || user.isGuest) return;
      if (manual) setRefreshing(true);
      try {
        const params = new URLSearchParams({
          role: user.role,
          userId: user.id,
          email: user.email,
          phone: user.phone,
        });
        const res = await fetch(`/api/payments/history?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          records?: TransactionRecord[];
        };
        if (data.ok && Array.isArray(data.records)) {
          setServerTxns(data.records);
        }
      } catch {
        // non-fatal; keep local records visible
      } finally {
        if (manual) setRefreshing(false);
      }
    },
    [user]
  );

  // Live fetch on open + every 10s while on History & Payments tab
  useEffect(() => {
    void fetchServerTransactions(false);
    const id = window.setInterval(() => {
      void fetchServerTransactions(false);
    }, 10000);
    return () => window.clearInterval(id);
  }, [fetchServerTransactions]);

  // Merge local + server transactions scoped to the logged-in customer, deduplicated by orderId/id
  const mergedTxns = useMemo(() => {
    const emailLower = (user?.email ?? "").toLowerCase();
    const phone10 = (user?.phone ?? "").replace(/\D/g, "").slice(-10);

    const belongsToCustomer = (txn: TransactionRecord) => {
      if (!user) return false;
      if (user.role === "admin") return true;
      const idMatch = Boolean(txn.customerId && txn.customerId === user.id);
      const emailMatch = Boolean(
        emailLower && txn.customerEmail && txn.customerEmail.toLowerCase() === emailLower
      );
      const phoneMatch = Boolean(
        phone10.length === 10 &&
          (txn.customerPhone ?? "").replace(/\D/g, "").slice(-10) === phone10
      );
      return idMatch || emailMatch || phoneMatch;
    };

    const byKey = new Map<string, TransactionRecord>();
    for (const txn of [...state.transactions.filter(belongsToCustomer), ...serverTxns]) {
      const key = (txn.orderId?.trim() || txn.id.trim()).toUpperCase();
      const prev = byKey.get(key);
      if (!prev || paymentStatusRank(txn.status) > paymentStatusRank(prev.status)) {
        byKey.set(key, txn);
      }
    }

    return Array.from(byKey.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [state.transactions, serverTxns, user]);

  const filteredApps = useMemo(() => {
    const list =
      user && user.role === "customer"
        ? state.applications.filter(
            (app) =>
              app.customerId === user.id ||
              app.customerEmail.toLowerCase() === user.email.toLowerCase()
          )
        : state.applications;
    if (!q) return list;
    return list.filter(
      (app) =>
        app.id.toLowerCase().includes(q) ||
        app.serviceTitle.toLowerCase().includes(q) ||
        app.categoryName.toLowerCase().includes(q) ||
        app.status.toLowerCase().includes(q)
    );
  }, [state.applications, user, q]);

  const filteredTxns = q
    ? mergedTxns.filter(
        (txn) =>
          txn.id.toLowerCase().includes(q) ||
          (txn.orderId ?? "").toLowerCase().includes(q) ||
          txn.applicationId.toLowerCase().includes(q) ||
          txn.serviceTitle.toLowerCase().includes(q) ||
          txn.method.toLowerCase().includes(q) ||
          txn.status.toLowerCase().includes(q)
      )
    : mergedTxns;

  const findTxn = (app: ApplicationRecord) =>
    mergedTxns.find(
      (txn) =>
        (txn.id === app.transactionId || txn.applicationId === app.id) &&
        txn.status === "Success"
    ) ?? null;

  const successCount = mergedTxns.filter((t) => t.status === "Success").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[var(--text-primary)] sm:text-xl">
            {t.historyHeading}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{t.historySubheading}</p>
        </div>
        <button
          type="button"
          onClick={() => void fetchServerTransactions(true)}
          disabled={refreshing}
          className="portal-btn-secondary !min-h-[36px] !rounded-full !px-3.5 !py-1.5 !text-xs font-bold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Payment History Section (Real-Time Cashfree & Portal Transactions) */}
      <section className="glass-panel overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
          <h3 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
            Payment History
          </h3>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">
              {successCount} Success
            </span>
            <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
              {filteredTxns.length} Total
            </span>
          </div>
        </div>

        {filteredTxns.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
            {q ? "No matching payments found." : "No payments yet."}
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="divide-y divide-[var(--border-subtle)] md:hidden">
              {filteredTxns.map((txn) => (
                <article
                  key={`${txn.orderId || txn.id}`}
                  className="space-y-2 p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {txn.serviceTitle}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-emerald-500">
                        {txn.id}
                        {txn.orderId && txn.orderId !== txn.id ? ` · ${txn.orderId}` : ""}
                      </p>
                    </div>
                    <PaymentStatusBadge status={txn.status} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                    <span className="text-sm font-extrabold text-[var(--text-primary)]">
                      {formatINR(txn.amount)}
                    </span>
                    <span>{txn.method}</span>
                    <span>{formatISTDateTime(txn.createdAt)}</span>
                  </div>

                  {txn.status === "Success" && (
                    <button
                      type="button"
                      onClick={() => onViewReceipt(txn)}
                      className="portal-btn-secondary mt-1 w-full !min-h-[36px] !text-xs font-semibold"
                    >
                      <Receipt className="h-3.5 w-3.5 text-emerald-500" />
                      View Receipt
                    </button>
                  )}
                </article>
              ))}
            </div>

            {/* Desktop / Tablet Table (>= md) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="px-4 py-3">Transaction / Order ID</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Date &amp; Time (IST)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredTxns.map((txn) => (
                    <tr
                      key={`${txn.orderId || txn.id}`}
                      className="transition hover:bg-[var(--bg-elevated)]/60"
                    >
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-emerald-500">{txn.id}</p>
                        {txn.orderId && txn.orderId !== txn.id && (
                          <p className="font-mono text-[10px] text-sky-400">{txn.orderId}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {txn.serviceTitle}
                        </p>
                        <p className="font-mono text-[10px] text-[var(--text-muted)]">
                          {txn.applicationId}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-bold text-[var(--text-primary)]">
                        {formatINR(txn.amount)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{txn.method}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {formatISTDateTime(txn.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <PaymentStatusBadge status={txn.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {txn.status === "Success" ? (
                          <button
                            type="button"
                            onClick={() => onViewReceipt(txn)}
                            className="portal-btn-secondary !px-2.5 !py-1 !text-[11px]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            View Receipt
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* My Submitted Applications Table */}
      <section className="glass-panel overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <h3 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
            My Submitted Applications
          </h3>
          <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
            {filteredApps.length} Records
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-4 py-3">App ID</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Fee</th>
                <th className="px-4 py-3">Assigned Owner</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Payment / Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    {q ? "No matching applications found." : "No applications submitted yet."}
                  </td>
                </tr>
              ) : (
                filteredApps.map((app) => {
                  const txn = findTxn(app);
                  return (
                    <tr
                      key={app.id}
                      className="transition hover:bg-[var(--bg-elevated)]/60"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-sky-400">
                        {app.id}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {app.serviceTitle}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {app.categoryName}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {formatShortDate(app.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                        {formatINR(app.fee)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {app.ownerName ?? (
                          <span className="text-[var(--text-muted)]">Unassigned (Pool)</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={app.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {app.paymentStatus === "Paid" && txn ? (
                          <button
                            type="button"
                            onClick={() => onViewReceipt(txn)}
                            className="portal-btn-secondary !px-2.5 !py-1 !text-[11px]"
                          >
                            <Receipt className="h-3.5 w-3.5 text-emerald-400" />
                            View Receipt
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onPayApplication(app)}
                            className="portal-btn-primary !px-2.5 !py-1 !text-[11px]"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Pay {formatINR(app.fee)}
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
      </section>
    </div>
  );
}
