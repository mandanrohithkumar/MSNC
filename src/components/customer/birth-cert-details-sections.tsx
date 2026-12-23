"use client";

import { useState } from "react";
import { AlertTriangle, ChevronDown, FileText, MapPin, Package, User } from "lucide-react";
import type { BirthCertDraft, PlaceOfBirthOption } from "@/lib/birth-cert-form";

type SectionId = "header" | "child" | "place" | "courier";

interface BirthCertDetailsSectionsProps {
  draft: BirthCertDraft;
  onChange: (updater: (prev: BirthCertDraft) => BirthCertDraft) => void;
  onSyncPhone?: (phoneDigits: string) => void;
}

export function BirthCertDetailsSections({
  draft,
  onChange,
  onSyncPhone,
}: BirthCertDetailsSectionsProps) {
  const [openSection, setOpenSection] = useState<SectionId | null>("child");

  const toggle = (id: SectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setField = <K extends keyof BirthCertDraft>(
    key: K,
    value: BirthCertDraft[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
    if (key === "telephoneNo" && onSyncPhone) {
      onSyncPhone(String(value).replace(/\D/g, "").slice(0, 10));
    }
  };

  const childFilled = [
    draft.dateOfBirth,
    draft.sex,
    draft.childNameMode === "not_included" ? "not_included" : draft.childName,
    draft.fatherName,
    draft.motherName,
  ].filter((v) => v.trim()).length;

  const placeFilled =
    (draft.placeOfBirthType === "a" && draft.hospitalName.trim()) ||
    (draft.placeOfBirthType === "b" && draft.houseAddress.trim()) ||
    (draft.placeOfBirthType === "c" && draft.otherPlace.trim())
      ? "Set"
      : "Empty";

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Birth Certificate Form Details (C&amp;DMA / Panchayats)
        </p>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Write in Capital Letters
        </span>
      </div>

      {/* 1. Header & Jurisdiction */}
      <AccordionShell
        id="header"
        open={openSection === "header"}
        onToggle={() => toggle("header")}
        icon={<FileText className="h-4 w-4 text-sky-500" />}
        title="1. Header & Jurisdiction"
        badge={draft.circleLocality.trim() ? "Filled" : "Required"}
      >
        <div>
          <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
            Circle / Locality <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={draft.circleLocality}
            onChange={(e) => setField("circleLocality", e.target.value.toUpperCase())}
            placeholder="e.g. CIRCLE 20, SERILINGAMPALLY / MADHAPUR"
            className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
          />
        </div>
      </AccordionShell>

      {/* 2. Child & Parent Details */}
      <AccordionShell
        id="child"
        open={openSection === "child"}
        onToggle={() => toggle("child")}
        icon={<User className="h-4 w-4 text-emerald-500" />}
        title="2. Child & Parent Details"
        required
        badge={`${childFilled}/5`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              Sex <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {(["Male", "Female", "Other"] as const).map((sex) => {
                const active = draft.sex === sex;
                return (
                  <button
                    key={sex}
                    type="button"
                    onClick={() => setField("sex", active ? "" : sex)}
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

          {/* Child Name (a) Registered vs (b) Not Included */}
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/45 p-3 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[var(--text-primary)]">
                3. Child Name <span className="text-rose-500">*</span>
              </span>
              <span className="text-[10px] font-semibold text-emerald-500">
                AUTO-CAPITALIZED
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  draft.childNameMode === "included"
                    ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]"
                }`}
              >
                <input
                  type="radio"
                  name="childNameMode"
                  checked={draft.childNameMode === "included"}
                  onChange={() => setField("childNameMode", "included")}
                  className="h-3.5 w-3.5 accent-orange-500"
                />
                <span>a) If Registered, mention Child Name</span>
              </label>

              <label
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  draft.childNameMode === "not_included"
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]"
                }`}
              >
                <input
                  type="radio"
                  name="childNameMode"
                  checked={draft.childNameMode === "not_included"}
                  onChange={() => setField("childNameMode", "not_included")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span>b) Child Name not included</span>
              </label>
            </div>

            {draft.childNameMode === "included" ? (
              <input
                type="text"
                value={draft.childName}
                onChange={(e) => setField("childName", e.target.value.toUpperCase())}
                placeholder="CHILD FULL NAME IN CAPITAL LETTERS"
                className="portal-input !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase tracking-wide"
              />
            ) : (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-700 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  If Child Name is not included, a{" "}
                  <strong>separate form must be filled by the Father and Mother of the child</strong>.
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Name of the Father <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.fatherName}
              onChange={(e) => setField("fatherName", e.target.value.toUpperCase())}
              placeholder="FATHER FULL NAME"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Name of the Mother <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={draft.motherName}
              onChange={(e) => setField("motherName", e.target.value.toUpperCase())}
              placeholder="MOTHER FULL NAME"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
            />
          </div>
        </div>
      </AccordionShell>

      {/* 3. Place of Birth */}
      <AccordionShell
        id="place"
        open={openSection === "place"}
        onToggle={() => toggle("place")}
        icon={<MapPin className="h-4 w-4 text-orange-500" />}
        title="3. Place of Birth (a / b / c)"
        required
        badge={placeFilled}
      >
        <div className="space-y-3">
          <p className="text-[11px] text-[var(--text-muted)]">
            Tick the appropriate entry <strong>a</strong>, <strong>b</strong>, or{" "}
            <strong>c</strong> below and provide the matching details.
          </p>

          <div className="space-y-2">
            {(
              [
                { id: "a", label: "a) Hospital / Institution Name" },
                { id: "b", label: "b) House Address" },
                { id: "c", label: "c) Other place" },
              ] as Array<{ id: Exclude<PlaceOfBirthOption, "">; label: string }>
            ).map((opt) => {
              const selected = draft.placeOfBirthType === opt.id;
              return (
                <div
                  key={opt.id}
                  className={`rounded-xl border p-2.5 transition ${
                    selected
                      ? "border-orange-500/50 bg-[var(--pill-active-bg)]/40"
                      : "border-[var(--border-subtle)] bg-[var(--bg-input)]/50"
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                    <input
                      type="radio"
                      name="placeOfBirthType"
                      checked={selected}
                      onChange={() => setField("placeOfBirthType", opt.id)}
                      className="h-3.5 w-3.5 accent-orange-500"
                    />
                    <span>{opt.label}</span>
                  </label>

                  {selected && (
                    <input
                      type="text"
                      value={
                        opt.id === "a"
                          ? draft.hospitalName
                          : opt.id === "b"
                            ? draft.houseAddress
                            : draft.otherPlace
                      }
                      onChange={(e) => {
                        const upper = e.target.value.toUpperCase();
                        if (opt.id === "a") setField("hospitalName", upper);
                        if (opt.id === "b") setField("houseAddress", upper);
                        if (opt.id === "c") setField("otherPlace", upper);
                      }}
                      placeholder={
                        opt.id === "a"
                          ? "HOSPITAL / INSTITUTION NAME & AREA"
                          : opt.id === "b"
                            ? "HOUSE NO, STREET, AREA"
                            : "SPECIFY LOCATION / LANDMARK"
                      }
                      className="portal-input mt-2 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </AccordionShell>

      {/* 4. Copies, Courier & Applicant Contact */}
      <AccordionShell
        id="courier"
        open={openSection === "courier"}
        onToggle={() => toggle("courier")}
        icon={<Package className="h-4 w-4 text-indigo-500" />}
        title="4. Copies, Courier & Applicant Contact"
        required
        badge={draft.wantCourier === "Yes" ? "Courier: Yes" : "Courier: No"}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Number of Copies Required <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={draft.copiesRequired}
                onChange={(e) =>
                  setField("copiesRequired", e.target.value.replace(/\D/g, "").slice(0, 2))
                }
                placeholder="e.g. 1"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Telephone No. <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={draft.telephoneNo}
                onChange={(e) =>
                  setField("telephoneNo", e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="10-digit telephone"
                className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Do you want the Birth Certificate by Courier?
            </span>
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
              {(["Yes", "No"] as const).map((opt) => {
                const active = draft.wantCourier === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setField("wantCourier", opt)}
                    className={`rounded-md px-3.5 py-1 text-xs font-bold transition ${
                      active
                        ? "pill-nav-active shadow-2xs"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          {draft.wantCourier === "Yes" && (
            <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Courier Recipient Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={draft.courierName}
                  onChange={(e) => setField("courierName", e.target.value.toUpperCase())}
                  placeholder="RECIPIENT FULL NAME"
                  className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Delivery Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={draft.courierAddress}
                  onChange={(e) => setField("courierAddress", e.target.value.toUpperCase())}
                  placeholder="HOUSE NO, STREET, AREA, CITY"
                  className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase"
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
                  value={draft.courierPinCode}
                  onChange={(e) =>
                    setField(
                      "courierPinCode",
                      e.target.value.replace(/\D/g, "").slice(0, 6)
                    )
                  }
                  placeholder="6-digit PIN"
                  className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-mono font-semibold"
                />
              </div>
            </div>
          )}

          <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
            <strong>Documents Required:</strong> Application Form{" "}
            <em>*(NOT MANDATORY FOR CITIZEN LOGIN)</em>.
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
        aria-controls={`bc-acc-${id}`}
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
          id={`bc-acc-${id}`}
          className="border-t px-4 py-3.5"
          style={{ borderColor: "var(--locker-divider)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
