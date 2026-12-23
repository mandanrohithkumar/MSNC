"use client";

import { useState } from "react";
import { ChevronDown, FileText, MapPin, Package, User } from "lucide-react";
import type { DeathCertDraft, PlaceOfDeathOption } from "@/lib/death-cert-form";

type SectionId = "header" | "deceased" | "place" | "courier";

interface DeathCertDetailsSectionsProps {
  draft: DeathCertDraft;
  onChange: (updater: (prev: DeathCertDraft) => DeathCertDraft) => void;
  onSyncPhone?: (phoneDigits: string) => void;
}

export function DeathCertDetailsSections({
  draft,
  onChange,
  onSyncPhone,
}: DeathCertDetailsSectionsProps) {
  const [openSection, setOpenSection] = useState<SectionId | null>("deceased");

  const toggle = (id: SectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setField = <K extends keyof DeathCertDraft>(
    key: K,
    value: DeathCertDraft[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
    if (key === "telephoneNo" && onSyncPhone) {
      onSyncPhone(String(value).replace(/\D/g, "").slice(0, 10));
    }
  };

  const deceasedFilled = [
    draft.dateOfDeath,
    draft.deceasedName,
    draft.sexOfDeceased,
    draft.fatherName,
    draft.motherName,
  ].filter((v) => v.trim()).length;

  const placeFilled =
    (draft.placeOfDeathType === "a" && draft.hospitalName.trim()) ||
    (draft.placeOfDeathType === "b" && draft.houseAddress.trim()) ||
    (draft.placeOfDeathType === "c" && draft.otherPlace.trim())
      ? "Set"
      : "Empty";

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Death Certificate Form Details (GHMC / MeeSeva)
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

      {/* 2. Deceased Details */}
      <AccordionShell
        id="deceased"
        open={openSection === "deceased"}
        onToggle={() => toggle("deceased")}
        icon={<User className="h-4 w-4 text-emerald-500" />}
        title="2. Deceased Details"
        required
        badge={`${deceasedFilled}/5`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Date of Death <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={draft.dateOfDeath}
              onChange={(e) => setField("dateOfDeath", e.target.value)}
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Sex of the Deceased <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {(["Male", "Female", "Other"] as const).map((sex) => {
                const active = draft.sexOfDeceased === sex;
                return (
                  <button
                    key={sex}
                    type="button"
                    onClick={() => setField("sexOfDeceased", active ? "" : sex)}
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

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Name of the Deceased <span className="text-rose-500">*</span>
              </label>
              <span className="text-[10px] font-semibold text-emerald-500">
                AUTO-CAPITALIZED
              </span>
            </div>
            <input
              type="text"
              value={draft.deceasedName}
              onChange={(e) => setField("deceasedName", e.target.value.toUpperCase())}
              placeholder="FULL NAME IN CAPITAL LETTERS"
              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold uppercase tracking-wide"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Name of the Father of the Deceased <span className="text-rose-500">*</span>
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

      {/* 3. Place of Death */}
      <AccordionShell
        id="place"
        open={openSection === "place"}
        onToggle={() => toggle("place")}
        icon={<MapPin className="h-4 w-4 text-orange-500" />}
        title="3. Place of Death (a / b / c)"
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
                { id: "c", label: "c) Other place (location)" },
              ] as Array<{ id: Exclude<PlaceOfDeathOption, "">; label: string }>
            ).map((opt) => {
              const selected = draft.placeOfDeathType === opt.id;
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
                      name="placeOfDeathType"
                      checked={selected}
                      onChange={() => setField("placeOfDeathType", opt.id)}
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
              Do you want the Death Certificate by Courier?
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
        aria-controls={`dc-acc-${id}`}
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
          id={`dc-acc-${id}`}
          className="border-t px-4 py-3.5"
          style={{ borderColor: "var(--locker-divider)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
