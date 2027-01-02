export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB strictly
export const ALLOWED_DOC_EXTENSIONS = new Set(["pdf", "jpg", "jpeg", "png"]);
export const ALLOWED_DOC_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);
export const MIN_APPROVAL_CONFIDENCE = 0.85;

export interface DocumentValidationResult {
  expectedDocumentType: string;
  detectedDocumentType: string;
  isExactMatch: boolean;
  passedChecks: string[];
  failedChecks: string[];
  confidence: number;
  decision: "APPROVED" | "REJECTED";
  rejectionReason: string | null;
}

export interface DocumentValidationRule {
  docTypeId: string;
  expectedDocumentType: string;
  categoryId: string;
  categoryName: string;
  mandatoryChecks: string[];
  rejectHints: string[];
}

export function detectRealMimeFromMagicBytes(
  bytes: Uint8Array
): "application/pdf" | "image/jpeg" | "image/png" | null {
  if (bytes.length >= 5) {
    // %PDF-
    if (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    ) {
      return "application/pdf";
    }
  }
  if (bytes.length >= 3) {
    // JPEG FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return "image/jpeg";
    }
  }
  if (bytes.length >= 8) {
    // PNG 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return "image/png";
    }
  }
  return null;
}

export function getFileExtensionLower(fileName: string): string {
  const clean = fileName.trim();
  const dot = clean.lastIndexOf(".");
  if (dot === -1 || dot === clean.length - 1) return "";
  return clean.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function formatRejectionMessage(
  expectedDocumentType: string,
  detail?: string
): string {
  const base = `Invalid Document: Uploaded file does not match ${expectedDocumentType}. Upload cancelled.`;
  const cleanDetail = detail?.trim();
  if (!cleanDetail) return base;
  if (cleanDetail.startsWith("Invalid Document:")) return cleanDetail;
  return `${base} ${cleanDetail}`;
}

export const DOCUMENT_VALIDATION_RULES: Record<string, DocumentValidationRule> = {
  // ─────────────────── A. Identity & Personal Documents (9) ───────────────────
  "identity:aadhaar-card": {
    docTypeId: "identity:aadhaar-card",
    expectedDocumentType: "Aadhaar Card",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "UIDAI / Government of India / Unique Identification Authority of India header or keywords visible",
      "Valid 12-digit or masked Aadhaar number pattern (e.g., XXXX XXXX 1234 or 1234 5678 9012)",
      "Holder Name, Date of Birth / Year of Birth, and Gender visible (front side) OR full address with PIN code (back side)",
      "Ashoka Emblem / Aadhaar logo / left-side photograph or QR code visible",
    ],
    rejectHints: [
      "Reject PAN Card, Voter ID, Driving Licence, Passport, ABHA card, selfie, blank sheet, or random photo",
    ],
  },
  "identity:pan-card": {
    docTypeId: "identity:pan-card",
    expectedDocumentType: "PAN Card",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Income Tax Department / Govt. of India header visible",
      "Valid 10-character alphanumeric PAN format matching [A-Z]{5}[0-9]{4}[A-Z]{1}",
      "Applicant Name, Father's Name, and Date of Birth visible",
      "Photograph, Signature, and Emblem / QR code visible",
    ],
    rejectHints: [
      "Reject Aadhaar Card, Voter ID, Driving Licence, Passport, bank passbook, or generic card",
    ],
  },
  "identity:driving-licence": {
    docTypeId: "identity:driving-licence",
    expectedDocumentType: "Driving Licence",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Union of India / State Transport Department / Driving Licence keywords visible",
      "Valid Indian Driving Licence number format visible",
      "Holder Name, Photograph, and Date of Birth visible",
      "Validity dates (Non-Transport / Transport valid-till or issue/expiry) visible",
    ],
    rejectHints: ["Reject Vehicle RC, Insurance Policy, PUC Certificate, Aadhaar, or PAN Card"],
  },
  "identity:passport-document": {
    docTypeId: "identity:passport-document",
    expectedDocumentType: "Passport Document",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Republic of India / Passport header visible",
      "Valid passport number format visible",
      "Bio-data page (Name, DOB, Nationality, Issue/Expiry dates, and MRZ two-line code at bottom) OR official Indian Passport address page",
    ],
    rejectHints: ["Reject Aadhaar, PAN, Driving Licence, standalone passport photo, or visa sticker only"],
  },
  "identity:voter-id-card": {
    docTypeId: "identity:voter-id-card",
    expectedDocumentType: "Voter ID Card",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Election Commission of India header/keywords visible",
      "Valid EPIC number layout ([A-Z]{3}[0-9]{7} or valid state elector ID format) visible",
      "Elector Name, Father's/Husband's Name, and Photograph visible",
      "Elector details (gender/age/DOB or constituency/address) visible",
    ],
    rejectHints: ["Reject Aadhaar Card, PAN Card, Ration Card, Driving Licence, or College ID"],
  },
  "identity:health-id-card": {
    docTypeId: "identity:health-id-card",
    expectedDocumentType: "Health ID Card (ABHA / PM-JAY)",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Ayushman Bharat / ABHA / National Health Authority / PM-JAY header visible",
      "14-digit ABHA number, ABHA address, or PM-JAY ID visible",
      "Holder Name and DOB/Gender visible",
      "QR code visible",
    ],
    rejectHints: ["Reject Aadhaar Card, PAN Card, Voter ID, hospital bill, or lab report"],
  },
  "identity:passport-size-photograph": {
    docTypeId: "identity:passport-size-photograph",
    expectedDocumentType: "Passport Size Photograph",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Single clear human face centered and facing forward (head & shoulders portrait)",
      "Plain, uniform background — ACCEPT white, off-white, light grey, and standard light blue / blue backgrounds commonly used in Indian passport, MeeSeva, and PAN photos",
      "ACCEPT clear, well-lit direct mobile camera captures, front-camera selfies, OR clear photos of a printed passport photograph",
      "Face is clearly visible without sunglasses, face masks, heavy beauty filters, or excessive blur/glare",
      "Only one person in the frame (no group photos)",
    ],
    rejectHints: [
      "Only reject if unrelated to a human face/portrait, group photo, sunglasses/mask hiding the face, extremely blurry/dark/unreadable, or a distorted moiré-heavy photo of a phone/laptop screen with visible browser/app UI borders. Do NOT reject blue backgrounds or clean mobile camera photos of a printed passport photo.",
    ],
  },
  "identity:scanned-signature": {
    docTypeId: "identity:scanned-signature",
    expectedDocumentType: "Scanned Signature",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Clear handwritten signature in dark ink (blue or black)",
      "Plain white or clean light unruled background",
      "Entire signature is uncropped, centered, and legible",
    ],
    rejectHints: [
      "Reject human faces, selfies, typed/printed text blocks, Aadhaar/PAN cards, or full multi-section documents",
    ],
  },
  "identity:college-identity-card": {
    docTypeId: "identity:college-identity-card",
    expectedDocumentType: "College Identity Card",
    categoryId: "identity",
    categoryName: "Identity & Personal Documents",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "College, School, or University name clearly visible",
      "Student photograph visible",
      "'Student' / 'Identity Card' / 'ID Card' label visible",
      "Roll/ID number, course/department, and academic year/validity visible",
    ],
    rejectHints: ["Reject Employee ID, Aadhaar, PAN, Voter ID, Driving Licence, or marksheet"],
  },

  // ─────────────────── B. Vehicles & Travel (4) ───────────────────
  "vehicles:vehicle-rc": {
    docTypeId: "vehicles:vehicle-rc",
    expectedDocumentType: "Vehicle Registration Certificate (RC)",
    categoryId: "vehicles",
    categoryName: "Vehicles & Travel",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Registration Certificate / Transport Department / Vahan keywords visible",
      "Valid vehicle registration / RC number visible",
      "Owner Name visible",
      "Chassis/Engine number and Fuel/Vehicle class visible",
    ],
    rejectHints: ["Reject Driving Licence, Vehicle Insurance Policy, PUC Certificate, or Aadhaar"],
  },
  "vehicles:vehicle-insurance": {
    docTypeId: "vehicles:vehicle-insurance",
    expectedDocumentType: "Vehicle Insurance Policy",
    categoryId: "vehicles",
    categoryName: "Vehicles & Travel",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Insurance company / insurer name visible",
      "Policy number visible",
      "Vehicle registration number visible",
      "Coverage type (Third-Party / Comprehensive), validity dates, and premium/IDV visible",
    ],
    rejectHints: ["Reject Life Insurance Policy, Vehicle RC, PUC Certificate, or utility bill"],
  },
  "vehicles:puc-certificate": {
    docTypeId: "vehicles:puc-certificate",
    expectedDocumentType: "Pollution Under Control (PUC) Certificate",
    categoryId: "vehicles",
    categoryName: "Vehicles & Travel",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "PUC / Pollution Under Control / emission testing keywords visible",
      "Vehicle registration number visible",
      "Test date and Valid-Up-To expiry date visible",
      "Emission reading values (CO / HC / opacity) visible",
    ],
    rejectHints: ["Reject Vehicle RC, Vehicle Insurance Policy, Driving Licence, or random receipt"],
  },
  "vehicles:previous-utility-bill": {
    docTypeId: "vehicles:previous-utility-bill",
    expectedDocumentType: "Previous Utility Bill Statement",
    categoryId: "vehicles",
    categoryName: "Vehicles & Travel",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Utility provider name (electricity, water, gas, or broadband) visible",
      "Consumer / Account / Service number visible",
      "Billing address visible",
      "Bill date and bill amount visible",
    ],
    rejectHints: ["Reject Vehicle RC, Aadhaar, PAN, salary slip, or blank invoice"],
  },

  // ─────────────────── C. Academic & Education (11) ───────────────────
  "academic:class-10-marksheet": {
    docTypeId: "academic:class-10-marksheet",
    expectedDocumentType: "Class X Marksheet",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Class 10 / X / SSC / Secondary School board name visible (CBSE/ICSE/State Board)",
      "Marks Memorandum / Statement of Marks / Grade table keywords visible",
      "Student Name and Roll/Hall Ticket/Certificate number visible",
      "Official seal, signature, QR code, or verification marker visible",
    ],
    rejectHints: ["Reject Class XII/Inter marksheet, Degree, TC, Admit Card, or Hall Ticket"],
  },
  "academic:class-12-marksheet": {
    docTypeId: "academic:class-12-marksheet",
    expectedDocumentType: "Class XII Marksheet",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Class 12 / XII / Intermediate / Senior Secondary board name visible",
      "Marks Memorandum / Pass Certificate / subject grades table visible",
      "Student Name and Roll/Hall Ticket/Certificate number visible",
      "Official seal, signature, or verification marker visible",
    ],
    rejectHints: ["Reject Class X/SSC marksheet, Graduation memo, Degree, TC, or Admit Card"],
  },
  "academic:school-bonafide-certificate": {
    docTypeId: "academic:school-bonafide-certificate",
    expectedDocumentType: "School Bonafide Certificate",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "School / College / Institution letterhead or name visible",
      "'Bonafide' / 'Study Certificate' / 'Bonafide Student' keywords visible",
      "Student Name, class/course, and academic years/period visible",
      "Principal / Headmaster signature or official stamp/seal visible",
    ],
    rejectHints: ["Reject Transfer Certificate, Marksheet, Admit Card, or Experience Letter"],
  },
  "academic:university-degree-certificate": {
    docTypeId: "academic:university-degree-certificate",
    expectedDocumentType: "University Degree Certificate",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "University name and emblem/header visible",
      "Degree / Provisional Degree / Convocation keywords (B.Tech, B.Sc, B.Com, M.Tech, etc.) visible",
      "Student Name and Registration / Hall Ticket / Certificate number visible",
      "Official university seal, Registrar/Controller signature, or verification marker visible",
    ],
    rejectHints: ["Reject Class X/XII marksheet, Diploma, Skill Certificate, TC, or Admit Card"],
  },
  "academic:diploma-certificate": {
    docTypeId: "academic:diploma-certificate",
    expectedDocumentType: "Diploma Certificate",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Polytechnic / Technical Board / ITI / Institute name visible",
      "'Diploma' certificate keywords and trade/branch visible",
      "Student Name and Roll/Certificate number visible",
      "Official seal, signature, or verification marker visible",
    ],
    rejectHints: ["Reject University Degree, Class X/XII marksheet, TC, or random certificate"],
  },
  "academic:graduation-marksheet": {
    docTypeId: "academic:graduation-marksheet",
    expectedDocumentType: "Graduation Marksheet",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "University / Autonomous College name visible",
      "Consolidated / Semester / Memorandum of Marks / Transcript / SGPA / CGPA visible",
      "Student Name and Hall Ticket / Roll / Enrollment number visible",
      "Official seal, signature, or verification marker visible",
    ],
    rejectHints: ["Reject Class X/XII marksheet, TC, Admit Card, or Bonafide Certificate"],
  },
  "academic:skill-development-certificate": {
    docTypeId: "academic:skill-development-certificate",
    expectedDocumentType: "Skill Development Certificate",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Training institute / Skill Council / NSDC / certifying body name visible",
      "Certificate of Completion / Skill Development / Course Title visible",
      "Candidate Name and Certificate ID / issue date visible",
      "Authorized signature, logo, or verification QR/seal visible",
    ],
    rejectHints: ["Reject School Marksheet, TC, Admit Card, Experience Letter, or ID Card"],
  },
  "academic:abc-card": {
    docTypeId: "academic:abc-card",
    expectedDocumentType: "Academic Bank of Credits (ABC)",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Academic Bank of Credits / ABC ID / DigiLocker / APAAR keywords visible",
      "12-digit ABC / APAAR ID number visible",
      "Student Name visible",
    ],
    rejectHints: ["Reject Aadhaar Card, PAN Card, Voter ID, ABHA Health Card, or College ID"],
  },
  "academic:admit-card": {
    docTypeId: "academic:admit-card",
    expectedDocumentType: "Admit Card (JEE, NEET, CBSE)",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Exam authority (NTA / CBSE / JEE / NEET / Board) visible",
      "'Admit Card' or 'Hall Ticket' keyword clearly visible",
      "Candidate Name, Roll/Application number, and Photograph visible",
      "Exam date/center details visible",
    ],
    rejectHints: ["Reject Marksheet, Scorecard, Rank Card, Degree Certificate, or College ID"],
  },
  "academic:transfer-certificate": {
    docTypeId: "academic:transfer-certificate",
    expectedDocumentType: "Transfer Certificate (TC)",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "School / College / Institution name visible",
      "'Transfer Certificate' (or 'TC' / 'Leaving Certificate') clearly visible",
      "Student Name, admission/roll number, and date of leaving/promotion visible",
      "Principal signature / official school or college seal visible",
    ],
    rejectHints: ["Reject Marksheet, Degree Certificate, Bonafide Certificate, or Admit Card"],
  },
  "academic:exam-hall-tickets": {
    docTypeId: "academic:exam-hall-tickets",
    expectedDocumentType: "Exam Hall Tickets",
    categoryId: "academic",
    categoryName: "Academic & Education",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Examination Board / University / Testing Agency name visible",
      "'Hall Ticket' / 'Admit Card' / 'Entrance Exam' keywords visible",
      "Candidate Name, Hall Ticket / Roll Number, and Exam schedule/center visible",
    ],
    rejectHints: ["Reject Marksheet, Scorecard, Degree, TC, or College ID Card"],
  },

  // ─────────────────── D. Family, Civil & Status (6) ───────────────────
  "family:ration-card": {
    docTypeId: "family:ration-card",
    expectedDocumentType: "Ration Card",
    categoryId: "family",
    categoryName: "Family, Civil & Status",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "State Civil Supplies / Food Security Card / Ration Card header visible",
      "Ration Card / FSC number (e.g., 12-digit FSC) or FPS/shop number visible",
      "Family head name and household member table/list visible",
      "Official emblem, seal, barcode/QR, or issuing authority signature visible",
    ],
    rejectHints: ["Reject Aadhaar, PAN, Voter ID, Birth Certificate, or Electricity Bill"],
  },
  "family:birth-certificate": {
    docTypeId: "family:birth-certificate",
    expectedDocumentType: "Birth Certificate",
    categoryId: "family",
    categoryName: "Family, Civil & Status",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Municipality / GHMC / Gram Panchayat / Registrar of Births & Deaths header visible",
      "'Birth Certificate' / 'Certificate of Birth' vital event keyword clearly visible",
      "Registration number, Child/Person Name, and Date of Birth visible",
      "Official seal, digital signature, or QR verification visible",
    ],
    rejectHints: ["Reject Death Certificate, Marriage Certificate, School Marksheet, or Aadhaar"],
  },
  "family:death-certificate": {
    docTypeId: "family:death-certificate",
    expectedDocumentType: "Death Certificate",
    categoryId: "family",
    categoryName: "Family, Civil & Status",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Municipality / GHMC / Gram Panchayat / Registrar of Births & Deaths header visible",
      "'Death Certificate' / 'Certificate of Death' vital event keyword clearly visible",
      "Registration number, Deceased Person Name, and Date of Death visible",
      "Official seal, digital signature, or QR verification visible",
    ],
    rejectHints: ["Reject Birth Certificate, Marriage Certificate, Medical Report, or Ration Card"],
  },
  "family:marriage-certificate": {
    docTypeId: "family:marriage-certificate",
    expectedDocumentType: "Marriage Certificate",
    categoryId: "family",
    categoryName: "Family, Civil & Status",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "'Marriage Certificate' / 'Sub-Registrar' / 'Registrar of Marriages' header visible",
      "Names of both spouses clearly visible",
      "Date/place of marriage and registration number visible",
      "Official seal, stamp, or signature visible",
    ],
    rejectHints: ["Reject Wedding Invitation Card, Birth/Death Certificate, or Divorce Decree"],
  },
  "family:character-certificate": {
    docTypeId: "family:character-certificate",
    expectedDocumentType: "Character Certificate",
    categoryId: "family",
    categoryName: "Family, Civil & Status",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "'Character' / 'Conduct' certificate keywords visible",
      "Issuing authority (Police / Institution / Gazetted Officer) visible",
      "Applicant Name and issue date visible",
      "Official seal, stamp, or authorized signature visible",
    ],
    rejectHints: ["Reject Domicile Certificate, Experience Letter, Bonafide, or Marksheet"],
  },
  "family:domicile-certificate": {
    docTypeId: "family:domicile-certificate",
    expectedDocumentType: "Domicile Certificate",
    categoryId: "family",
    categoryName: "Family, Civil & Status",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "'Domicile' / 'Residence' / 'Nativity' keywords visible",
      "Issuing authority (Tahsildar / MeeSeva / Revenue Department) visible",
      "Applicant Name, address, and certificate number visible",
      "Digital signature, QR, or official seal visible",
    ],
    rejectHints: ["Reject Income Certificate, Caste Certificate, Character Certificate, or Utility Bill"],
  },

  // ─────────────────── E. Employment & Professional (6) ───────────────────
  "employment:appointment-letter": {
    docTypeId: "employment:appointment-letter",
    expectedDocumentType: "Appointment Letter",
    categoryId: "employment",
    categoryName: "Employment & Professional",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Company / Organization letterhead or name visible",
      "'Appointment Letter' or 'Offer Letter' keyword clearly visible",
      "Candidate Name, Role/Designation, and Joining Date visible",
      "Compensation/terms and authorized signature visible",
    ],
    rejectHints: ["Reject Salary Slip, Service/Experience Certificate, Resume, or ID Card"],
  },
  "employment:salary-slip": {
    docTypeId: "employment:salary-slip",
    expectedDocumentType: "Salary Slip",
    categoryId: "employment",
    categoryName: "Employment & Professional",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Company / Employer name visible",
      "'Pay Slip' / 'Salary Slip' / 'Earnings Statement' keyword clearly visible",
      "Employee Name/ID and pay period (Month/Year) visible",
      "Earnings/deductions breakdown and Net Pay visible",
    ],
    rejectHints: ["Reject Bank Passbook/Statement, Appointment Letter, Form 16, or Income Certificate"],
  },
  "employment:service-certificate": {
    docTypeId: "employment:service-certificate",
    expectedDocumentType: "Service Certificate",
    categoryId: "employment",
    categoryName: "Employment & Professional",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Employer / Organization name visible",
      "'Service Certificate' or 'Experience Certificate' keywords visible",
      "Employee Name, designation, and tenure (from/to dates) visible",
      "Authorized signature / company seal visible",
    ],
    rejectHints: ["Reject Offer/Appointment Letter, Salary Slip, Character Certificate, or Resume"],
  },
  "employment:trade-licence-certificate": {
    docTypeId: "employment:trade-licence-certificate",
    expectedDocumentType: "Trade Licence Certificate",
    categoryId: "employment",
    categoryName: "Employment & Professional",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Municipal / Licensing authority / GHMC / Shops & Est. header visible",
      "'Trade Licence' / 'Trade License' keywords clearly visible",
      "Business name, licence number, and address visible",
      "Validity dates and official seal/signature visible",
    ],
    rejectHints: ["Reject GSTIN Certificate, Incorporation Deed, Driving Licence, or Utility Bill"],
  },
  "employment:incorporation-deed": {
    docTypeId: "employment:incorporation-deed",
    expectedDocumentType: "Incorporation Deed",
    categoryId: "employment",
    categoryName: "Employment & Professional",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "'Certificate of Incorporation' / 'Partnership Deed' / 'MSME' / 'Udyam' / 'MCA' keywords visible",
      "Registered entity / company / firm name visible",
      "CIN / LLPIN / Udyam / Registration number and registration date visible",
    ],
    rejectHints: ["Reject GSTIN Certificate, Trade Licence, Land Sale Deed, or PAN Card"],
  },
  "employment:intellectual-property-certificate": {
    docTypeId: "employment:intellectual-property-certificate",
    expectedDocumentType: "Intellectual Property Certificate",
    categoryId: "employment",
    categoryName: "Employment & Professional",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "'IP India' / 'Trademark' / 'Patent' / 'Copyright' authority/keywords visible",
      "Registration or Application number visible",
      "Owner / Proprietor name and title/class visible",
      "Official seal or registry signature visible",
    ],
    rejectHints: ["Reject Trade Licence, Incorporation Certificate, Skill Certificate, or Invoice"],
  },

  // ─────────────────── F. Financial & Property (9) ───────────────────
  "financial:income-certificate": {
    docTypeId: "financial:income-certificate",
    expectedDocumentType: "Income Certificate",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Issuing authority (MeeSeva / Revenue Department / Tahsildar) visible",
      "'Income Certificate' keyword clearly visible",
      "Applicant Name, annual income figure, and certificate number visible",
      "Digital signature / QR code / official seal visible",
    ],
    rejectHints: ["Reject Salary Slip, Caste Certificate, Domicile Certificate, or ITR/PAN"],
  },
  "financial:caste-certificate": {
    docTypeId: "financial:caste-certificate",
    expectedDocumentType: "Caste Certificate",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Issuing authority (MeeSeva / Revenue Department / Tahsildar) visible",
      "'Caste' / 'Community' certificate keywords (SC/ST/BC/OBC/OC/EWS) visible",
      "Applicant Name and certificate number visible",
      "Digital signature / QR code / official seal visible",
    ],
    rejectHints: ["Reject Income Certificate, Domicile Certificate, Birth Certificate, or Ration Card"],
  },
  "financial:life-insurance-policy": {
    docTypeId: "financial:life-insurance-policy",
    expectedDocumentType: "Life Insurance Policy",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Life insurer name (e.g., LIC, HDFC Life, SBI Life, etc.) visible",
      "'Life Insurance' / 'Policy Bond' / 'Policy Schedule' keywords visible",
      "Policy number, policyholder name, and sum assured/premium/dates visible",
    ],
    rejectHints: ["Reject Vehicle/Motor Insurance Policy, Health Card, Medical Report, or Passbook"],
  },
  "financial:medical-test-report": {
    docTypeId: "financial:medical-test-report",
    expectedDocumentType: "Medical Test Report",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Hospital / Diagnostic Lab / Clinic name visible",
      "Patient Name, test date, and clinical test parameters/results/report summary visible",
      "Pathologist / Doctor signature or lab verification marker visible",
    ],
    rejectHints: ["Reject ABHA Health ID Card, Pharmacy receipt only, Insurance Policy, or selfie"],
  },
  "financial:property-tax-receipt": {
    docTypeId: "financial:property-tax-receipt",
    expectedDocumentType: "Property Tax Receipt",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Municipal body / GHMC / Panchayat name visible",
      "PTIN / Assessment number visible",
      "Owner name, payment receipt number, tax period, and amount paid visible",
    ],
    rejectHints: ["Reject Electricity Bill, Land Sale Deed, Income Certificate, or Grocery Receipt"],
  },
  "financial:land-ownership-papers": {
    docTypeId: "financial:land-ownership-papers",
    expectedDocumentType: "Land Ownership Papers",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Survey / Khata / Pattadar Passbook / Sale Deed / Dharani / Registration keywords visible",
      "Owner name and land area/extent visible",
      "Registration / Sub-Registrar details, official stamp, or signature visible",
    ],
    rejectHints: ["Reject Property Tax Receipt, Electricity Bill, Aadhaar, or Bank Passbook"],
  },
  "financial:gstin-registration": {
    docTypeId: "financial:gstin-registration",
    expectedDocumentType: "GSTIN Registration",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Government of India / Goods and Services Tax / GST REG-06 header visible",
      "Valid 15-character GSTIN format ([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]) visible",
      "Legal/Trade Name, business address, and date of registration visible",
    ],
    rejectHints: ["Reject PAN Card, Trade Licence, Incorporation Certificate, or GST Invoice"],
  },
  "financial:bank-passbook": {
    docTypeId: "financial:bank-passbook",
    expectedDocumentType: "Bank Passbook",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Bank name and logo clearly visible",
      "Account Holder Name visible",
      "Account Number and IFSC code ([A-Z]{4}0[A-Z0-9]{6}) visible",
      "Branch name/address visible",
    ],
    rejectHints: ["Reject Salary Slip, Electricity Bill, PAN Card, Aadhaar, or ATM card photo"],
  },
  "financial:electricity-utility-bill": {
    docTypeId: "financial:electricity-utility-bill",
    expectedDocumentType: "Electricity Utility Bill",
    categoryId: "financial",
    categoryName: "Financial & Property",
    mandatoryChecks: [
      "Image/PDF is sharp, legible, uncropped, and not blank or blurred",
      "Electricity provider name (e.g., TGSPDCL, TSSPDCL, TGNPDCL, NPDCL, BESCOM, etc.) visible",
      "USC / Service / Consumer number visible",
      "Consumer name and billing address visible",
      "Bill date, units/charges, and payable amount visible",
    ],
    rejectHints: ["Reject Property Tax Receipt, Bank Passbook, Land Papers, or Phone Recharge receipt"],
  },
};

export function getValidationRule(docTypeId: string): DocumentValidationRule | null {
  return DOCUMENT_VALIDATION_RULES[docTypeId] ?? null;
}
