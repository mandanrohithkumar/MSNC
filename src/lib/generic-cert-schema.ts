import type { SignatureInkColor } from "./signature-cleanup";
import type { UploadedFileRef, UserAccount } from "./types";

export const AADHAAR_REDACTED = "[Aadhaar Redacted]";

export type CertFieldKind =
  | "text"
  | "textarea"
  | "date"
  | "number"
  | "select"
  | "radio"
  | "toggle"
  | "checkbox"
  | "masked-aadhaar"
  | "readonly-note";

export interface CertFieldDef {
  key: string;
  label: string;
  kind: CertFieldKind;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  defaultValue?: string;
  uppercase?: boolean;
  colSpan?: 1 | 2;
  helper?: string;
  /** Shows this field only when values[showWhen.field] equals showWhen.equals */
  showWhen?: { field: string; equals: string };
  /** Maps directly to core Applicant Info / Jurisdiction inputs */
  syncCore?: "fullName" | "phone" | "email" | "street" | "district" | "mandal" | "village" | "town" | "pinCode";
  /** For masked-aadhaar or verification note tone */
  tone?: "amber" | "sky" | "emerald";
}

export interface CertTableColumnDef {
  key: string;
  label: string;
  placeholder?: string;
}

export interface CertTableDef {
  key: string;
  title: string;
  /** Optional toggle field key controlling Available / Not Available visibility */
  toggleField?: string;
  toggleValue?: string;
  columns: CertTableColumnDef[];
  initialRows?: number;
  maxRows?: number;
  note?: string;
}

export interface CertSectionDef {
  id: string;
  title: string;
  required?: boolean;
  defaultOpen?: boolean;
  fields: CertFieldDef[];
  tables?: CertTableDef[];
}

export interface CertDocSlotDef {
  key: string;
  label: string;
  required: boolean;
  helper?: string;
  acceptHint?: string; // e.g. "PDF Format" or "JPG/JPEG Format"
  isSignature?: boolean;
  signatureRole?: "applicant" | "parent";
  isPhoto?: boolean;
}

export type CertPdfBlock =
  | { type: "heading"; text: string; align?: "center" | "left" | "right"; underline?: boolean; size?: "lg" | "md" | "sm" }
  | { type: "paragraph"; text: string; indent?: boolean; bold?: boolean; italic?: boolean; size?: "sm" | "xs" }
  | { type: "field"; key: string; label?: string; uppercase?: boolean }
  | { type: "row"; items: Array<{ key: string; label?: string; uppercase?: boolean }> }
  | { type: "checkbox"; key: string; label: string }
  | { type: "table"; tableKey: string; showWhen?: { field: string; equals: string } }
  | { type: "doc-list"; title?: string; items: string[]; note?: string }
  | { type: "readonly-box"; title?: string; text: string; footerItems?: string[] }
  | { type: "signatures"; slots: Array<{ role: "applicant" | "parent"; label: string }>; placeKey?: string; dateKey?: string; showContactKeys?: Array<{ key: string; label: string }> }
  | { type: "photo-banner"; title: string; subtitle?: string; refLines?: string[]; showPhoto?: boolean };

export interface CertPdfPageDef {
  pageNumber: number;
  headerStyle: "meeseva-emblem" | "telangana-text" | "plain-govt" | "none";
  topRightNote?: string;
  readOnlyBanner?: string;
  showTopRightPhoto?: boolean;
  lang?: "en" | "te";
  blocks: CertPdfBlock[];
}

export interface CertSchema {
  serviceId: string;
  shortTitle: string;
  badgeText: string;
  noticeTitle: string;
  noticeBody: string;
  uploadPolicy?: {
    maxTotalBytes?: number;
    maxLabel?: string;
    pdfOnly?: boolean;
    singlePdfNote?: string;
    photoAsImageNote?: boolean;
  };
  docSlots: CertDocSlotDef[];
  sections: CertSectionDef[];
  pages: CertPdfPageDef[];
  /** Keys summarized in verification check strip */
  verifyChecks: Array<{
    id: string;
    label: string;
    requiredKeys?: string[];
    check?: "phone" | "signatures" | "docs" | "aadhaar-masked" | "income-under-8l";
  }>;
  /** Default values for specific fields if core context lacks them */
  defaults?: Record<string, string>;
  /** Extra summary fields written into ApplicationRecord.formData */
  summaryKeys?: Array<{ outKey: string; fieldKey: string }>;
}

export interface CertDraftState {
  values: Record<string, string>;
  tables: Record<string, Array<Record<string, string>>>;
  signatureInk: SignatureInkColor;
  verificationNotes: string;
}

export interface CertVerificationItem {
  id: string;
  label: string;
  status: "verified" | "warning" | "mismatch";
  detail: string;
}

export function createInitialCertDraft(
  schema: CertSchema,
  ctx: {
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
  }
): CertDraftState {
  const values: Record<string, string> = { ...(schema.defaults ?? {}) };
  const today = new Date().toISOString().slice(0, 10);

  for (const sec of schema.sections) {
    for (const f of sec.fields) {
      if (f.kind === "readonly-note") continue;
      if (f.kind === "masked-aadhaar") {
        values[f.key] = ctx.aadhaarDigits.length >= 4 ? AADHAAR_REDACTED : "";
        continue;
      }
      if (values[f.key] === undefined) {
        values[f.key] = f.defaultValue ?? "";
      }
      if (f.syncCore === "fullName" && !values[f.key]) {
        values[f.key] = f.uppercase ? ctx.fullName.toUpperCase() : ctx.fullName;
      } else if (f.syncCore === "phone" && !values[f.key]) {
        values[f.key] = ctx.phone;
      } else if (f.syncCore === "email" && !values[f.key]) {
        values[f.key] = ctx.email;
      } else if (f.syncCore === "street" && !values[f.key]) {
        values[f.key] = f.uppercase ? ctx.street.toUpperCase() : ctx.street;
      } else if (f.syncCore === "district" && !values[f.key]) {
        values[f.key] = ctx.district;
      } else if (f.syncCore === "mandal" && !values[f.key]) {
        values[f.key] = ctx.mandal;
      } else if (f.syncCore === "village" && !values[f.key]) {
        values[f.key] = ctx.village;
      } else if (f.syncCore === "town" && !values[f.key]) {
        values[f.key] = ctx.town || ctx.village;
      } else if (f.syncCore === "pinCode" && !values[f.key]) {
        values[f.key] = ctx.pinCode;
      } else if (f.kind === "date" && f.key.toLowerCase().includes("decl") && !values[f.key]) {
        values[f.key] = today;
      }
    }
  }

  const tables: Record<string, Array<Record<string, string>>> = {};
  for (const sec of schema.sections) {
    for (const tbl of sec.tables ?? []) {
      const count = tbl.initialRows ?? 1;
      tables[tbl.key] = Array.from({ length: count }, () => {
        const row: Record<string, string> = {};
        for (const col of tbl.columns) row[col.key] = "";
        return row;
      });
    }
  }

  return {
    values,
    tables,
    signatureInk: "black",
    verificationNotes: ctx.notes.trim(),
  };
}

export function interpolateTemplate(
  template: string,
  values: Record<string, string>
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k: string) => {
    const v = values[k];
    return v && v.trim() ? v.trim() : "________";
  });
}

export function findRoleSignatureDoc(
  schema: CertSchema,
  docs: UploadedFileRef[],
  role: "applicant" | "parent"
): UploadedFileRef | undefined {
  const slotLabels = schema.docSlots
    .filter((s) => s.isSignature && s.signatureRole === role)
    .map((s) => s.label.toLowerCase());

  if (slotLabels.length > 0) {
    const exact = docs.find((d) =>
      slotLabels.some((lbl) => d.docLabel.toLowerCase() === lbl)
    );
    if (exact) return exact;
  }

  return docs.find((d) => {
    const label = d.docLabel.toLowerCase();
    const name = d.fileName.toLowerCase();
    const isParentWord =
      label.includes("parent") ||
      label.includes("guardian") ||
      label.includes("father") ||
      label.includes("husband") ||
      name.includes("parent") ||
      name.includes("guardian");
    const isSig = label.includes("signature") || name.includes("sign");
    return role === "parent" ? isParentWord && isSig : !isParentWord && isSig;
  });
}

export function findSchemaPhotoDoc(
  schema: CertSchema,
  docs: UploadedFileRef[]
): UploadedFileRef | undefined {
  const photoLabels = schema.docSlots
    .filter((s) => s.isPhoto)
    .map((s) => s.label.toLowerCase());

  return docs.find((d) => {
    const label = d.docLabel.toLowerCase();
    const matched =
      photoLabels.includes(label) ||
      label.includes("photograph") ||
      label.includes("passport size photo");
    if (!matched) return false;
    return (
      d.mimeType.startsWith("image/") ||
      /\.(png|jpe?g|webp|gif|bmp)$/i.test(d.fileName)
    );
  });
}

export function runSchemaVerification(
  schema: CertSchema,
  draft: CertDraftState,
  user: UserAccount | null,
  uploadedDocs: UploadedFileRef[]
): CertVerificationItem[] {
  const items: CertVerificationItem[] = [];

  for (const chk of schema.verifyChecks) {
    if (chk.check === "phone") {
      const candidate =
        draft.values.mobileNo ||
        draft.values.contactNumber ||
        draft.values.phone ||
        draft.values.telephone ||
        user?.phone ||
        "";
      const digits = candidate.replace(/\D/g, "");
      items.push({
        id: chk.id,
        label: chk.label,
        status: digits.length === 10 ? "verified" : "mismatch",
        detail:
          digits.length === 10
            ? `Verified 10-digit number (${digits})`
            : "Enter a valid 10-digit mobile / telephone number",
      });
      continue;
    }

    if (chk.check === "aadhaar-masked") {
      items.push({
        id: chk.id,
        label: chk.label,
        status: "verified",
        detail: `Protected as ${AADHAAR_REDACTED} in UI & PDF exports`,
      });
      continue;
    }

    if (chk.check === "signatures") {
      const requiredRoles = Array.from(
        new Set(
          schema.docSlots
            .filter((s) => s.isSignature && s.required)
            .map((s) => s.signatureRole ?? "applicant")
        )
      );
      const missing = requiredRoles.filter(
        (role) => !findRoleSignatureDoc(schema, uploadedDocs, role)
      );
      items.push({
        id: chk.id,
        label: chk.label,
        status: missing.length === 0 ? "verified" : "warning",
        detail:
          missing.length === 0
            ? "Signature(s) cleaned & ready on baseline"
            : `Missing: ${missing.map((m) => (m === "parent" ? "Parent/Guardian" : "Applicant")).join(", ")}`,
      });
      continue;
    }

    if (chk.check === "docs") {
      const requiredNonSig = schema.docSlots.filter((s) => s.required && !s.isSignature);
      const missing = requiredNonSig.filter(
        (slot) => !uploadedDocs.some((d) => d.docLabel === slot.label)
      );
      items.push({
        id: chk.id,
        label: chk.label,
        status: missing.length === 0 ? "verified" : "warning",
        detail:
          missing.length === 0
            ? `All ${requiredNonSig.length} required document(s) attached`
            : `Pending: ${missing.slice(0, 3).map((m) => m.label).join(", ")}${
                missing.length > 3 ? ` +${missing.length - 3} more` : ""
              }`,
      });
      continue;
    }

    if (chk.check === "income-under-8l") {
      const empSum = (draft.tables.employmentIncome ?? []).reduce(
        (sum, r) => sum + (Number((r.annualIncome ?? "").replace(/[^0-9.]/g, "")) || 0),
        0
      );
      const busSum = (draft.tables.businessIncome ?? []).reduce(
        (sum, r) => sum + (Number((r.annualIncome ?? "").replace(/[^0-9.]/g, "")) || 0),
        0
      );
      const total = empSum + busSum;
      items.push({
        id: chk.id,
        label: chk.label,
        status: total < 800000 ? "verified" : "mismatch",
        detail:
          total === 0
            ? "Below Rs. 8 Lakhs threshold (add income rows if applicable)"
            : total < 800000
              ? `Declared sum: Rs. ${total.toLocaleString("en-IN")} (< Rs. 8,00,000)`
              : `Rs. ${total.toLocaleString("en-IN")} exceeds EWS Rs. 8,00,000 limit`,
      });
      continue;
    }

    const reqKeys = chk.requiredKeys ?? [];
    const filled = reqKeys.filter((k) => Boolean((draft.values[k] ?? "").trim()));
    items.push({
      id: chk.id,
      label: chk.label,
      status:
        reqKeys.length === 0 || filled.length === reqKeys.length
          ? "verified"
          : filled.length > 0
            ? "warning"
            : "mismatch",
      detail:
        filled.length === reqKeys.length
          ? `All ${reqKeys.length} field(s) filled`
          : `${filled.length}/${reqKeys.length} field(s) completed`,
    });
  }

  return items;
}
