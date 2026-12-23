"use client";

import { useState } from "react";
import {
  ChevronDown,
  FileCheck2,
  IndianRupee,
  Landmark,
  MapPin,
  User,
} from "lucide-react";
import {
  INCOME_RELATION_OPTIONS,
  computeTotalIncome,
  formatRupeesPlain,
  type IncomeCertDraft,
  type IncomeRelationPrefix,
} from "@/lib/income-cert-form";

type SectionId = "header" | "applicant" | "address" | "income" | "purpose";

interface IncomeCertDetailsSectionsProps {
  draft: IncomeCertDraft;
  onChange: (updater: (prev: IncomeCertDraft) => IncomeCertDraft) => void;
  onSyncCoreField?: (
    key: "applicantName" | "mobileNo" | "doorNo" | "pinCode" | "district" | "mandal" | "village",
    value: string
  ) => void;
}

export function IncomeCertDetailsSections({
  draft,
  onChange,
  onSyncCoreField,
}: IncomeCertDetailsSectionsProps) {
  const [openSection, setOpenSection] = useState<SectionId | null>("applicant");

  const toggle = (id: SectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setField = <K extends keyof IncomeCertDraft>(
    key: K,
    value: IncomeCertDraft[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
    if (!onSyncCoreField) return;
    if (key === "applicantName") onSyncCoreField("applicantName", String(value));
    else if (key === "mobileNo") {
      onSyncCoreField("mobileNo", String(value).replace(/\D/g, "").slice(0, 10));
    } else if (key === "doorNo") onSyncCoreField("doorNo", String(value));
    else if (key === "pinCode") {
      onSyncCoreField("pinCode", String(value).replace(/\D/g, "").slice(0, 6));
    } else if (key === "district") onSyncCoreField("district", String(value));
    else if (key === "mandal") onSyncCoreField("mandal", String(value));
    else if (key === "village") onSyncCoreField("village", String(value));
  };

  const totalIncome = computeTotalIncome(draft);

  const applicantFilled = [
    draft.applicantName,
    draft.relationName,
    draft.gender,
    draft.dateOfBirth,
    draft.rationCardNo,
    draft.mobileNo,
  ].filter((v) => v.trim()).length;

  const addressFilled = [
    draft.doorNo,
    draft.localityLandmark,
    draft.district,
    draft.mandal,
    draft.village,
    draft.pinCode,
  ].filter((v) => v.trim()).length;

  const incomeSourcesCount = [
    draft.incomeLandBuildings,
    draft.incomeBusiness,
    draft.incomeHusbandWife,
    draft.incomeDailyWage,
    draft.incomeOtherSources,
  ].filter((v) => v.trim()).length;

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Income Certificate Form Details (Revenue Dept.)
        </p>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Matches Official PDF Layout
        </span>
      </div>

      {/* 1. Header & Jurisdiction */}
      <AccordionShell
        id="header"
        open={openSection === "header"}
        onToggle={() => toggle("header")}
        icon={<Landmark className="h-4 w-4 text-sky-500" />}
        title="1. Header & Jurisdiction (To The Tahsildar)"
        required
        badge={draft.tahsildarMandal.trim() ? "Filled" : "Pending"}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Tahsildar Mandal <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.tahsildarMandal}
              onChange={(e) => setField("tahsildarMandal", e.target.value)}
              placeholder="e.g. Serilingampally"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              District (Telangana) <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.tahsildarDistrict}
              onChange={(e) => setField("tahsildarDistrict", e.target.value)}
              placeholder="e.g. Rangareddy"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Application Date (DD / MM / 20__)
            </label>
            <div className="mt-1 flex max-w-[260px] items-center gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={draft.dateDay}
                onChange={(e) =>
                  setField("dateDay", e.target.value.replace(/\D/g, "").slice(0, 2))
                }
                placeholder="DD"
                className="portal-input !h-9 w-14 !rounded-lg !px-2 text-center !text-xs font-mono font-semibold"
              />
              <span className="text-xs font-bold text-[var(--text-muted)]">/</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={draft.dateMonth}
                onChange={(e) =>
                  setField("dateMonth", e.target.value.replace(/\D/g, "").slice(0, 2))
                }
                placeholder="MM"
                className="portal-input !h-9 w-14 !rounded-lg !px-2 text-center !text-xs font-mono font-semibold"
              />
              <span className="text-xs font-bold text-[var(--text-muted)]">/ 20</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={draft.dateYearShort}
                onChange={(e) =>
                  setField("dateYearShort", e.target.value.replace(/\D/g, "").slice(0, 2))
                }
                placeholder="YY"
                className="portal-input !h-9 w-14 !rounded-lg !px-2 text-center !text-xs font-mono font-semibold"
              />
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 2. Applicant Information */}
      <AccordionShell
        id="applicant"
        open={openSection === "applicant"}
        onToggle={() => toggle("applicant")}
        icon={<User className="h-4 w-4 text-emerald-500" />}
        title="2. Applicant Information"
        required
        badge={`${applicantFilled}/6`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Applicant Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.applicantName}
              onChange={(e) => setField("applicantName", e.target.value)}
              placeholder="Full name as per Aadhaar"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Relation (S/o, D/o, W/o, H/o, F/o, C/o with Name){" "}
              <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1 flex gap-2">
              <select
                value={draft.relationPrefix}
                onChange={(e) =>
                  setField("relationPrefix", e.target.value as IncomeRelationPrefix)
                }
                className="portal-input !h-9 w-24 shrink-0 !rounded-lg !px-2 !text-xs font-bold"
              >
                {INCOME_RELATION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={draft.relationName}
                onChange={(e) => setField("relationName", e.target.value)}
                placeholder="Father / Mother / Spouse / Guardian Name"
                className="portal-input !h-9 flex-1 !rounded-lg !px-2.5 !text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Gender <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              {(["Male", "Female"] as const).map((sex) => {
                const active = draft.gender === sex;
                return (
                  <button
                    key={sex}
                    type="button"
                    onClick={() => setField("gender", active ? "" : sex)}
                    className={`h-9 rounded-lg border text-xs font-bold transition ${
                      active
                        ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-sky-500/40"
                    }`}
                  >
                    {sex}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Date of Birth <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={draft.dateOfBirth}
              onChange={(e) => setField("dateOfBirth", e.target.value)}
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Ration Card No.
            </label>
            <input
              type="text"
              value={draft.rationCardNo}
              onChange={(e) => setField("rationCardNo", e.target.value.toUpperCase())}
              placeholder="e.g. WAP / FSC Card No."
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold uppercase"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Mobile No. <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={draft.mobileNo}
              onChange={(e) =>
                setField("mobileNo", e.target.value.replace(/\D/g, "").slice(0, 10))
              }
              placeholder="10-digit mobile"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold"
            />
          </div>

          <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px]">
            <span className="font-semibold text-[var(--text-secondary)]">
              Aadhaar No. (Redacted in UI / PDF Export)
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">
              {draft.aadhaarMasked || "Enter Aadhaar above"}
            </span>
          </div>
        </div>
      </AccordionShell>

      {/* 3. Address Details */}
      <AccordionShell
        id="address"
        open={openSection === "address"}
        onToggle={() => toggle("address")}
        icon={<MapPin className="h-4 w-4 text-orange-500" />}
        title="3. Address Details"
        required
        badge={`${addressFilled}/6`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Door No. <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.doorNo}
              onChange={(e) => setField("doorNo", e.target.value)}
              placeholder="H.No / Flat / Plot No."
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Locality / Landmark <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.localityLandmark}
              onChange={(e) => setField("localityLandmark", e.target.value)}
              placeholder="Colony / Area / Landmark"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              District <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.district}
              onChange={(e) => setField("district", e.target.value)}
              placeholder="District"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Mandal <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.mandal}
              onChange={(e) => setField("mandal", e.target.value)}
              placeholder="Mandal"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Village <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.village}
              onChange={(e) => setField("village", e.target.value)}
              placeholder="Village / Ward"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              PIN Code <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={draft.pinCode}
              onChange={(e) =>
                setField("pinCode", e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="6-digit PIN"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold"
            />
          </div>
        </div>
      </AccordionShell>

      {/* 4. Income Details (All Sources) */}
      <AccordionShell
        id="income"
        open={openSection === "income"}
        onToggle={() => toggle("income")}
        icon={<IndianRupee className="h-4 w-4 text-emerald-500" />}
        title="4. Income Details (All Sources)"
        required
        badge={totalIncome > 0 ? `₹${formatRupeesPlain(totalIncome)}` : `${incomeSourcesCount}/5`}
      >
        <div className="space-y-2.5">
          <p className="text-[11px] text-[var(--text-muted)]">
            Enter annual income in Rupees (<strong>Rs.</strong>) from all applicable
            sources (job, business, or others). Total is calculated automatically.
          </p>

          <IncomeRow
            label="Income from Land and Buildings"
            value={draft.incomeLandBuildings}
            onChange={(v) => setField("incomeLandBuildings", v)}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Business Description (optional)
              </label>
              <input
                type="text"
                value={draft.businessType}
                onChange={(e) => setField("businessType", e.target.value)}
                placeholder="e.g. Retail / Small Business"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-medium"
              />
            </div>
            <div className="sm:col-span-6">
              <IncomeRow
                label="By Business"
                value={draft.incomeBusiness}
                onChange={(v) => setField("incomeBusiness", v)}
              />
            </div>
          </div>

          <IncomeRow
            label="Total Income of Husband and Wife"
            value={draft.incomeHusbandWife}
            onChange={(v) => setField("incomeHusbandWife", v)}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Wage Earner Note (optional)
              </label>
              <input
                type="text"
                value={draft.dailyWageNote}
                onChange={(e) => setField("dailyWageNote", e.target.value)}
                placeholder="e.g. Agriculture / Labour"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-medium"
              />
            </div>
            <div className="sm:col-span-6">
              <IncomeRow
                label="Daily Wage Earner"
                value={draft.incomeDailyWage}
                onChange={(v) => setField("incomeDailyWage", v)}
              />
            </div>
          </div>

          <IncomeRow
            label="Income from Other Sources"
            value={draft.incomeOtherSources}
            onChange={(v) => setField("incomeOtherSources", v)}
          />

          <div className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5">
            <span className="text-xs font-extrabold text-[var(--text-primary)]">
              Total Income (Rs.)
            </span>
            <span className="font-mono text-sm font-extrabold text-emerald-600 dark:text-emerald-300">
              Rs. {totalIncome > 0 ? formatRupeesPlain(totalIncome) : "0"}
            </span>
          </div>
        </div>
      </AccordionShell>

      {/* 5. Purpose & Declaration */}
      <AccordionShell
        id="purpose"
        open={openSection === "purpose"}
        onToggle={() => toggle("purpose")}
        icon={<FileCheck2 className="h-4 w-4 text-indigo-500" />}
        title="5. Purpose & Declaration"
        required
        badge={draft.purpose.trim() ? "Ready" : "Required"}
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Purpose of Certificate <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.purpose}
              onChange={(e) => setField("purpose", e.target.value)}
              placeholder="e.g. Scholarship / Fee Reimbursement / EWS / Bank Loan"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={draft.declarationAccepted}
              onChange={(e) => setField("declarationAccepted", e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
            />
            <span>
              <strong className="text-[var(--text-primary)]">Declaration:</strong> The
              information submitted is true and accurate to the best of my knowledge. If
              the information found incorrect, legal action as deemed fit.
            </span>
          </label>

          <p className="text-[11px] text-[var(--text-muted)]">
            Ensure both <strong>Parents Signature</strong> and{" "}
            <strong>Signature of the Applicant</strong> are uploaded in the left card to
            populate the declaration signature block on the PDF.
          </p>
        </div>
      </AccordionShell>
    </div>
  );
}

function IncomeRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (digitsOnly: string) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
        {label} (Rs.)
      </label>
      <div className="relative mt-1">
        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[11px] font-bold text-[var(--text-muted)]">
          Rs.
        </span>
        <input
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder="0"
          className="portal-input !h-9 !rounded-lg !pl-9 !pr-2.5 text-right !text-xs font-mono font-semibold"
        />
      </div>
    </div>
  );
}

function AccordionShell({
  id,
  open,
  onToggle,
  icon,
  title,
  required = false,
  badge,
  children,
}: {
  id: string;
  open: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
  title: string;
  required?: boolean;
  badge: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="overflow-hidden rounded-2xl border transition"
      style={{
        background: "var(--app-jurisdiction-bg)",
        borderColor: open
          ? "var(--border-strong)"
          : "var(--app-jurisdiction-border)",
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`ic-acc-${id}`}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-[var(--bg-elevated)]/60"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0">{icon}</span>
          <span className="truncate text-xs font-bold text-[var(--text-primary)] sm:text-[13px]">
            {title}
            {required && <span className="ml-0.5 text-rose-500">*</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
            {badge}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-[var(--text-muted)] transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {open && (
        <div
          id={`ic-acc-${id}`}
          className="border-t px-4 py-3.5"
          style={{ borderColor: "var(--locker-divider)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
