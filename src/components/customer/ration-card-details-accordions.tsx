"use client";

import { useRef, useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  FileText,
  Flame,
  FolderOpen,
  Home,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import type {
  RationCardFormDraft,
  RationCardMemberRow,
} from "@/lib/ration-card-form";

type AccordionId =
  | "head"
  | "professional"
  | "gas"
  | "address"
  | "members"
  | "other";

interface RationCardDetailsAccordionsProps {
  draft: RationCardFormDraft;
  onChange: (updater: (prev: RationCardFormDraft) => RationCardFormDraft) => void;
  sameAsResidence: boolean;
  onToggleSameAsResidence: (checked: boolean) => void;
  onSyncCoreField?: (
    key: "headName" | "uid" | "mobileNo" | "resDoorNo" | "resDistrict" | "resMandal" | "resVillage" | "resPinCode",
    value: string
  ) => void;
  attachedProofFileName?: string;
  onUploadProofDoc?: (file: File | undefined) => void;
  onOpenProofVault?: () => void;
}

const MEMBER_COLUMNS: Array<{
  key: keyof RationCardMemberRow;
  label: string;
  placeholder: string;
  width: string;
}> = [
  { key: "name", label: "Member Name", placeholder: "Full name", width: "min-w-[130px]" },
  { key: "gender", label: "Gender", placeholder: "Male/Female", width: "min-w-[92px]" },
  { key: "dob", label: "DOB (DD/MM/YYYY)", placeholder: "DD/MM/YYYY", width: "min-w-[116px]" },
  { key: "motherName", label: "Mother Name", placeholder: "Mother name", width: "min-w-[120px]" },
  { key: "fatherName", label: "Father Name", placeholder: "Father name", width: "min-w-[120px]" },
  { key: "spouseName", label: "Spouse Name", placeholder: "Spouse name", width: "min-w-[120px]" },
  { key: "optingCommodity", label: "Opting to Lift Commodity (True/False)", placeholder: "True / False", width: "min-w-[132px]" },
  { key: "age", label: "Age", placeholder: "Age", width: "min-w-[66px]" },
  { key: "eid", label: "EID", placeholder: "EID No.", width: "min-w-[115px]" },
  { key: "uid", label: "UID", placeholder: "12-digit UID", width: "min-w-[125px]" },
  { key: "relationship", label: "Relationship with Head of the Family", placeholder: "e.g. Spouse / Son", width: "min-w-[140px]" },
];

export function RationCardDetailsAccordions({
  draft,
  onChange,
  sameAsResidence,
  onToggleSameAsResidence,
  onSyncCoreField,
  attachedProofFileName,
  onUploadProofDoc,
  onOpenProofVault,
}: RationCardDetailsAccordionsProps) {
  const proofInputRef = useRef<HTMLInputElement | null>(null);
  const [openSection, setOpenSection] = useState<AccordionId | null>(null);

  const toggle = (id: AccordionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setField = <K extends keyof RationCardFormDraft>(
    key: K,
    value: RationCardFormDraft[K]
  ) => {
    onChange((prev) => {
      const next: RationCardFormDraft = { ...prev, [key]: value };
      if (sameAsResidence) {
        if (key === "resDoorNo") next.permDoorNo = String(value);
        if (key === "resLocality") next.permLocality = String(value);
        if (key === "resDistrict") next.permDistrict = String(value);
        if (key === "resMandal") next.permMandal = String(value);
        if (key === "resVillage") next.permVillage = String(value);
        if (key === "resPinCode") next.permPinCode = String(value);
      }
      return next;
    });

    if (
      onSyncCoreField &&
      (key === "headName" ||
        key === "uid" ||
        key === "mobileNo" ||
        key === "resDoorNo" ||
        key === "resDistrict" ||
        key === "resMandal" ||
        key === "resVillage" ||
        key === "resPinCode")
    ) {
      onSyncCoreField(key, String(value));
    }
  };

  const setMemberField = (
    rowIdx: number,
    col: keyof RationCardMemberRow,
    value: string
  ) => {
    onChange((prev) => ({
      ...prev,
      members: prev.members.map((row, idx) =>
        idx === rowIdx ? { ...row, [col]: value } : row
      ),
    }));
  };

  const countFilled = (values: string[]) =>
    values.filter((v) => v.trim().length > 0).length;

  const headCount = countFilled([
    draft.cardType,
    draft.eid,
    draft.headName,
    draft.headNameLocal,
    draft.uid,
    draft.motherName,
    draft.motherNameLocal,
    draft.fatherName,
    draft.fatherNameLocal,
    draft.gender,
    draft.spouseName,
    draft.dob,
    draft.age,
  ]);
  const profCount = countFilled([draft.occupation, draft.annualIncome]);
  const gasCount = countFilled([
    draft.gasStatus,
    draft.gasCompanyName,
    draft.consumerNo,
    draft.gasAgencyName,
  ]);
  const addrCount = countFilled([
    draft.resDoorNo,
    draft.resLocality,
    draft.resDistrict,
    draft.resMandal,
    draft.resVillage,
    draft.resPinCode,
    draft.fpShopNo,
    draft.permDoorNo,
    draft.permDistrict,
  ]);
  const activeMembers = draft.members.filter((m) => m.name.trim()).length;
  const otherCount = countFilled([
    draft.informantName,
    draft.informantRelation,
    draft.deliveryType,
    draft.mobileNo,
    draft.proofDocument,
  ]);

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Ration Card Application Details (6 Sections)
        </p>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Auto-syncs to PDF preview
        </span>
      </div>

      {/* 1. Head of the Household Details */}
      <AccordionShell
        id="head"
        open={openSection === "head"}
        onToggle={() => toggle("head")}
        icon={<UserCheck className="h-4 w-4 text-sky-500" />}
        title="1. Head of the Household Details"
        required
        badge={`${headCount}/13`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel text="Card Type" required />
            <div className="mt-1 flex flex-wrap gap-1.5">
              {(["APL", "BPL", "AAY", "AAP"] as const).map((type) => {
                const active = draft.cardType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setField("cardType", active ? "" : type)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-sky-500/40"
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          <InputField
            label="EID"
            required
            value={draft.eid}
            onChange={(v) => setField("eid", v)}
            placeholder="Enrolment ID (if any)"
          />
          <InputField
            label="UID (Aadhaar)"
            required
            value={draft.uid}
            onChange={(v) => setField("uid", v)}
            placeholder="XXXX XXXX XXXX"
            mono
          />
          <InputField
            label="Name of Head of the Family"
            required
            value={draft.headName}
            onChange={(v) => setField("headName", v)}
            placeholder="Full name in English"
          />
          <InputField
            label="Name in Local Language"
            required
            value={draft.headNameLocal}
            onChange={(v) => setField("headNameLocal", v)}
            placeholder="తెలుగులో పేరు"
          />
          <InputField
            label="Mother's Name"
            required
            value={draft.motherName}
            onChange={(v) => setField("motherName", v)}
            placeholder="Mother's full name"
          />
          <InputField
            label="Mother's Name (Local Language)"
            required
            value={draft.motherNameLocal}
            onChange={(v) => setField("motherNameLocal", v)}
            placeholder="తల్లి పేరు"
          />
          <InputField
            label="Father's Name"
            required
            value={draft.fatherName}
            onChange={(v) => setField("fatherName", v)}
            placeholder="Father's full name"
          />
          <InputField
            label="Father's Name (Local Language)"
            required
            value={draft.fatherNameLocal}
            onChange={(v) => setField("fatherNameLocal", v)}
            placeholder="తండ్రి పేరు"
          />

          <div>
            <FieldLabel text="Gender" required />
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              {(["Male", "Female"] as const).map((g) => {
                const active = draft.gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setField("gender", active ? "" : g)}
                    className={`rounded-lg border py-2 text-xs font-bold transition ${
                      active
                        ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-sky-500/40"
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          <InputField
            label="Spouse's Name"
            required
            value={draft.spouseName}
            onChange={(v) => setField("spouseName", v)}
            placeholder="Spouse name (or N/A)"
          />
          <InputField
            label="DOB"
            required
            value={draft.dob}
            onChange={(v) => setField("dob", v)}
            placeholder="DD/MM/YYYY"
          />
          <InputField
            label="Age"
            required
            value={draft.age}
            onChange={(v) => setField("age", v.replace(/\D/g, "").slice(0, 3))}
            placeholder="Years"
            mono
          />
        </div>
      </AccordionShell>

      {/* 2. Professional Details */}
      <AccordionShell
        id="professional"
        open={openSection === "professional"}
        onToggle={() => toggle("professional")}
        icon={<Briefcase className="h-4 w-4 text-emerald-500" />}
        title="2. Professional Details"
        required
        badge={`${profCount}/2`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputField
            label="Occupation"
            required
            value={draft.occupation}
            onChange={(v) => setField("occupation", v)}
            placeholder="e.g. Private Employee / Farmer"
          />
          <InputField
            label="Annual Income"
            required
            value={draft.annualIncome}
            onChange={(v) => setField("annualIncome", v)}
            placeholder="e.g. ₹1,50,000"
          />
        </div>
      </AccordionShell>

      {/* 3. Gas Connection Details */}
      <AccordionShell
        id="gas"
        open={openSection === "gas"}
        onToggle={() => toggle("gas")}
        icon={<Flame className="h-4 w-4 text-orange-500" />}
        title="3. Gas Connection Details"
        required
        badge={`${gasCount}/4`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel text="Gas Connection Status" required />
            <div className="mt-1 flex flex-wrap gap-1.5">
              {(["Deepam", "Double", "Single", "No Cylinder"] as const).map((st) => {
                const active = draft.gasStatus === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setField("gasStatus", active ? "" : st)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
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

          <InputField
            label="Gas Company Name"
            required
            value={draft.gasCompanyName}
            onChange={(v) => setField("gasCompanyName", v)}
            placeholder="HP / Indane / Bharat Gas"
          />
          <InputField
            label="Consumer No"
            required
            value={draft.consumerNo}
            onChange={(v) => setField("consumerNo", v)}
            placeholder="LPG Consumer Number"
            mono
          />
          <div className="sm:col-span-2">
            <InputField
              label="Gas Agency Name"
              required
              value={draft.gasAgencyName}
              onChange={(v) => setField("gasAgencyName", v)}
              placeholder="Authorized gas agency name"
            />
          </div>
        </div>
      </AccordionShell>

      {/* 4. Address Details */}
      <AccordionShell
        id="address"
        open={openSection === "address"}
        onToggle={() => toggle("address")}
        icon={<Home className="h-4 w-4 text-indigo-500" />}
        title="4. Address Details"
        required
        badge={`${addrCount}/9`}
      >
        <div className="space-y-4">
          {/* Residence Address */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-sky-500">
              Residence Address
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <InputField
                label="Door No"
                required
                value={draft.resDoorNo}
                onChange={(v) => setField("resDoorNo", v)}
                placeholder="H.No / Door No."
              />
              <InputField
                label="Locality / Landmark"
                required
                value={draft.resLocality}
                onChange={(v) => setField("resLocality", v)}
                placeholder="Town / Colony / Landmark"
              />
              <InputField
                label="District"
                required
                value={draft.resDistrict}
                onChange={(v) => setField("resDistrict", v)}
                placeholder="District"
              />
              <InputField
                label="Mandal"
                required
                value={draft.resMandal}
                onChange={(v) => setField("resMandal", v)}
                placeholder="Mandal"
              />
              <InputField
                label="Village / Ward"
                required
                value={draft.resVillage}
                onChange={(v) => setField("resVillage", v)}
                placeholder="Village / Ward"
              />
              <InputField
                label="Pin Code"
                required
                value={draft.resPinCode}
                onChange={(v) =>
                  setField("resPinCode", v.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="6-digit PIN"
                mono
              />
              <div className="sm:col-span-2">
                <InputField
                  label="FP Shop No"
                  required
                  value={draft.fpShopNo}
                  onChange={(v) => setField("fpShopNo", v)}
                  placeholder="Fair Price Shop Number"
                  mono
                />
              </div>
            </div>
          </div>

          {/* Permanent Address + Same as Residence Address toggle */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-500">
                Permanent Address
              </p>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                <input
                  type="checkbox"
                  checked={sameAsResidence}
                  onChange={(e) => onToggleSameAsResidence(e.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-500"
                />
                <span>Same as Residence Address</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <InputField
                label="Door No"
                required
                value={draft.permDoorNo}
                disabled={sameAsResidence}
                onChange={(v) => setField("permDoorNo", v)}
                placeholder="H.No / Door No."
              />
              <InputField
                label="Locality / Landmark"
                required
                value={draft.permLocality}
                disabled={sameAsResidence}
                onChange={(v) => setField("permLocality", v)}
                placeholder="Town / Colony / Landmark"
              />
              <InputField
                label="District"
                required
                value={draft.permDistrict}
                disabled={sameAsResidence}
                onChange={(v) => setField("permDistrict", v)}
                placeholder="District"
              />
              <InputField
                label="Mandal"
                required
                value={draft.permMandal}
                disabled={sameAsResidence}
                onChange={(v) => setField("permMandal", v)}
                placeholder="Mandal"
              />
              <InputField
                label="Village / Ward"
                required
                value={draft.permVillage}
                disabled={sameAsResidence}
                onChange={(v) => setField("permVillage", v)}
                placeholder="Village / Ward"
              />
              <InputField
                label="Pin Code"
                required
                value={draft.permPinCode}
                disabled={sameAsResidence}
                onChange={(v) =>
                  setField("permPinCode", v.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="6-digit PIN"
                mono
              />
            </div>
          </div>
        </div>
      </AccordionShell>

      {/* 5. Family Member Details (Optional / Conditional) */}
      <AccordionShell
        id="members"
        open={openSection === "members"}
        onToggle={() => toggle("members")}
        icon={<Users className="h-4 w-4 text-violet-500" />}
        title="5. Family Member Details (Optional)"
        badge={
          draft.addMemberChoice === "YES"
            ? `YES · ${activeMembers}`
            : draft.addMemberChoice === "NO"
              ? "NO"
              : "Set"
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Add Member Details?
            </span>
            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
              {(["YES", "NO"] as const).map((choice) => {
                const active = draft.addMemberChoice === choice;
                return (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setField("addMemberChoice", choice)}
                    className={`rounded-lg px-3.5 py-1 text-xs font-bold transition ${
                      active
                        ? "pill-nav-active shadow-2xs"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
          </div>

          {draft.addMemberChoice === "YES" ? (
            <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="bg-[var(--bg-elevated)] text-[10px] font-bold text-[var(--text-secondary)]">
                    <th className="sticky left-0 z-10 border-b border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-2 text-center">
                      #
                    </th>
                    {MEMBER_COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className={`${col.width} border-b border-r border-[var(--border-subtle)] px-2 py-2 leading-tight last:border-r-0`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {draft.members.map((row, rowIdx) => (
                    <tr
                      key={rowIdx}
                      className="border-b border-[var(--border-subtle)] last:border-b-0"
                    >
                      <td className="sticky left-0 z-10 border-r border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-2 py-1.5 text-center font-mono text-[10px] font-bold text-[var(--text-muted)]">
                        {rowIdx + 1}
                      </td>
                      {MEMBER_COLUMNS.map((col) => (
                        <td
                          key={col.key}
                          className="border-r border-[var(--border-subtle)] p-1 last:border-r-0"
                        >
                          <input
                            type="text"
                            value={row[col.key]}
                            onChange={(e) =>
                              setMemberField(rowIdx, col.key, e.target.value)
                            }
                            placeholder={col.placeholder}
                            className="h-7 w-full rounded-md border border-transparent bg-[var(--bg-input)] px-1.5 text-[11px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
              Toggle <strong>YES</strong> above to add family member rows to the PDF form.
            </p>
          )}
        </div>
      </AccordionShell>

      {/* 6. Other & Informant Details */}
      <AccordionShell
        id="other"
        open={openSection === "other"}
        onToggle={() => toggle("other")}
        icon={<FileText className="h-4 w-4 text-cyan-500" />}
        title="6. Other & Informant Details"
        badge={`${otherCount}/5`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <InputField
              label="Old Ration Card No. (if any)"
              value={draft.oldRationCardNo}
              onChange={(v) => setField("oldRationCardNo", v)}
              placeholder="Optional existing card number"
              mono
            />
          </div>
          <InputField
            label="Informant Name"
            required
            value={draft.informantName}
            onChange={(v) => setField("informantName", v)}
            placeholder="Applicant / Informant name"
          />
          <InputField
            label="Informant Relation"
            required
            value={draft.informantRelation}
            onChange={(v) => setField("informantRelation", v)}
            placeholder="e.g. Self / Spouse / Parent"
          />
          <InputField
            label="Delivery Type"
            required
            value={draft.deliveryType}
            onChange={(v) => setField("deliveryType", v)}
            placeholder="e.g. Post / Center"
          />
          <InputField
            label="Mobile No"
            required
            value={draft.mobileNo}
            onChange={(v) =>
              setField("mobileNo", v.replace(/\D/g, "").slice(0, 10))
            }
            placeholder="10-digit mobile number"
            mono
          />
          <div className="space-y-2 sm:col-span-2">
            <InputField
              label="Proof Document"
              required
              value={draft.proofDocument || attachedProofFileName || ""}
              onChange={(v) => setField("proofDocument", v)}
              placeholder="Upload a proof document below or enter document name"
            />
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
              <input
                ref={proofInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  onUploadProofDoc?.(file);
                  if (file) setField("proofDocument", file.name);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => proofInputRef.current?.click()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-sky-600"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{attachedProofFileName ? "Replace Proof Document" : "Upload Proof Document"}</span>
              </button>
              {onOpenProofVault && (
                <button
                  type="button"
                  onClick={onOpenProofVault}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-sky-500/40"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-sky-500" />
                  <span>Use from Vault</span>
                </button>
              )}
              {attachedProofFileName ? (
                <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{attachedProofFileName}</span>
                </span>
              ) : (
                <span className="text-[10.5px] text-[var(--text-muted)]">
                  PDF, JPG, PNG, WEBP · Max 5 MB
                </span>
              )}
            </div>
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
        aria-controls={`ration-acc-${id}`}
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
          id={`ration-acc-${id}`}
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
  disabled = false,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  mono?: boolean;
  disabled?: boolean;
}) {
  return (
    <div>
      <FieldLabel text={label} required={required} />
      <input
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold ${
          mono ? "font-mono" : ""
        } ${disabled ? "cursor-not-allowed opacity-70" : ""}`}
      />
    </div>
  );
}
