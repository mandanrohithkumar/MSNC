import type { CertSchema } from "./generic-cert-schema";

// 4. Agriculture Income Certificate (Telugu)
export const AGRI_INCOME_SCHEMA: CertSchema = {
  serviceId: "ms-agri-income",
  shortTitle: "Agriculture Income Certificate",
  badgeText: "వెల: ₹ 1/- · Telugu Form",
  noticeTitle: "Agriculture Income Certificate Documents",
  noticeBody:
    "Attach Application Form (*), Pattadar Passbook / Title Deed copy, Ration Card copy, Water tax receipts copy, and one ID copy (# Ration Card / Voter ID / Masked Aadhaar).",
  docSlots: [
    { key: "ag-app-form", label: "Application Form", required: true },
    { key: "ag-ppb", label: "Pattadar Passbook / Title Deed Copy", required: true },
    { key: "ag-water-tax", label: "Water Tax Receipts Copy", required: false },
    {
      key: "identity_address_proof",
      label: "Ration Card / Voter ID / [Aadhaar Redacted] Copy",
      required: true,
      helper: "# Merged Ration Card & ID proof slot (any one accepted)",
    },
    {
      key: "applicant_signature",
      label: "Signature of the Applicant (ఇట్లు / తమ విధేయుడు)",
      required: true,
      isSignature: true,
      signatureRole: "applicant",
    },
    { key: "opt-alternate", label: "Add Alternate Document", required: false },
  ],
  sections: [
    {
      id: "header",
      title: "1. Header & Jurisdiction (శ్రీ తహశీల్దారు)",
      required: true,
      defaultOpen: true,
      fields: [
        { key: "applicantName", label: "Applicant Name (నాకు ...)", kind: "text", required: true, syncCore: "fullName" },
        { key: "district", label: "District (జిల్లా)", kind: "text", required: true, syncCore: "district" },
        { key: "mandal", label: "Mandal (మండలం)", kind: "text", required: true, syncCore: "mandal" },
        { key: "village", label: "Village (గ్రామము)", kind: "text", required: true, syncCore: "village" },
        { key: "fasliYear", label: "Year / Fasli (సంవత్సరం / ఫసలీ)", kind: "text", placeholder: "e.g. 2025-26 / Fasli 1435" },
        { key: "passbookSummary", label: "Passbook / Title Deed No. (summary)", kind: "text", placeholder: "e.g. T0102003..." },
      ],
    },
    {
      id: "landTable",
      title: "2. Land & Passbook Table (Repeatable Rows)",
      required: true,
      fields: [],
      tables: [
        {
          key: "lands",
          title: "Agricultural Land Holding Particulars",
          initialRows: 2,
          maxRows: 10,
          columns: [
            { key: "surveyNo", label: "సర్వే నెంబరు (Survey No.)" },
            { key: "extent", label: "విస్తీర్ణం (Extent / Area)" },
            { key: "passbookNo", label: "పాసు పుస్తకము / టైటిల్ డీడ్ నెం." },
            { key: "fasli", label: "Year / Fasli" },
          ],
        },
      ],
    },
    {
      id: "income",
      title: "3. Income & Purpose",
      required: true,
      fields: [
        { key: "cropDetails", label: "Crop / Cultivation Income Source (పంట వివరాలు)", kind: "text", required: true, placeholder: "e.g. Paddy / Cotton / Maize" },
        { key: "annualIncome", label: "Annual Income (Rs.)", kind: "number", required: true, placeholder: "e.g. 180000" },
        { key: "purpose", label: "Purpose (e.g. Bank Loan)", kind: "text", required: true, defaultValue: "Bank Loan", colSpan: 2 },
      ],
    },
    {
      id: "contact",
      title: "4. Contact Details",
      required: true,
      fields: [
        { key: "landline", label: "1. Landline No. (ల్యాండ్ ఫోన్ నెం.)", kind: "text" },
        { key: "mobileNo", label: "2. Mobile No. (మొబైల్ ఫోన్ నెం.)", kind: "text", required: true, syncCore: "phone" },
        { key: "email", label: "3. Email ID (మెయిల్ ఐ.డి.)", kind: "text", colSpan: 2, syncCore: "email" },
      ],
    },
  ],
  pages: [
    {
      pageNumber: 1,
      headerStyle: "meeseva-emblem",
      topRightNote: "వెల: ₹ 1/-",
      lang: "te",
      blocks: [
        { type: "heading", text: "వ్యవసాయ భూమిపై వచ్చు ఆదాయ ధృవపత్రము పొందుటకు దరఖాస్తు", align: "center", size: "md" },
        { type: "paragraph", text: "శ్రీ తహశీల్దారు\n{mandal} మండలము వారికి,\n{district} జిల్లా", bold: true, size: "sm" },
        {
          type: "paragraph",
          text: "అయ్యా!\nనాకు {applicantName}, {village} గ్రామములో {mandal} మండలంలో ఈ క్రింది తెలియపర్చిన సర్వే నెంబర్లలో వ్యవసాయ భూమిని {fasliYear} సంవత్సరంలో పట్టాదారు పాసుపుస్తకము/టైటిల్ డీడ్ నెం. {passbookSummary} పొందియుంటిని.",
          indent: true,
          size: "sm",
        },
        { type: "table", tableKey: "lands" },
        {
          type: "paragraph",
          text: "సదరు భూములలో నేను {cropDetails} పంట ద్వారా నేను ఒక సంవత్సరమునకు (ఫసలీ)కి రూ. {annualIncome}/-ల ఆదాయం పొందుతున్నాను. నాకు {purpose} నిమిత్తం ఈ ధృవపత్రము అవసరమై ఉన్నది. కావున ఏలిన వారు నాకు గల వ్యవసాయ భూములపై ఆదాయ ధృవపత్రము యిప్పించగలరని కోరుచున్నాను.",
          indent: true,
          size: "sm",
        },
        {
          type: "doc-list",
          title: "జతపరచబడిన పత్రాలు:",
          items: [
            "01. పట్టాదారు పాసు పుస్తకములు / టైటిల్ డీడ్ నకలు",
            "02. రేషన్ కార్డు నకలు",
            "03. నీటి తీరువా పన్నుల నకలు",
          ],
        },
        {
          type: "signatures",
          slots: [{ role: "applicant", label: "ఇట్లు\n(తమ విధేయుడు)" }],
        },
        {
          type: "doc-list",
          title: "జతపరచవలసినవి:",
          items: [
            "1. అప్లికేషన్ ఫారమ్ *",
            "2. రేషన్ కార్డు / ఆధార్ కార్డు / ఓటరు గుర్తింపుకార్డు నకలు #",
          ],
          note: "(* ఖచ్చితంగా జతపరచవలెను. # ఏదో ఒకటి జతచేయవలెను)",
        },
        {
          type: "row",
          items: [
            { key: "landline", label: "1. ల్యాండ్ ఫోన్ నెం." },
            { key: "mobileNo", label: "2. మొబైల్ ఫోన్ నెం." },
            { key: "email", label: "3. మెయిల్ ఐ.డి." },
          ],
        },
      ],
    },
  ],
  verifyChecks: [
    { id: "jurisdiction", label: "Tahsildar Jurisdiction", requiredKeys: ["applicantName", "district", "mandal", "village"] },
    { id: "income", label: "Crop & Annual Income", requiredKeys: ["cropDetails", "annualIncome", "purpose"] },
    { id: "phone", label: "Mobile No", check: "phone" },
    { id: "docs", label: "Required Documents", check: "docs" },
    { id: "sigs", label: "Applicant Sign-Off", check: "signatures" },
  ],
  summaryKeys: [
    { outKey: "passbookNo", fieldKey: "passbookSummary" },
    { outKey: "annualIncome", fieldKey: "annualIncome" },
  ],
};

// 5. Non-Availability Birth Certificate (GHMC)
export const NA_BIRTH_SCHEMA: CertSchema = {
  serviceId: "ms-na-birth",
  shortTitle: "Non-Availability Birth Certificate",
  badgeText: "GHMC · Birth & Death Registrar",
  noticeTitle: "Attested Photocopy Enclosures (GHMC)",
  noticeBody:
    "Attach attested photocopies of Ration Card/Residence Proof, School Bonafide, Secondary School Marks Sheet, Notarized Affidavit, and optional supporting documents.",
  docSlots: [
    { key: "identity_address_proof", label: "Ration Card / Residence Proof (Attested)", required: true },
    { key: "nab-bonafide", label: "School Bonafide Certificate (Attested)", required: true },
    { key: "nab-ssc", label: "Secondary School Marks Sheet (Attested)", required: true },
    { key: "nab-affidavit", label: "Notarized Affidavit (Attested)", required: true },
    { key: "nab-other", label: "Any Other Supporting Documents", required: false, helper: "Specify document description in form if attached" },
    {
      key: "applicant_signature",
      label: "Signature of the Applicant",
      required: true,
      isSignature: true,
      signatureRole: "applicant",
    },
    { key: "opt-alternate", label: "Add Alternate Document", required: false },
  ],
  sections: [
    {
      id: "header",
      title: "1. Header & Jurisdiction (GHMC)",
      required: true,
      defaultOpen: true,
      fields: [
        { key: "fromName", label: "From — Name", kind: "text", required: true, syncCore: "fullName" },
        { key: "telephone", label: "From — Telephone No", kind: "text", required: true, syncCore: "phone" },
        { key: "fromAddress", label: "From — Address", kind: "textarea", required: true, colSpan: 2, syncCore: "street" },
        { key: "circleNo", label: "To — GHMC Circle No.", kind: "text", required: true, placeholder: "e.g. Circle 20" },
        { key: "endorsementDate", label: "Endorsement Dated", kind: "date" },
        { key: "endorsementRefNo", label: "Endorsement Ref. No.", kind: "text", placeholder: "e.g. GHMC/BD/..." },
      ],
    },
    {
      id: "applicant",
      title: "2. Applicant & Employment",
      required: true,
      fields: [
        { key: "relationType", label: "Relation", kind: "radio", required: true, options: ["S/o.", "W/o."], defaultValue: "S/o." },
        { key: "relationName", label: "Father / Husband Name", kind: "text", required: true },
        { key: "age", label: "Age (Years)", kind: "number", required: true },
        { key: "designationOffice", label: "Designation & Office Address", kind: "textarea", colSpan: 2 },
        { key: "residentialHNo", label: "Residential Address (Complete H.No.)", kind: "textarea", required: true, colSpan: 2 },
      ],
    },
    {
      id: "child",
      title: "3. Child & Birth Declaration",
      required: true,
      fields: [
        { key: "childGender", label: "Child Gender", kind: "radio", required: true, options: ["Male", "Female"] },
        { key: "dateOfBirth", label: "Date of Birth", kind: "date", required: true },
        { key: "placeOfBirth", label: "Place of Birth", kind: "text", required: true, colSpan: 2 },
        { key: "otherDocDesc", label: "5. Any Other Supporting Documents (Description)", kind: "text", colSpan: 2 },
        {
          key: "declConfirmed",
          label: "I confirm the above birth delivery details are true and enclose attested copies for Non-Availability Certificate.",
          kind: "checkbox",
          required: true,
          defaultValue: "true",
          colSpan: 2,
        },
      ],
    },
  ],
  pages: [
    {
      pageNumber: 1,
      headerStyle: "meeseva-emblem",
      blocks: [
        { type: "heading", text: "APPLICATION FOR NON AVAILABILITY CERTIFICATE FOR BIRTH", align: "center", size: "md" },
        {
          type: "row",
          items: [
            { key: "fromName", label: "From — Name" },
            { key: "circleNo", label: "To: Registrar B&D, Circle No." },
          ],
        },
        { type: "row", items: [{ key: "fromAddress", label: "Address" }, { key: "telephone", label: "Telephone No" }] },
        { type: "paragraph", text: "Greater Hyderabad Municipal Corporation, Hyderabad.\nSir,\nSub: Request of Non-availability Certificate – Reg.", size: "sm" },
        { type: "row", items: [{ key: "endorsementDate", label: "Ref: Your Endorsement Dated" }, { key: "endorsementRefNo", label: "No." }] },
        {
          type: "paragraph",
          text: "I, {fromName}, {relationType} {relationName}, Aged about {age} years working as {designationOffice} (Designation & office Address) Residing at H.No. {residentialHNo}.",
          size: "sm",
        },
        {
          type: "paragraph",
          text: "I declare that My wife Delivered {childGender} child in {placeOfBirth} (Place of Birth) on {dateOfBirth} (Date of Birth).",
          bold: true,
          size: "sm",
        },
        {
          type: "doc-list",
          title: "I hereby enclose the following photo copies with attestation for issuance of Non-Availability Certificate:",
          items: [
            "1. Ration Card / Any other Residence Proof",
            "2. School Bonafide Certificate",
            "3. Secondary School Marks Sheet",
            "4. Notarized Affidavit",
            "5. Any other supporting documents if any please specify",
          ],
        },
        { type: "field", key: "otherDocDesc", label: "Other Supporting Doc Specification" },
        {
          type: "signatures",
          slots: [{ role: "applicant", label: "Signature of the Applicant" }],
        },
      ],
    },
  ],
  verifyChecks: [
    { id: "header", label: "From / GHMC Circle", requiredKeys: ["fromName", "circleNo", "fromAddress"] },
    { id: "child", label: "Child & Birth Details", requiredKeys: ["childGender", "placeOfBirth", "dateOfBirth"] },
    { id: "phone", label: "Telephone No", check: "phone" },
    { id: "docs", label: "Attested Enclosures", check: "docs" },
    { id: "sigs", label: "Applicant Signature", check: "signatures" },
  ],
  summaryKeys: [
    { outKey: "office", fieldKey: "circleNo" },
    { outKey: "dateOfBirth", fieldKey: "dateOfBirth" },
  ],
};

// 6. Non-Availability Death Certificate (CDMA Telangana)
export const NA_DEATH_SCHEMA: CertSchema = {
  serviceId: "ms-na-death",
  shortTitle: "Non-Availability Death Certificate",
  badgeText: "Price: ₹1 · CDMA Telangana",
  noticeTitle: "CDMA Non-Availability Death Certificate",
  noticeBody:
    "Attach the Application Form and Applicant Signature. Verify Registration Unit ID and District Name under CDMA Department, Telangana.",
  docSlots: [
    { key: "nad-app-form", label: "Application Form", required: true },
    {
      key: "applicant_signature",
      label: "Signature of the Applicant",
      required: true,
      isSignature: true,
      signatureRole: "applicant",
    },
    { key: "opt-alternate", label: "Add Alternate Document", required: false },
  ],
  sections: [
    {
      id: "header",
      title: "1. Header & Jurisdiction (CDMA Telangana)",
      required: true,
      defaultOpen: true,
      fields: [
        { key: "fromName", label: "From — Name", kind: "text", required: true, syncCore: "fullName" },
        { key: "telephone", label: "From — Telephone No", kind: "text", required: true, syncCore: "phone" },
        { key: "fromAddress", label: "From — Address", kind: "textarea", required: true, colSpan: 2, syncCore: "street" },
        { key: "regUnitId", label: "To — Registration Unit ID", kind: "text", required: true, placeholder: "CDMA Registration Unit ID" },
        { key: "districtName", label: "District Name", kind: "text", required: true, syncCore: "district" },
      ],
    },
    {
      id: "applicant",
      title: "2. Applicant & Employment",
      required: true,
      fields: [
        { key: "relationType", label: "Relation", kind: "radio", required: true, options: ["S/o.", "W/o."], defaultValue: "S/o." },
        { key: "relationName", label: "Father / Husband Name", kind: "text", required: true },
        { key: "age", label: "Age (Years)", kind: "number", required: true },
        { key: "designationOffice", label: "Designation & Office Address", kind: "textarea", colSpan: 2 },
        { key: "residentialHNo", label: "Residential Address (H.No. & Full Address)", kind: "textarea", required: true, colSpan: 2 },
      ],
    },
    {
      id: "deceased",
      title: "3. Deceased & Death Declaration",
      required: true,
      fields: [
        { key: "deceasedRelation", label: "Relation with Deceased", kind: "text", required: true, placeholder: "e.g. Father / Mother / Spouse" },
        { key: "deceasedName", label: "Name of the Deceased", kind: "text", required: true },
        { key: "placeOfDeath", label: "Place of Death", kind: "text", required: true, colSpan: 2 },
        { key: "causeOfDeath", label: "Cause of Death", kind: "text", required: true },
        { key: "dateOfDeath", label: "Date of Death", kind: "date", required: true },
        {
          key: "declConfirmed",
          label: "I hereby declare that the above-mentioned information is correct up to my knowledge and I bear the responsibility for the correctness of the above-mentioned.",
          kind: "checkbox",
          required: true,
          defaultValue: "true",
          colSpan: 2,
        },
      ],
    },
  ],
  pages: [
    {
      pageNumber: 1,
      headerStyle: "meeseva-emblem",
      topRightNote: "Price: ₹1",
      blocks: [
        { type: "heading", text: "APPLICATION FOR NON AVAILABILITY CERTIFICATE FOR DEATH", align: "center", underline: true, size: "md" },
        {
          type: "row",
          items: [
            { key: "fromName", label: "From — Name" },
            { key: "regUnitId", label: "To: Registrar B&D, Unit ID" },
          ],
        },
        {
          type: "row",
          items: [
            { key: "fromAddress", label: "Address" },
            { key: "districtName", label: "District Name" },
          ],
        },
        { type: "field", key: "telephone", label: "Telephone No" },
        { type: "paragraph", text: "CDMA Department, Telangana.\nSir,\nSub: Request of Non-availability for Death Certificate – Reg.", size: "sm" },
        {
          type: "paragraph",
          text: "I, {fromName}, {relationType} {relationName}, Aged about {age} years working as {designationOffice} (Designation & office Address) Residing at H.No. {residentialHNo}.",
          size: "sm",
        },
        {
          type: "paragraph",
          text: "I declare that My {deceasedRelation} {deceasedName} (Relation & Name) died at {placeOfDeath} (Place of Death) because of {causeOfDeath} (Cause of Death) on {dateOfDeath} (Date of Death).",
          bold: true,
          size: "sm",
        },
        {
          type: "checkbox",
          key: "declConfirmed",
          label: "I hereby declare that the above-mentioned information is correct up to my knowledge and I bear the responsibility for the correctness of the above-mentioned.",
        },
        {
          type: "doc-list",
          title: "Documents to be enclosed:",
          items: ["1. Application Form"],
        },
        {
          type: "signatures",
          slots: [{ role: "applicant", label: "Signature of the Applicant" }],
        },
      ],
    },
  ],
  verifyChecks: [
    { id: "header", label: "From / CDMA Unit", requiredKeys: ["fromName", "regUnitId", "districtName"] },
    { id: "deceased", label: "Deceased & Death Info", requiredKeys: ["deceasedRelation", "deceasedName", "placeOfDeath", "causeOfDeath", "dateOfDeath"] },
    { id: "phone", label: "Telephone No", check: "phone" },
    { id: "docs", label: "Required Docs", check: "docs" },
    { id: "sigs", label: "Applicant Signature", check: "signatures" },
  ],
  summaryKeys: [
    { outKey: "deceasedName", fieldKey: "deceasedName" },
    { outKey: "dateOfDeath", fieldKey: "dateOfDeath" },
  ],
};
