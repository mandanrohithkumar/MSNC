"use client";

import { CheckCircle2, Printer } from "lucide-react";
import { CENTER_SUPPORT, formatDateTime, formatINR } from "@/lib/constants";
import type { TransactionRecord } from "@/lib/types";
import { MsnBrandLogo } from "../msn-brand-logo";
import { ModalShell } from "./modal-shell";

interface ReceiptModalProps {
  transaction: TransactionRecord | null;
  onClose: () => void;
}

export function ReceiptModal({ transaction, onClose }: ReceiptModalProps) {
  if (!transaction) return null;

  return (
    <ModalShell
      open={Boolean(transaction)}
      onClose={onClose}
      title="Payment Receipt"
      subtitle={`Transaction ID: ${transaction.id}`}
      maxWidthClass="max-w-lg"
      printable
      headerRight={
        <button
          type="button"
          onClick={() => window.print()}
          className="portal-btn-primary !px-3 !py-1.5 !text-xs"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Receipt
        </button>
      }
    >
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5">
        <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-0.5">
              <MsnBrandLogo className="h-full w-full" rounded="rounded-lg" />
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {CENTER_SUPPORT.brandName}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Operator: {CENTER_SUPPORT.operatorName} · {CENTER_SUPPORT.phone}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            PAID
          </span>
        </div>

        <dl className="mt-4 space-y-2.5 text-xs">
          <Row label="Payer Transaction ID / UTR" value={transaction.bankReference || transaction.id} mono />
          {transaction.orderId && <Row label="Cashfree Order ID" value={transaction.orderId} mono />}
          {transaction.cfPaymentId && <Row label="Gateway Payment ID" value={transaction.cfPaymentId} mono />}
          <Row label="Application ID" value={transaction.applicationId} mono />
          <Row label="Service Name" value={transaction.serviceTitle} />
          <Row label="Applicant Name" value={transaction.customerName} />
          <Row label="Applicant Phone" value={transaction.customerPhone} />
          <Row label="Payment Method" value={`${transaction.method} (${transaction.detail})`} />
          {transaction.couponCode && (
            <Row
              label={`Coupon (${transaction.couponCode})`}
              value={`-${formatINR(transaction.discountAmount ?? 0)}`}
            />
          )}
          <Row label="Date & Time" value={formatDateTime(transaction.createdAt)} />
          <Row label="Gateway Status" value={transaction.status} />
        </dl>

        <div className="mt-5 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Total Paid
          </span>
          <span className="text-xl font-extrabold text-[var(--text-primary)]">
            {formatINR(transaction.amount)}
          </span>
        </div>

        <p className="mt-4 text-center text-[11px] text-[var(--text-muted)]">
          This is a digitally generated acknowledgment from {CENTER_SUPPORT.brandName}. Support:{" "}
          {CENTER_SUPPORT.email}
        </p>
      </div>
    </ModalShell>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-dashed border-[var(--border-subtle)] pb-2 last:border-b-0">
      <dt className="text-[var(--text-muted)]">{label}</dt>
      <dd
        className={`text-right font-semibold text-[var(--text-primary)] ${
          mono ? "font-mono" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
