import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export type PlaceOfBirthOption = "" | "a" | "b" | "c";
export type ChildNameMode = "included" | "not_included";

export interface BirthCertDraft {
  circleLocality: string;
  dateOfBirth: string;
  sex: "" | "Male" | "Female" | "Other";
  childNameMode: ChildNameMode;
  childName: string; // auto-uppercase enforced
  fatherName: string;
  motherName: string;

  placeOfBirthType: PlaceOfBirthOption;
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

export interface BirthCertVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

export function buildInitialBirthCertDraft(input: {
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
}): BirthCertDraft {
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
    dateOfBirth: "",
    sex: "",
    childNameMode: "included",
    childName: "",
    fatherName: "",
    motherName: "",

    placeOfBirthType: "a",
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

export function runBirthCertVerification(
  draft: BirthCertDraft,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): BirthCertVerificationItem[] {
  const items: BirthCertVerificationItem[] = [];

  items.push({
    id: "dob",
    label: "Date of Birth",
    status: draft.dateOfBirth.trim() ? "verified" : "mismatch",
    detail: draft.dateOfBirth.trim()
      ? `Recorded: ${draft.dateOfBirth.trim()}`
      : "Enter child's date of birth",
  });

  if (draft.childNameMode === "not_included") {
    items.push({
      id: "childName",
      label: "Child Name (b)",
      status: "warning",
      detail:
        "Name not included — separate form must be filled by Father and Mother of the child",
    });
  } else {
    items.push({
      id: "childName",
      label: "Child Name (a)",
      status: draft.childName.trim() ? "verified" : "mismatch",
      detail: draft.childName.trim()
        ? `CAPITALIZED: ${draft.childName.trim()}`
        : "Enter the registered Child Name in capital letters",
    });
  }

  const placeFilled =
    (draft.placeOfBirthType === "a" && Boolean(draft.hospitalName.trim())) ||
    (draft.placeOfBirthType === "b" && Boolean(draft.houseAddress.trim())) ||
    (draft.placeOfBirthType === "c" && Boolean(draft.otherPlace.trim()));

  items.push({
    id: "place",
    label: "Place of Birth",
    status: placeFilled ? "verified" : "warning",
    detail: placeFilled
      ? `Entry (${draft.placeOfBirthType}) filled`
      : "Select a, b, or c and enter matching location/address",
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
    id: "records",
    label: "C&DMA / Signature",
    status: hasSig ? "verified" : "warning",
    detail: hasSig
      ? "Signature attached · Subject to BIRTH RECORDS–C&DMA/PANCHYATS"
      : "Attach applicant signature · Application Form not mandatory for citizen login",
  });

  return items;
}
