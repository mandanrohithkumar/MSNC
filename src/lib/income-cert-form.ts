import { maskAadhaarRedacted } from "./ration-correction-form";
import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export type IncomeRelationPrefix = "S/o" | "D/o" | "W/o" | "H/o" | "F/o" | "C/o";

export const INCOME_RELATION_OPTIONS: IncomeRelationPrefix[] = [
  "S/o",
  "D/o",
  "W/o",
  "H/o",
  "F/o",
  "C/o",
];

export interface IncomeCertDraft {
  // 1. Header & Jurisdiction
  tahsildarMandal: string;
  tahsildarDistrict: string;
  dateDay: string;
  dateMonth: string;
  dateYearShort: string; // last 2 digits for "20__"

  // 2. Applicant Information
  applicantName: string;
  relationPrefix: IncomeRelationPrefix;
  relationName: string;
  gender: "" | "Male" | "Female";
  dateOfBirth: string;
  rationCardNo: string;
  mobileNo: string;
  aadhaarMasked: string;

  // 3. Address Details
  doorNo: string;
  localityLandmark: string;
  district: string;
  mandal: string;
  village: string;
  pinCode: string;

  // 4. Income Details (All Sources)
  incomeLandBuildings: string;
  businessType: string;
  incomeBusiness: string;
  incomeHusbandWife: string;
  dailyWageNote: string;
  incomeDailyWage: string;
  incomeOtherSources: string;

  // 5. Purpose & Declaration
  purpose: string;
  declarationAccepted: boolean;

  // Portal metadata
  signatureInk: SignatureInkColor;
  verificationNotes: string;
}

export interface IncomeCertVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

export function parseIncomeAmount(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function computeTotalIncome(draft: IncomeCertDraft): number {
  return (
    parseIncomeAmount(draft.incomeLandBuildings) +
    parseIncomeAmount(draft.incomeBusiness) +
    parseIncomeAmount(draft.incomeHusbandWife) +
    parseIncomeAmount(draft.incomeDailyWage) +
    parseIncomeAmount(draft.incomeOtherSources)
  );
}

export function formatRupeesPlain(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "";
  return amount.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

export function findApplicantSignatureDoc(
  docs: UploadedFileRef[]
): UploadedFileRef | undefined {
  return docs.find((d) => {
    const label = d.docLabel.toLowerCase();
    const name = d.fileName.toLowerCase();
    if (label.includes("parent") || name.includes("parent")) return false;
    return label.includes("signature") || name.includes("sign");
  });
}

export function findParentsSignatureDoc(
  docs: UploadedFileRef[]
): UploadedFileRef | undefined {
  return docs.find((d) => {
    const label = d.docLabel.toLowerCase();
    const name = d.fileName.toLowerCase();
    return (
      (label.includes("parent") && label.includes("signature")) ||
      (name.includes("parent") && name.includes("sign"))
    );
  });
}

export function findPassportPhotoDoc(
  docs: UploadedFileRef[]
): UploadedFileRef | undefined {
  return docs.find((d) => {
    const label = d.docLabel.toLowerCase();
    const isPhoto =
      label.includes("passport size photo") ||
      (label.includes("photo") && !label.includes("id"));
    if (!isPhoto) return false;
    return (
      d.mimeType.startsWith("image/") ||
      /\.(png|jpe?g|webp|gif|bmp)$/i.test(d.fileName)
    );
  });
}

export function buildInitialIncomeCertDraft(input: {
  user: UserAccount | null;
  fullName: string;
  phone: string;
  aadhaarDigits: string;
  district: string;
  mandal: string;
  village: string;
  town: string;
  street: string;
  pinCode: string;
  purpose?: string;
  notes: string;
}): IncomeCertDraft {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yy = String(now.getFullYear()).slice(-2);

  const localityDefault = [input.town.trim(), input.village.trim()]
    .filter(
      (v, idx, arr) =>
        Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
    )
    .join(", ");

  return {
    tahsildarMandal: input.mandal.trim(),
    tahsildarDistrict: input.district.trim(),
    dateDay: dd,
    dateMonth: mm,
    dateYearShort: yy,

    applicantName: input.fullName.trim(),
    relationPrefix: "S/o",
    relationName: "",
    gender: "",
    dateOfBirth: "",
    rationCardNo: "",
    mobileNo: input.phone.trim(),
    aadhaarMasked: maskAadhaarRedacted(input.aadhaarDigits),

    doorNo: input.street.trim(),
    localityLandmark: localityDefault,
    district: input.district.trim(),
    mandal: input.mandal.trim(),
    village: input.village.trim(),
    pinCode: input.pinCode.trim(),

    incomeLandBuildings: "",
    businessType: "",
    incomeBusiness: "",
    incomeHusbandWife: "",
    dailyWageNote: "",
    incomeDailyWage: "",
    incomeOtherSources: "",

    purpose: input.purpose?.trim() ?? "",
    declarationAccepted: true,

    signatureInk: "black",
    verificationNotes: input.notes.trim(),
  };
}

export function runIncomeCertVerification(
  draft: IncomeCertDraft,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): IncomeCertVerificationItem[] {
  const items: IncomeCertVerificationItem[] = [];

  const appReady = Boolean(
    draft.applicantName.trim() && draft.relationName.trim() && draft.dateOfBirth.trim()
  );
  items.push({
    id: "applicant",
    label: "Applicant & Relation",
    status: appReady ? "verified" : draft.applicantName.trim() ? "warning" : "mismatch",
    detail: appReady
      ? `${draft.applicantName.trim()} (${draft.relationPrefix} ${draft.relationName.trim()})`
      : "Fill Applicant Name, Relation name, and Date of Birth (*)",
  });

  const digits = draft.mobileNo.replace(/\D/g, "");
  const userDigits = (user?.phone ?? "").replace(/\D/g, "");
  items.push({
    id: "mobile",
    label: "Mobile & Masked Aadhaar",
    status:
      digits.length === 10
        ? userDigits.length === 10 && digits !== userDigits
          ? "warning"
          : "verified"
        : "mismatch",
    detail:
      digits.length === 10
        ? `${digits}${draft.aadhaarMasked ? ` · UID ${draft.aadhaarMasked}` : ""}`
        : "Enter a valid 10-digit mobile number",
  });

  const total = computeTotalIncome(draft);
  items.push({
    id: "income",
    label: "Total Annual Income",
    status: total > 0 ? "verified" : "warning",
    detail:
      total > 0
        ? `Auto-calculated: Rs. ${formatRupeesPlain(total)}`
        : "Enter income from at least one source",
  });

  items.push({
    id: "purpose",
    label: "Purpose & Declaration",
    status:
      draft.purpose.trim() && draft.declarationAccepted ? "verified" : "warning",
    detail: draft.purpose.trim()
      ? draft.declarationAccepted
        ? `Purpose: ${draft.purpose.trim()} · Declared`
        : "Confirm declaration checkbox before dispatch"
      : "Specify Purpose of Certificate",
  });

  const hasAppForm = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("application form")
  );
  const hasPhoto = Boolean(
    uploadedDocs.some((d) => d.docLabel.toLowerCase().includes("photo"))
  );
  const hasAddr = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("proof of address")
  );
  const hasId = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("proof of identity")
  );
  const hasInc = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("proof of income")
  );
  const missingDocs = [
    !hasAppForm && "Application Form",
    !hasPhoto && "Photo",
    !hasAddr && "Proof of Address",
    !hasId && "Proof of Identity",
    !hasInc && "Proof of Income",
  ].filter(Boolean) as string[];

  items.push({
    id: "docs",
    label: "Required Documents (5)",
    status: missingDocs.length === 0 ? "verified" : "warning",
    detail:
      missingDocs.length === 0
        ? "All 5 required document slots attached"
        : `Missing: ${missingDocs.join(", ")}`,
  });

  const hasAppSig = Boolean(findApplicantSignatureDoc(uploadedDocs));
  const hasParentsSig = Boolean(findParentsSignatureDoc(uploadedDocs));
  items.push({
    id: "signatures",
    label: "Applicant & Parents Signatures",
    status: hasAppSig && hasParentsSig ? "verified" : "warning",
    detail:
      hasAppSig && hasParentsSig
        ? "Both signatures attached & cleaned"
        : !hasAppSig && !hasParentsSig
          ? "Attach Applicant's & Parents signatures"
          : !hasAppSig
            ? "Missing Signature of the Applicant"
            : "Missing Parents Signature",
  });

  return items;
}
