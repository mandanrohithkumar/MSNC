"use client";

import { useState } from "react";
import {
  Building2,
  ChevronDown,
  FileCheck2,
  MapPin,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { AADHAAR_REDACTED } from "@/lib/generic-cert-schema";
import {
  PAN_APPLICANT_STATUS_OPTIONS,
  PAN_INCOME_SOURCES,
  PAN_TITLE_OPTIONS,
  type Pan49aDraft,
  type PanApplicantStatus,
  type PanIncomeSourceKey,
  type PanTitle,
} from "@/lib/pan-49a-form";

type SectionId = "ao" | "name" | "parents" | "address" | "income";

interface Pan49aDetailsSectionsProps {
  draft: Pan49aDraft;
  onChange: (updater: (prev: Pan49aDraft) => Pan49aDraft) => void;
  onSyncCoreField?: (
    key: "mobileNo" | "emailId" | "resDoorNo" | "resPinCode",
    value: string
  ) => void;
}

export function Pan49aDetailsSections({
  draft,
  onChange,
  onSyncCoreField,
}: Pan49aDetailsSectionsProps) {
  const [openSection, setOpenSection] = useState<SectionId | null>("name");

  const toggle = (id: SectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setField = <K extends keyof Pan49aDraft>(key: K, value: Pan49aDraft[K]) => {
    onChange((prev) => ({ ...prev, [key]: value }));
    if (!onSyncCoreField) return;
    if (key === "mobileNo") {
      onSyncCoreField("mobileNo", String(value).replace(/\D/g, "").slice(0, 10));
    } else if (key === "emailId") {
      onSyncCoreField("emailId", String(value));
    } else if (key === "resDoorNo") {
      onSyncCoreField("resDoorNo", String(value));
    } else if (key === "resPinCode") {
      onSyncCoreField("resPinCode", String(value).replace(/\D/g, "").slice(0, 6));
    }
  };

  const toggleIncomeSource = (src: PanIncomeSourceKey) => {
    onChange((prev) => {
      const exists = prev.incomeSources.includes(src);
      let next = exists
        ? prev.incomeSources.filter((s) => s !== src)
        : [...prev.incomeSources, src];
      if (src === "noIncome" && !exists) next = ["noIncome"];
      else if (src !== "noIncome" && !exists) {
        next = next.filter((s) => s !== "noIncome");
      }
      return { ...prev, incomeSources: next };
    });
  };

  const aoFilled = [
    draft.aoAreaCode,
    draft.aoType,
    draft.aoRangeCode,
    draft.aoNo,
  ].filter((v) => v.trim()).length;

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Form No. 49A Details (Rule 114 · I.T. Rules, 1962)
        </p>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Expanded Name · No Initials
        </span>
      </div>

      {/* 1. Assessing Officer & Applicant Status */}
      <AccordionShell
        id="ao"
        open={openSection === "ao"}
        onToggle={() => toggle("ao")}
        icon={<Building2 className="h-4 w-4 text-sky-500" />}
        title="1. Assessing Officer (AO Code) & Applicant Status"
        badge={aoFilled > 0 ? `AO ${aoFilled}/4` : draft.applicantStatus}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Area Code
              </label>
              <input
                type="text"
                maxLength={3}
                value={draft.aoAreaCode}
                onChange={(e) => setField("aoAreaCode", e.target.value.toUpperCase())}
                placeholder="e.g. HYD"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2 !text-xs font-mono font-semibold uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                AO Type
              </label>
              <input
                type="text"
                maxLength={2}
                value={draft.aoType}
                onChange={(e) => setField("aoType", e.target.value.toUpperCase())}
                placeholder="e.g. W"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2 !text-xs font-mono font-semibold uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Range Code
              </label>
              <input
                type="text"
                maxLength={3}
                value={draft.aoRangeCode}
                onChange={(e) => setField("aoRangeCode", e.target.value.toUpperCase())}
                placeholder="e.g. 102"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2 !text-xs font-mono font-semibold uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                AO No.
              </label>
              <input
                type="text"
                maxLength={2}
                value={draft.aoNo}
                onChange={(e) => setField("aoNo", e.target.value.toUpperCase())}
                placeholder="e.g. 01"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2 !text-xs font-mono font-semibold uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                10. Status of Applicant <span className="text-rose-500">*</span>
              </label>
              <select
                value={draft.applicantStatus}
                onChange={(e) =>
                  setField("applicantStatus", e.target.value as PanApplicantStatus)
                }
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
              >
                {PAN_APPLICANT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                11. Registration No. (Companies / Firms / LLPs)
              </label>
              <input
                type="text"
                value={draft.registrationNo}
                onChange={(e) => setField("registrationNo", e.target.value.toUpperCase())}
                placeholder="If non-individual entity"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold uppercase"
              />
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 2. Name, Gender & Date of Birth */}
      <AccordionShell
        id="name"
        open={openSection === "name"}
        onToggle={() => toggle("name")}
        icon={<User className="h-4 w-4 text-emerald-500" />}
        title="2. Name, Gender & Date of Birth (Items 1–5)"
        required
        badge={draft.lastName.trim() ? "Filled" : "Required"}
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Title <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1 grid grid-cols-4 gap-1.5">
              {PAN_TITLE_OPTIONS.map((t) => {
                const active = draft.title === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setField("title", t)}
                    className={`h-9 rounded-lg border text-xs font-bold transition ${
                      active
                        ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Last Name / Surname <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={draft.lastName}
                onChange={(e) => setField("lastName", e.target.value.toUpperCase())}
                placeholder="No initials"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                First Name
              </label>
              <input
                type="text"
                value={draft.firstName}
                onChange={(e) => setField("firstName", e.target.value.toUpperCase())}
                placeholder="Expanded name"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Middle Name
              </label>
              <input
                type="text"
                value={draft.middleName}
                onChange={(e) => setField("middleName", e.target.value.toUpperCase())}
                placeholder="Optional"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              2. Name / Abbreviation to Print on PAN Card (max 25 chars)
            </label>
            <input
              type="text"
              maxLength={25}
              value={draft.printName}
              onChange={(e) => setField("printName", e.target.value.toUpperCase())}
              placeholder="EXACT NAME ON CARD"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold uppercase"
            />
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/50 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                3. Have you ever been known by any other name?
              </span>
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
                {(["No", "Yes"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setField("otherNameFlag", opt)}
                    className={`rounded-md px-3 py-0.5 text-[11px] font-bold transition ${
                      draft.otherNameFlag === opt
                        ? "pill-nav-active shadow-2xs"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
            {draft.otherNameFlag === "Yes" && (
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-4">
                <select
                  value={draft.otherTitle}
                  onChange={(e) => setField("otherTitle", e.target.value as PanTitle)}
                  className="portal-input !h-9 !rounded-lg !px-2 !text-xs font-semibold"
                >
                  {PAN_TITLE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={draft.otherLastName}
                  onChange={(e) => setField("otherLastName", e.target.value.toUpperCase())}
                  placeholder="Surname"
                  className="portal-input !h-9 !rounded-lg !px-2 !text-xs font-semibold uppercase"
                />
                <input
                  type="text"
                  value={draft.otherFirstName}
                  onChange={(e) => setField("otherFirstName", e.target.value.toUpperCase())}
                  placeholder="First Name"
                  className="portal-input !h-9 !rounded-lg !px-2 !text-xs font-semibold uppercase"
                />
                <input
                  type="text"
                  value={draft.otherMiddleName}
                  onChange={(e) => setField("otherMiddleName", e.target.value.toUpperCase())}
                  placeholder="Middle Name"
                  className="portal-input !h-9 !rounded-lg !px-2 !text-xs font-semibold uppercase"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                4. Gender (Individuals) <span className="text-rose-500">*</span>
              </label>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {(["Male", "Female", "Transgender"] as const).map((g) => {
                  const active = draft.gender === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setField("gender", active ? "" : g)}
                      className={`h-9 rounded-lg border px-1 text-[10.5px] font-bold transition ${
                        active
                          ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                5. Date of Birth / Incorporation (DD / MM / YYYY){" "}
                <span className="text-rose-500">*</span>
              </label>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={draft.dobDay}
                  onChange={(e) =>
                    setField("dobDay", e.target.value.replace(/\D/g, "").slice(0, 2))
                  }
                  placeholder="DD"
                  className="portal-input !h-9 w-14 !rounded-lg !px-2 text-center !text-xs font-mono font-semibold"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={draft.dobMonth}
                  onChange={(e) =>
                    setField("dobMonth", e.target.value.replace(/\D/g, "").slice(0, 2))
                  }
                  placeholder="MM"
                  className="portal-input !h-9 w-14 !rounded-lg !px-2 text-center !text-xs font-mono font-semibold"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={draft.dobYear}
                  onChange={(e) =>
                    setField("dobYear", e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  placeholder="YYYY"
                  className="portal-input !h-9 flex-1 !rounded-lg !px-2 text-center !text-xs font-mono font-semibold"
                />
              </div>
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 3. Parents Details */}
      <AccordionShell
        id="parents"
        open={openSection === "parents"}
        onToggle={() => toggle("parents")}
        icon={<Users className="h-4 w-4 text-indigo-500" />}
        title="3. Parents Details (Item 6 — Individuals)"
        required
        badge={`Print: ${draft.parentOnCard}`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/50 px-3 py-2">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Mother is a single parent &amp; apply with Mother&apos;s name only?
            </span>
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
              {(["No", "Yes"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange((prev) => ({
                      ...prev,
                      singleParentMother: opt,
                      parentOnCard: opt === "Yes" ? "Mother" : prev.parentOnCard,
                    }));
                  }}
                  className={`rounded-md px-3 py-0.5 text-[11px] font-bold transition ${
                    draft.singleParentMother === opt
                      ? "pill-nav-active shadow-2xs"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 text-[11px] font-bold text-[var(--text-secondary)]">
              Father&apos;s Name {draft.singleParentMother === "No" && <span className="text-rose-500">*</span>}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={draft.fatherLastName}
                onChange={(e) => setField("fatherLastName", e.target.value.toUpperCase())}
                placeholder="Last / Surname"
                className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
              <input
                type="text"
                value={draft.fatherFirstName}
                onChange={(e) => setField("fatherFirstName", e.target.value.toUpperCase())}
                placeholder="First Name"
                className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
              <input
                type="text"
                value={draft.fatherMiddleName}
                onChange={(e) => setField("fatherMiddleName", e.target.value.toUpperCase())}
                placeholder="Middle Name"
                className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
            </div>
          </div>

          <div>
            <p className="mb-1 text-[11px] font-bold text-[var(--text-secondary)]">
              Mother&apos;s Name {draft.singleParentMother === "Yes" && <span className="text-rose-500">*</span>}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={draft.motherLastName}
                onChange={(e) => setField("motherLastName", e.target.value.toUpperCase())}
                placeholder="Last / Surname"
                className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
              <input
                type="text"
                value={draft.motherFirstName}
                onChange={(e) => setField("motherFirstName", e.target.value.toUpperCase())}
                placeholder="First Name"
                className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
              <input
                type="text"
                value={draft.motherMiddleName}
                onChange={(e) => setField("motherMiddleName", e.target.value.toUpperCase())}
                placeholder="Middle Name"
                className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Name to print on PAN card:
            </span>
            <div className="inline-flex gap-1.5">
              {(["Father", "Mother"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setField("parentOnCard", p)}
                  className={`rounded-lg border px-3 py-1 text-[11px] font-bold transition ${
                    draft.parentOnCard === p
                      ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]"
                  }`}
                >
                  {p}&apos;s Name
                </button>
              ))}
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 4. Address, Communication & Contact Details */}
      <AccordionShell
        id="address"
        open={openSection === "address"}
        onToggle={() => toggle("address")}
        icon={<MapPin className="h-4 w-4 text-orange-500" />}
        title="4. Residence, Office & Contact Details (Items 7–9)"
        required
        badge={draft.commAddress}
      >
        <div className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Residence Address
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input type="text" value={draft.resDoorNo} onChange={(e) => setField("resDoorNo", e.target.value.toUpperCase())} placeholder="Flat / Room / Door / Block No." className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.resPremises} onChange={(e) => setField("resPremises", e.target.value.toUpperCase())} placeholder="Premises / Building / Village" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.resRoad} onChange={(e) => setField("resRoad", e.target.value.toUpperCase())} placeholder="Road / Street / Lane / Post Office" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.resArea} onChange={(e) => setField("resArea", e.target.value.toUpperCase())} placeholder="Area / Locality / Taluka" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.resCity} onChange={(e) => setField("resCity", e.target.value.toUpperCase())} placeholder="Town / City / District" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.resState} onChange={(e) => setField("resState", e.target.value.toUpperCase())} placeholder="State / Union Territory" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" inputMode="numeric" maxLength={6} value={draft.resPinCode} onChange={(e) => setField("resPinCode", e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Pincode / Zip Code" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-mono" />
            <input type="text" value={draft.resCountry} onChange={(e) => setField("resCountry", e.target.value.toUpperCase())} placeholder="Country" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
          </div>

          <p className="border-t border-[var(--border-subtle)] pt-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Office Address (Optional)
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input type="text" value={draft.offName} onChange={(e) => setField("offName", e.target.value.toUpperCase())} placeholder="Name of Office" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase sm:col-span-2" />
            <input type="text" value={draft.offDoorNo} onChange={(e) => setField("offDoorNo", e.target.value.toUpperCase())} placeholder="Flat / Room / Door / Block No." className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.offPremises} onChange={(e) => setField("offPremises", e.target.value.toUpperCase())} placeholder="Premises / Building / Village" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.offRoad} onChange={(e) => setField("offRoad", e.target.value.toUpperCase())} placeholder="Road / Street / Lane / Post Office" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.offArea} onChange={(e) => setField("offArea", e.target.value.toUpperCase())} placeholder="Area / Locality / Taluka" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.offCity} onChange={(e) => setField("offCity", e.target.value.toUpperCase())} placeholder="Town / City / District" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" value={draft.offState} onChange={(e) => setField("offState", e.target.value.toUpperCase())} placeholder="State / Union Territory" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
            <input type="text" inputMode="numeric" maxLength={6} value={draft.offPinCode} onChange={(e) => setField("offPinCode", e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Pincode / Zip Code" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-mono" />
            <input type="text" value={draft.offCountry} onChange={(e) => setField("offCountry", e.target.value.toUpperCase())} placeholder="Country" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              8. Address for Communication:
            </span>
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
              {(["Residence", "Office"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setField("commAddress", opt)}
                  className={`rounded-md px-3 py-1 text-[11px] font-bold transition ${
                    draft.commAddress === opt
                      ? "pill-nav-active shadow-2xs"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <input type="text" maxLength={3} value={draft.countryCode} onChange={(e) => setField("countryCode", e.target.value.replace(/\D/g, ""))} placeholder="CC (91)" className="portal-input !h-9 !rounded-lg !px-2 !text-xs font-mono" />
            <input type="text" maxLength={5} value={draft.stdCode} onChange={(e) => setField("stdCode", e.target.value.replace(/\D/g, ""))} placeholder="STD Code" className="portal-input !h-9 !rounded-lg !px-2 !text-xs font-mono" />
            <input type="tel" maxLength={10} value={draft.mobileNo} onChange={(e) => setField("mobileNo", e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="Mobile No." className="portal-input col-span-2 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold" />
            <input type="email" value={draft.emailId} onChange={(e) => setField("emailId", e.target.value)} placeholder="Email ID" className="portal-input col-span-2 !h-9 !rounded-lg !px-2.5 !text-xs sm:col-span-4" />
          </div>
        </div>
      </AccordionShell>

      {/* 5. Identity Ref (139AA), Income Source, RA & Declaration */}
      <AccordionShell
        id="income"
        open={openSection === "income"}
        onToggle={() => toggle("income")}
        icon={<FileCheck2 className="h-4 w-4 text-emerald-500" />}
        title="5. Sec 139AA, Income Source, RA & Declaration (12–16)"
        required
        badge={`${draft.incomeSources.length} src`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              12. Section 139AA Aadhaar (Masked)
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">
              {AADHAAR_REDACTED}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input type="text" value={draft.enrolmentId} onChange={(e) => setField("enrolmentId", e.target.value)} placeholder="Or Enrolment ID (if Aadhaar not allotted)" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-mono" />
            <input type="text" value={draft.nameAsPerAadhaar} onChange={(e) => setField("nameAsPerAadhaar", e.target.value.toUpperCase())} placeholder="Name as per Aadhaar / Enrolment ID" className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs uppercase" />
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              13. Source of Income (select applicable)
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {PAN_INCOME_SOURCES.map((src) => {
                const checked = draft.incomeSources.includes(src.key);
                return (
                  <label
                    key={src.key}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      checked
                        ? "border-emerald-500/50 bg-emerald-500/10 text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIncomeSource(src.key)}
                      className="h-3.5 w-3.5 accent-emerald-500"
                    />
                    <span>{src.label}</span>
                  </label>
                );
              })}
            </div>
            {draft.incomeSources.includes("business") && (
              <input
                type="text"
                maxLength={2}
                value={draft.businessCode}
                onChange={(e) =>
                  setField("businessCode", e.target.value.replace(/\D/g, "").slice(0, 2))
                }
                placeholder="Business / Profession 2-digit code"
                className="portal-input mt-2 !h-9 max-w-[240px] !rounded-lg !px-2.5 !text-xs font-mono"
              />
            )}
          </div>

          <p className="border-t border-[var(--border-subtle)] pt-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            14. Representative Assessee (RA — Optional)
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <select value={draft.raTitle} onChange={(e) => setField("raTitle", e.target.value as PanTitle)} className="portal-input !h-9 !rounded-lg !px-2 !text-xs">
              {PAN_TITLE_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <input type="text" value={draft.raLastName} onChange={(e) => setField("raLastName", e.target.value.toUpperCase())} placeholder="RA Surname" className="portal-input !h-9 !rounded-lg !px-2 !text-xs uppercase" />
            <input type="text" value={draft.raFirstName} onChange={(e) => setField("raFirstName", e.target.value.toUpperCase())} placeholder="RA First Name" className="portal-input !h-9 !rounded-lg !px-2 !text-xs uppercase" />
            <input type="text" value={draft.raMiddleName} onChange={(e) => setField("raMiddleName", e.target.value.toUpperCase())} placeholder="RA Middle" className="portal-input !h-9 !rounded-lg !px-2 !text-xs uppercase" />
            <input type="text" value={draft.raDoorNo} onChange={(e) => setField("raDoorNo", e.target.value.toUpperCase())} placeholder="RA Flat/Door No." className="portal-input sm:col-span-2 !h-9 !rounded-lg !px-2 !text-xs uppercase" />
            <input type="text" value={draft.raCity} onChange={(e) => setField("raCity", e.target.value.toUpperCase())} placeholder="RA Town / City / District" className="portal-input !h-9 !rounded-lg !px-2 !text-xs uppercase" />
            <input type="text" maxLength={6} value={draft.raPinCode} onChange={(e) => setField("raPinCode", e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="RA PIN" className="portal-input !h-9 !rounded-lg !px-2 !text-xs font-mono" />
          </div>

          <p className="border-t border-[var(--border-subtle)] pt-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            15–16. Proofs &amp; Declaration
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input type="text" value={draft.poiDoc} onChange={(e) => setField("poiDoc", e.target.value)} placeholder="POI document" className="portal-input !h-9 !rounded-lg !px-2 !text-xs" />
            <input type="text" value={draft.poaDoc} onChange={(e) => setField("poaDoc", e.target.value)} placeholder="POA document" className="portal-input !h-9 !rounded-lg !px-2 !text-xs" />
            <input type="text" value={draft.pobDoc} onChange={(e) => setField("pobDoc", e.target.value)} placeholder="POB document" className="portal-input !h-9 !rounded-lg !px-2 !text-xs" />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input type="text" value={draft.declName} onChange={(e) => setField("declName", e.target.value.toUpperCase())} placeholder="Declarant Name" className="portal-input !h-9 !rounded-lg !px-2 !text-xs uppercase" />
            <input type="text" value={draft.declCapacity} onChange={(e) => setField("declCapacity", e.target.value)} placeholder="Capacity (e.g. Himself / Herself)" className="portal-input !h-9 !rounded-lg !px-2 !text-xs" />
            <input type="text" value={draft.declPlace} onChange={(e) => setField("declPlace", e.target.value.toUpperCase())} placeholder="Place" className="portal-input !h-9 !rounded-lg !px-2 !text-xs uppercase" />
            <input type="text" inputMode="numeric" maxLength={8} value={draft.declDate} onChange={(e) => setField("declDate", e.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Date (DDMMYYYY)" className="portal-input !h-9 !rounded-lg !px-2 !text-xs font-mono" />
          </div>

          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-200">
            <strong>Statutory Notice (Read-Only):</strong> As per provisions of{" "}
            <strong>Section 272B of the Income Tax Act, 1961</strong>, a penalty of{" "}
            <strong>₹10,000</strong> can be levied on possession of more than one PAN.
          </div>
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
        aria-controls={`pan-acc-${id}`}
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
          id={`pan-acc-${id}`}
          className="border-t px-4 py-3.5"
          style={{ borderColor: "var(--locker-divider)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
