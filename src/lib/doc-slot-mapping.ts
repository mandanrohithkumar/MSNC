import { ALL_DOCUMENT_TYPES } from "./documents-catalog";
import type { DocumentTypeDef } from "./types";

const DOC_BY_ID = new Map<string, DocumentTypeDef>(
  ALL_DOCUMENT_TYPES.map((d) => [d.id, d])
);

export function getDocumentTypeById(id: string): DocumentTypeDef | null {
  return DOC_BY_ID.get(id) ?? null;
}

export interface SlotDocMapping {
  /** Primary canonical document type ID from the 45-doc index */
  primaryDocTypeId: string;
  /** Exact DocumentTypeDef for the primary doc type */
  primaryDocType: DocumentTypeDef;
  /** All valid canonical docTypeIds when a slot accepts multiple proofs (e.g., POI/POA/POB) */
  candidateIds: string[];
  /** True when only one exact 45-doc type matches; false when user can pick among candidates */
  isStrictSingle: boolean;
  /** True for optional "Add Alternate Document" slot — never auto-prefilled from Vault */
  isAlternateSlot?: boolean;
  /**
   * True when uploading/prefilling should auto-sync with the active profile's 45-doc Locker.
   * False for explicitly third-party slots (e.g., Deceased Aadhaar, Parents' Signature, Family Aadhaar)
   * so they still undergo strict Vision AI validation without overwriting the active profile's own record.
   */
  syncWithLocker: boolean;
}

function toDefs(ids: string[]): string[] {
  return ids.filter((id) => DOC_BY_ID.has(id));
}

function buildMapping(
  candidateIds: string[],
  syncWithLocker: boolean
): SlotDocMapping | null {
  const validIds = toDefs(candidateIds);
  if (validIds.length === 0) return null;
  const primary = DOC_BY_ID.get(validIds[0]);
  if (!primary) return null;
  return {
    primaryDocTypeId: primary.id,
    primaryDocType: primary,
    candidateIds: validIds,
    isStrictSingle: validIds.length === 1,
    syncWithLocker,
  };
}

/**
 * Detects whether a slot explicitly belongs to another person (not the active profile owner),
 * so we still run strict AI validation on it without overwriting the owner's own locker slot.
 */
function isThirdPartySlot(label: string, key: string): boolean {
  const hay = `${key} ${label}`.toLowerCase();
  return (
    /\bdeceased\b/.test(hay) ||
    /\bparent(s|'s)?\b/.test(hay) ||
    /\bfather\b/.test(hay) ||
    /\bmother\b/.test(hay) ||
    /\bhusband\b/.test(hay) ||
    /\bwife\b/.test(hay) ||
    /\bguardian\b/.test(hay) ||
    /\bfamily members?\b/.test(hay)
  );
}

/**
 * Maps any MeeSeva or Online Works requirement slot label/key to its canonical
 * 45-document index entry (or multi-option candidate list for composite slots like POI/POA/POB).
 * Returns null only for genuinely non-index custom attachments (e.g., MeeSeva Application Form,
 * Hospital Discharge Report, Notary Affidavit, Signed Statement, Add Alternate Document).
 */
export function resolveCanonicalDocMapping(
  slotLabel: string,
  slotKey = ""
): SlotDocMapping | null {
  const rawLabel = (slotLabel || "").trim();
  const rawKey = (slotKey || "").trim();
  const label = rawLabel.toLowerCase();
  const key = rawKey.toLowerCase();
  const thirdParty = isThirdPartySlot(rawLabel, rawKey);

  // Optional "Add Alternate Document" slot: allow choosing ANY of the 45 canonical doc types
  // so that whenever a file IS provided, it still runs the exact same strict AI validator
  // and syncs back into the active profile's Locker (never auto-prefilled).
  if (
    key === "opt_alternate" ||
    key === "opt-alternate" ||
    label === "add alternate document"
  ) {
    const allIds = ALL_DOCUMENT_TYPES.map((d) => d.id);
    const built = buildMapping(allIds, true);
    return built ? { ...built, isAlternateSlot: true } : null;
  }

  // Explicit non-index / free-form attachments that do not correspond to one of the 45 templates
  if (
    key === "application_form" ||
    key === "annexure_override" ||
    label.startsWith("meeseva application form") ||
    label.startsWith("application form") ||
    label.includes("hospital / cremation record") ||
    label.includes("hospital discharge") ||
    label.includes("non-availability certificate") ||
    label.includes("signed statement") ||
    label.includes("notary affidavit") ||
    label.includes("self affidavit") ||
    label.includes("gap affidavit") ||
    label.includes("property affidavit") ||
    label.includes("copy / details of lost document") ||
    label.includes("annexure a / b / c")
  ) {
    return null;
  }

  // Exact match by docTypeId (already canonical)
  if (DOC_BY_ID.has(rawKey)) {
    return buildMapping([rawKey], !thirdParty);
  }

  // Exact match by label against the 45-document catalog
  for (const doc of ALL_DOCUMENT_TYPES) {
    if (doc.label.toLowerCase() === label) {
      return buildMapping([doc.id], !thirdParty);
    }
  }

  // ── 1. Signatures (strict Vision AI signature rule) ──
  if (
    key.includes("signature") ||
    label.includes("signature") ||
    label.includes("lti")
  ) {
    return buildMapping(["identity:scanned-signature"], !thirdParty);
  }

  // ── 2. Photographs (strict Vision AI passport photo rule) ──
  if (
    key.includes("photo") ||
    label.includes("passport size photo") ||
    label.includes("recent photograph") ||
    label === "photo" ||
    label.includes("photograph")
  ) {
    return buildMapping(["identity:passport-size-photograph"], !thirdParty);
  }

  // ── 3. Multi-option / Composite Slots ──
  if (label.includes("ssc memo / birth certificate") || label.includes("ssc / birth")) {
    return buildMapping(["academic:class-10-marksheet", "family:birth-certificate"], !thirdParty);
  }
  if (label.includes("ssc memo / age proof")) {
    return buildMapping(
      ["academic:class-10-marksheet", "family:birth-certificate", "identity:passport-document"],
      !thirdParty
    );
  }
  if (
    key === "poi" ||
    key === "proof_of_identity" ||
    label.includes("proof of identity") ||
    label.includes("deceased id proof")
  ) {
    return buildMapping(
      [
        "identity:aadhaar-card",
        "identity:pan-card",
        "identity:voter-id-card",
        "identity:passport-document",
        "identity:driving-licence",
      ],
      !thirdParty
    );
  }
  if (
    key === "poa" ||
    key === "proof_of_address" ||
    key === "rc_address_proof" ||
    key === "rcc_addr_proof" ||
    label === "address proof" ||
    label.includes("proof of address") ||
    label.includes("address change")
  ) {
    return buildMapping(
      [
        "identity:aadhaar-card",
        "family:ration-card",
        "financial:electricity-utility-bill",
        "financial:bank-passbook",
        "identity:voter-id-card",
        "identity:passport-document",
        "identity:driving-licence",
        "vehicles:previous-utility-bill",
      ],
      !thirdParty
    );
  }
  if (key === "pob" || label.includes("proof of date of birth")) {
    return buildMapping(
      [
        "academic:class-10-marksheet",
        "family:birth-certificate",
        "identity:passport-document",
        "identity:pan-card",
        "identity:aadhaar-card",
        "identity:driving-licence",
      ],
      !thirdParty
    );
  }
  if (
    label === "proof document" ||
    label.includes("supporting proof") ||
    label.includes("supporting documentary") ||
    label.includes("member modification") ||
    label.includes("member addition") ||
    label.includes("card type change") ||
    label.includes("aadhaar / id proof") ||
    label.includes("aadhaar redacted")
  ) {
    return buildMapping(
      [
        "identity:aadhaar-card",
        "family:ration-card",
        "identity:voter-id-card",
        "identity:pan-card",
        "identity:passport-document",
        "identity:driving-licence",
        "family:birth-certificate",
        "financial:caste-certificate",
        "financial:income-certificate",
      ],
      !thirdParty
    );
  }
  if (
    key === "proof_of_income" ||
    key === "rc_income_proof" ||
    label.includes("income proof") ||
    label.includes("income certificate / itr")
  ) {
    return buildMapping(
      ["financial:income-certificate", "family:ration-card", "employment:salary-slip"],
      !thirdParty
    );
  }

  // ── 4. Strict 1-to-1 Keyword Mapping across all 45 Document Types ──
  // Identity & Personal
  if (label.includes("aadhaar") || label.includes("aadhar") || label.includes("uidai")) {
    return buildMapping(["identity:aadhaar-card"], !thirdParty);
  }
  if (/\bpan\b/.test(label) || label.includes("pan card")) {
    return buildMapping(["identity:pan-card"], !thirdParty);
  }
  if (label.includes("driving licen")) {
    return buildMapping(["identity:driving-licence"], !thirdParty);
  }
  if (label.includes("passport")) {
    return buildMapping(["identity:passport-document"], !thirdParty);
  }
  if (label.includes("voter") || label.includes("epic")) {
    return buildMapping(["identity:voter-id-card"], !thirdParty);
  }
  if (label.includes("abha") || label.includes("health id") || label.includes("pm-jay")) {
    return buildMapping(["identity:health-id-card"], !thirdParty);
  }
  if (label.includes("college id") || label.includes("student id")) {
    return buildMapping(["identity:college-identity-card"], !thirdParty);
  }

  // Vehicles & Travel
  if (label.includes("registration certificate") || /\brc\b/.test(label)) {
    return buildMapping(["vehicles:vehicle-rc"], !thirdParty);
  }
  if (label.includes("vehicle insurance") || label.includes("motor insurance")) {
    return buildMapping(["vehicles:vehicle-insurance"], !thirdParty);
  }
  if (label.includes("puc") || label.includes("pollution")) {
    return buildMapping(["vehicles:puc-certificate"], !thirdParty);
  }
  if (label.includes("previous utility bill")) {
    return buildMapping(["vehicles:previous-utility-bill"], !thirdParty);
  }

  // Academic & Education
  if (label.includes("bonafide") || label.includes("study certificate") || label.includes("study / bonafide")) {
    return buildMapping(["academic:school-bonafide-certificate"], !thirdParty);
  }
  if (label.includes("class x") && !label.includes("xii")) {
    return buildMapping(["academic:class-10-marksheet"], !thirdParty);
  }
  if (label.includes("ssc") || label.includes("10th")) {
    return buildMapping(["academic:class-10-marksheet"], !thirdParty);
  }
  if (label.includes("class xii") || label.includes("inter") || label.includes("12th")) {
    return buildMapping(["academic:class-12-marksheet"], !thirdParty);
  }
  if (label.includes("transfer certificate") || /\btc\b/.test(label)) {
    return buildMapping(["academic:transfer-certificate"], !thirdParty);
  }
  if (label.includes("degree")) {
    return buildMapping(["academic:university-degree-certificate"], !thirdParty);
  }
  if (label.includes("diploma")) {
    return buildMapping(["academic:diploma-certificate"], !thirdParty);
  }
  if (label.includes("graduation") || label.includes("passing marks memo")) {
    return buildMapping(["academic:graduation-marksheet"], !thirdParty);
  }
  if (label.includes("skill")) {
    return buildMapping(["academic:skill-development-certificate"], !thirdParty);
  }
  if (label.includes("academic bank") || /\babc\b/.test(label)) {
    return buildMapping(["academic:abc-card"], !thirdParty);
  }
  if (label.includes("admit card")) {
    return buildMapping(["academic:admit-card"], !thirdParty);
  }
  if (label.includes("hall ticket")) {
    return buildMapping(["academic:exam-hall-tickets"], !thirdParty);
  }

  // Family, Civil & Status
  if (label.includes("ration") || label.includes("fsc")) {
    return buildMapping(["family:ration-card"], !thirdParty);
  }
  if (label.includes("birth certificate")) {
    return buildMapping(["family:birth-certificate"], !thirdParty);
  }
  if (label.includes("death certificate")) {
    return buildMapping(["family:death-certificate"], !thirdParty);
  }
  if (label.includes("marriage certificate")) {
    return buildMapping(["family:marriage-certificate"], !thirdParty);
  }
  if (label.includes("character") || label.includes("conduct")) {
    return buildMapping(["family:character-certificate"], !thirdParty);
  }
  if (label.includes("residence proof")) {
    return buildMapping(
      [
        "family:domicile-certificate",
        "identity:aadhaar-card",
        "family:ration-card",
        "financial:electricity-utility-bill",
        "financial:bank-passbook",
        "identity:voter-id-card",
        "identity:passport-document",
        "vehicles:previous-utility-bill",
      ],
      !thirdParty
    );
  }
  if (label.includes("domicile") || label.includes("nativity")) {
    return buildMapping(["family:domicile-certificate"], !thirdParty);
  }

  // Employment & Professional
  if (label.includes("appointment") || label.includes("offer letter")) {
    return buildMapping(["employment:appointment-letter"], !thirdParty);
  }
  if (label.includes("salary slip") || label.includes("pay slip")) {
    return buildMapping(["employment:salary-slip"], !thirdParty);
  }
  if (label.includes("service certificate") || label.includes("experience certificate")) {
    return buildMapping(["employment:service-certificate"], !thirdParty);
  }
  if (label.includes("trade licen")) {
    return buildMapping(["employment:trade-licence-certificate"], !thirdParty);
  }
  if (label.includes("incorporation") || label.includes("partnership deed")) {
    return buildMapping(["employment:incorporation-deed"], !thirdParty);
  }
  if (label.includes("intellectual property") || label.includes("trademark") || label.includes("patent")) {
    return buildMapping(["employment:intellectual-property-certificate"], !thirdParty);
  }

  // Financial & Property
  if (label.includes("income certificate")) {
    return buildMapping(["financial:income-certificate"], !thirdParty);
  }
  if (label.includes("caste certificate")) {
    return buildMapping(["financial:caste-certificate"], !thirdParty);
  }
  if (label.includes("life insurance")) {
    return buildMapping(["financial:life-insurance-policy"], !thirdParty);
  }
  if (label.includes("medical")) {
    return buildMapping(["financial:medical-test-report"], !thirdParty);
  }
  if (label.includes("property tax")) {
    return buildMapping(["financial:property-tax-receipt"], !thirdParty);
  }
  if (label.includes("pattadar") || label.includes("dharani") || label.includes("land ownership") || label.includes("sale deed")) {
    return buildMapping(["financial:land-ownership-papers"], !thirdParty);
  }
  if (label.includes("gstin") || label.includes("gst registration")) {
    return buildMapping(["financial:gstin-registration"], !thirdParty);
  }
  if (label.includes("passbook") || label.includes("bank statement")) {
    return buildMapping(["financial:bank-passbook"], !thirdParty);
  }
  if (label.includes("electricity") || label.includes("tsspdcl") || label.includes("npdcl")) {
    return buildMapping(["financial:electricity-utility-bill"], !thirdParty);
  }

  return null;
}

/**
 * Helper to look up a matching verified entry from a locker vault for pre-fill.
 */
export function findBestLockerMatch(
  mapping: SlotDocMapping | null,
  locker: Record<string, import("./types").LockerEntry>
): import("./types").LockerEntry | null {
  if (!mapping || !mapping.syncWithLocker || mapping.isAlternateSlot) return null;
  for (const id of mapping.candidateIds) {
    const entry = locker[id];
    if (entry) return entry;
  }
  return null;
}
