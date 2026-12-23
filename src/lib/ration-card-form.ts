import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export interface RationCardMemberRow {
  name: string;
  gender: string;
  dob: string;
  motherName: string;
  fatherName: string;
  spouseName: string;
  optingCommodity: string;
  age: string;
  eid: string;
  uid: string;
  relationship: string;
}

export interface RationCardFormDraft {
  // Page 1 — Head of the Household Details
  cardType: "" | "APL" | "BPL" | "AAY" | "AAP";
  eid: string;
  uid: string;
  headName: string;
  headNameLocal: string;
  motherName: string;
  motherNameLocal: string;
  fatherName: string;
  fatherNameLocal: string;
  gender: "" | "Male" | "Female";
  spouseName: string;
  dob: string;
  age: string;

  // Professional Details
  occupation: string;
  annualIncome: string;

  // Gas Connection Details
  gasStatus: "" | "Deepam" | "Double" | "Single" | "No Cylinder";
  gasCompanyName: string;
  gasAgencyName: string;
  consumerNo: string;

  // Residence Address
  resDoorNo: string;
  resLocality: string;
  resDistrict: string;
  resMandal: string;
  resVillage: string;
  resPinCode: string;
  fpShopNo: string;

  // Permanent Address
  permDoorNo: string;
  permLocality: string;
  permDistrict: string;
  permMandal: string;
  permVillage: string;
  permPinCode: string;

  // Page 2 — Add Member Details
  addMemberChoice: "" | "YES" | "NO";
  members: RationCardMemberRow[];

  // Other Details & Informant Details
  oldRationCardNo: string;
  informantName: string;
  informantRelation: string;
  deliveryType: string;
  mobileNo: string;
  emailId: string;
  proofDocument: string;

  // Documents List checkboxes
  docMeesevaForm: boolean;
  docProof: boolean;
  docPhoto: boolean;

  // Signature ink selection ("black" default #111827 | "blue" #0f3d91)
  signatureInk: SignatureInkColor;

  // Verification / optional applicant notes (kept outside printed PDF geometry)
  verificationNotes: string;
}

export interface RationVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

function emptyMember(): RationCardMemberRow {
  return {
    name: "",
    gender: "",
    dob: "",
    motherName: "",
    fatherName: "",
    spouseName: "",
    optingCommodity: "",
    age: "",
    eid: "",
    uid: "",
    relationship: "",
  };
}

export interface BuildRationDraftInput {
  user: UserAccount | null;
  fullName: string;
  phone: string;
  email: string;
  aadhaarFormatted: string;
  stateName: string;
  district: string;
  mandal: string;
  village: string;
  town: string;
  pinCode: string;
  street: string;
  notes: string;
  rationType?: string;
  memberCount?: string;
  uploadedDocs: UploadedFileRef[];
}

export function buildInitialRationCardDraft(input: BuildRationDraftInput): RationCardFormDraft {
  const locality = [input.town.trim(), input.village.trim()]
    .filter((v, idx, arr) => Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx)
    .join(", ");

  const hasMeesevaForm = input.uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("meeseva application form")
  );
  const proofDocs = input.uploadedDocs.filter((d) => {
    const l = d.docLabel.toLowerCase();
    return (
      !l.includes("photo") &&
      !l.includes("signature") &&
      !l.includes("meeseva application form")
    );
  });
  const hasPhoto = input.uploadedDocs.some(
    (d) =>
      d.docLabel.toLowerCase().includes("photo") ||
      d.fileName.toLowerCase().includes("photo")
  );
  const hasProof = proofDocs.length > 0;
  const proofSummary = proofDocs
    .map((d) => d.docLabel)
    .slice(0, 3)
    .join(", ");

  const memberCountNum = Number.parseInt(input.memberCount ?? "0", 10);
  const isAddingMembers =
    (input.rationType ?? "").toLowerCase().includes("add") || memberCountNum > 1;

  const userGender =
    input.user?.gender === "Male" || input.user?.gender === "Female"
      ? input.user.gender
      : "";

  return {
    cardType: "BPL",
    eid: "",
    uid: input.aadhaarFormatted.trim(),
    headName: input.fullName.trim(),
    headNameLocal: "",
    motherName: "",
    motherNameLocal: "",
    fatherName: "",
    fatherNameLocal: "",
    gender: userGender,
    spouseName: "",
    dob: "",
    age: "",

    occupation: "",
    annualIncome: "",

    gasStatus: "",
    gasCompanyName: "",
    gasAgencyName: "",
    consumerNo: "",

    resDoorNo: input.street.trim(),
    resLocality: locality,
    resDistrict: input.district.trim(),
    resMandal: input.mandal.trim(),
    resVillage: input.village.trim(),
    resPinCode: input.pinCode.trim(),
    fpShopNo: "",

    permDoorNo: input.street.trim(),
    permLocality: locality,
    permDistrict: input.district.trim(),
    permMandal: input.mandal.trim(),
    permVillage: input.village.trim(),
    permPinCode: input.pinCode.trim(),

    addMemberChoice: isAddingMembers ? "YES" : "NO",
    members: Array.from({ length: 5 }, () => emptyMember()),

    oldRationCardNo: "",
    informantName: input.fullName.trim(),
    informantRelation: "Self",
    deliveryType: "Post / Center",
    mobileNo: input.phone.trim(),
    emailId: input.email.trim(),
    proofDocument: proofSummary,

    docMeesevaForm: hasMeesevaForm,
    docProof: hasProof,
    docPhoto: hasPhoto,

    signatureInk: "black",

    verificationNotes: input.notes.trim(),
  };
}

export function runRationCardVerification(
  draft: RationCardFormDraft,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): RationVerificationItem[] {
  const checks: RationVerificationItem[] = [];

  // 1. Name cross-check against session
  if (user?.name && draft.headName.trim()) {
    const match = user.name.trim().toLowerCase() === draft.headName.trim().toLowerCase();
    checks.push({
      id: "name",
      label: "Full Name",
      status: match ? "verified" : "mismatch",
      detail: match
        ? `Matches active session (${draft.headName.trim()})`
        : `Form "${draft.headName.trim()}" differs from session "${user.name.trim()}"`,
    });
  } else {
    checks.push({
      id: "name",
      label: "Full Name",
      status: draft.headName.trim() ? "verified" : "mismatch",
      detail: draft.headName.trim() ? "Populated on PDF form" : "Missing head of household name",
    });
  }

  // 2. Phone Number cross-check
  const draftDigits = draft.mobileNo.replace(/\D/g, "");
  const userDigits = (user?.phone ?? "").replace(/\D/g, "");
  if (draftDigits.length === 10 && userDigits.length === 10 && draftDigits !== userDigits) {
    checks.push({
      id: "phone",
      label: "Phone Number",
      status: "warning",
      detail: `Form mobile ${draftDigits} differs from session ${userDigits}`,
    });
  } else if (draftDigits.length === 10) {
    checks.push({
      id: "phone",
      label: "Phone Number",
      status: "verified",
      detail: `Verified 10-digit mobile (${draftDigits})`,
    });
  } else {
    checks.push({
      id: "phone",
      label: "Phone Number",
      status: "mismatch",
      detail: "Enter a valid 10-digit mobile number",
    });
  }

  // 3. Email ID cross-check
  if (user?.email && draft.emailId.trim()) {
    const match = user.email.trim().toLowerCase() === draft.emailId.trim().toLowerCase();
    checks.push({
      id: "email",
      label: "Email ID",
      status: match ? "verified" : "warning",
      detail: match
        ? `Matches session (${draft.emailId.trim()})`
        : `Form "${draft.emailId.trim()}" differs from session "${user.email.trim()}"`,
    });
  }

  // 4. UID / Aadhaar check
  const uidDigits = draft.uid.replace(/\D/g, "");
  checks.push({
    id: "uid",
    label: "UID / Aadhaar",
    status: uidDigits.length === 12 ? "verified" : "mismatch",
    detail:
      uidDigits.length === 12
        ? `12-digit UID auto-filled (${draft.uid})`
        : "UID must contain 12 digits",
  });

  // 5. Location / Address check
  const hasAddress = Boolean(
    draft.resDoorNo.trim() &&
      draft.resDistrict.trim() &&
      draft.resMandal.trim() &&
      draft.resVillage.trim() &&
      draft.resPinCode.replace(/\D/g, "").length === 6
  );
  checks.push({
    id: "address",
    label: "Location & PIN",
    status: hasAddress ? "verified" : "warning",
    detail: hasAddress
      ? `${draft.resLocality || draft.resVillage}, ${draft.resDistrict} - ${draft.resPinCode}`
      : "Complete Door No, Village/Town, District, Mandal, and 6-digit PIN",
  });

  // 6. Supporting Documents & PDF / 50 KB note
  const totalBytes = uploadedDocs.reduce((sum, d) => sum + (d.sizeBytes || 0), 0);
  const totalKb = Math.round(totalBytes / 1024);
  const nonPdfCount = uploadedDocs.filter(
    (d) =>
      !d.docLabel.toLowerCase().includes("photo") &&
      !d.docLabel.toLowerCase().includes("signature") &&
      !d.mimeType.toLowerCase().includes("pdf") &&
      !d.fileName.toLowerCase().endsWith(".pdf")
  ).length;

  if (uploadedDocs.length === 0) {
    checks.push({
      id: "docs",
      label: "Proof Documents",
      status: "warning",
      detail: "No supporting documents attached yet — MeeSeva PDF requires proof & photo",
    });
  } else if (totalKb > 50 || nonPdfCount > 0) {
    checks.push({
      id: "docs",
      label: "Proof Documents",
      status: "warning",
      detail: `${uploadedDocs.length} attached (${totalKb} KB total). Note: official portal limits PDF uploads to 50 KB${
        nonPdfCount > 0 ? ` (${nonPdfCount} non-PDF)` : ""
      }`,
    });
  } else {
    checks.push({
      id: "docs",
      label: "Proof Documents",
      status: "verified",
      detail: `${uploadedDocs.length} attached (${totalKb} KB total, PDF guideline met)`,
    });
  }

  return checks;
}

export function findSignatureDoc(uploadedDocs: UploadedFileRef[]): UploadedFileRef | null {
  return (
    uploadedDocs.find(
      (d) =>
        d.docLabel.toLowerCase().includes("signature") ||
        d.fileName.toLowerCase().includes("signature") ||
        d.fileName.toLowerCase().includes("sign")
    ) ?? null
  );
}
