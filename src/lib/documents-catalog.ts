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
    name: "Identity & Personal Documents",
    iconName: "IdCard",
    description: "Core government identity proofs, photos, signature, and personal KYC records",
    documents: makeDocs("identity", "Identity & Personal Documents", [
      ["aadhaar-card", "Aadhaar Card", "UIDAI issued 12-digit identity card (front & back)"],
      ["pan-card", "PAN Card", "Permanent Account Number card issued by Income Tax Dept"],
      ["driving-licence", "Driving Licence", "Valid state RTA learner or permanent driving licence"],
      ["passport-document", "Passport Document", "Indian Passport bio-data and address pages"],
      ["voter-id-card", "Voter ID Card", "Election Commission photo identity card (EPIC)"],
      ["health-id-card", "Health ID Card (ABHA / PM-JAY)", "Ayushman Bharat digital health identity card"],
      ["passport-size-photograph", "Passport Size Photograph", "Recent color photograph on a white background"],
      ["scanned-signature", "Scanned Signature", "Clear dark-ink signature scan on white paper"],
      ["college-identity-card", "College Identity Card", "Current school or college issued student ID card"],
    ]),
  },
  {
    id: "vehicles",
    name: "Vehicles & Travel",
    iconName: "Car",
    description: "Vehicle registration, insurance, pollution compliance, and travel address proofs",
    documents: makeDocs("vehicles", "Vehicles & Travel", [
      ["vehicle-rc", "Vehicle Registration Certificate (RC)", "Official registration certificate copy of your vehicle"],
      ["vehicle-insurance", "Vehicle Insurance Policy", "Active third-party or comprehensive vehicle cover"],
      ["puc-certificate", "Pollution Under Control (PUC) Certificate", "Valid emission check certificate for the vehicle"],
      ["previous-utility-bill", "Previous Utility Bill Statement", "Recent utility statement for address verification"],
    ]),
  },
  {
    id: "academic",
    name: "Academic & Education",
    iconName: "GraduationCap",
    description: "School, degree, diploma, skill, credit bank, and exam hall ticket records",
    documents: makeDocs("academic", "Academic & Education", [
      ["class-10-marksheet", "Class X Marksheet", "Secondary school pass certificate and grade memo"],
      ["class-12-marksheet", "Class XII Marksheet", "Higher secondary or Intermediate marks memo"],
      ["school-bonafide-certificate", "School Bonafide Certificate", "Official bonafide or study years proof certificate"],
      ["university-degree-certificate", "University Degree Certificate", "UG or PG original or provisional degree certificate"],
      ["diploma-certificate", "Diploma Certificate", "Polytechnic, ITI, or technical diploma certificate"],
      ["graduation-marksheet", "Graduation Marksheet", "Consolidated or semester-wise graduation memo"],
      ["skill-development-certificate", "Skill Development Certificate", "Vocational training or certified skill program proof"],
      ["abc-card", "Academic Bank of Credits (ABC)", "ABC ID card for academic credit transfers"],
      ["admit-card", "Admit Card (JEE, NEET, CBSE)", "Competitive or board examination admit card"],
      ["transfer-certificate", "Transfer Certificate (TC)", "Institution leaving or transfer certificate"],
      ["exam-hall-tickets", "Exam Hall Tickets", "Official board or university exam hall ticket copy"],
    ]),
  },
  {
    id: "family",
    name: "Family, Civil & Status",
    iconName: "Users",
    description: "Ration card, birth, death, marriage, character, and domicile civil certificates",
    documents: makeDocs("family", "Family, Civil & Status", [
      ["ration-card", "Ration Card", "Telangana Food Security / Civil Supplies household card"],
      ["birth-certificate", "Birth Certificate", "Municipal or Gram Panchayat birth registration"],
      ["death-certificate", "Death Certificate", "Official civil registration death record"],
      ["marriage-certificate", "Marriage Certificate", "Registrar issued marriage registration proof"],
      ["character-certificate", "Character Certificate", "Conduct and character proof from authority or institute"],
      ["domicile-certificate", "Domicile Certificate", "Official state residence or nativity proof"],
    ]),
  },
  {
    id: "employment",
    name: "Employment & Professional",
    iconName: "Briefcase",
    description: "Appointment, salary, service, business licence, incorporation, and IP records",
    documents: makeDocs("employment", "Employment & Professional", [
      ["appointment-letter", "Appointment Letter", "Official job offer or appointment letter copy"],
      ["salary-slip", "Salary Slip", "Recent monthly pay statement from employer"],
      ["service-certificate", "Service Certificate", "Employment tenure, role, and experience proof"],
      ["trade-licence-certificate", "Trade Licence Certificate", "Municipal or Shops & Establishment trade licence"],
      ["incorporation-deed", "Incorporation Deed", "Company incorporation or partnership deed document"],
      ["intellectual-property-certificate", "Intellectual Property Certificate", "Trademark, copyright, or patent registration proof"],
    ]),
  },
  {
    id: "financial",
    name: "Financial & Property",
    iconName: "Landmark",
    description: "Income, caste, insurance, medical, tax, land, GST, bank, and utility documents",
    documents: makeDocs("financial", "Financial & Property", [
      ["income-certificate", "Income Certificate", "Revenue Dept annual family income certificate"],
      ["caste-certificate", "Caste Certificate", "Integrated SC/ST/BC/OC community proof certificate"],
      ["life-insurance-policy", "Life Insurance Policy", "Active life insurance policy bond or schedule"],
      ["medical-test-report", "Medical Test Report", "Recent diagnostic or certified medical report"],
      ["property-tax-receipt", "Property Tax Receipt", "Latest GHMC or municipal property tax receipt"],
      ["land-ownership-papers", "Land Ownership Papers", "Registered deed, title, or Dharani land record"],
      ["gstin-registration", "GSTIN Registration", "Goods and Services Tax registration certificate"],
      ["bank-passbook", "Bank Passbook", "Front page showing account number, IFSC, and name"],
      ["electricity-utility-bill", "Electricity Utility Bill", "Latest TSSPDCL / NPDCL residential or commercial bill"],
    ]),
  },
];

export const ALL_DOCUMENT_TYPES: DocumentTypeDef[] = DOCUMENT_CATEGORIES.flatMap(
  (c) => c.documents
);

export const TOTAL_DOCUMENT_COUNT = ALL_DOCUMENT_TYPES.length;
