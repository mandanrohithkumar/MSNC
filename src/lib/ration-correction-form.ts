import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export interface CorrectionModifyMemberRow {
  name: string;
  age: string;
  gender: string;
  relationWithHead: string;
}

export interface CorrectionAddMemberRow {
  aadhaarNo: string;
  eid: string;
  memberName: string;
  srdhStatus: string;
  nameAsPerAadhaar: string;
  age: string;
  gender: string;
}

export type CorrectionSocialStatus = "" | "General" | "BC" | "SC" | "ST" | "OTHERS";
export type CorrectionGasStatus = "" | "Deepam" | "Double" | "No Cylinder" | "Single";
export type CorrectionGasCompany = "" | "BPCL" | "HPCL" | "IBP" | "IOCL" | "NA";

export interface RationCorrectionDraft {
  // Page 1 — Request Details
  fscNo: string;
  modAddressChange: boolean;
  modMemberModification: boolean;
  modMemberAddition: boolean;
  modCardTypeChange: boolean; // Links to Page 3 Document #4

  // Applicant Details
  district: string;
  mandal: string;
  villageWard: string;

  // FSC Information (As per Existing Records)
  sksForm: string;
  mobileNumber: string;
  houseNumber: string;
  localityLandmark: string;
  religion: string;
  socialStatus: CorrectionSocialStatus;
  hofFatherSpouseName: string;

  // For Address Change
  hasGasConnection: "" | "YES" | "NO";
  gasStatus: CorrectionGasStatus;
  gasCompany: CorrectionGasCompany;
  consumerNo: string;
  gasAgencyName: string;
  changeFpShop: "" | "YES" | "NO";
  mandalToBeChanged: string;
  fpShopNo: string;

  // Page 2 — For Member Details Modifications (3 rows)
  modifyMembers: CorrectionModifyMemberRow[];

  // Page 2 — For Member Addition (4 rows)
  addMembers: CorrectionAddMemberRow[];

  // Informant Details
  informantName: string;
  deliveryTypeManual: boolean;
  addressProofDocument: string;

  // Session / verification record fields
  headName: string;
  emailId: string;
  aadhaarMasked: string;
  signatureInk: SignatureInkColor;
  verificationNotes: string;
}

export interface CorrectionVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

export const CORRECTION_MAX_BYTES = 3 * 1024 * 1024; // 3 MB

export function maskAadhaarRedacted(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 4) {
    return `XXXX-XXXX-${digits.slice(-4)}`;
  }
  return digits ? "XXXX-XXXX-XXXX" : "";
}

function emptyModifyRow(): CorrectionModifyMemberRow {
  return { name: "", age: "", gender: "", relationWithHead: "" };
}

function emptyAddRow(): CorrectionAddMemberRow {
  return {
    aadhaarNo: "",
    eid: "",
    memberName: "",
    srdhStatus: "",
    nameAsPerAadhaar: "",
    age: "",
    gender: "",
  };
}

export interface BuildCorrectionDraftInput {
  user: UserAccount | null;
  fullName: string;
  phone: string;
  email: string;
  aadhaarDigits: string;
  district: string;
  mandal: string;
  village: string;
  street: string;
  notes: string;
  fscNumber?: string;
  uploadedDocs: UploadedFileRef[];
}

export function buildInitialRationCorrectionDraft(
  input: BuildCorrectionDraftInput
): RationCorrectionDraft {
  const proofDoc = input.uploadedDocs.find((d) =>
    d.docLabel.toLowerCase().includes("address change")
  );
  const altProof = input.uploadedDocs.find(
    (d) =>
      !d.docLabel.toLowerCase().includes("signature") &&
      !d.docLabel.toLowerCase().includes("photo") &&
      !d.docLabel.toLowerCase().includes("application form")
  );

  return {
    fscNo: (input.fscNumber ?? "").trim(),
    modAddressChange: false,
    modMemberModification: false,
    modMemberAddition: false,
    modCardTypeChange: false,

    district: input.district.trim(),
    mandal: input.mandal.trim(),
    villageWard: input.village.trim(),

    sksForm: "",
    mobileNumber: input.phone.trim(),
    houseNumber: input.street.trim(),
    localityLandmark: input.village.trim(),
    religion: "",
    socialStatus: "",
    hofFatherSpouseName: "",

    hasGasConnection: "",
    gasStatus: "",
    gasCompany: "",
    consumerNo: "",
    gasAgencyName: "",
    changeFpShop: "",
    mandalToBeChanged: "",
    fpShopNo: "",

    modifyMembers: Array.from({ length: 3 }, () => emptyModifyRow()),
    addMembers: Array.from({ length: 4 }, () => emptyAddRow()),

    informantName: input.fullName.trim(),
    deliveryTypeManual: true,
    addressProofDocument: proofDoc?.docLabel || altProof?.docLabel || "",

    headName: input.fullName.trim(),
    emailId: input.email.trim(),
    aadhaarMasked: maskAadhaarRedacted(input.aadhaarDigits),
    signatureInk: "black",
    verificationNotes: input.notes.trim(),
  };
}

export function runRationCorrectionVerification(
  draft: RationCorrectionDraft,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): CorrectionVerificationItem[] {
  const items: CorrectionVerificationItem[] = [];

  // 1. FSC Number
  items.push({
    id: "fsc",
    label: "FSC Number",
    status: draft.fscNo.trim().length >= 5 ? "verified" : "mismatch",
    detail:
      draft.fscNo.trim().length >= 5
        ? `FSC No: ${draft.fscNo.trim()}`
        : "Enter existing Food Security Card (FSC) number",
  });

  // 2. Selected modification types
  const selectedMods = [
    draft.modAddressChange && "Address Change",
    draft.modMemberModification && "Member Details Modifications",
    draft.modMemberAddition && "Member Addition",
    draft.modCardTypeChange && "Card Type Change",
  ].filter(Boolean) as string[];

  items.push({
    id: "mods",
    label: "Modifications",
    status: selectedMods.length > 0 ? "verified" : "warning",
    detail:
      selectedMods.length > 0
        ? selectedMods.join(", ")
        : "Check at least one modification type required",
  });

  // 3. Mobile Number vs Session
  const digits = draft.mobileNumber.replace(/\D/g, "");
  const userDigits = (user?.phone ?? "").replace(/\D/g, "");
  items.push({
    id: "mobile",
    label: "Mobile Number",
    status:
      digits.length === 10
        ? userDigits.length === 10 && digits !== userDigits
          ? "warning"
          : "verified"
        : "mismatch",
    detail:
      digits.length === 10
        ? userDigits.length === 10 && digits !== userDigits
          ? `Form ${digits} differs from session ${userDigits}`
          : `Verified 10-digit mobile (${digits})`
        : "Enter a valid 10-digit mobile number",
  });

  // 4. Masked Aadhaar / UID check
  items.push({
    id: "aadhaar",
    label: "UID (Masked)",
    status: draft.aadhaarMasked ? "verified" : "warning",
    detail: draft.aadhaarMasked
      ? `Redacted in exports as ${draft.aadhaarMasked}`
      : "No Aadhaar digits provided yet",
  });

  // 5. Location & Existing FSC Address
  const hasLoc = Boolean(
    draft.district.trim() && draft.mandal.trim() && draft.villageWard.trim() && draft.houseNumber.trim()
  );
  items.push({
    id: "location",
    label: "FSC Jurisdiction",
    status: hasLoc ? "verified" : "warning",
    detail: hasLoc
      ? `${draft.houseNumber}, ${draft.villageWard}, ${draft.district}`
      : "Complete House No, Village/Ward, Mandal, and District",
  });

  // 6. Upload rules: 3 MB total & PDF format only
  const totalBytes = uploadedDocs.reduce((sum, d) => sum + (d.sizeBytes || 0), 0);
  const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);
  const nonPdfDocs = uploadedDocs.filter((d) => {
    const l = d.docLabel.toLowerCase();
    if (l.includes("signature") || l.includes("photo")) return false;
    return (
      !d.mimeType.toLowerCase().includes("pdf") &&
      !d.fileName.toLowerCase().endsWith(".pdf")
    );
  });

  if (totalBytes > CORRECTION_MAX_BYTES) {
    items.push({
      id: "docs",
      label: "Upload Rules (3 MB)",
      status: "mismatch",
      detail: `${totalMb} MB total exceeds the 3 MB MeeSeva limit`,
    });
  } else if (nonPdfDocs.length > 0) {
    items.push({
      id: "docs",
      label: "Upload Rules (PDF)",
      status: "warning",
      detail: `${nonPdfDocs.length} document${nonPdfDocs.length === 1 ? " is" : "s are"} not PDF format`,
    });
  } else {
    items.push({
      id: "docs",
      label: "Upload Rules (3 MB)",
      status: uploadedDocs.length > 0 ? "verified" : "warning",
      detail:
        uploadedDocs.length > 0
          ? `${uploadedDocs.length} attached (${totalMb} MB / 3 MB PDF rule)`
          : "No supporting documents attached yet",
    });
  }

  return items;
}
