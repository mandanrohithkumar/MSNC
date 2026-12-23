"use client";

import { useState } from "react";
import {
  ChevronDown,
  Landmark,
  MapPin,
  ScrollText,
  ShieldCheck,
  User,
} from "lucide-react";
import type { CasteCertDraft } from "@/lib/caste-cert-form";

type SectionId = "header" | "identity" | "address" | "caste" | "declaration";

interface CasteCertDetailsSectionsProps {
  draft: CasteCertDraft;
  onChange: (updater: (prev: CasteCertDraft) => CasteCertDraft) => void;
  onSyncCoreField?: (
    key: "applicantName" | "mobileNo" | "houseNo" | "district" | "mandalOrDivision",
    value: string
  ) => void;
}

const COMMUNITY_CATEGORIES = [
  "BC-A",
  "BC-B",
  "BC-C",
  "BC-D",
  "BC-E",
  "SC",
  "ST",
  "OC",
];

export function CasteCertDetailsSections({
  draft,
  onChange,
  onSyncCoreField,
}: CasteCertDetailsSectionsProps) {
  const [openSection, setOpenSection] = useState<SectionId | null>("identity");

  const toggle = (id: SectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setField = <K extends keyof CasteCertDraft>(
    key: K,
    value: CasteCertDraft[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
    if (!onSyncCoreField) return;
    if (key === "applicantName") onSyncCoreField("applicantName", String(value));
    else if (key === "mobileNo") {
      onSyncCoreField("mobileNo", String(value).replace(/\D/g, "").slice(0, 10));
    } else if (key === "houseNo") onSyncCoreField("houseNo", String(value));
    else if (key === "district") onSyncCoreField("district", String(value));
    else if (key === "mandalOrDivision") {
      onSyncCoreField("mandalOrDivision", String(value));
    }
  };

  const identityFilled = [
    draft.applicantName,
    draft.gender,
    draft.fatherOrHusbandName,
    draft.motherName,
    draft.dateOfBirth,
    draft.mobileNo,
    draft.rationCardNo,
    draft.purpose,
  ].filter((v) => v.trim()).length;

  const addressFilled = [
    draft.houseNo,
    draft.streetWard,
    draft.villageTown,
  ].filter((v) => v.trim()).length;

  const casteFilled = [
    draft.requestedCasteSubCaste,
    draft.fatherCasteSubCaste,
    draft.motherCasteSubCaste,
    draft.applicantReligion,
    draft.fatherReligion,
    draft.motherReligion,
    draft.parentageStatus,
  ].filter((v) => v.trim()).length;

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Caste Certificate Details (Telangana Form-2 · SC/BC)
        </p>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Act 16 of 1993 · Rule 10
        </span>
      </div>

      {/* 1. Header & Jurisdiction */}
      <AccordionShell
        id="header"
        open={openSection === "header"}
        onToggle={() => toggle("header")}
        icon={<Landmark className="h-4 w-4 text-sky-500" />}
        title="1. Header & Jurisdiction (Form-2)"
        required
        badge={draft.mandalOrDivision.trim() ? "Filled" : "Pending"}
      >
        <div className="space-y-3">
          <p className="text-[11px] text-[var(--text-muted)]">
            Addressed to:{" "}
            <strong>
              Tahsildar / Revenue Divisional Officer / Deputy Collector / Assistant
              Collector
            </strong>
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Mandal / Division <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={draft.mandalOrDivision}
                onChange={(e) => setField("mandalOrDivision", e.target.value)}
                placeholder="e.g. Serilingampally"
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
                placeholder="e.g. Rangareddy"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Place (Declaration) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={draft.declarationPlace}
                onChange={(e) => setField("declarationPlace", e.target.value)}
                placeholder="e.g. Madhapur"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Date (Declaration) <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={draft.declarationDate}
                onChange={(e) => setField("declarationDate", e.target.value)}
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
              />
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 2. Applicant & Family Identity Details */}
      <AccordionShell
        id="identity"
        open={openSection === "identity"}
        onToggle={() => toggle("identity")}
        icon={<User className="h-4 w-4 text-emerald-500" />}
        title="2. Applicant & Family Identity Details"
        required
        badge={`${identityFilled}/8`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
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

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Gender (స్త్రీ / పురుషుడు) <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              {(["Female", "Male"] as const).map((sex) => {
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
              Father / Husband Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.fatherOrHusbandName}
              onChange={(e) => setField("fatherOrHusbandName", e.target.value)}
              placeholder="Father or Husband full name"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Mother Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.motherName}
              onChange={(e) => setField("motherName", e.target.value)}
              placeholder="Mother full name"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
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
              Mobile Number <span className="text-rose-500">*</span>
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

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Ration Card Number
            </label>
            <input
              type="text"
              value={draft.rationCardNo}
              onChange={(e) => setField("rationCardNo", e.target.value.toUpperCase())}
              placeholder="e.g. WAP / FSC Card No."
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold uppercase"
            />
          </div>

          <div className="flex flex-col justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px]">
            <span className="font-semibold text-[var(--text-secondary)]">
              Aadhaar (Masked in UI/Exports)
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">
              {draft.aadhaarMasked || "Enter Aadhaar above"}
            </span>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Purpose / Reason for Certificate <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.purpose}
              onChange={(e) => setField("purpose", e.target.value)}
              placeholder="e.g. Education / Scholarship / Employment / Welfare Scheme"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div className="sm:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/60 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                9. Previously issued Caste Certificate by any officer?
              </span>
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
                {(["No", "Yes"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setField("previousCertIssued", opt)}
                    className={`rounded-md px-3 py-0.5 text-[11px] font-bold transition ${
                      draft.previousCertIssued === opt
                        ? "pill-nav-active shadow-2xs"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
            {draft.previousCertIssued === "Yes" && (
              <input
                type="text"
                value={draft.previousCertOfficer}
                onChange={(e) => setField("previousCertOfficer", e.target.value)}
                placeholder="Issuing officer designation & certificate no. (attach copy on left)"
                className="portal-input mt-2 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
              />
            )}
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
        badge={`${addressFilled}/3`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              House No. <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.houseNo}
              onChange={(e) => setField("houseNo", e.target.value)}
              placeholder="H.No / Plot No."
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Street / Ward <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.streetWard}
              onChange={(e) => setField("streetWard", e.target.value)}
              placeholder="Street / Colony / Ward"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Village / Town <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.villageTown}
              onChange={(e) => setField("villageTown", e.target.value)}
              placeholder="Village / Town"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>
        </div>
      </AccordionShell>

      {/* 4. Caste, Sub-Caste & Religion Details */}
      <AccordionShell
        id="caste"
        open={openSection === "caste"}
        onToggle={() => toggle("caste")}
        icon={<ScrollText className="h-4 w-4 text-indigo-500" />}
        title="4. Caste, Sub-Caste & Religion Details"
        required
        badge={`${casteFilled}/7`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Community / Category
            </label>
            <select
              value={draft.communityCategory}
              onChange={(e) => setField("communityCategory", e.target.value)}
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            >
              {COMMUNITY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              10. Requested Caste with Sub-Caste <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.requestedCasteSubCaste}
              onChange={(e) => setField("requestedCasteSubCaste", e.target.value)}
              placeholder="e.g. BC-B / Padmashali"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              11(a). Father&apos;s Caste (with Sub-Caste) <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.fatherCasteSubCaste}
              onChange={(e) => setField("fatherCasteSubCaste", e.target.value)}
              placeholder="Father's caste & sub-caste"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              11(b). Mother&apos;s Caste (with Sub-Caste) <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.motherCasteSubCaste}
              onChange={(e) => setField("motherCasteSubCaste", e.target.value)}
              placeholder="Mother's caste & sub-caste"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              12. Applicant&apos;s Religion <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.applicantReligion}
              onChange={(e) => setField("applicantReligion", e.target.value)}
              placeholder="e.g. Hindu / Christian / Muslim"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              13(a). Father&apos;s Religion
            </label>
            <input
              type="text"
              value={draft.fatherReligion}
              onChange={(e) => setField("fatherReligion", e.target.value)}
              placeholder="Father's religion"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              13(b). Mother&apos;s Religion
            </label>
            <input
              type="text"
              value={draft.motherReligion}
              onChange={(e) => setField("motherReligion", e.target.value)}
              placeholder="Mother's religion"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              14. Parentage / Birth Status <span className="text-rose-500">*</span>
            </label>
            <select
              value={draft.parentageStatus}
              onChange={(e) => setField("parentageStatus", e.target.value)}
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            >
              <option value="Naturally born to parents">
                Naturally born to parents
              </option>
              <option value="Adopted Son / Daughter">Adopted Son / Daughter</option>
              <option value="Son / Daughter (Natural)">Son / Daughter (Natural)</option>
            </select>
          </div>
        </div>
      </AccordionShell>

      {/* 5. Declaration & Statutory Notice */}
      <AccordionShell
        id="declaration"
        open={openSection === "declaration"}
        onToggle={() => toggle("declaration")}
        icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />}
        title="5. Declaration & Statutory Notice (Rule 10)"
        required
        badge={draft.declarationAccepted ? "Accepted" : "Pending"}
      >
        <div className="space-y-2.5">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={draft.declarationAccepted}
              onChange={(e) => setField("declarationAccepted", e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
            />
            <span>
              <strong className="text-[var(--text-primary)]">
                Statutory Declaration (Act 16 of 1993 · Rule 10):
              </strong>{" "}
              All particulars furnished in this application and supporting documents
              attached are true, correct, and genuine. I understand that if any
              information is found false or fabricated, I shall be liable for legal
              action under <strong>Rule 10 of Act 16 of 1993</strong>.
            </span>
          </label>
          <p className="text-[11px] text-[var(--text-muted)]">
            Page 2 of Form-2 contains read-only official endorsement templates (
            <strong>VRO report</strong>, <strong>MRI report</strong>, and{" "}
            <strong>Section Assistant / Deputy Tahsildar / Tahsildar</strong> approval
            blocks) reserved strictly for revenue officials.
          </p>
        </div>
      </AccordionShell>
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
        aria-controls={`cc-acc-${id}`}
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
          id={`cc-acc-${id}`}
          className="border-t px-4 py-3.5"
          style={{ borderColor: "var(--locker-divider)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
