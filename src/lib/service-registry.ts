import type { CertDocSlotDef, CertSchema } from "./generic-cert-schema";

export const CANONICAL_ADDRESS_SCOPES = [
  "permanent_address",
  "present_address",
  "office_address",
  "birth_place_address",
  "informant_address",
] as const;

export type CanonicalAddressScope = (typeof CANONICAL_ADDRESS_SCOPES)[number];

export type CanonicalSignatureRole =
  | "applicant_signature"
  | "parent_guardian_signature"
  | "cross_photo_signature"
  | "declaration_signature";

export interface NormalizedDocSlot {
  key: string;
  label: string;
  required: boolean;
  helper?: string;
  signatureRole?: CanonicalSignatureRole;
}

export interface ServiceRegistryMeta {
  serviceId: string;
  label: string;
  renderer: "dedicated" | "schema";
  addressScopes: CanonicalAddressScope[];
  signatureRoles: CanonicalSignatureRole[];
  aadhaarMasked: true;
}

/**
 * Single Source of Truth registry covering all 13 audited certificate/PAN workflows
 * (plus the 4 earlier MeeSeva PDF workflows) keyed strictly by serviceId.
 */
export const SERVICE_REGISTRY_META: Record<string, ServiceRegistryMeta> = {
  "ms-ration-card": {
    serviceId: "ms-ration-card",
    label: "New Ration Card",
    renderer: "dedicated",
    addressScopes: ["present_address", "permanent_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-ration-correction": {
    serviceId: "ms-ration-correction",
    label: "Ration Card Correction",
    renderer: "dedicated",
    addressScopes: ["permanent_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-death-cert": {
    serviceId: "ms-death-cert",
    label: "Death Certificate",
    renderer: "dedicated",
    addressScopes: ["present_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-birth-cert": {
    serviceId: "ms-birth-cert",
    label: "Birth Certificate",
    renderer: "dedicated",
    addressScopes: ["birth_place_address", "present_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-missing-doc": {
    serviceId: "ms-missing-doc",
    label: "Missing Document File",
    renderer: "dedicated",
    addressScopes: ["permanent_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-income-cert": {
    serviceId: "ms-income-cert",
    label: "Income Certificate",
    renderer: "dedicated",
    addressScopes: ["permanent_address"],
    signatureRoles: ["applicant_signature", "parent_guardian_signature"],
    aadhaarMasked: true,
  },
  "ms-caste-cert": {
    serviceId: "ms-caste-cert",
    label: "Caste Certificate (Form-2)",
    renderer: "dedicated",
    addressScopes: ["permanent_address"],
    signatureRoles: ["applicant_signature", "parent_guardian_signature"],
    aadhaarMasked: true,
  },
  "ms-ncl-cert": {
    serviceId: "ms-ncl-cert",
    label: "Non-Creamy Layer (NCL) Certificate",
    renderer: "schema",
    addressScopes: ["present_address", "permanent_address"],
    signatureRoles: ["applicant_signature", "parent_guardian_signature"],
    aadhaarMasked: true,
  },
  "ms-ews-cert": {
    serviceId: "ms-ews-cert",
    label: "EWS Certificate",
    renderer: "schema",
    addressScopes: ["permanent_address"],
    signatureRoles: ["applicant_signature", "parent_guardian_signature"],
    aadhaarMasked: true,
  },
  "ms-obc-cert": {
    serviceId: "ms-obc-cert",
    label: "OBC Certificate (Annexure-B)",
    renderer: "schema",
    addressScopes: ["permanent_address", "present_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-agri-income": {
    serviceId: "ms-agri-income",
    label: "Agriculture Income Certificate",
    renderer: "schema",
    addressScopes: ["permanent_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-na-birth": {
    serviceId: "ms-na-birth",
    label: "Non-Availability Birth Certificate",
    renderer: "schema",
    addressScopes: ["present_address", "birth_place_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-na-death": {
    serviceId: "ms-na-death",
    label: "Non-Availability Death Certificate",
    renderer: "schema",
    addressScopes: ["present_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-ubc": {
    serviceId: "ms-ubc",
    label: "UBC / CDMA Birth Corrections",
    renderer: "schema",
    addressScopes: ["birth_place_address", "permanent_address", "informant_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-gap-cert": {
    serviceId: "ms-gap-cert",
    label: "Gap Certificate",
    renderer: "schema",
    addressScopes: ["permanent_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ms-nativity-cert": {
    serviceId: "ms-nativity-cert",
    label: "Nativity Certificate",
    renderer: "schema",
    addressScopes: ["present_address", "permanent_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
  "ow-pan-services-new-pan-49a": {
    serviceId: "ow-pan-services-new-pan-49a",
    label: "New PAN Card (Form No. 49A)",
    renderer: "dedicated",
    addressScopes: ["present_address", "office_address"],
    signatureRoles: ["applicant_signature"],
    aadhaarMasked: true,
  },
};

function warnDev(message: string) {
  if (process.env.NODE_ENV !== "production") {
    console.warn(`[MSN Service Registry] ${message}`);
  }
}

/**
 * Deduplicates document slots by canonical docKey and by explicit signatureRole.
 * Guarantees no service ever renders duplicate upload rows or repeated signature inputs.
 */
export function deduplicateDocSlots(
  serviceId: string,
  slots: NormalizedDocSlot[]
): NormalizedDocSlot[] {
  const seenKeys = new Set<string>();
  const seenSigRoles = new Set<string>();
  const result: NormalizedDocSlot[] = [];

  for (const slot of slots) {
    const key = slot.key.trim();
    if (seenKeys.has(key)) {
      warnDev(`Duplicate docKey "${key}" stripped from service "${serviceId}".`);
      continue;
    }
    if (slot.signatureRole && seenSigRoles.has(slot.signatureRole)) {
      warnDev(
        `Duplicate signatureRole "${slot.signatureRole}" stripped from service "${serviceId}" (key "${key}").`
      );
      continue;
    }
    seenKeys.add(key);
    if (slot.signatureRole) seenSigRoles.add(slot.signatureRole);
    result.push(slot);
  }

  return result;
}

/**
 * Load-time schema sanitizer & validator guaranteeing unique docKeys, signature roles,
 * section IDs, fieldKeys, and table.column keys within every schema-driven certificate.
 */
export function deduplicateCertSchema(schema: CertSchema): CertSchema {
  const seenDocKeys = new Set<string>();
  const seenSigRoles = new Set<string>();
  const cleanDocs: CertDocSlotDef[] = [];

  for (const d of schema.docSlots) {
    if (seenDocKeys.has(d.key)) {
      warnDev(`Duplicate schema docKey "${d.key}" in "${schema.serviceId}".`);
      continue;
    }
    const roleKey = d.isSignature ? (d.signatureRole ?? "applicant") : null;
    if (roleKey && seenSigRoles.has(roleKey)) {
      warnDev(`Duplicate schema signatureRole "${roleKey}" in "${schema.serviceId}".`);
      continue;
    }
    seenDocKeys.add(d.key);
    if (roleKey) seenSigRoles.add(roleKey);
    cleanDocs.push(d);
  }

  const seenSectionIds = new Set<string>();
  const seenFieldKeys = new Set<string>();
  const seenTableKeys = new Set<string>();

  const cleanSections = schema.sections
    .filter((sec) => {
      if (seenSectionIds.has(sec.id)) {
        warnDev(`Duplicate section.id "${sec.id}" in "${schema.serviceId}".`);
        return false;
      }
      seenSectionIds.add(sec.id);
      return true;
    })
    .map((sec) => {
      const cleanFields = sec.fields.filter((f) => {
        if (seenFieldKeys.has(f.key)) {
          warnDev(
            `Duplicate fieldKey "${f.key}" stripped from "${schema.serviceId}" section "${sec.id}".`
          );
          return false;
        }
        seenFieldKeys.add(f.key);
        return true;
      });

      const cleanTables = (sec.tables ?? [])
        .filter((tbl) => {
          if (seenTableKeys.has(tbl.key)) {
            warnDev(`Duplicate table.key "${tbl.key}" in "${schema.serviceId}".`);
            return false;
          }
          seenTableKeys.add(tbl.key);
          return true;
        })
        .map((tbl) => {
          const seenCols = new Set<string>();
          const cleanCols = tbl.columns.filter((c) => {
            const namespaced = `${tbl.key}.${c.key}`;
            if (seenCols.has(namespaced)) {
              warnDev(`Duplicate column "${namespaced}" in "${schema.serviceId}".`);
              return false;
            }
            seenCols.add(namespaced);
            return true;
          });
          return { ...tbl, columns: cleanCols };
        });

      return { ...sec, fields: cleanFields, tables: cleanTables };
    });

  return {
    ...schema,
    docSlots: cleanDocs,
    sections: cleanSections,
  };
}
