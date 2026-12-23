import { AADHAAR_REDACTED } from "./generic-cert-schema";
import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export type PanTitle = "Shri" | "Smt." | "Kumari" | "M/s";
export type PanGender = "" | "Male" | "Female" | "Transgender";
export type PanCommAddress = "Residence" | "Office";
export type PanParentPrint = "Father" | "Mother";

export const PAN_TITLE_OPTIONS: PanTitle[] = ["Shri", "Smt.", "Kumari", "M/s"];

export const PAN_APPLICANT_STATUS_OPTIONS = [
  "Individual",
  "Hindu undivided family",
  "Company",
  "Partnership Firm",
  "Association of Persons",
  "Government",
  "Trusts",
  "Body of Individuals",
  "Local Authority",
  "Artificial Juridical Persons",
  "Limited Liability Partnership",
] as const;

export type PanApplicantStatus = (typeof PAN_APPLICANT_STATUS_OPTIONS)[number];

export const PAN_INCOME_SOURCES = [
  { key: "salary", label: "Salary" },
  { key: "business", label: "Income from Business / Profession" },
  { key: "houseProperty", label: "Income from House property" },
  { key: "capitalGains", label: "Capital Gains" },
  { key: "otherSources", label: "Income from Other sources" },
  { key: "noIncome", label: "No income" },
] as const;

export type PanIncomeSourceKey = (typeof PAN_INCOME_SOURCES)[number]["key"];

export interface Pan49aDraft {
  // AO Code
  aoAreaCode: string;
  aoType: string;
  aoRangeCode: string;
  aoNo: string;

  // Status & Reg No
  applicantStatus: PanApplicantStatus;
  registrationNo: string;

  // Item 1: Full Expanded Name
  title: PanTitle;
  lastName: string;
  firstName: string;
  middleName: string;

  // Item 2: Name to print on PAN card
  printName: string;

  // Item 3: Known by any other name
  otherNameFlag: "No" | "Yes";
  otherTitle: PanTitle;
  otherLastName: string;
  otherFirstName: string;
  otherMiddleName: string;

  // Item 4 & 5: Gender & DOB
  gender: PanGender;
  dobDay: string;
  dobMonth: string;
  dobYear: string;

  // Item 6: Parents Details
  singleParentMother: "No" | "Yes";
  fatherLastName: string;
  fatherFirstName: string;
  fatherMiddleName: string;
  motherLastName: string;
  motherFirstName: string;
  motherMiddleName: string;
  parentOnCard: PanParentPrint;

  // Item 7: Residence Address
  resDoorNo: string;
  resPremises: string;
  resRoad: string;
  resArea: string;
  resCity: string;
  resState: string;
  resPinCode: string;
  resCountry: string;

  // Item 7: Office Address
  offName: string;
  offDoorNo: string;
  offPremises: string;
  offRoad: string;
  offArea: string;
  offCity: string;
  offState: string;
  offPinCode: string;
  offCountry: string;

  // Item 8 & 9: Comm Address & Contact
  commAddress: PanCommAddress;
  countryCode: string;
  stdCode: string;
  mobileNo: string;
  emailId: string;

  // Item 12: Section 139AA
  aadhaarMasked: string; // always "[Aadhaar Redacted]" when provided
  enrolmentId: string;
  nameAsPerAadhaar: string;

  // Item 13: Source of Income
  incomeSources: PanIncomeSourceKey[];
  businessCode: string;

  // Item 14: Representative Assessee (RA)
  raTitle: PanTitle;
  raLastName: string;
  raFirstName: string;
  raMiddleName: string;
  raDoorNo: string;
  raPremises: string;
  raRoad: string;
  raArea: string;
  raCity: string;
  raState: string;
  raPinCode: string;

  // Item 15: Submitted Documents description
  poiDoc: string;
  poaDoc: string;
  pobDoc: string;

  // Item 16: Declaration
  declName: string;
  declCapacity: string;
  declPlace: string;
  declDate: string; // DDMMYYYY

  // Portal metadata & canonical asset reuse flags
  reusePhotoBothBoxes: boolean;
  reuseSignatureAllBoxes: boolean;
  showAdvancedOverrides: boolean;
  signatureInk: SignatureInkColor;
  verificationNotes: string;
}

export interface Pan49aVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

export function splitExpandedName(fullName: string): {
  lastName: string;
  firstName: string;
  middleName: string;
} {
  const parts = fullName
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { lastName: "", firstName: "", middleName: "" };
  if (parts.length === 1) return { lastName: parts[0], firstName: "", middleName: "" };
  if (parts.length === 2) return { lastName: parts[1], firstName: parts[0], middleName: "" };
  return {
    firstName: parts[0],
    middleName: parts.slice(1, -1).join(" "),
    lastName: parts[parts.length - 1],
  };
}

export function getTodayDdMmYyyy(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = String(now.getFullYear());
  return `${dd}${mm}${yyyy}`;
}

export function hasInitialToken(name: string): boolean {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .some((tok) => tok.replace(/\./g, "").length === 1);
}

export function findPanPhotoDoc(
  docs: UploadedFileRef[],
  slot: "left" | "right",
  reuseBoth = true
): UploadedFileRef | undefined {
  const isImage = (d: UploadedFileRef) =>
    d.mimeType.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(d.fileName);

  const primary = docs.find((d) => {
    const l = d.docLabel.toLowerCase();
    return isImage(d) && l.includes("recent photograph") && !l.includes("override");
  });

  if (slot === "right" && !reuseBoth) {
    const rightOverride = docs.find((d) => {
      const l = d.docLabel.toLowerCase();
      return isImage(d) && l.includes("right") && l.includes("photo");
    });
    if (rightOverride) return rightOverride;
  }

  return (
    primary ??
    docs.find((d) => isImage(d) && d.docLabel.toLowerCase().includes("photo"))
  );
}

export function findPanSignatureDoc(
  docs: UploadedFileRef[],
  slot: "cross" | "main" | "decl",
  reuseAll = true
): UploadedFileRef | undefined {
  const isSig = (d: UploadedFileRef) => {
    const l = d.docLabel.toLowerCase();
    return (
      l.includes("signature") ||
      l.includes("thumb") ||
      d.fileName.toLowerCase().includes("sign")
    );
  };

  if (!reuseAll && (slot === "cross" || slot === "decl")) {
    const override = docs.find((d) => {
      const l = d.docLabel.toLowerCase();
      if (!isSig(d)) return false;
      return slot === "cross"
        ? l.includes("across photo") || l.includes("cross")
        : l.includes("declaration");
    });
    if (override) return override;
  }

  const primary = docs.find((d) => {
    const l = d.docLabel.toLowerCase();
    return (
      isSig(d) &&
      !l.includes("across photo") &&
      !l.includes("cross") &&
      !l.includes("declaration")
    );
  });

  return primary ?? docs.find(isSig);
}

export function buildInitialPan49aDraft(input: {
  user: UserAccount | null;
  fullName: string;
  phone: string;
  email: string;
  aadhaarDigits: string;
  district: string;
  mandal: string;
  village: string;
  town: string;
  street: string;
  pinCode: string;
  notes: string;
}): Pan49aDraft {
  const split = splitExpandedName(input.fullName);
  const fullUpper = input.fullName.trim().toUpperCase();
  const cityDefault = input.town.trim() || input.district.trim();

  return {
    aoAreaCode: "",
    aoType: "",
    aoRangeCode: "",
    aoNo: "",

    applicantStatus: "Individual",
    registrationNo: "",

    title: "Shri",
    lastName: split.lastName,
    firstName: split.firstName,
    middleName: split.middleName,
    printName: fullUpper.slice(0, 25),

    otherNameFlag: "No",
    otherTitle: "Shri",
    otherLastName: "",
    otherFirstName: "",
    otherMiddleName: "",

    gender: "",
    dobDay: "",
    dobMonth: "",
    dobYear: "",

    singleParentMother: "No",
    fatherLastName: "",
    fatherFirstName: "",
    fatherMiddleName: "",
    motherLastName: "",
    motherFirstName: "",
    motherMiddleName: "",
    parentOnCard: "Father",

    resDoorNo: input.street.trim().toUpperCase(),
    resPremises: input.village.trim().toUpperCase(),
    resRoad: input.mandal.trim().toUpperCase(),
    resArea: (input.town.trim() || input.village.trim()).toUpperCase(),
    resCity: cityDefault.toUpperCase(),
    resState: "TELANGANA",
    resPinCode: input.pinCode.trim(),
    resCountry: "INDIA",

    offName: "",
    offDoorNo: "",
    offPremises: "",
    offRoad: "",
    offArea: "",
    offCity: "",
    offState: "",
    offPinCode: "",
    offCountry: "",

    commAddress: "Residence",
    countryCode: "91",
    stdCode: "",
    mobileNo: input.phone.trim(),
    emailId: input.email.trim(),

    aadhaarMasked: input.aadhaarDigits.length >= 4 ? AADHAAR_REDACTED : "",
    enrolmentId: "",
    nameAsPerAadhaar: fullUpper,

    incomeSources: [],
    businessCode: "",

    raTitle: "Shri",
    raLastName: "",
    raFirstName: "",
    raMiddleName: "",
    raDoorNo: "",
    raPremises: "",
    raRoad: "",
    raArea: "",
    raCity: "",
    raState: "",
    raPinCode: "",

    poiDoc: "Aadhaar Card (Redacted)",
    poaDoc: "Aadhaar Card (Redacted)",
    pobDoc: "Aadhaar / SSC Memo / Birth Certificate",

    declName: fullUpper,
    declCapacity: "Himself / Herself",
    declPlace: cityDefault.toUpperCase(),
    declDate: getTodayDdMmYyyy(),

    reusePhotoBothBoxes: true,
    reuseSignatureAllBoxes: true,
    showAdvancedOverrides: false,
    signatureInk: "black",
    verificationNotes: input.notes.trim(),
  };
}

export function runPan49aVerification(
  draft: Pan49aDraft,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): Pan49aVerificationItem[] {
  const items: Pan49aVerificationItem[] = [];

  const fullExpanded = [draft.firstName, draft.middleName, draft.lastName]
    .filter(Boolean)
    .join(" ");
  const hasInit = hasInitialToken(fullExpanded);
  items.push({
    id: "name",
    label: "Full Expanded Name (Item 1)",
    status: !draft.lastName.trim()
      ? "mismatch"
      : hasInit
        ? "warning"
        : "verified",
    detail: !draft.lastName.trim()
      ? "Enter Last Name / Surname (expanded)"
      : hasInit
        ? "Possible initial detected — Form 49A prohibits initials"
        : `${draft.title} ${fullExpanded}`,
  });

  const dobOk =
    draft.dobDay.replace(/\D/g, "").length === 2 &&
    draft.dobMonth.replace(/\D/g, "").length === 2 &&
    draft.dobYear.replace(/\D/g, "").length === 4;
  items.push({
    id: "dob",
    label: "DOB & Gender (Items 4–5)",
    status: dobOk && draft.gender ? "verified" : dobOk || draft.gender ? "warning" : "mismatch",
    detail: dobOk
      ? `${draft.dobDay}/${draft.dobMonth}/${draft.dobYear} · ${draft.gender || "Select Gender"}`
      : "Enter Day (DD), Month (MM), Year (YYYY) & Gender",
  });

  const parentOk =
    draft.singleParentMother === "Yes"
      ? Boolean(draft.motherLastName.trim() || draft.motherFirstName.trim())
      : Boolean(draft.fatherLastName.trim() || draft.fatherFirstName.trim());
  items.push({
    id: "parents",
    label: "Parents Details (Item 6)",
    status: parentOk ? "verified" : "warning",
    detail: parentOk
      ? `Print on card: ${draft.parentOnCard}'s Name`
      : "Fill Father's name (or Mother's name if single parent)",
  });

  const digits = draft.mobileNo.replace(/\D/g, "");
  const userDigits = (user?.phone ?? "").replace(/\D/g, "");
  items.push({
    id: "contact",
    label: "Phone & Sec 139AA",
    status:
      digits.length === 10
        ? userDigits.length === 10 && digits !== userDigits
          ? "warning"
          : "verified"
        : "mismatch",
    detail:
      digits.length === 10
        ? `${digits} · ${AADHAAR_REDACTED}`
        : "Enter a valid 10-digit mobile number",
  });

  const hasPoi = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("proof of identity")
  );
  const hasPoa = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("proof of address")
  );
  const hasPob = uploadedDocs.some((d) =>
    d.docLabel.toLowerCase().includes("date of birth")
  );
  const missingDocs = [
    !hasPoi && "POI",
    !hasPoa && "POA",
    !hasPob && "POB",
  ].filter(Boolean) as string[];
  items.push({
    id: "docs",
    label: "POI / POA / POB (Rule 114)",
    status: missingDocs.length === 0 ? "verified" : "warning",
    detail:
      missingDocs.length === 0
        ? "All 3 proof slots attached"
        : `Attach: ${missingDocs.join(", ")}`,
  });

  const hasPhoto = Boolean(findPanPhotoDoc(uploadedDocs, "left"));
  const hasSig = Boolean(findPanSignatureDoc(uploadedDocs, "main"));
  items.push({
    id: "photosig",
    label: "Photos & Signatures",
    status: hasPhoto && hasSig ? "verified" : "warning",
    detail:
      hasPhoto && hasSig
        ? "Photo & cleaned signature/LTI ready"
        : !hasPhoto && !hasSig
          ? "Attach 3.5×2.5cm photo & signature/thumb impression"
          : !hasPhoto
            ? "Attach recent 3.5×2.5cm photo"
            : "Attach signature / left thumb impression",
  });

  return items;
}
