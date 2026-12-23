import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export type PlaceOfDeathOption = "" | "a" | "b" | "c";

export interface DeathCertDraft {
  circleLocality: string;
  dateOfDeath: string;
  deceasedName: string; // auto-uppercase enforced
  sexOfDeceased: "" | "Male" | "Female" | "Other";
  fatherName: string;
  motherName: string;

  placeOfDeathType: PlaceOfDeathOption;
  hospitalName: string;
  houseAddress: string;
  otherPlace: string;

  copiesRequired: string;
  wantCourier: "" | "Yes" | "No";
  courierName: string;
  courierAddress: string;
  courierPinCode: string;

  telephoneNo: string;
  applicantName: string;
  applicantEmail: string;
  aadhaarMasked: string;
  signatureInk: SignatureInkColor;
  verificationNotes: string;
}

export interface DeathCertVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

export function buildInitialDeathCertDraft(input: {
  user: UserAccount | null;
  fullName: string;
  phone: string;
  email: string;
  aadhaarDigits: string;
  district: string;
  village: string;
  town: string;
  street: string;
  pinCode: string;
  notes: string;
}): DeathCertDraft {
  const circleDefault = [input.town.trim(), input.village.trim()]
    .filter(
      (v, idx, arr) =>
        Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
    )
    .join(", ");

  const defaultAddr = [input.street.trim(), circleDefault, input.district.trim()]
    .filter(Boolean)
    .join(", ");

  const masked =
    input.aadhaarDigits.length >= 4
      ? `XXXX-XXXX-${input.aadhaarDigits.slice(-4)}`
      : "";

  return {
    circleLocality: circleDefault.toUpperCase(),
    dateOfDeath: "",
    deceasedName: "",
    sexOfDeceased: "",
    fatherName: "",
    motherName: "",

    placeOfDeathType: "a",
    hospitalName: "",
    houseAddress: "",
    otherPlace: "",

    copiesRequired: "1",
    wantCourier: "No",
    courierName: input.fullName.trim().toUpperCase(),
    courierAddress: defaultAddr.toUpperCase(),
    courierPinCode: input.pinCode.trim(),

    telephoneNo: input.phone.trim(),
    applicantName: input.fullName.trim(),
    applicantEmail: input.email.trim(),
    aadhaarMasked: masked,
    signatureInk: "black",
    verificationNotes: input.notes.trim(),
  };
}

export function runDeathCertVerification(
  draft: DeathCertDraft,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): DeathCertVerificationItem[] {
  const items: DeathCertVerificationItem[] = [];

  items.push({
    id: "deceased",
    label: "Deceased Name",
    status: draft.deceasedName.trim() ? "verified" : "mismatch",
    detail: draft.deceasedName.trim()
      ? `CAPITALIZED: ${draft.deceasedName.trim()}`
      : "Enter the deceased person's full name in capital letters",
  });

  items.push({
    id: "dod",
    label: "Date of Death",
    status: draft.dateOfDeath.trim() ? "verified" : "mismatch",
    detail: draft.dateOfDeath.trim()
      ? `Recorded: ${draft.dateOfDeath.trim()}`
      : "Specify date of death",
  });

  const placeFilled =
    (draft.placeOfDeathType === "a" && Boolean(draft.hospitalName.trim())) ||
    (draft.placeOfDeathType === "b" && Boolean(draft.houseAddress.trim())) ||
    (draft.placeOfDeathType === "c" && Boolean(draft.otherPlace.trim()));

  items.push({
    id: "place",
    label: "Place of Death",
    status: placeFilled ? "verified" : "warning",
    detail: placeFilled
      ? `Entry (${draft.placeOfDeathType}) filled`
      : "Select a, b, or c and enter the matching location/address",
  });

  const digits = draft.telephoneNo.replace(/\D/g, "");
  const userDigits = (user?.phone ?? "").replace(/\D/g, "");
  items.push({
    id: "phone",
    label: "Telephone No.",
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
        : "Enter a valid 10-digit telephone number",
  });

  if (draft.wantCourier === "Yes") {
    const courierOk = Boolean(
      draft.courierName.trim() &&
        draft.courierAddress.trim() &&
        draft.courierPinCode.replace(/\D/g, "").length === 6
    );
    items.push({
      id: "courier",
      label: "Courier Delivery",
      status: courierOk ? "verified" : "mismatch",
      detail: courierOk
        ? `PIN ${draft.courierPinCode} ready for dispatch`
        : "Complete courier Name, Address, and 6-digit PIN Code",
    });
  } else {
    items.push({
      id: "courier",
      label: "Courier Delivery",
      status: "verified",
      detail: "Center / Counter pickup selected (Courier: No)",
    });
  }

  const hasSig = uploadedDocs.some(
    (d) =>
      d.docLabel.toLowerCase().includes("signature") ||
      d.fileName.toLowerCase().includes("sign")
  );
  items.push({
    id: "ghmc",
    label: "GHMC & Signature",
    status: hasSig ? "verified" : "warning",
    detail: hasSig
      ? "Signature attached · Subject to GHMC registration records"
      : "Attach applicant signature · Subject to GHMC records",
  });

  return items;
}
