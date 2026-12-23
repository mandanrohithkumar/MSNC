import { maskAadhaarRedacted } from "./ration-correction-form";
import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export interface CasteCertDraft {
  // 1. Header & Jurisdiction
  mandalOrDivision: string;
  district: string;
  declarationPlace: string;
  declarationDate: string;

  // 2. Applicant & Family Identity Details
  applicantName: string;
  gender: "" | "Female" | "Male";
  fatherOrHusbandName: string;
  motherName: string;
  dateOfBirth: string;
  aadhaarMasked: string;
  mobileNo: string;
  rationCardNo: string;
  purpose: string;
  previousCertIssued: "No" | "Yes";
  previousCertOfficer: string;

  // 3. Address Details
  houseNo: string;
  streetWard: string;
  villageTown: string;

  // 4. Caste, Sub-Caste & Religion Details
  communityCategory: string; // e.g. SC / BC-A..E / ST / OC
  requestedCasteSubCaste: string;
  fatherCasteSubCaste: string;
  motherCasteSubCaste: string;
  applicantReligion: string;
  fatherReligion: string;
  motherReligion: string;
  parentageStatus: string; // e.g. Naturally born to parents / Son / Daughter

  // 5. Declaration & Statutory Notice (Rule 10 under Act 16 of 1993)
  declarationAccepted: boolean;

  // Portal metadata
  signatureInk: SignatureInkColor;
  verificationNotes: string;
}

export interface CasteCertVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

export function findCasteApplicantSignatureDoc(
  docs: UploadedFileRef[]
): UploadedFileRef | undefined {
  return docs.find((d) => {
    const label = d.docLabel.toLowerCase();
    const name = d.fileName.toLowerCase();
    const isGuardian =
      label.includes("parent") ||
      label.includes("guardian") ||
      label.includes("father") ||
      label.includes("husband") ||
      name.includes("parent") ||
      name.includes("guardian");
    if (isGuardian) return false;
    return label.includes("signature") || name.includes("sign");
  });
}

export function findCasteGuardianSignatureDoc(
  docs: UploadedFileRef[]
): UploadedFileRef | undefined {
  return docs.find((d) => {
    const label = d.docLabel.toLowerCase();
    const name = d.fileName.toLowerCase();
    const hasGuardianWord =
      label.includes("parent") ||
      label.includes("guardian") ||
      label.includes("father") ||
      label.includes("husband") ||
      name.includes("parent") ||
      name.includes("guardian");
    const hasSigWord = label.includes("signature") || name.includes("sign");
    return hasGuardianWord && hasSigWord;
  });
}

export function buildInitialCasteCertDraft(input: {
  user: UserAccount | null;
  fullName: string;
  phone: string;
  aadhaarDigits: string;
  district: string;
  mandal: string;
  village: string;
  town: string;
  street: string;
  communityCategory?: string;
  subCaste?: string;
  notes: string;
}): CasteCertDraft {
  const today = new Date().toISOString().slice(0, 10);
  const placeDefault = input.town.trim() || input.village.trim() || input.mandal.trim();

  return {
    mandalOrDivision: input.mandal.trim(),
    district: input.district.trim(),
    declarationPlace: placeDefault,
    declarationDate: today,

    applicantName: input.fullName.trim(),
    gender: "",
    fatherOrHusbandName: "",
    motherName: "",
    dateOfBirth: "",
    aadhaarMasked: maskAadhaarRedacted(input.aadhaarDigits),
    mobileNo: input.phone.trim(),
    rationCardNo: "",
    purpose: "",
    previousCertIssued: "No",
    previousCertOfficer: "",

    houseNo: input.street.trim(),
    streetWard: input.village.trim(),
    villageTown: input.town.trim() || input.village.trim(),

    communityCategory: input.communityCategory?.trim() || "BC-A",
    requestedCasteSubCaste: input.subCaste?.trim() || "",
    fatherCasteSubCaste: "",
    motherCasteSubCaste: "",
    applicantReligion: "",
    fatherReligion: "",
    motherReligion: "",
    parentageStatus: "Naturally born to parents",

    declarationAccepted: true,

    signatureInk: "black",
    verificationNotes: input.notes.trim(),
  };
}

export function runCasteCertVerification(
  draft: CasteCertDraft,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): CasteCertVerificationItem[] {
  const items: CasteCertVerificationItem[] = [];

  const identityOk = Boolean(
    draft.applicantName.trim() &&
      draft.gender &&
      draft.fatherOrHusbandName.trim() &&
      draft.motherName.trim() &&
      draft.dateOfBirth.trim()
  );
  items.push({
    id: "identity",
    label: "Applicant & Parents",
    status: identityOk ? "verified" : draft.applicantName.trim() ? "warning" : "mismatch",
    detail: identityOk
      ? `${draft.applicantName.trim()} (${draft.gender}) · DOB ${draft.dateOfBirth}`
      : "Complete Applicant Name, Gender, Father/Husband, Mother & DOB",
  });

  const casteOk = Boolean(
    draft.requestedCasteSubCaste.trim() &&
      draft.fatherCasteSubCaste.trim() &&
      draft.applicantReligion.trim()
  );
  items.push({
    id: "caste",
    label: "Caste, Sub-Caste & Religion",
    status: casteOk ? "verified" : draft.requestedCasteSubCaste.trim() ? "warning" : "mismatch",
    detail: casteOk
      ? `${draft.requestedCasteSubCaste.trim()} · ${draft.applicantReligion.trim()}`
      : "Specify requested Caste/Sub-Caste, Father's Caste & Religion",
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

  items.push({
    id: "declaration",
    label: "Act 16 of 1993 · Rule 10",
    status:
      draft.declarationAccepted && draft.declarationPlace.trim() && draft.purpose.trim()
        ? "verified"
        : "warning",
    detail: draft.declarationAccepted
      ? `Place: ${draft.declarationPlace || "—"} · Purpose: ${draft.purpose || "Pending"}`
      : "Confirm Rule 10 / Act 16 of 1993 statutory declaration",
  });

  const hasProof = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("supporting proof")
  );
  const hasPrev = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("previously issued")
  );
  items.push({
    id: "docs",
    label: "Proof Documents",
    status: hasProof ? "verified" : "warning",
    detail: hasProof
      ? `Supporting proof attached${hasPrev ? " + Previous cert copy" : ""}`
      : "Attach Supporting Proof (Ration Card / Masked Aadhaar / Voter ID)",
  });

  const hasAppSig = Boolean(findCasteApplicantSignatureDoc(uploadedDocs));
  const hasGuardianSig = Boolean(findCasteGuardianSignatureDoc(uploadedDocs));
  items.push({
    id: "signatures",
    label: "Applicant & Guardian Sigs",
    status: hasAppSig && hasGuardianSig ? "verified" : "warning",
    detail:
      hasAppSig && hasGuardianSig
        ? "Both Form-2 declaration signatures ready"
        : !hasAppSig && !hasGuardianSig
          ? "Attach Applicant & Parent/Guardian signatures"
          : !hasAppSig
            ? "Missing Signature of the Applicant"
            : "Missing Parent/Guardian Signature",
  });

  return items;
}
