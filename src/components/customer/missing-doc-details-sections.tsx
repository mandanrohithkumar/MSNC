"use client";

import { useState } from "react";
import { ChevronDown, FileWarning, MapPin, User, Users } from "lucide-react";
import type { MissingDocDraft } from "@/lib/missing-doc-form";

type SectionId = "applicant" | "relative" | "address" | "service";

interface MissingDocDetailsSectionsProps {
  draft: MissingDocDraft;
  onChange: (updater: (prev: MissingDocDraft) => MissingDocDraft) => void;
  onSyncCoreField?: (
    key: "contactNumber" | "email" | "addressLine1" | "pinCode",
    value: string
  ) => void;
}

export function MissingDocDetailsSections({
  draft,
  onChange,
  onSyncCoreField,
}: MissingDocDetailsSectionsProps) {
  const [openSection, setOpenSection] = useState<SectionId | null>("applicant");

  const toggle = (id: SectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setField = <K extends keyof MissingDocDraft>(
    key: K,
    value: MissingDocDraft[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
    if (!onSyncCoreField) return;
    if (key === "contactNumber") {
      onSyncCoreField("contactNumber", String(value).replace(/\D/g, "").slice(0, 10));
    } else if (key === "email") {
      onSyncCoreField("email", String(value));
    } else if (key === "addressLine1") {
      onSyncCoreField("addressLine1", String(value));
    } else if (key === "pinCode") {
      onSyncCoreField("pinCode", String(value).replace(/\D/g, "").slice(0, 6));
    }
  };

  const applicantFilled = [
    draft.firstName,
    draft.surname,
    draft.gender,
    draft.age,
    draft.occupation,
  ].filter((v) => v.trim()).length;

  const relativeFilled = [
    draft.relationship,
    draft.relativeLastName,
    draft.relativeFirstName,
  ].filter((v) => v.trim()).length;

  const addressFilled = [
    draft.addressLine1,
    draft.addressLine2,
    draft.stateUt,
    draft.district,
    draft.city,
    draft.pinCode,
    draft.contactNumber,
    draft.email,
  ].filter((v) => v.trim()).length;

  const serviceFilled = [
    draft.missingItem,
    draft.districtCommissionerate,
    draft.policeStation,
    draft.nearestLandmark,
    draft.reason,
    draft.serviceFee,
  ].filter((v) => v.trim()).length;

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Missing Document File Form Details (MeeSeva / TS Police)
        </p>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Matches Official PDF Layout
        </span>
      </div>

      {/* 1. Applicant's Detail */}
      <AccordionShell
        id="applicant"
        open={openSection === "applicant"}
        onToggle={() => toggle("applicant")}
        icon={<User className="h-4 w-4 text-sky-500" />}
        title="1. Applicant's Detail"
        required
        badge={`${applicantFilled}/5`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.firstName}
              onChange={(e) => setField("firstName", e.target.value)}
              placeholder="Applicant first / given name"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Surname <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.surname}
              onChange={(e) => setField("surname", e.target.value)}
              placeholder="Family / last name"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Gender <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {(["Male", "Female", "Other"] as const).map((sex) => {
                const active = draft.gender === sex;
                return (
                  <button
                    key={sex}
                    type="button"
                    onClick={() => setField("gender", active ? "" : sex)}
                    className={`h-9 rounded-lg border text-[11px] font-bold transition ${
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Age <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={3}
                value={draft.age}
                onChange={(e) =>
                  setField("age", e.target.value.replace(/\D/g, "").slice(0, 3))
                }
                placeholder="e.g. 28"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Occupation <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={draft.occupation}
                onChange={(e) => setField("occupation", e.target.value)}
                placeholder="e.g. Student"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
              />
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 2. Father / Mother / Spouse Details */}
      <AccordionShell
        id="relative"
        open={openSection === "relative"}
        onToggle={() => toggle("relative")}
        icon={<Users className="h-4 w-4 text-emerald-500" />}
        title="2. Father / Mother / Spouse Details"
        required
        badge={`${relativeFilled}/3`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Relationship With Applicant <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {(["Father", "Mother", "Spouse"] as const).map((rel) => {
                const active = draft.relationship === rel;
                return (
                  <button
                    key={rel}
                    type="button"
                    onClick={() => setField("relationship", active ? "" : rel)}
                    className={`h-9 rounded-lg border text-xs font-bold transition ${
                      active
                        ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-sky-500/40"
                    }`}
                  >
                    {rel}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Relative&apos;s Last Name
            </label>
            <input
              type="text"
              value={draft.relativeLastName}
              onChange={(e) => setField("relativeLastName", e.target.value)}
              placeholder="Surname / last name"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Relative&apos;s First Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.relativeFirstName}
              onChange={(e) => setField("relativeFirstName", e.target.value)}
              placeholder="Given / first name"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>
        </div>
      </AccordionShell>

      {/* 3. Address and Contact Details */}
      <AccordionShell
        id="address"
        open={openSection === "address"}
        onToggle={() => toggle("address")}
        icon={<MapPin className="h-4 w-4 text-orange-500" />}
        title="3. Address and Contact Details"
        required
        badge={`${addressFilled}/8`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Address Line 1 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.addressLine1}
              onChange={(e) => setField("addressLine1", e.target.value)}
              placeholder="House No, Street, Colony"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Address Line 2
            </label>
            <input
              type="text"
              value={draft.addressLine2}
              onChange={(e) => setField("addressLine2", e.target.value)}
              placeholder="Town, Village, Mandal"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              State / UT <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.stateUt}
              onChange={(e) => setField("stateUt", e.target.value)}
              placeholder="Telangana"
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
              City <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.city}
              onChange={(e) => setField("city", e.target.value)}
              placeholder="City / Town"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Pin Code <span className="text-rose-500">*</span>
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

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Contact Number <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={draft.contactNumber}
              onChange={(e) =>
                setField("contactNumber", e.target.value.replace(/\D/g, "").slice(0, 10))
              }
              placeholder="10-digit mobile number"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Email Address (if any)
            </label>
            <input
              type="email"
              value={draft.email}
              onChange={(e) => setField("email", e.target.value)}
              placeholder="example@email.com"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>
        </div>
      </AccordionShell>

      {/* 4. Service Details */}
      <AccordionShell
        id="service"
        open={openSection === "service"}
        onToggle={() => toggle("service")}
        icon={<FileWarning className="h-4 w-4 text-indigo-500" />}
        title="4. Service Details"
        required
        badge={`${serviceFilled}/6`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Missing / Lost Document / Article <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.missingItem}
              onChange={(e) => setField("missingItem", e.target.value)}
              placeholder="e.g. SSC Memo / RC Card / Driving Licence / Passport"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              District / Commissionerate <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.districtCommissionerate}
              onChange={(e) => setField("districtCommissionerate", e.target.value)}
              placeholder="e.g. Cyberabad Commissionerate"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Police Station Jurisdiction Known <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.policeStation}
              onChange={(e) => setField("policeStation", e.target.value)}
              placeholder="e.g. Madhapur PS / Kukatpally PS"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Service Fee
            </label>
            <input
              type="text"
              value={draft.serviceFee}
              onChange={(e) => setField("serviceFee", e.target.value)}
              placeholder="₹180"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Nearest Landmark / Area Description
            </label>
            <input
              type="text"
              value={draft.nearestLandmark}
              onChange={(e) => setField("nearestLandmark", e.target.value)}
              placeholder="e.g. Near Metro Station / Bus Stop"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Reason for missing document / article <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={draft.reason}
              onChange={(e) => setField("reason", e.target.value)}
              placeholder="Briefly describe how, where, and approximately when the document/article was lost..."
              className="portal-input mt-1 resize-none !rounded-lg !px-2.5 !py-2 !text-xs font-medium"
            />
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
        aria-controls={`md-acc-${id}`}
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
          id={`md-acc-${id}`}
          className="border-t px-4 py-3.5"
          style={{ borderColor: "var(--locker-divider)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
