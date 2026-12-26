"use client";

import { useEffect, useState } from "react";
import { Building2, CheckCircle2, CreditCard, QrCode, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { BANK_OPTIONS, CENTER_SUPPORT, formatINR } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { ApplicationRecord, PaymentMethod, TransactionRecord } from "@/lib/types";
import { ModalShell } from "../modals/modal-shell";

interface PaymentModalProps {
  application: ApplicationRecord | null;
  onClose: () => void;
  onSuccessReceipt: (txn: TransactionRecord) => void;
}

export function PaymentModal({
  application,
  onClose,
  onSuccessReceipt,
}: PaymentModalProps) {
  const { recordPayment } = usePortal();
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [selectedBank, setSelectedBank] = useState(BANK_OPTIONS[0]);
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [merchantVpa, setMerchantVpa] = useState(CENTER_SUPPORT.upiId);
  const [merchantName, setMerchantName] = useState("MSN Communication");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/whatsapp/config", { cache: "no-store" })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ merchantVpa?: string; merchantName?: string }>)
          : null
      )
      .then((data) => {
        if (!active || !data) return;
        if (data.merchantVpa) setMerchantVpa(data.merchantVpa);
        if (data.merchantName) setMerchantName(data.merchantName);
      })
      .catch(() => {
        // keep default
      });
    return () => {
      active = false;
    };
  }, []);

  if (!application) return null;

  const payeeName = merchantName || "MSN COMMUNICATIONS";
  const upiQuery = `pa=${encodeURIComponent(merchantVpa)}&pn=${encodeURIComponent(
    payeeName
  )}&am=${application.fee.toFixed(2)}&cu=INR&tr=${encodeURIComponent(
    application.id
  )}&tn=${encodeURIComponent(`${application.serviceTitle} - ${application.id}`)}`;
  const upiUri = `upi://pay?${upiQuery}`;
  const phonePeUri = `phonepe://pay?${upiQuery}`;
  const gpayUri = `tez://upi/pay?${upiQuery}`;
  const paytmUri = `paytmmp://pay?${upiQuery}`;

  const handlePay = () => {
    setError("");
    let detail = merchantVpa;
    if (method === "Net Banking") {
      detail = selectedBank;
    } else if (method === "Debit/Credit Card") {
      const digits = cardNumber.replace(/\D/g, "");
      if (digits.length < 12) {
        setError("Enter a valid demo card number (at least 12 digits).");
        return;
      }
      if (!cardName.trim()) {
        setError("Enter the cardholder name.");
        return;
      }
      detail = `Card ending •••• ${digits.slice(-4)}`;
    }

    setProcessing(true);
    setTimeout(() => {
      const txn = recordPayment({
        applicationId: application.id,
        method,
        detail,
      });
      setProcessing(false);
      if (txn) {
        onClose();
        onSuccessReceipt(txn);
      }
    }, 650);
  };

  return (
    <ModalShell
      open={Boolean(application)}
      onClose={onClose}
      title="MSN Payment Gateway"
      subtitle={`Paying for ${application.serviceTitle} (${application.id})`}
      maxWidthClass="max-w-lg"
    >
      <div className="mb-4 flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Payable Amount
          </p>
          <p className="text-2xl font-extrabold text-[var(--text-primary)]">
            {formatINR(application.fee)}
          </p>
        </div>
        <div className="text-right text-[11px] text-[var(--text-secondary)]">
          <p className="font-mono font-semibold text-sky-400">{application.id}</p>
          <p>Zero convenience surcharge</p>
        </div>
      </div>

      {/* Payment Method Selector */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { id: "UPI", label: "UPI / QR", icon: <QrCode className="h-4 w-4" /> },
            { id: "Net Banking", label: "Net Banking", icon: <Building2 className="h-4 w-4" /> },
            {
              id: "Debit/Credit Card",
              label: "Card",
              icon: <CreditCard className="h-4 w-4" />,
            },
          ] as Array<{ id: PaymentMethod; label: string; icon: React.ReactNode }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setMethod(item.id);
              setError("");
            }}
            className={`flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-semibold transition ${
              method === item.id
                ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-sky-500/40"
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
        {method === "UPI" && (
          <div className="flex flex-col items-center text-center">
            {/* Desktop / Laptop: QR Code Scanner */}
            <div className="payment-qr-desktop">
              <div className="rounded-2xl bg-white p-3 shadow-md">
                <QRCodeSVG value={upiUri} size={156} level="M" includeMargin={false} />
              </div>
              <p className="mt-3 text-xs font-semibold text-[var(--text-primary)]">
                Scan with PhonePe, Google Pay, Paytm, or BHIM
              </p>
            </div>

            {/* Mobile Only (<= 768px): Direct One-Tap UPI App Payment Buttons */}
            <div className="payment-upi-mobile space-y-3">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Tap a UPI app to pay {formatINR(application.fee)} directly
              </p>
              <div className="grid w-full grid-cols-3 gap-2.5">
                <a
                  href={phonePeUri}
                  className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border border-[#5f259f]/35 bg-[#5f259f]/10 px-2 py-3 text-center transition hover:bg-[#5f259f]/20 active:scale-[0.97]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#5f259f] text-xs font-extrabold text-white shadow-sm">
                    Pe
                  </span>
                  <span className="text-[11px] font-bold text-[var(--text-primary)]">
                    PhonePe
                  </span>
                </a>

                <a
                  href={gpayUri}
                  className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border border-[#4285F4]/35 bg-[#4285F4]/10 px-2 py-3 text-center transition hover:bg-[#4285F4]/20 active:scale-[0.97]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#4285F4] shadow-sm ring-1 ring-slate-200">
                    G
                  </span>
                  <span className="text-[11px] font-bold text-[var(--text-primary)]">
                    Google Pay
                  </span>
                </a>

                <a
                  href={paytmUri}
                  className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border border-[#00BAF2]/35 bg-[#00BAF2]/10 px-2 py-3 text-center transition hover:bg-[#00BAF2]/20 active:scale-[0.97]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#002970] text-[10px] font-extrabold text-[#00BAF2] shadow-sm">
                    Pay
                  </span>
                  <span className="text-[11px] font-bold text-[var(--text-primary)]">
                    Paytm
                  </span>
                </a>
              </div>
              <a
                href={upiUri}
                className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-xs font-bold text-[var(--text-primary)] transition hover:border-emerald-500/40"
              >
                Open Any Other UPI App ({formatINR(application.fee)})
              </a>
            </div>

            <p className="mt-2.5 rounded-lg bg-[var(--bg-surface-strong)] px-3 py-1 font-mono text-xs text-emerald-400">
              {merchantVpa}
            </p>
          </div>
        )}

        {method === "Net Banking" && (
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Select Your Bank
            </label>
            <select
              value={selectedBank}
              onChange={(e) => setSelectedBank(e.target.value)}
              className="portal-input"
            >
              {BANK_OPTIONS.map((bank) => (
                <option key={bank} value={bank}>
                  {bank}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--text-muted)]">
              Demo gateway simulates instant bank redirect and verified transaction acknowledgment.
            </p>
          </div>
        )}

        {method === "Debit/Credit Card" && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Card Number
              </label>
              <input
                inputMode="numeric"
                maxLength={19}
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value.replace(/[^\d\s]/g, ""))}
                placeholder="4532 8910 2345 6789"
                className="portal-input font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Cardholder Name
              </label>
              <input
                value={cardName}
                onChange={(e) => setCardName(e.target.value)}
                placeholder="Name printed on card"
                className="portal-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Expiry (MM/YY)
                </label>
                <input
                  maxLength={5}
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  placeholder="09/29"
                  className="portal-input font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  CVV
                </label>
                <input
                  type="password"
                  maxLength={4}
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value.replace(/\D/g, ""))}
                  placeholder="•••"
                  className="portal-input font-mono"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
          {error}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          256-bit simulated checkout
        </span>
        <button
          type="button"
          onClick={handlePay}
          disabled={processing}
          className="portal-btn-primary !px-5 !py-2.5"
        >
          {processing ? (
            "Verifying Payment..."
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" />
              Confirm Payment {formatINR(application.fee)}
            </>
          )}
        </button>
      </div>
    </ModalShell>
  );
}
