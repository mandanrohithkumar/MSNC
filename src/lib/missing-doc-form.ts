import { maskAadhaarRedacted } from "./ration-correction-form";
import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export interface MissingDocDraft {
  // 1. Applicant's Detail
  firstName: string;
  surname: string;
  gender: "" | "Male" | "Female" | "Other";
  age: string;
  occupation: string;

  // 2. Father / Mother / Spouse Details
  relationship: "" | "Father" | "Mother" | "Spouse";
  relativeLastName: string;
  relativeFirstName: string;

  // 3. Address and Contact Details
  addressLine1: string;
  addressLine2: string;
  stateUt: string;
  district: string;
  city: string;
  pinCode: string;
  email: string;
  contactNumber: string;

  // 4. Service Details
  missingItem: string;
  districtCommissionerate: string;
  policeStation: string;
  serviceFee: string;
  reason: string;
  nearestLandmark: string;

  // Portal metadata (redacted Aadhaar, ink preference, owner note)
  aadhaarMasked: string;
  signatureInk: SignatureInkColor;
  verificationNotes: string;
}

export interface MissingDocVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

export function splitFullName(fullName: string): { firstName: string; surname: string } {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: parts[0] ?? "", surname: "" };
  }
  return {
    firstName: parts.slice(0, -1).join(" "),
    surname: parts[parts.length - 1],
  };
}

export function buildInitialMissingDocDraft(input: {
  user: UserAccount | null;
  fullName: string;
  phone: string;
  email: string;
  aadhaarDigits: string;
  stateName?: string;
  district: string;
  mandal: string;
  village: string;
  town: string;
  street: string;
  pinCode: string;
  servicePrice: number;
  notes: string;
}): MissingDocDraft {
  const { firstName, surname } = splitFullName(input.fullName);
  const localityLine = [input.town.trim(), input.village.trim(), input.mandal.trim()]
    .filter(
      (v, idx, arr) =>
        Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
    )
    .join(", ");

  return {
    firstName,
    surname,
    gender: "",
    age: "",
    occupation: "",

    relationship: "Father",
    relativeLastName: "",
    relativeFirstName: "",

    addressLine1: input.street.trim(),
    addressLine2: localityLine,
    stateUt: input.stateName?.trim() || "Telangana",
    district: input.district.trim(),
    city: input.town.trim() || input.village.trim(),
    pinCode: input.pinCode.trim(),
    email: input.email.trim(),
    contactNumber: input.phone.trim(),

    missingItem: "",
    districtCommissionerate: input.district.trim(),
    policeStation: "",
    serviceFee: `₹${input.servicePrice}`,
    reason: "",
    nearestLandmark: "",

    aadhaarMasked: maskAadhaarRedacted(input.aadhaarDigits),
    signatureInk: "black",
    verificationNotes: input.notes.trim(),
  };
}

export function runMissingDocVerification(
  draft: MissingDocDraft,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): MissingDocVerificationItem[] {
  const items: MissingDocVerificationItem[] = [];

  const hasName = Boolean(draft.firstName.trim());
  items.push({
    id: "applicant",
    label: "Applicant's Detail",
    status: hasName && draft.gender && draft.age.trim() ? "verified" : hasName ? "warning" : "mismatch",
    detail: hasName
      ? `${[draft.firstName.trim(), draft.surname.trim()].filter(Boolean).join(" ")}${
          draft.age.trim() ? ` · Age ${draft.age.trim()}` : " · Add age/gender/occupation"
        }`
      : "Enter applicant Name and Surname",
  });

  const relReady = Boolean(
    draft.relationship.trim() && draft.relativeFirstName.trim()
  );
  items.push({
    id: "relative",
    label: "Father / Mother / Spouse",
    status: relReady ? "verified" : "warning",
    detail: relReady
      ? `${draft.relationship}: ${[draft.relativeFirstName.trim(), draft.relativeLastName.trim()]
          .filter(Boolean)
          .join(" ")}`
      : "Provide relationship and relative's name",
  });

  const digits = draft.contactNumber.replace(/\D/g, "");
  const userDigits = (user?.phone ?? "").replace(/\D/g, "");
  items.push({
    id: "contact",
    label: "Contact Number",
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
          : `Verified 10-digit number (${digits})`
        : "Enter a valid 10-digit contact number",
  });

  const pinDigits = draft.pinCode.replace(/\D/g, "");
  items.push({
    id: "address",
    label: "Address & PIN Code",
    status:
      draft.addressLine1.trim() && draft.district.trim() && pinDigits.length === 6
        ? "verified"
        : "warning",
    detail:
      draft.addressLine1.trim() && pinDigits.length === 6
        ? `${draft.city || draft.district}, ${draft.stateUt} - ${pinDigits}`
        : "Verify Address Line 1, District, and 6-digit PIN Code",
  });

  const serviceOk = Boolean(
    draft.missingItem.trim() &&
      draft.districtCommissionerate.trim() &&
      draft.policeStation.trim()
  );
  items.push({
    id: "service",
    label: "Missing Item & Police Station",
    status: serviceOk ? "verified" : draft.missingItem.trim() ? "warning" : "mismatch",
    detail: serviceOk
      ? `${draft.missingItem.trim()} · ${draft.policeStation.trim()}`
      : "Enter Missing Document/Article, Commissionerate, and Police Station",
  });

  const hasSig = uploadedDocs.some(
    (d) =>
      d.docLabel.toLowerCase().includes("signature") ||
      d.fileName.toLowerCase().includes("sign")
  );
  items.push({
    id: "signature",
    label: "Signature & Service Fee",
    status: hasSig ? "verified" : "warning",
    detail: hasSig
      ? `Signature cleaned · Fee ${draft.serviceFee || "₹180"}`
      : `Attach Applicant's Signature · Fee ${draft.serviceFee || "₹180"}`,
  });

  return items;
}
