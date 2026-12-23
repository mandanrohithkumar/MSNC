"use client";

import { CreditCard, Printer, Receipt } from "lucide-react";
import { formatDateTime, formatINR, formatShortDate } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { ApplicationRecord, TransactionRecord } from "@/lib/types";
import { StatusBadge } from "../status-badge";

interface HistoryPaymentsProps {
  searchQuery?: string;
  onPayApplication: (app: ApplicationRecord) => void;
  onViewReceipt: (txn: TransactionRecord) => void;
}

export function HistoryPayments({
  searchQuery = "",
  onPayApplication,
  onViewReceipt,
}: HistoryPaymentsProps) {
  const { state, t } = usePortal();
  const q = searchQuery.trim().toLowerCase();

  const filteredApps = q
    ? state.applications.filter(
        (app) =>
          app.id.toLowerCase().includes(q) ||
          app.serviceTitle.toLowerCase().includes(q) ||
          app.categoryName.toLowerCase().includes(q) ||
          app.status.toLowerCase().includes(q)
      )
    : state.applications;

  const filteredTxns = q
    ? state.transactions.filter(
        (txn) =>
          txn.id.toLowerCase().includes(q) ||
          txn.applicationId.toLowerCase().includes(q) ||
          txn.serviceTitle.toLowerCase().includes(q) ||
          txn.method.toLowerCase().includes(q)
      )
    : state.transactions;

  const findTxn = (app: ApplicationRecord) =>
    state.transactions.find(
      (txn) => txn.id === app.transactionId || txn.applicationId === app.id
    ) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[var(--text-primary)] sm:text-xl">
          {t.historyHeading}
        </h2>
        <p className="text-xs text-[var(--text-muted)]">{t.historySubheading}</p>
      </div>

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
                            Receipt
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

      {/* Payment Transactions Table */}
      <section className="glass-panel overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <h3 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
            Payment Transactions
          </h3>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
            {filteredTxns.length} Paid
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-4 py-3">Txn ID</th>
                <th className="px-4 py-3">App ID</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredTxns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    {q ? "No matching payment transactions." : "No payment transactions yet."}
                  </td>
                </tr>
              ) : (
                filteredTxns.map((txn) => (
                  <tr
                    key={txn.id}
                    className="transition hover:bg-[var(--bg-elevated)]/60"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-400">
                      {txn.id}
                    </td>
                    <td className="px-4 py-3 font-mono text-sky-400">
                      {txn.applicationId}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                      {txn.serviceTitle}
                    </td>
                    <td className="px-4 py-3 font-bold text-[var(--text-primary)]">
                      {formatINR(txn.amount)}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {txn.method}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {formatDateTime(txn.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="badge-emerald rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
                        {txn.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onViewReceipt(txn)}
                        className="portal-btn-secondary !px-2.5 !py-1 !text-[11px]"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print Receipt
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
