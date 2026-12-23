import type { DocumentCategoryDef, DocumentTypeDef } from "./types";

function makeDocs(
  categoryId: string,
  categoryName: string,
  items: Array<[string, string, string]>
): DocumentTypeDef[] {
  return items.map(([slug, label, description]) => ({
    id: `${categoryId}:${slug}`,
    categoryId,
    categoryName,
    label,
    description,
    acceptedHint: "PDF, JPG, PNG (Max 5 MB)",
  }));
}

// Exactly 6 Categories & 45 Document Types (9 + 4 + 11 + 6 + 6 + 9 = 45)
export const DOCUMENT_CATEGORIES: DocumentCategoryDef[] = [
  {
    id: "identity",
    name: "Identity & Personal",
    iconName: "IdCard",
    description: "Core government identity proofs, photos, and personal KYC records",
    documents: makeDocs("identity", "Identity & Personal", [
      ["aadhaar-front", "Aadhaar Card (Front)", "UIDAI issued 12-digit identity card front side"],
      ["aadhaar-back", "Aadhaar Card (Back)", "Address side of the Aadhaar card"],
      ["pan-card", "PAN Card", "Permanent Account Number card issued by Income Tax Dept"],
      ["voter-id", "Voter ID (EPIC Card)", "Election Commission photo identity card"],
      ["passport-size-photo", "Passport Size Photograph", "Recent color photograph on white background"],
      ["signature-scan", "Specimen Signature", "Clear black-ink signature on white paper"],
      ["birth-certificate", "Birth Certificate", "Municipal or Gram Panchayat birth registration"],
      ["domicile-certificate", "Residence / Nativity Certificate", "Proof of state residency"],
      ["pwd-certificate", "Disability / SADAREM Certificate", "Official PwD medical assessment certificate"],
    ]),
  },
  {
    id: "vehicles",
    name: "Vehicles & Travel",
    iconName: "Car",
    description: "Transport licenses, vehicle papers, insurance, and passport files",
    documents: makeDocs("vehicles", "Vehicles & Travel", [
      ["driving-licence", "Driving Licence (DL)", "Valid state RTA learner or permanent licence"],
      ["vehicle-rc", "Vehicle Registration (RC)", "Registration certificate copy of vehicle"],
      ["vehicle-insurance", "Motor Insurance Policy", "Active third-party or comprehensive cover"],
      ["passport-copy", "Indian Passport (First & Last Page)", "Address and bio-data pages of passport"],
    ]),
  },
  {
    id: "academic",
    name: "Academic & Education",
    iconName: "GraduationCap",
    description: "School, intermediate, degree, entrance, and scholarship certificates",
    documents: makeDocs("academic", "Academic & Education", [
      ["ssc-memo", "SSC / 10th Marks Memo", "Secondary school certificate and grades"],
      ["inter-memo", "Intermediate / 12th Marks Memo", "Board of Intermediate pass certificate"],
      ["degree-memo", "Degree / Provisional Certificate", "UG or PG consolidated memo / provisional"],
      ["transfer-certificate", "Transfer Certificate (TC)", "Institution leaving certificate"],
      ["bonafide-study", "Bonafide / Study Certificate", "Proof of study years (Class 1–10 or current)"],
      ["migration-cert", "Migration Certificate", "University migration eligibility certificate"],
      ["conduct-cert", "Conduct Certificate", "Character and conduct note from school/college"],
      ["entrance-rank-card", "Entrance Rank Card (EAMCET/ICET/DOST)", "Official rank or allotment order copy"],
      ["iti-diploma", "ITI / Polytechnic Diploma", "Technical trade or diploma certificate"],
      ["scholarship-id", "ePASS / Scholarship Application", "Annual scholarship renewal or sanction copy"],
      ["college-id", "Student ID Card", "Current academic institution identity card"],
    ]),
  },
  {
    id: "family",
    name: "Family, Civil & Status",
    iconName: "Users",
    description: "Ration card, caste/income certificates, marriage and civil status proofs",
    documents: makeDocs("family", "Family, Civil & Status", [
      ["ration-card", "Ration / Food Security Card (FSC)", "Telangana Civil Supplies household card"],
      ["caste-certificate", "Caste / Community Certificate", "Integrated SC/ST/BC/OC community proof"],
      ["income-certificate", "Income Certificate", "Revenue Dept annual family income certificate"],
      ["marriage-certificate", "Marriage Certificate", "Registrar issued marriage registration proof"],
      ["death-certificate", "Death Certificate", "Official civil registration death record"],
      ["family-member-cert", "Family Member / Legal Heir Certificate", "Tahsildar issued succession or family proof"],
    ]),
  },
  {
    id: "employment",
    name: "Employment & Professional",
    iconName: "Briefcase",
    description: "Salary, service, labour card, trade license, and employment records",
    documents: makeDocs("employment", "Employment & Professional", [
      ["employee-id", "Employee ID Card", "Government or corporate organization ID"],
      ["payslip", "Latest Salary Slip", "Recent monthly pay statement"],
      ["form-16", "Form 16 / Tax Statement", "Employer issued TDS certificate"],
      ["experience-letter", "Service / Experience Letter", "Proof of tenure and designation"],
      ["labour-card", "Labour / BOCW Worker Card", "Registered construction or unorganized worker card"],
      ["trade-license", "Trade License / Shops & Est.", "Municipal or Labour business registration"],
    ]),
  },
  {
    id: "financial",
    name: "Financial & Property",
    iconName: "Landmark",
    description: "Bank passbooks, land records, tax receipts, utility bills, and deeds",
    documents: makeDocs("financial", "Financial & Property", [
      ["bank-passbook", "Bank Passbook Front Page", "Account number, IFSC, and holder name"],
      ["cancelled-cheque", "Cancelled Cheque", "MICR & IFSC verification leaf"],
      ["itr-ack", "Income Tax Return (ITR-V)", "Filed annual income tax acknowledgment"],
      ["electricity-bill", "Electricity Bill (TSSPDCL/NPDCL)", "Latest residential or commercial power bill"],
      ["property-tax", "Property Tax Receipt", "GHMC / Municipal latest assessment receipt"],
      ["sale-deed", "Registered Sale / Gift Deed", "Property ownership title document"],
      ["ec-copy", "Encumbrance Certificate (EC)", "TS Registration Dept lien & history statement"],
      ["pattadar-passbook", "Pattadar Passbook (Dharani / 1B)", "Agricultural land holding record"],
      ["gas-connection", "LPG Gas Consumer Passbook", "Indane / HP / Bharat Gas subscription voucher"],
    ]),
  },
];

export const ALL_DOCUMENT_TYPES: DocumentTypeDef[] = DOCUMENT_CATEGORIES.flatMap(
  (c) => c.documents
);

export const TOTAL_DOCUMENT_COUNT = ALL_DOCUMENT_TYPES.length;
