"use client";

import { useState } from "react";
import {
  CheckSquare,
  ChevronDown,
  FileText,
  Flame,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  maskAadhaarRedacted,
  type CorrectionAddMemberRow,
  type CorrectionGasCompany,
  type CorrectionGasStatus,
  type CorrectionModifyMemberRow,
  type CorrectionSocialStatus,
  type RationCorrectionDraft,
} from "@/lib/ration-correction-form";

type AccordionId =
  | "request"
  | "existing"
  | "addressGas"
  | "modify"
  | "add"
  | "informant";

interface RationCorrectionDetailsAccordionsProps {
  draft: RationCorrectionDraft;
  onChange: (updater: (prev: RationCorrectionDraft) => RationCorrectionDraft) => void;
  onSyncCoreField?: (
    key: "mobileNumber" | "houseNumber" | "district" | "mandal" | "villageWard" | "informantName",
    value: string
  ) => void;
}

export function RationCorrectionDetailsAccordions({
  draft,
  onChange,
  onSyncCoreField,
}: RationCorrectionDetailsAccordionsProps) {
  const [openSection, setOpenSection] = useState<AccordionId | null>("request");

  const toggle = (id: AccordionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setField = <K extends keyof RationCorrectionDraft>(
    key: K,
    value: RationCorrectionDraft[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
    if (
      onSyncCoreField &&
      (key === "mobileNumber" ||
        key === "houseNumber" ||
        key === "district" ||
        key === "mandal" ||
        key === "villageWard" ||
        key === "informantName")
    ) {
      onSyncCoreField(key, String(value));
    }
  };

  const setModifyCell = (
    idx: number,
    col: keyof CorrectionModifyMemberRow,
    value: string
  ) => {
    onChange((prev) => ({
      ...prev,
      modifyMembers: prev.modifyMembers.map((row, r) =>
        r === idx ? { ...row, [col]: value } : row
      ),
    }));
  };

  const setAddCell = (
    idx: number,
    col: keyof CorrectionAddMemberRow,
    value: string
  ) => {
    onChange((prev) => ({
      ...prev,
      addMembers: prev.addMembers.map((row, r) =>
        r === idx ? { ...row, [col]: value } : row
      ),
    }));
  };

  const selectedModCount = [
    draft.modAddressChange,
    draft.modMemberModification,
    draft.modMemberAddition,
    draft.modCardTypeChange,
  ].filter(Boolean).length;

  const existingCount = [
    draft.district,
    draft.mandal,
    draft.villageWard,
    draft.mobileNumber,
    draft.houseNumber,
    draft.localityLandmark,
    draft.religion,
    draft.socialStatus,
    draft.hofFatherSpouseName,
  ].filter((v) => v.trim()).length;

  const modifyFilledRows = draft.modifyMembers.filter((m) => m.name.trim()).length;
  const addFilledRows = draft.addMembers.filter(
    (m) => m.memberName.trim() || m.aadhaarNo.trim()
  ).length;
  const informantCount = [
    draft.informantName,
    draft.deliveryTypeManual ? "Manual" : "",
    draft.addressProofDocument,
  ].filter((v) => v.trim()).length;

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          FSC Correction Details (6 Sections)
        </p>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Auto-syncs to 3-page PDF
        </span>
      </div>

      {/* 1. Request & Modification Selection */}
      <AccordionShell
        id="request"
        open={openSection === "request"}
        onToggle={() => toggle("request")}
        icon={<CheckSquare className="h-4 w-4 text-sky-500" />}
        title="1. Request & Modification Selection"
        required
        badge={`${selectedModCount} Selected`}
      >
        <div className="space-y-3">
          <InputField
            label="FSC No"
            required
            value={draft.fscNo}
            onChange={(v) => setField("fscNo", v)}
            placeholder="Enter existing Food Security Card number"
            mono
          />

          <div>
            <FieldLabel text="Please check the modifications required" required />
            <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  { key: "modAddressChange", label: "Address Change" },
                  { key: "modMemberModification", label: "Member Details Modifications" },
                  { key: "modMemberAddition", label: "Member Addition" },
                  { key: "modCardTypeChange", label: "Card Type Change (Proof #4)" },
                ] as const
              ).map((item) => {
                const checked = draft[item.key];
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      checked
                        ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-sky-500/40"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => setField(item.key, e.target.checked)}
                      className="h-3.5 w-3.5 accent-orange-500"
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 2. Applicant & FSC Information (Existing Records) */}
      <AccordionShell
        id="existing"
        open={openSection === "existing"}
        onToggle={() => toggle("existing")}
        icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />}
        title="2. Applicant & FSC Information (Existing Records)"
        required
        badge={`${existingCount}/9`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputField
            label="District"
            required
            value={draft.district}
            onChange={(v) => setField("district", v)}
            placeholder="District"
          />
          <InputField
            label="Mandal"
            required
            value={draft.mandal}
            onChange={(v) => setField("mandal", v)}
            placeholder="Mandal"
          />
          <InputField
            label="Village / Ward"
            required
            value={draft.villageWard}
            onChange={(v) => setField("villageWard", v)}
            placeholder="Village / Ward"
          />
          <InputField
            label="SKS Form"
            value={draft.sksForm}
            onChange={(v) => setField("sksForm", v)}
            placeholder="Optional SKS Form number"
          />
          <InputField
            label="Mobile Number"
            required
            value={draft.mobileNumber}
            onChange={(v) =>
              setField("mobileNumber", v.replace(/\D/g, "").slice(0, 10))
            }
            placeholder="10-digit mobile number"
            mono
          />
          <InputField
            label="House Number"
            required
            value={draft.houseNumber}
            onChange={(v) => setField("houseNumber", v)}
            placeholder="H.No / Door No."
          />
          <div className="sm:col-span-2">
            <InputField
              label="Locality / Landmark / Colony"
              required
              value={draft.localityLandmark}
              onChange={(v) => setField("localityLandmark", v)}
              placeholder="Colony / Landmark"
            />
          </div>
          <InputField
            label="Religion"
            required
            value={draft.religion}
            onChange={(v) => setField("religion", v)}
            placeholder="e.g. Hindu / Muslim / Christian"
          />
          <InputField
            label="HOF Father / Spouse Name"
            required
            value={draft.hofFatherSpouseName}
            onChange={(v) => setField("hofFatherSpouseName", v)}
            placeholder="Head of family Father/Spouse"
          />
          <div className="sm:col-span-2">
            <FieldLabel text="Social Status" required />
            <div className="mt-1 flex flex-wrap gap-1.5">
              {(["General", "BC", "SC", "ST", "OTHERS"] as CorrectionSocialStatus[])
                .filter(Boolean)
                .map((st) => {
                  const active = draft.socialStatus === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setField("socialStatus", active ? "" : st)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-sky-500/40"
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 3. Address Change & Gas Connection Details */}
      <AccordionShell
        id="addressGas"
        open={openSection === "addressGas"}
        onToggle={() => toggle("addressGas")}
        icon={<Flame className="h-4 w-4 text-orange-500" />}
        title="3. Address Change & Gas Connection Details"
        badge={draft.modAddressChange ? "Active" : "Conditional"}
      >
        <div className="space-y-4">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FieldLabel text="If Gas Connection is available" />
              <YesNoToggle
                value={draft.hasGasConnection}
                onChange={(val) => setField("hasGasConnection", val)}
              />
            </div>

            {draft.hasGasConnection === "YES" && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/50 p-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldLabel text="Gas Connection Status" required />
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {(["Deepam", "Double", "Single", "No Cylinder"] as CorrectionGasStatus[])
                      .filter(Boolean)
                      .map((st) => {
                        const active = draft.gasStatus === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setField("gasStatus", active ? "" : st)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                              active
                                ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                                : "border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <FieldLabel text="Gas Company Name" required />
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {(["BPCL", "HPCL", "IBP", "IOCL", "NA"] as CorrectionGasCompany[])
                      .filter(Boolean)
                      .map((co) => {
                        const active = draft.gasCompany === co;
                        return (
                          <button
                            key={co}
                            type="button"
                            onClick={() => setField("gasCompany", active ? "" : co)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                              active
                                ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                                : "border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {co}
                          </button>
                        );
                      })}
                  </div>
                </div>

                <InputField
                  label="Consumer No"
                  required
                  value={draft.consumerNo}
                  onChange={(v) => setField("consumerNo", v)}
                  placeholder="Consumer number"
                  mono
                />
                <InputField
                  label="Gas Agency Name"
                  required
                  value={draft.gasAgencyName}
                  onChange={(v) => setField("gasAgencyName", v)}
                  placeholder="Agency name"
                />
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FieldLabel text="Wish to Change FP Shop No" />
              <YesNoToggle
                value={draft.changeFpShop}
                onChange={(val) => setField("changeFpShop", val)}
              />
            </div>

            {draft.changeFpShop === "YES" && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/50 p-3 sm:grid-cols-2">
                <InputField
                  label="Mandal to be changed"
                  required
                  value={draft.mandalToBeChanged}
                  onChange={(v) => setField("mandalToBeChanged", v)}
                  placeholder="New Mandal name"
                />
                <InputField
                  label="F.P Shop No"
                  required
                  value={draft.fpShopNo}
                  onChange={(v) => setField("fpShopNo", v)}
                  placeholder="New FP Shop No."
                  mono
                />
              </div>
            )}
          </div>
        </div>
      </AccordionShell>

      {/* 4. Member Details Modifications (Conditional) */}
      <AccordionShell
        id="modify"
        open={openSection === "modify"}
        onToggle={() => toggle("modify")}
        icon={<Users className="h-4 w-4 text-indigo-500" />}
        title="4. Member Details Modifications (Conditional)"
        badge={
          draft.modMemberModification
            ? `${modifyFilledRows}/3 Rows`
            : "Disabled"
        }
      >
        {!draft.modMemberModification ? (
          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
            Check <strong>Member Details Modifications</strong> in Section 1 to edit{" "}
            <strong>Member Name, Age, Gender, and Relation with Head</strong>.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              Here you can modify only <strong>Member Name</strong>, <strong>Age</strong>,{" "}
              <strong>Gender</strong>, and <strong>Relation with Head</strong>.
            </p>
            <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="bg-[var(--bg-elevated)] text-[10px] font-bold text-[var(--text-secondary)]">
                    <th className="border-b border-r border-[var(--border-subtle)] px-2 py-2 text-center">
                      #
                    </th>
                    <th className="min-w-[140px] border-b border-r border-[var(--border-subtle)] px-2 py-2">
                      Member Name
                    </th>
                    <th className="min-w-[68px] border-b border-r border-[var(--border-subtle)] px-2 py-2">
                      Age
                    </th>
                    <th className="min-w-[96px] border-b border-r border-[var(--border-subtle)] px-2 py-2">
                      Gender
                    </th>
                    <th className="min-w-[140px] border-b border-[var(--border-subtle)] px-2 py-2">
                      Relation with Head
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {draft.modifyMembers.map((row, idx) => (
                    <tr
                      key={idx}
                      className="border-b border-[var(--border-subtle)] last:border-b-0"
                    >
                      <td className="border-r border-[var(--border-subtle)] px-2 py-1.5 text-center font-mono text-[10px] font-bold text-[var(--text-muted)]">
                        {idx + 1}
                      </td>
                      <td className="border-r border-[var(--border-subtle)] p-1">
                        <input
                          value={row.name}
                          onChange={(e) => setModifyCell(idx, "name", e.target.value)}
                          placeholder="Member name"
                          className="h-7 w-full rounded bg-[var(--bg-input)] px-1.5 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-sky-500"
                        />
                      </td>
                      <td className="border-r border-[var(--border-subtle)] p-1">
                        <input
                          value={row.age}
                          onChange={(e) =>
                            setModifyCell(idx, "age", e.target.value.replace(/\D/g, "").slice(0, 3))
                          }
                          placeholder="Age"
                          className="h-7 w-full rounded bg-[var(--bg-input)] px-1.5 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-sky-500"
                        />
                      </td>
                      <td className="border-r border-[var(--border-subtle)] p-1">
                        <input
                          value={row.gender}
                          onChange={(e) => setModifyCell(idx, "gender", e.target.value)}
                          placeholder="Male/Female"
                          className="h-7 w-full rounded bg-[var(--bg-input)] px-1.5 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-sky-500"
                        />
                      </td>
                      <td className="p-1">
                        <input
                          value={row.relationWithHead}
                          onChange={(e) =>
                            setModifyCell(idx, "relationWithHead", e.target.value)
                          }
                          placeholder="Relation"
                          className="h-7 w-full rounded bg-[var(--bg-input)] px-1.5 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-sky-500"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </AccordionShell>

      {/* 5. Member Addition Details (Conditional) */}
      <AccordionShell
        id="add"
        open={openSection === "add"}
        onToggle={() => toggle("add")}
        icon={<UserPlus className="h-4 w-4 text-violet-500" />}
        title="5. Member Addition Details (Conditional)"
        badge={draft.modMemberAddition ? `${addFilledRows}/4 Rows` : "Disabled"}
      >
        {!draft.modMemberAddition ? (
          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
            Check <strong>Member Addition</strong> in Section 1 to enter new member details
            (Aadhaar numbers are automatically masked in PDF previews &amp; exports).
          </p>
        ) : (
          <div className="space-y-2.5">
            {draft.addMembers.map((row, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/50 p-2.5"
              >
                <div className="mb-2 flex items-center justify-between gap-2 text-[10.5px] font-bold text-[var(--text-secondary)]">
                  <span>Member #{idx + 1}</span>
                  {row.aadhaarNo && (
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-500">
                      PDF Masked: {maskAadhaarRedacted(row.aadhaarNo)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <InputField
                    label="Aadhaar No."
                    value={row.aadhaarNo}
                    onChange={(v) =>
                      setAddCell(idx, "aadhaarNo", v.replace(/\D/g, "").slice(0, 12))
                    }
                    placeholder="12-digit (masked in PDF)"
                    mono
                  />
                  <InputField
                    label="EID"
                    value={row.eid}
                    onChange={(v) => setAddCell(idx, "eid", v)}
                    placeholder="Enrolment ID"
                    mono
                  />
                  <InputField
                    label="Member Name"
                    value={row.memberName}
                    onChange={(v) => setAddCell(idx, "memberName", v)}
                    placeholder="Full name"
                  />
                  <InputField
                    label="SRDH Status"
                    value={row.srdhStatus}
                    onChange={(v) => setAddCell(idx, "srdhStatus", v)}
                    placeholder="e.g. Verified"
                  />
                  <InputField
                    label="Member Name as per Aadhaar"
                    value={row.nameAsPerAadhaar}
                    onChange={(v) => setAddCell(idx, "nameAsPerAadhaar", v)}
                    placeholder="Exact Aadhaar name"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <InputField
                      label="Age"
                      value={row.age}
                      onChange={(v) =>
                        setAddCell(idx, "age", v.replace(/\D/g, "").slice(0, 3))
                      }
                      placeholder="Age"
                      mono
                    />
                    <InputField
                      label="Gender"
                      value={row.gender}
                      onChange={(v) => setAddCell(idx, "gender", v)}
                      placeholder="M / F"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </AccordionShell>

      {/* 6. Informant Details */}
      <AccordionShell
        id="informant"
        open={openSection === "informant"}
        onToggle={() => toggle("informant")}
        icon={<FileText className="h-4 w-4 text-cyan-500" />}
        title="6. Informant Details"
        required
        badge={`${informantCount}/3`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputField
            label="Informant Name"
            required
            value={draft.informantName}
            onChange={(v) => setField("informantName", v)}
            placeholder="Informant full name"
          />
          <div>
            <FieldLabel text="Delivery Type" required />
            <label className="mt-1 flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-orange-500/45 bg-[var(--pill-active-bg)] px-3 text-xs font-bold text-[var(--pill-active-text)]">
              <input
                type="checkbox"
                checked={draft.deliveryTypeManual}
                onChange={(e) => setField("deliveryTypeManual", e.target.checked)}
                className="h-3.5 w-3.5 accent-orange-500"
              />
              <span>Manual</span>
            </label>
          </div>
          <div className="sm:col-span-2">
            <InputField
              label="Address Proof Document"
              required
              value={draft.addressProofDocument}
              onChange={(v) => setField("addressProofDocument", v)}
              placeholder="Auto-filled from uploaded proof"
            />
          </div>
        </div>
      </AccordionShell>
    </div>
  );
}

function YesNoToggle({
  value,
  onChange,
}: {
  value: "" | "YES" | "NO";
  onChange: (next: "" | "YES" | "NO") => void;
}) {
  return (
    <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
      {(["YES", "NO"] as const).map((opt) => {
        const active = value === opt;
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(active ? "" : opt)}
            className={`rounded-md px-3 py-1 text-[11px] font-bold transition ${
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
        aria-controls={`rc-corr-acc-${id}`}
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
          id={`rc-corr-acc-${id}`}
          className="border-t px-4 py-3.5"
          style={{ borderColor: "var(--locker-divider)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function FieldLabel({
  text,
  required = false,
}: {
  text: string;
  required?: boolean;
}) {
  return (
    <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
      {text}
      {required && <span className="ml-0.5 text-rose-500">*</span>}
    </label>
  );
}

function InputField({
  label,
  required = false,
  value,
  onChange,
  placeholder,
  mono = false,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <div>
      <FieldLabel text={label} required={required} />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold ${
          mono ? "font-mono" : ""
        }`}
      />
    </div>
  );
}
