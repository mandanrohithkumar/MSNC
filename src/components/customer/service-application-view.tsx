"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  CreditCard,
  FileCheck2,
  FolderLock,
  History,
  Home,
  Info,
  ListChecks,
  Loader2,
  MapPin,
  Pin,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Upload,
  X,
} from "lucide-react";
import { MAX_UPLOAD_BYTES, formatFileSize, isValidMobile } from "@/lib/constants";
import {
  DOC_VAULT_UPDATED_EVENT,
  SELF_PROFILE_ID,
  getUserVaultKey,
  readActiveProfileId,
  readProfileVault,
  readVaultProfiles,
  writeActiveProfileId,
  type VaultProfile,
} from "@/lib/doc-profiles";
import {
  findBestLockerMatch,
  getDocumentTypeById,
  resolveCanonicalDocMapping,
  type SlotDocMapping,
} from "@/lib/doc-slot-mapping";
import {
  PASSPORT_PHOTO_DOC_ID,
  STRICT_DOC_ACCEPT_ATTR,
  isPassportPhotoDocId,
  validateAndUploadDocument,
} from "@/lib/validated-document-upload";
import { MAX_INLINE_DATA_URL_BYTES } from "@/lib/file-storage";
import { DynamicIcon } from "@/lib/icon-map";
import { usePortal } from "@/lib/portal-store";
import {
  buildInitialRationCardDraft,
  type RationCardFormDraft,
} from "@/lib/ration-card-form";
import {
  TELANGANA_DISTRICTS,
  formatAadhaarInput,
  getMandalsForDistrict,
  getVillagesForMandal,
  lookupTelanganaPin,
  type VillageEntry,
} from "@/lib/telangana-data";
import type { ApplicationRecord, ServiceItem, UploadedFileRef } from "@/lib/types";
import { MEESEVA_ICON_BG, MeesevaVectorIcon } from "./meeseva-services";
import {
  CORRECTION_MAX_BYTES,
  buildInitialRationCorrectionDraft,
  maskAadhaarRedacted,
  type RationCorrectionDraft,
} from "@/lib/ration-correction-form";
import {
  buildInitialBirthCertDraft,
  type BirthCertDraft,
} from "@/lib/birth-cert-form";
import { getCertSchema } from "@/lib/cert-configs";
import {
  AADHAAR_REDACTED,
  createInitialCertDraft,
  type CertDraftState,
} from "@/lib/generic-cert-schema";
import {
  buildInitialCasteCertDraft,
  type CasteCertDraft,
} from "@/lib/caste-cert-form";
import {
  buildInitialDeathCertDraft,
  type DeathCertDraft,
} from "@/lib/death-cert-form";
import {
  buildInitialIncomeCertDraft,
  computeTotalIncome,
  formatRupeesPlain,
  type IncomeCertDraft,
} from "@/lib/income-cert-form";
import {
  buildInitialMissingDocDraft,
  splitFullName,
  type MissingDocDraft,
} from "@/lib/missing-doc-form";
import {
  buildInitialPan49aDraft,
  type Pan49aDraft,
} from "@/lib/pan-49a-form";
import {
  deduplicateDocSlots,
  type CanonicalSignatureRole,
} from "@/lib/service-registry";
import { SignatureInkToggle } from "./signature-ink-toggle";
import { BirthCertDetailsSections } from "./birth-cert-details-sections";
import { BirthCertPdfModal } from "./birth-cert-pdf-modal";
import { CasteCertDetailsSections } from "./caste-cert-details-sections";
import { CasteCertPdfModal } from "./caste-cert-pdf-modal";
import { DeathCertDetailsSections } from "./death-cert-details-sections";
import { DeathCertPdfModal } from "./death-cert-pdf-modal";
import { IncomeCertDetailsSections } from "./income-cert-details-sections";
import { IncomeCertPdfModal } from "./income-cert-pdf-modal";
import { MissingDocDetailsSections } from "./missing-doc-details-sections";
import { MissingDocPdfModal } from "./missing-doc-pdf-modal";
import { Pan49aDetailsSections } from "./pan-49a-details-sections";
import { Pan49aPdfModal } from "./pan-49a-pdf-modal";
import { RationCardDetailsAccordions } from "./ration-card-details-accordions";
import { RationCardPdfModal } from "./ration-card-pdf-modal";
import { RationCorrectionDetailsAccordions } from "./ration-correction-details-accordions";
import { RationCorrectionPdfModal } from "./ration-correction-pdf-modal";
import { SchemaCertDetailsSections } from "./schema-cert-details-sections";
import { SchemaCertPdfModal } from "./schema-cert-pdf-modal";

interface ServiceApplicationViewProps {
  service: ServiceItem;
  onBack: () => void;
  onPayNow: (app: ApplicationRecord) => Promise<void> | void;
  onViewHistory: () => void;
}

interface DocSlot {
  key: string;
  label: string;
  required: boolean;
  helper?: string;
  signatureRole?: CanonicalSignatureRole;
}

export function ServiceApplicationView({
  service,
  onBack,
  onPayNow,
  onViewHistory,
}: ServiceApplicationViewProps) {
  const {
    state,
    submitApplication,
    saveLockerDocument,
    pushToast,
    isGuest,
    promptGuestSignIn,
  } = usePortal();
  const user = state.currentUser;
  const panelsScrollRef = useRef<HTMLDivElement | null>(null);
  const tabsStripRef = useRef<HTMLDivElement | null>(null);
  const formRootRef = useRef<HTMLFormElement | null>(null);
  const swipeRafRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; scrollLeft: number } | null>(null);
  const [activeMobilePanel, setActiveMobilePanel] = useState<0 | 1>(0);
  const [hasSwiped, setHasSwiped] = useState(false);

  const scrollToMobilePanel = (index: 0 | 1) => {
    setActiveMobilePanel(index);
    setHasSwiped(true);
    tabsStripRef.current?.style.setProperty("--swipe-progress", String(index));
    const el = panelsScrollRef.current;
    if (!el) return;
    el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
  };

  const handlePanelsScroll = () => {
    const el = panelsScrollRef.current;
    if (!el || el.clientWidth <= 0) return;
    const maxScroll = Math.max(1, el.scrollWidth - el.clientWidth);
    if (swipeRafRef.current !== null) {
      cancelAnimationFrame(swipeRafRef.current);
    }
    swipeRafRef.current = requestAnimationFrame(() => {
      const ratio = Math.min(1, Math.max(0, el.scrollLeft / maxScroll));
      tabsStripRef.current?.style.setProperty("--swipe-progress", ratio.toFixed(4));
      const nextIdx = Math.min(1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))) as 0 | 1;
      setActiveMobilePanel((prev) => (prev === nextIdx ? prev : nextIdx));
      if (el.scrollLeft > 20) {
        setHasSwiped(true);
      }
    });
  };

  // Safe touch fallback: only triggers if a clear horizontal swipe occurred without native scrollLeft moving
  const handlePanelsTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = panelsScrollRef.current;
    const touch = e.touches[0];
    if (!el || !touch || !window.matchMedia("(max-width: 1024px)").matches) {
      touchStartRef.current = null;
      return;
    }
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, scrollLeft: el.scrollLeft };
  };

  const handlePanelsTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = panelsScrollRef.current;
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    if (!el || !start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const movedNatively = Math.abs(el.scrollLeft - start.scrollLeft);
    if (movedNatively >= 8) return;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      scrollToMobilePanel(dx < 0 ? 1 : 0);
    }
  };

  useEffect(() => {
    return () => {
      if (swipeRafRef.current !== null) {
        cancelAnimationFrame(swipeRafRef.current);
      }
    };
  }, []);

  const submitOrPrompt = (input: Parameters<typeof submitApplication>[0]) => {
    if (isGuest) {
      promptGuestSignIn("submit applications");
      return null;
    }
    return submitApplication(input);
  };

  const isRationCard = service.id === "ms-ration-card";
  const isRationCorrection = service.id === "ms-ration-correction";
  const isDeathCert = service.id === "ms-death-cert";
  const isBirthCert = service.id === "ms-birth-cert";
  const isMissingDoc = service.id === "ms-missing-doc";
  const isIncomeCert = service.id === "ms-income-cert";
  const isCasteCert = service.id === "ms-caste-cert";

  const [rationPreviewOpen, setRationPreviewOpen] = useState(false);
  const [rationDraft, setRationDraft] = useState<RationCardFormDraft | null>(null);
  const [sameAsResidence, setSameAsResidence] = useState(true);

  const [correctionPreviewOpen, setCorrectionPreviewOpen] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState<RationCorrectionDraft | null>(null);

  const [deathPreviewOpen, setDeathPreviewOpen] = useState(false);
  const [deathDraft, setDeathDraft] = useState<DeathCertDraft | null>(null);

  const [birthPreviewOpen, setBirthPreviewOpen] = useState(false);
  const [birthDraft, setBirthDraft] = useState<BirthCertDraft | null>(null);

  const [missingPreviewOpen, setMissingPreviewOpen] = useState(false);
  const [missingDraft, setMissingDraft] = useState<MissingDocDraft | null>(null);

  const [incomePreviewOpen, setIncomePreviewOpen] = useState(false);
  const [incomeDraft, setIncomeDraft] = useState<IncomeCertDraft | null>(null);

  const [castePreviewOpen, setCastePreviewOpen] = useState(false);
  const [casteDraft, setCasteDraft] = useState<CasteCertDraft | null>(null);

  const schemaCert = useMemo(() => getCertSchema(service.id), [service.id]);
  const [schemaPreviewOpen, setSchemaPreviewOpen] = useState(false);
  const [schemaDraft, setSchemaDraft] = useState<CertDraftState | null>(null);

  const isPan49a = service.id === "ow-pan-services-new-pan-49a";
  const [panPreviewOpen, setPanPreviewOpen] = useState(false);
  const [panDraft, setPanDraft] = useState<Pan49aDraft | null>(null);

  // Build canonically deduplicated document & signature slots scoped strictly by serviceId
  const docSlots = useMemo<DocSlot[]>(() => {
    let rawSlots: DocSlot[] = [];

    if (isRationCard) {
      rawSlots = [
        { key: "application_form", label: "MeeSeva Application Form", required: true },
        { key: "identity_address_proof", label: "Proof Document", required: true },
        { key: "passport_photo", label: "Photo", required: true },
        { key: "applicant_signature", label: "Applicant's Signature", required: true, signatureRole: "applicant_signature" },
        { key: "rc_family_aadhaar", label: "Aadhaar Cards of Family Members", required: false, helper: "Masked in UI previews and exports" },
        { key: "rc_address_proof", label: "Address Proof", required: false },
        { key: "rc_income_proof", label: "Income Proof", required: false },
        { key: "opt_alternate", label: "Add Alternate Document", required: false },
      ];
    } else if (isRationCorrection) {
      rawSlots = [
        { key: "application_form", label: "Application Form", required: true },
        {
          key: "rcc_addr_proof",
          label: "Proof for address change / card transfer",
          required: Boolean(correctionDraft?.modAddressChange),
        },
        {
          key: "rcc_mod_proof",
          label: "Proof for member modification",
          required: Boolean(correctionDraft?.modMemberModification),
        },
        {
          key: "rcc_cardtype_proof",
          label: "Proof for card type change",
          required: Boolean(correctionDraft?.modCardTypeChange),
        },
        {
          key: "rcc_add_proof",
          label: "Proof for Member addition",
          required: Boolean(correctionDraft?.modMemberAddition),
        },
        { key: "applicant_signature", label: "Applicant's Signature", required: true, signatureRole: "applicant_signature" },
        { key: "rcc_existing_fsc", label: "Existing Ration / FSC Card", required: false },
        { key: "passport_photo", label: "Passport Size Photo", required: false },
        { key: "opt_alternate", label: "Add Alternate Document", required: false },
      ];
    } else if (isDeathCert) {
      rawSlots = [
        { key: "applicant_signature", label: "Signature of the Applicant", required: true, signatureRole: "applicant_signature" },
        { key: "dc_hospital", label: "Hospital / Cremation Record", required: false },
        { key: "dc_deceased_aadhaar", label: "Deceased Aadhaar Card ([Aadhaar Redacted])", required: false },
        { key: "identity_address_proof", label: "Applicant Aadhaar / ID Proof", required: false },
        { key: "opt_alternate", label: "Add Alternate Document", required: false },
      ];
    } else if (isBirthCert) {
      rawSlots = [
        { key: "applicant_signature", label: "Signature of the Applicant", required: true, signatureRole: "applicant_signature" },
        {
          key: "application_form",
          label: "Application Form (NOT MANDATORY FOR CITIZEN LOGIN)",
          required: false,
        },
        { key: "bc_hospital", label: "Hospital Discharge / Birth Report", required: false },
        { key: "identity_address_proof", label: "Parents' Aadhaar / ID Proofs", required: false },
        { key: "opt_alternate", label: "Add Alternate Document", required: false },
      ];
    } else if (isMissingDoc) {
      rawSlots = [
        { key: "applicant_signature", label: "Applicant's Signature", required: true, signatureRole: "applicant_signature" },
        { key: "md_lost_copy", label: "Copy / Details of Lost Document", required: false },
        { key: "identity_address_proof", label: "Aadhaar / ID Proof ([Aadhaar Redacted])", required: false },
        { key: "md_statement", label: "Signed Statement", required: false },
        { key: "opt_alternate", label: "Add Alternate Document", required: false },
      ];
    } else if (isIncomeCert) {
      rawSlots = [
        { key: "application_form", label: "Application Form", required: true },
        { key: "passport_photo", label: "Passport Size Photo", required: true },
        {
          key: "proof_of_address",
          label: "Proof of Address",
          required: true,
          helper:
            "Aadhaar Card (masked), EPIC Card, Gas Bill, Electricity Bill, Bank Passbook, Ration Card, Driving License, Post Office Account Statement, or Government/PSU Service Photo ID",
        },
        {
          key: "proof_of_identity",
          label: "Proof of Identity",
          required: true,
          helper: "Aadhaar Card (masked), EPIC Card, or other acceptable identity proof",
        },
        {
          key: "proof_of_income",
          label: "Proof of Income",
          required: true,
          helper: "FSC Card, copy of IT Returns, Pay Slip, or other document showing income",
        },
        { key: "applicant_signature", label: "Signature of the Applicant", required: true, signatureRole: "applicant_signature" },
        {
          key: "parent_guardian_signature",
          label: "Parents Signature",
          required: true,
          signatureRole: "parent_guardian_signature",
          helper: "Used for the Income Certificate declaration signature block",
        },
        { key: "opt_alternate", label: "Add Alternate Document", required: false },
      ];
    } else if (isCasteCert) {
      rawSlots = [
        {
          key: "cc_prev_cert",
          label: "Previously Issued Caste Certificate Copy",
          required: false,
          helper: "Attach if a Caste Certificate was issued earlier by any officer",
        },
        {
          key: "identity_address_proof",
          label: "Supporting Proof / Verification Documents",
          required: true,
          helper:
            "Ration Card, [Aadhaar Redacted] / ID card, Voter ID card, or Affidavit if applicable",
        },
        {
          key: "parent_guardian_signature",
          label: "Signature of the Parent / Father / Husband / Guardian",
          required: true,
          signatureRole: "parent_guardian_signature",
          helper: "Used for the Telangana Form-2 declaration block",
        },
        { key: "applicant_signature", label: "Signature of the Applicant", required: true, signatureRole: "applicant_signature" },
        { key: "opt_alternate", label: "Add Alternate Document", required: false },
      ];
    } else if (schemaCert) {
      rawSlots = schemaCert.docSlots.map((s) => ({
        key: s.key,
        label: s.label,
        required: s.required,
        signatureRole: s.isSignature
          ? s.signatureRole === "parent"
            ? "parent_guardian_signature"
            : "applicant_signature"
          : undefined,
        helper:
          [s.helper, s.acceptHint ? `(${s.acceptHint})` : ""].filter(Boolean).join(" ") ||
          undefined,
      }));
    } else if (isPan49a) {
      const annexureRequired =
        /annexure/i.test(panDraft?.poiDoc ?? "") ||
        /annexure/i.test(panDraft?.poaDoc ?? "") ||
        /annexure/i.test(panDraft?.pobDoc ?? "");
      const showOverrides = Boolean(panDraft?.showAdvancedOverrides);

      rawSlots = [
        {
          key: "poi",
          label: "Proof of Identity (POI)",
          required: true,
          helper: "Rule 114; Annexures A/B/C where applicable (PDF, JPG, PNG · max 5 MB)",
        },
        {
          key: "poa",
          label: "Proof of Address (POA)",
          required: true,
          helper: "Rule 114; Annexures A/B/C where applicable (PDF, JPG, PNG · max 5 MB)",
        },
        {
          key: "pob",
          label: "Proof of Date of Birth (POB)",
          required: true,
          helper: "Rule 114; Annexures A/B/C where applicable (PDF, JPG, PNG · max 5 MB)",
        },
        {
          key: "photo_35x25",
          label: "Recent Photograph (3.5 cm × 2.5 cm)",
          required: true,
          helper: panDraft?.reusePhotoBothBoxes === false
            ? "Page 1 Left photograph (enable Right override below)"
            : "Auto-reused for both Page 1 Form 49A photo boxes",
        },
        {
          key: "signature_lti",
          label: "Signature / Left Thumb Impression",
          required: true,
          signatureRole: "applicant_signature",
          helper: panDraft?.reuseSignatureAllBoxes === false
            ? "Main Form signature (background removed onto baseline)"
            : "Auto-reused across Photo, Main Form & Declaration (background removed)",
        },
      ];

      if (showOverrides && panDraft?.reusePhotoBothBoxes === false) {
        rawSlots.push({
          key: "photo_right_override",
          label: "Recent Photograph — Right Override (3.5 cm × 2.5 cm)",
          required: false,
          helper: "Optional override for Page 1 right photo box",
        });
      }
      if (showOverrides && panDraft?.reuseSignatureAllBoxes === false) {
        rawSlots.push(
          {
            key: "cross_photo_signature",
            label: "Signature / LTI Override (Across Photo)",
            required: false,
            signatureRole: "cross_photo_signature",
            helper: "Optional override across the left photograph",
          },
          {
            key: "declaration_signature",
            label: "Signature / LTI Override (Declaration Box)",
            required: false,
            signatureRole: "declaration_signature",
            helper: "Optional override inside Page 2 declaration box",
          }
        );
      }
      if (annexureRequired || showOverrides) {
        rawSlots.push({
          key: "annexure_override",
          label: "Annexure A / B / C Override Document",
          required: annexureRequired,
          helper: annexureRequired
            ? "Required because an Annexure proof was selected"
            : "Optional — only needed when POI/POA/POB uses Annexure A/B/C",
        });
      }
    } else {
      const base = service.requiredDocs.length > 0 ? service.requiredDocs : ["Aadhaar Card"];
      rawSlots = base.map((label, idx) => ({
        key: `req_${idx}_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        label,
        required: true,
      }));
      const lowerSet = base.map((s) => s.toLowerCase());
      if (!lowerSet.some((s) => s.includes("photo"))) {
        rawSlots.push({
          key: "passport_photo",
          label: "Passport Size Photo",
          required: true,
        });
      }
      if (!lowerSet.some((s) => s.includes("signature"))) {
        rawSlots.push({
          key: "applicant_signature",
          label: "Signature",
          required: true,
          signatureRole: "applicant_signature",
        });
      }
      rawSlots.push({
        key: "opt_alternate",
        label: "Add Alternate Document",
        required: false,
      });
    }

    return deduplicateDocSlots(service.id, rawSlots);
  }, [
    service,
    isRationCard,
    isRationCorrection,
    isDeathCert,
    isBirthCert,
    isMissingDoc,
    isIncomeCert,
    isCasteCert,
    schemaCert,
    isPan49a,
    panDraft?.reusePhotoBothBoxes,
    panDraft?.reuseSignatureAllBoxes,
    panDraft?.showAdvancedOverrides,
    panDraft?.poiDoc,
    panDraft?.poaDoc,
    panDraft?.pobDoc,
    correctionDraft?.modAddressChange,
    correctionDraft?.modMemberModification,
    correctionDraft?.modCardTypeChange,
    correctionDraft?.modMemberAddition,
  ]);

  // Active vault profile state (respects Self, Mom, Dad, etc. isolation)
  const userKey = useMemo(() => getUserVaultKey(user), [user?.id, user?.email]);
  const [vaultProfiles, setVaultProfiles] = useState<VaultProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>(SELF_PROFILE_ID);
  const [externalProfileVault, setExternalProfileVault] = useState<
    Record<string, import("@/lib/types").LockerEntry>
  >({});

  useEffect(() => {
    const syncProfiles = () => {
      const loaded = readVaultProfiles(userKey);
      const nextActive = readActiveProfileId(userKey);
      setVaultProfiles(loaded);
      setActiveProfileId(nextActive);
      setExternalProfileVault(
        nextActive === SELF_PROFILE_ID ? {} : readProfileVault(userKey, nextActive)
      );
    };
    syncProfiles();
    const onVaultUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ userKey?: string }>).detail;
      if (detail?.userKey && detail.userKey !== userKey) return;
      syncProfiles();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key.includes(userKey)) syncProfiles();
    };
    window.addEventListener(DOC_VAULT_UPDATED_EVENT, onVaultUpdated);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(DOC_VAULT_UPDATED_EVENT, onVaultUpdated);
      window.removeEventListener("storage", onStorage);
    };
  }, [userKey]);

  const selfProfileLabel = useMemo(() => {
    if (!user || user.isGuest) return "Self";
    const first = user.name?.trim().split(/\s+/)[0];
    return first && first.length <= 16 ? first : "Self";
  }, [user]);

  const allVaultProfiles = useMemo<VaultProfile[]>(
    () => [
      { id: SELF_PROFILE_ID, label: selfProfileLabel, createdAt: "" },
      ...vaultProfiles,
    ],
    [selfProfileLabel, vaultProfiles]
  );

  const activeProfile = useMemo(
    () => allVaultProfiles.find((p) => p.id === activeProfileId) ?? allVaultProfiles[0],
    [allVaultProfiles, activeProfileId]
  );

  const activeLocker = useMemo(
    () =>
      activeProfile.id === SELF_PROFILE_ID ? state.locker : externalProfileVault,
    [activeProfile.id, state.locker, externalProfileVault]
  );

  const lockerEntries = useMemo(() => Object.values(activeLocker), [activeLocker]);

  // Canonical 45-document mapping for every slot in this service
  const slotMappings = useMemo<Record<string, SlotDocMapping | null>>(() => {
    const map: Record<string, SlotDocMapping | null> = {};
    for (const slot of docSlots) {
      map[slot.key] = resolveCanonicalDocMapping(slot.label, slot.key);
    }
    return map;
  }, [docSlots]);

  // Applicant fields
  const [fullName, setFullName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [aadhaar, setAadhaar] = useState("");
  const [stateName] = useState("Telangana");

  // Telangana Jurisdiction cascading state: District -> Mandal -> Village/Locality -> auto PIN
  const [district, setDistrict] = useState("Rangareddy");
  const [mandal, setMandal] = useState("Serilingampally");
  const [villageOptions, setVillageOptions] = useState<VillageEntry[]>(() =>
    getVillagesForMandal("Rangareddy", "Serilingampally")
  );
  const [village, setVillage] = useState("Madhapur");
  const [pinCode, setPinCode] = useState("500081");
  const [pinVerified, setPinVerified] = useState(true);
  const [street, setStreet] = useState("");
  const [town, setTown] = useState("");
  const [copiedAddr, setCopiedAddr] = useState(false);

  // Documents & extra service fields
  const [attachedDocs, setAttachedDocs] = useState<Record<string, UploadedFileRef>>({});
  const [validatingSlotKey, setValidatingSlotKey] = useState<string | null>(null);
  const [validatingPreviewBySlot, setValidatingPreviewBySlot] = useState<Record<string, string>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [selectedDocTypeBySlot, setSelectedDocTypeBySlot] = useState<Record<string, string>>({});
  const [slotErrors, setSlotErrors] = useState<
    Record<
      string,
      {
        message: string;
        detectedDocumentType?: string;
        failedChecks: string[];
      }
    >
  >({});
  const dismissedPrefillsRef = useRef<Set<string>>(new Set());
  const [vaultOpenFor, setVaultOpenFor] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<ApplicationRecord | null>(null);
  const [openingCashfree, setOpeningCashfree] = useState(false);

  // Lock outer viewport scrolling & track visualViewport height on phones/tablets (<= 1024px)
  useEffect(() => {
    if (submitted) return;
    const mq = window.matchMedia("(max-width: 1024px)");

    const updateViewportHeight = () => {
      const rootEl = formRootRef.current;
      if (!rootEl) return;
      if (!mq.matches) {
        rootEl.style.removeProperty("--service-vvh");
        return;
      }
      const vv = window.visualViewport;
      if (vv) {
        rootEl.style.setProperty("--service-vvh", `${Math.round(vv.height)}px`);
      } else {
        rootEl.style.removeProperty("--service-vvh");
      }
    };

    const syncScrollLock = () => {
      const htmlEl = document.documentElement;
      const bodyEl = document.body;
      if (mq.matches) {
        htmlEl.dataset.serviceAppOpen = "true";
        htmlEl.style.overflow = "hidden";
        bodyEl.style.overflow = "hidden";
        bodyEl.style.overscrollBehavior = "none";
      } else {
        delete htmlEl.dataset.serviceAppOpen;
        htmlEl.style.overflow = "";
        bodyEl.style.overflow = "";
        bodyEl.style.overscrollBehavior = "";
      }
      updateViewportHeight();
    };

    syncScrollLock();
    const vv = window.visualViewport;
    mq.addEventListener("change", syncScrollLock);
    window.addEventListener("resize", updateViewportHeight);
    vv?.addEventListener("resize", updateViewportHeight);
    vv?.addEventListener("scroll", updateViewportHeight);

    return () => {
      delete document.documentElement.dataset.serviceAppOpen;
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
      document.body.style.overscrollBehavior = "";
      mq.removeEventListener("change", syncScrollLock);
      window.removeEventListener("resize", updateViewportHeight);
      vv?.removeEventListener("resize", updateViewportHeight);
      vv?.removeEventListener("scroll", updateViewportHeight);
    };
  }, [submitted]);

  // Initialize per-service dynamic fields & scroll top smoothly
  useEffect(() => {
    const defaults: Record<string, string> = {};
    for (const f of service.fields) {
      defaults[f.name] = f.options?.[0] ?? "";
    }
    setFormData(defaults);
    setAttachedDocs({});
    setSlotErrors({});
    setSelectedDocTypeBySlot({});
    setValidatingSlotKey(null);
    setSubmitAttempted(false);
    dismissedPrefillsRef.current.clear();
    setVaultOpenFor(null);
    setNotes("");
    setTown("");
    setSameAsResidence(true);
    setRationPreviewOpen(false);
    setRationDraft(
      service.id === "ms-ration-card"
        ? buildInitialRationCardDraft({
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            email: user?.email ?? "",
            aadhaarFormatted: "",
            stateName: "Telangana",
            district: "Rangareddy",
            mandal: "Serilingampally",
            village: "Madhapur",
            town: "",
            pinCode: "500081",
            street: "",
            notes: "",
            uploadedDocs: [],
          })
        : null
    );
    setCorrectionPreviewOpen(false);
    setCorrectionDraft(
      service.id === "ms-ration-correction"
        ? buildInitialRationCorrectionDraft({
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            email: user?.email ?? "",
            aadhaarDigits: "",
            district: "Rangareddy",
            mandal: "Serilingampally",
            village: "Madhapur",
            street: "",
            notes: "",
            uploadedDocs: [],
          })
        : null
    );
    setDeathPreviewOpen(false);
    setDeathDraft(
      service.id === "ms-death-cert"
        ? buildInitialDeathCertDraft({
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            email: user?.email ?? "",
            aadhaarDigits: "",
            district: "Rangareddy",
            village: "Madhapur",
            town: "",
            street: "",
            pinCode: "500081",
            notes: "",
          })
        : null
    );
    setBirthPreviewOpen(false);
    setBirthDraft(
      service.id === "ms-birth-cert"
        ? buildInitialBirthCertDraft({
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            email: user?.email ?? "",
            aadhaarDigits: "",
            district: "Rangareddy",
            village: "Madhapur",
            town: "",
            street: "",
            pinCode: "500081",
            notes: "",
          })
        : null
    );
    setMissingPreviewOpen(false);
    setMissingDraft(
      service.id === "ms-missing-doc"
        ? buildInitialMissingDocDraft({
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            email: user?.email ?? "",
            aadhaarDigits: "",
            stateName: "Telangana",
            district: "Rangareddy",
            mandal: "Serilingampally",
            village: "Madhapur",
            town: "",
            street: "",
            pinCode: "500081",
            servicePrice: service.price,
            notes: "",
          })
        : null
    );
    setIncomePreviewOpen(false);
    setIncomeDraft(
      service.id === "ms-income-cert"
        ? buildInitialIncomeCertDraft({
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            aadhaarDigits: "",
            district: "Rangareddy",
            mandal: "Serilingampally",
            village: "Madhapur",
            town: "",
            street: "",
            pinCode: "500081",
            notes: "",
          })
        : null
    );
    setCastePreviewOpen(false);
    setCasteDraft(
      service.id === "ms-caste-cert"
        ? buildInitialCasteCertDraft({
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            aadhaarDigits: "",
            district: "Rangareddy",
            mandal: "Serilingampally",
            village: "Madhapur",
            town: "",
            street: "",
            notes: "",
          })
        : null
    );
    const matchedSchema = getCertSchema(service.id);
    setSchemaPreviewOpen(false);
    setSchemaDraft(
      matchedSchema
        ? createInitialCertDraft(matchedSchema, {
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            email: user?.email ?? "",
            aadhaarDigits: "",
            district: "Rangareddy",
            mandal: "Serilingampally",
            village: "Madhapur",
            town: "",
            street: "",
            pinCode: "500081",
            notes: "",
          })
        : null
    );
    setPanPreviewOpen(false);
    setPanDraft(
      service.id === "ow-pan-services-new-pan-49a"
        ? buildInitialPan49aDraft({
            user,
            fullName: user?.name ?? "",
            phone: user?.phone ?? "",
            email: user?.email ?? "",
            aadhaarDigits: "",
            district: "Rangareddy",
            mandal: "Serilingampally",
            village: "Madhapur",
            town: "",
            street: "",
            pinCode: "500081",
            notes: "",
          })
        : null
    );
    setError("");
    setSubmitted(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [service, user]);

  const mandalOptions = useMemo(() => getMandalsForDistrict(district), [district]);

  const phoneDigits = phone.replace(/\D/g, "");
  const isPhoneValid = isValidMobile(phoneDigits);
  const aadhaarDigits = aadhaar.replace(/\D/g, "");

  // Keep Ration Card PDF draft & 6 accordion sections live-synced with core form inputs and attached docs
  useEffect(() => {
    if (!isRationCard) return;
    const docsList = Object.values(attachedDocs);
    const hasMeesevaForm = docsList.some((d) =>
      d.docLabel.toLowerCase().includes("meeseva application form")
    );
    const proofDocs = docsList.filter((d) => {
      const l = d.docLabel.toLowerCase();
      return (
        !l.includes("photo") &&
        !l.includes("signature") &&
        !l.includes("meeseva application form")
      );
    });
    const hasPhoto = docsList.some(
      (d) =>
        d.docLabel.toLowerCase().includes("photo") ||
        d.fileName.toLowerCase().includes("photo")
    );
    const proofSummary = proofDocs
      .map((d) => d.docLabel)
      .slice(0, 3)
      .join(", ");
    const combinedLocality = [town.trim(), village.trim()]
      .filter(
        (v, idx, arr) =>
          Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
      )
      .join(", ");

    setRationDraft((prev) => {
      if (!prev) return prev;
      const next: RationCardFormDraft = {
        ...prev,
        headName: fullName,
        uid: aadhaarDigits ? formatAadhaarInput(aadhaarDigits) : prev.uid,
        mobileNo: phoneDigits,
        emailId: email,
        resDoorNo: street,
        resLocality: combinedLocality,
        resDistrict: district,
        resMandal: mandal,
        resVillage: village,
        resPinCode: pinCode,
        docMeesevaForm: hasMeesevaForm,
        docProof: proofDocs.length > 0,
        docPhoto: hasPhoto,
        proofDocument: proofSummary || prev.proofDocument,
        verificationNotes: notes,
      };
      if (sameAsResidence) {
        next.permDoorNo = next.resDoorNo;
        next.permLocality = next.resLocality;
        next.permDistrict = next.resDistrict;
        next.permMandal = next.resMandal;
        next.permVillage = next.resVillage;
        next.permPinCode = next.resPinCode;
      }
      return next;
    });
  }, [
    isRationCard,
    fullName,
    phoneDigits,
    email,
    aadhaarDigits,
    district,
    mandal,
    village,
    town,
    pinCode,
    street,
    notes,
    attachedDocs,
    sameAsResidence,
  ]);

  const totalUploadedBytes = useMemo(
    () => Object.values(attachedDocs).reduce((sum, d) => sum + (d.sizeBytes || 0), 0),
    [attachedDocs]
  );
  const totalUploadedKb = totalUploadedBytes / 1024;
  const totalUploadedMb = totalUploadedBytes / (1024 * 1024);
  const exceeds50Kb = totalUploadedKb > 50;
  const exceeds3Mb = totalUploadedBytes > CORRECTION_MAX_BYTES;
  const nonPdfDocCount = useMemo(
    () =>
      Object.values(attachedDocs).filter((d) => {
        const l = d.docLabel.toLowerCase();
        if (l.includes("photo") || l.includes("signature")) return false;
        return (
          !d.mimeType.toLowerCase().includes("pdf") &&
          !d.fileName.toLowerCase().endsWith(".pdf")
        );
      }).length,
    [attachedDocs]
  );

  // Keep Ration Card Correction draft synced with top Applicant Info & attached docs
  useEffect(() => {
    if (!isRationCorrection) return;
    const docsList = Object.values(attachedDocs);
    const addrProofDoc = docsList.find((d) =>
      d.docLabel.toLowerCase().includes("address change")
    );
    const anyProofDoc = docsList.find(
      (d) =>
        !d.docLabel.toLowerCase().includes("signature") &&
        !d.docLabel.toLowerCase().includes("photo") &&
        !d.docLabel.toLowerCase().includes("application form")
    );
    setCorrectionDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        headName: fullName,
        informantName: prev.informantName || fullName,
        mobileNumber: phoneDigits,
        emailId: email,
        aadhaarMasked: maskAadhaarRedacted(aadhaarDigits),
        district,
        mandal,
        villageWard: village,
        houseNumber: street,
        localityLandmark: prev.localityLandmark || village,
        addressProofDocument:
          addrProofDoc?.docLabel || prev.addressProofDocument || anyProofDoc?.docLabel || "",
        verificationNotes: notes,
      };
    });
  }, [
    isRationCorrection,
    fullName,
    phoneDigits,
    email,
    aadhaarDigits,
    district,
    mandal,
    village,
    street,
    notes,
    attachedDocs,
  ]);

  // Keep Death Certificate draft synced with core Applicant Info / Town / Jurisdiction inputs
  useEffect(() => {
    if (!isDeathCert) return;
    const circleDefault = [town.trim(), village.trim()]
      .filter(
        (v, idx, arr) =>
          Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
      )
      .join(", ");
    setDeathDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        circleLocality: prev.circleLocality || circleDefault.toUpperCase(),
        telephoneNo: phoneDigits,
        applicantName: fullName,
        applicantEmail: email,
        aadhaarMasked: maskAadhaarRedacted(aadhaarDigits),
        courierPinCode: prev.courierPinCode || pinCode,
        verificationNotes: notes,
      };
    });
  }, [isDeathCert, fullName, phoneDigits, email, aadhaarDigits, town, village, pinCode, notes]);

  // Keep Birth Certificate draft synced with core Applicant Info / Town / Jurisdiction inputs
  useEffect(() => {
    if (!isBirthCert) return;
    const circleDefault = [town.trim(), village.trim()]
      .filter(
        (v, idx, arr) =>
          Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
      )
      .join(", ");
    setBirthDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        circleLocality: prev.circleLocality || circleDefault.toUpperCase(),
        telephoneNo: phoneDigits,
        applicantName: fullName,
        applicantEmail: email,
        aadhaarMasked: maskAadhaarRedacted(aadhaarDigits),
        courierPinCode: prev.courierPinCode || pinCode,
        verificationNotes: notes,
      };
    });
  }, [isBirthCert, fullName, phoneDigits, email, aadhaarDigits, town, village, pinCode, notes]);

  // Keep Missing Document File draft synced with core Applicant Info / Town / Jurisdiction inputs
  useEffect(() => {
    if (!isMissingDoc) return;
    const localityLine = [town.trim(), village.trim(), mandal.trim()]
      .filter(
        (v, idx, arr) =>
          Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
      )
      .join(", ");

    setMissingDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        addressLine1: street,
        addressLine2: prev.addressLine2 || localityLine,
        stateUt: prev.stateUt || stateName,
        district,
        city: prev.city || town.trim() || village.trim(),
        pinCode,
        contactNumber: phoneDigits,
        email,
        districtCommissionerate: prev.districtCommissionerate || district,
        serviceFee: prev.serviceFee || `₹${service.price}`,
        aadhaarMasked: maskAadhaarRedacted(aadhaarDigits),
        verificationNotes: notes,
      };
    });
  }, [
    isMissingDoc,
    phoneDigits,
    email,
    aadhaarDigits,
    stateName,
    district,
    mandal,
    village,
    town,
    street,
    pinCode,
    service.price,
    notes,
  ]);

  // Keep Income Certificate draft synced with core Applicant Info / Town / Jurisdiction inputs
  useEffect(() => {
    if (!isIncomeCert) return;
    const localityLine = [town.trim(), village.trim()]
      .filter(
        (v, idx, arr) =>
          Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
      )
      .join(", ");

    setIncomeDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tahsildarMandal: mandal,
        tahsildarDistrict: district,
        applicantName: fullName,
        mobileNo: phoneDigits,
        aadhaarMasked: maskAadhaarRedacted(aadhaarDigits),
        doorNo: street,
        localityLandmark: prev.localityLandmark || localityLine,
        district,
        mandal,
        village,
        pinCode,
        verificationNotes: notes,
      };
    });
  }, [
    isIncomeCert,
    fullName,
    phoneDigits,
    aadhaarDigits,
    district,
    mandal,
    village,
    town,
    street,
    pinCode,
    notes,
  ]);

  // Keep Caste Certificate (Form-2) draft synced with core Applicant Info / Town / Jurisdiction inputs
  useEffect(() => {
    if (!isCasteCert) return;
    setCasteDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        mandalOrDivision: mandal,
        district,
        applicantName: fullName,
        mobileNo: phoneDigits,
        aadhaarMasked: maskAadhaarRedacted(aadhaarDigits),
        houseNo: street,
        streetWard: prev.streetWard || village,
        villageTown: prev.villageTown || town.trim() || village.trim(),
        declarationPlace: prev.declarationPlace || town.trim() || village.trim() || mandal,
        verificationNotes: notes,
      };
    });
  }, [
    isCasteCert,
    fullName,
    phoneDigits,
    aadhaarDigits,
    district,
    mandal,
    village,
    town,
    street,
    notes,
  ]);

  // Keep schema-driven certificate drafts synced with core Applicant Info / Jurisdiction fields
  useEffect(() => {
    if (!schemaCert) return;
    setSchemaDraft((prev) => {
      if (!prev) return prev;
      const nextValues = { ...prev.values };
      let changed = false;

      for (const sec of schemaCert.sections) {
        for (const f of sec.fields) {
          if (f.kind === "masked-aadhaar") {
            const desired = aadhaarDigits.length >= 4 ? AADHAAR_REDACTED : "";
            if (nextValues[f.key] !== desired) {
              nextValues[f.key] = desired;
              changed = true;
            }
          } else if (f.syncCore === "fullName") {
            const desired = f.uppercase ? fullName.toUpperCase() : fullName;
            if (nextValues[f.key] !== desired) {
              nextValues[f.key] = desired;
              changed = true;
            }
          } else if (f.syncCore === "phone") {
            if (nextValues[f.key] !== phoneDigits) {
              nextValues[f.key] = phoneDigits;
              changed = true;
            }
          } else if (f.syncCore === "email") {
            if (nextValues[f.key] !== email) {
              nextValues[f.key] = email;
              changed = true;
            }
          } else if (f.syncCore === "street") {
            const desired = f.uppercase ? street.toUpperCase() : street;
            if (nextValues[f.key] !== desired) {
              nextValues[f.key] = desired;
              changed = true;
            }
          } else if (f.syncCore === "district") {
            const desired = f.uppercase ? district.toUpperCase() : district;
            if (nextValues[f.key] !== desired) {
              nextValues[f.key] = desired;
              changed = true;
            }
          } else if (f.syncCore === "mandal") {
            const desired = f.uppercase ? mandal.toUpperCase() : mandal;
            if (nextValues[f.key] !== desired) {
              nextValues[f.key] = desired;
              changed = true;
            }
          } else if (f.syncCore === "village") {
            const desired = f.uppercase ? village.toUpperCase() : village;
            if (nextValues[f.key] !== desired) {
              nextValues[f.key] = desired;
              changed = true;
            }
          } else if (f.syncCore === "pinCode") {
            if (nextValues[f.key] !== pinCode) {
              nextValues[f.key] = pinCode;
              changed = true;
            }
          }
        }
      }

      if (prev.verificationNotes !== notes) changed = true;
      if (!changed) return prev;
      return { ...prev, values: nextValues, verificationNotes: notes };
    });
  }, [
    schemaCert,
    fullName,
    phoneDigits,
    email,
    aadhaarDigits,
    district,
    mandal,
    village,
    street,
    pinCode,
    notes,
  ]);

  // Keep PAN Form 49A draft synced with core Applicant Info / Jurisdiction inputs
  useEffect(() => {
    if (!isPan49a) return;
    setPanDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        mobileNo: phoneDigits,
        emailId: email,
        resDoorNo: street.toUpperCase(),
        resPremises: prev.resPremises || village.toUpperCase(),
        resRoad: prev.resRoad || mandal.toUpperCase(),
        resArea: prev.resArea || (town.trim() || village).toUpperCase(),
        resCity: prev.resCity || (town.trim() || district).toUpperCase(),
        resPinCode: pinCode,
        aadhaarMasked: aadhaarDigits.length >= 4 ? AADHAAR_REDACTED : "",
        verificationNotes: notes,
      };
    });
  }, [isPan49a, phoneDigits, email, aadhaarDigits, district, mandal, village, town, street, pinCode, notes]);

  // Cascading step 1: District -> reset & update Mandal + Village + PIN
  const handleDistrictChange = (nextDistrict: string) => {
    setDistrict(nextDistrict);
    const nextMandals = getMandalsForDistrict(nextDistrict);
    const firstMandal = nextMandals[0] ?? "";
    setMandal(firstMandal);
    const nextVillages = getVillagesForMandal(nextDistrict, firstMandal);
    setVillageOptions(nextVillages);
    const firstVillage = nextVillages[0];
    setVillage(firstVillage?.name ?? "");
    if (firstVillage?.pin) {
      setPinCode(firstVillage.pin);
      setPinVerified(true);
    } else {
      setPinVerified(false);
    }
  };

  // Cascading step 2: Mandal -> update Village / Locality + PIN
  const handleMandalChange = (nextMandal: string) => {
    setMandal(nextMandal);
    const nextVillages = getVillagesForMandal(district, nextMandal);
    setVillageOptions(nextVillages);
    const firstVillage = nextVillages[0];
    setVillage(firstVillage?.name ?? "");
    if (firstVillage?.pin) {
      setPinCode(firstVillage.pin);
      setPinVerified(true);
    } else {
      setPinVerified(false);
    }
  };

  // Cascading step 3: Village / Locality -> auto-populate matching 6-digit PIN
  const handleVillageChange = (nextVillageName: string) => {
    setVillage(nextVillageName);
    const matched = villageOptions.find((v) => v.name === nextVillageName);
    if (matched?.pin) {
      setPinCode(matched.pin);
      setPinVerified(true);
    }
  };

  // Reverse lookup: typing a 6-digit PIN auto-fills District, Mandal & Village options
  const handlePinChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 6);
    setPinCode(digits);
    const match = lookupTelanganaPin(digits);
    if (match) {
      setDistrict(match.district);
      setMandal(match.mandal);
      setVillageOptions(match.villages);
      setVillage(match.villages[0]?.name ?? "");
      setPinVerified(true);
    } else {
      setPinVerified(false);
    }
  };

  const formattedAddress = useMemo(() => {
    const core = [street.trim(), town.trim(), village.trim(), mandal.trim(), district.trim()]
      .filter((v, idx, arr) => Boolean(v) && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx)
      .join(", ");
    const statePin = [stateName, pinCode.trim()].filter(Boolean).join(" - ");
    return [core, statePin].filter(Boolean).join(", ");
  }, [street, town, village, mandal, district, stateName, pinCode]);

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(formattedAddress);
      setCopiedAddr(true);
      pushToast("Address Copied", "Formatted address copied to clipboard.", "info");
      window.setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      pushToast("Copy Failed", "Select and copy the address manually.", "warning");
    }
  };

  // Documents Tab -> Service auto-prefill for matching verified entries in the active profile
  useEffect(() => {
    if (docSlots.length === 0) return;
    setAttachedDocs((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const slot of docSlots) {
        if (next[slot.key]) continue;
        if (dismissedPrefillsRef.current.has(slot.key)) continue;
        const mapping = slotMappings[slot.key];
        const match = findBestLockerMatch(mapping, activeLocker);
        if (!match) continue;
        next[slot.key] = {
          id: match.fileId,
          fileId: match.fileId,
          fileUrl: match.fileUrl,
          dataUrl: match.dataUrl,
          docLabel: slot.label,
          fileName: match.fileName,
          mimeType: match.mimeType,
          sizeBytes: match.sizeBytes,
          lockerDocId: match.docTypeId,
          uploadedAt: match.uploadedAt,
          verified: Boolean(match.verified),
          detectedDocumentType: match.detectedDocumentType,
          validationConfidence: match.validationConfidence,
          syncedToVault: true,
        };
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [docSlots, slotMappings, activeLocker, activeProfile.id]);

  const handleSwitchVaultProfile = (nextProfileId: string) => {
    if (nextProfileId === activeProfileId) return;
    dismissedPrefillsRef.current.clear();
    setSlotErrors({});
    setSubmitAttempted(false);
    setAttachedDocs((prev) => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(next)) {
        if (v.lockerDocId) delete next[k];
      }
      return next;
    });
    setActiveProfileId(nextProfileId);
    writeActiveProfileId(userKey, nextProfileId);
    setExternalProfileVault(
      nextProfileId === SELF_PROFILE_ID ? {} : readProfileVault(userKey, nextProfileId)
    );
    pushToast(
      "Profile Switched",
      `Using document vault for ${
        allVaultProfiles.find((p) => p.id === nextProfileId)?.label ?? "Self"
      }.`,
      "info"
    );
  };

  const handleAttachFile = async (slot: DocSlot, file: File | undefined) => {
    if (!file) return;
    if (validatingSlotKey) return;

    const mapping = slotMappings[slot.key] ?? null;
    const chosenId = selectedDocTypeBySlot[slot.key] ?? mapping?.primaryDocTypeId ?? "";
    const targetDocDef = mapping ? getDocumentTypeById(chosenId) ?? mapping.primaryDocType : null;

    setSlotErrors((prev) => {
      if (!prev[slot.key]) return prev;
      const next = { ...prev };
      delete next[slot.key];
      return next;
    });

    setValidatingSlotKey(slot.key);
    let tempPreviewUrl: string | null = null;
    if (
      (file.type || "").startsWith("image/") ||
      /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)
    ) {
      try {
        tempPreviewUrl = URL.createObjectURL(file);
        setValidatingPreviewBySlot((prev) => ({ ...prev, [slot.key]: tempPreviewUrl! }));
      } catch {
        tempPreviewUrl = null;
      }
    }
    try {
      const outcome = await validateAndUploadDocument({
        file,
        slotLabel: slot.label,
        docTypeDef: targetDocDef,
        syncToLocker: Boolean(mapping?.syncWithLocker && !isGuest),
        userKey,
        profileId: activeProfile.id,
        onSaveToSelfLocker: saveLockerDocument,
      });

      if (!outcome.ok) {
        setSlotErrors((prev) => ({
          ...prev,
          [slot.key]: {
            message: outcome.message,
            detectedDocumentType: outcome.detectedDocumentType,
            failedChecks: outcome.failedChecks,
          },
        }));
        pushToast(
          outcome.code === "size" ? "File Too Large" : "Invalid Document",
          outcome.message,
          "error"
        );
        return;
      }

      dismissedPrefillsRef.current.delete(slot.key);
      // Clear any previous rejection error & stale form-level document error immediately
      setSlotErrors((prev) => {
        if (!prev[slot.key]) return prev;
        const next = { ...prev };
        delete next[slot.key];
        return next;
      });
      setAttachedDocs((prev) => {
        const next = { ...prev, [slot.key]: outcome.ref };
        // Clear top-level required-doc banner if all required slots are now satisfied
        const stillMissing = docSlots.some((s) => {
          if (!s.required) return false;
          const a = next[s.key];
          if (!a) return true;
          const m = slotMappings[s.key];
          return Boolean(m && !a.verified);
        });
        if (!stillMissing) {
          setError((cur) =>
            cur.includes("Please upload and verify all required documents") ? "" : cur
          );
        }
        return next;
      });
      if (outcome.syncedToVault && targetDocDef) {
        pushToast(
          "Verified & Synced to Vault",
          `${targetDocDef.label} saved to ${activeProfile.label}'s Document Locker.`,
          "success"
        );
      } else if (outcome.verified) {
        pushToast(
          "Document Verified",
          `${slot.label} passed strict AI verification.`,
          "success"
        );
      } else {
        pushToast("Document Attached", `${slot.label}: ${file.name}`, "success");
      }
    } finally {
      setValidatingSlotKey(null);
      if (tempPreviewUrl) {
        URL.revokeObjectURL(tempPreviewUrl);
      }
      setValidatingPreviewBySlot((prev) => {
        if (!prev[slot.key]) return prev;
        const next = { ...prev };
        delete next[slot.key];
        return next;
      });
    }
  };

  const handleSelectFromVault = (slot: DocSlot, lockerDocId: string) => {
    const entry = activeLocker[lockerDocId];
    if (!entry) return;
    const mapping = slotMappings[slot.key] ?? null;
    if (mapping && !mapping.candidateIds.includes(entry.docTypeId)) {
      const expectedText = mapping.isStrictSingle
        ? mapping.primaryDocType.label
        : mapping.primaryDocType.label + " (or accepted proof)";
      const msg = `Wrong document type — expected ${expectedText}. Selected "${entry.docLabel}" from vault.`;
      setSlotErrors((prev) => ({
        ...prev,
        [slot.key]: {
          message: msg,
          detectedDocumentType: entry.docLabel,
          failedChecks: [
            `Vault item "${entry.docLabel}" does not match the required "${slot.label}" slot.`,
          ],
        },
      }));
      setVaultOpenFor(null);
      pushToast("Wrong Document Type", msg, "error");
      return;
    }
    if (mapping && !entry.verified) {
      const msg = `"${entry.docLabel}" in your vault has not been verified yet. Please re-upload it so strict AI verification can run.`;
      setSlotErrors((prev) => ({
        ...prev,
        [slot.key]: {
          message: msg,
          detectedDocumentType: entry.docLabel,
          failedChecks: ["Document in vault is missing AI verification status."],
        },
      }));
      setVaultOpenFor(null);
      pushToast("Verification Required", msg, "error");
      return;
    }
    dismissedPrefillsRef.current.delete(slot.key);
    setSlotErrors((prev) => {
      if (!prev[slot.key]) return prev;
      const next = { ...prev };
      delete next[slot.key];
      return next;
    });
    setAttachedDocs((prev) => ({
      ...prev,
      [slot.key]: {
        id: entry.fileId,
        fileId: entry.fileId,
        fileUrl: entry.fileUrl,
        dataUrl: entry.dataUrl,
        docLabel: slot.label,
        fileName: entry.fileName,
        mimeType: entry.mimeType,
        sizeBytes: entry.sizeBytes,
        lockerDocId: entry.docTypeId,
        uploadedAt: entry.uploadedAt,
        verified: Boolean(entry.verified),
        detectedDocumentType: entry.detectedDocumentType,
        validationConfidence: entry.validationConfidence,
        syncedToVault: true,
      },
    }));
    setVaultOpenFor(null);
    pushToast(
      "Verified from Vault",
      `${entry.docLabel} (${activeProfile.label}) attached to ${slot.label}.`,
      "success"
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (validatingSlotKey) {
      setError("Please wait for document verification to finish before submitting.");
      scrollToMobilePanel(0);
      return;
    }
    const invalidRequiredSlots = docSlots.filter((s) => {
      if (!s.required) return false;
      const attached = attachedDocs[s.key];
      if (!attached) return true;
      if (slotErrors[s.key]) return true;
      const mapping = slotMappings[s.key];
      if (mapping && !attached.verified) return true;
      return false;
    });
    if (invalidRequiredSlots.length > 0) {
      setSubmitAttempted(true);
      const first = invalidRequiredSlots[0];
      const names = invalidRequiredSlots
        .slice(0, 3)
        .map((s) => s.label)
        .join(", ");
      const extra =
        invalidRequiredSlots.length > 3
          ? ` +${invalidRequiredSlots.length - 3} more`
          : "";
      setError(
        `Please upload and verify all required documents before submitting: ${names}${extra}.`
      );
      scrollToMobilePanel(0);
      window.setTimeout(() => {
        document
          .getElementById(`doc-slot-${first.key}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
      return;
    }
    if (!fullName.trim()) {
      setError("Please enter the applicant's Full Name.");
      scrollToMobilePanel(1);
      return;
    }
    if (!isPhoneValid) {
      setError("Please enter a valid 10-digit Phone Number (starting with 6–9).");
      scrollToMobilePanel(1);
      return;
    }
    if (aadhaarDigits.length !== 12) {
      setError("Please enter a valid 12-digit Aadhaar Number.");
      scrollToMobilePanel(1);
      return;
    }
    if (!email.trim()) {
      setError("Please enter a valid Email ID.");
      scrollToMobilePanel(1);
      return;
    }
    if (pinCode.replace(/\D/g, "").length !== 6) {
      setError("Please enter a valid 6-digit PIN Code.");
      scrollToMobilePanel(1);
      return;
    }
    if (!street.trim()) {
      setError("Please enter Colony / Street / House No.");
      scrollToMobilePanel(1);
      return;
    }

    const enrichedFormData: Record<string, string> = {
      ...formData,
      aadhaarNumber: formatAadhaarInput(aadhaarDigits),
      district,
      mandal,
      village,
      ...(town.trim() ? { townLocality: town.trim() } : {}),
      pinCode,
    };

    if (isRationCard) {
      if (!rationDraft) {
        setRationDraft(
          buildInitialRationCardDraft({
            user,
            fullName,
            phone: phoneDigits,
            email,
            aadhaarFormatted: formatAadhaarInput(aadhaarDigits),
            stateName,
            district,
            mandal,
            village,
            town,
            pinCode,
            street,
            notes,
            rationType: formData.rationType,
            memberCount: formData.memberCount,
            uploadedDocs: Object.values(attachedDocs),
          })
        );
      }
      setRationPreviewOpen(true);
      return;
    }

    if (isRationCorrection) {
      if (!correctionDraft) {
        setCorrectionDraft(
          buildInitialRationCorrectionDraft({
            user,
            fullName,
            phone: phoneDigits,
            email,
            aadhaarDigits,
            district,
            mandal,
            village,
            street,
            notes,
            fscNumber: formData.fscNumber,
            uploadedDocs: Object.values(attachedDocs),
          })
        );
      }
      setCorrectionPreviewOpen(true);
      return;
    }

    if (isDeathCert) {
      if (!deathDraft) {
        setDeathDraft(
          buildInitialDeathCertDraft({
            user,
            fullName,
            phone: phoneDigits,
            email,
            aadhaarDigits,
            district,
            village,
            town,
            street,
            pinCode,
            notes,
          })
        );
      }
      setDeathPreviewOpen(true);
      return;
    }

    if (isBirthCert) {
      if (!birthDraft) {
        setBirthDraft(
          buildInitialBirthCertDraft({
            user,
            fullName,
            phone: phoneDigits,
            email,
            aadhaarDigits,
            district,
            village,
            town,
            street,
            pinCode,
            notes,
          })
        );
      }
      setBirthPreviewOpen(true);
      return;
    }

    if (isMissingDoc) {
      if (!missingDraft) {
        setMissingDraft(
          buildInitialMissingDocDraft({
            user,
            fullName,
            phone: phoneDigits,
            email,
            aadhaarDigits,
            stateName,
            district,
            mandal,
            village,
            town,
            street,
            pinCode,
            servicePrice: service.price,
            notes,
          })
        );
      }
      setMissingPreviewOpen(true);
      return;
    }

    if (isIncomeCert) {
      if (!incomeDraft) {
        setIncomeDraft(
          buildInitialIncomeCertDraft({
            user,
            fullName,
            phone: phoneDigits,
            aadhaarDigits,
            district,
            mandal,
            village,
            town,
            street,
            pinCode,
            purpose: formData.purpose,
            notes,
          })
        );
      }
      setIncomePreviewOpen(true);
      return;
    }

    if (isCasteCert) {
      if (!casteDraft) {
        setCasteDraft(
          buildInitialCasteCertDraft({
            user,
            fullName,
            phone: phoneDigits,
            aadhaarDigits,
            district,
            mandal,
            village,
            town,
            street,
            communityCategory: formData.category,
            subCaste: formData.subCaste,
            notes,
          })
        );
      }
      setCastePreviewOpen(true);
      return;
    }

    if (schemaCert) {
      if (!schemaDraft) {
        setSchemaDraft(
          createInitialCertDraft(schemaCert, {
            user,
            fullName,
            phone: phoneDigits,
            email,
            aadhaarDigits,
            district,
            mandal,
            village,
            town,
            street,
            pinCode,
            notes,
          })
        );
      }
      setSchemaPreviewOpen(true);
      return;
    }

    if (isPan49a) {
      if (!panDraft) {
        setPanDraft(
          buildInitialPan49aDraft({
            user,
            fullName,
            phone: phoneDigits,
            email,
            aadhaarDigits,
            district,
            mandal,
            village,
            town,
            street,
            pinCode,
            notes,
          })
        );
      }
      setPanPreviewOpen(true);
      return;
    }

    const record = submitOrPrompt({
      service,
      customerName: fullName,
      customerPhone: phoneDigits,
      customerEmail: email,
      customerAddress: formattedAddress,
      formData: enrichedFormData,
      uploadedDocs: Object.values(attachedDocs),
      notes,
    });
    if (!record) return;
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
      setSubmitted(record);
    });
  };

  const handleSaveRationDraft = (updated: RationCardFormDraft) => {
    setRationDraft(updated);
    if (updated.headName.trim()) setFullName(updated.headName);
    const mobDigits = updated.mobileNo.replace(/\D/g, "").slice(0, 10);
    if (mobDigits) setPhone(mobDigits);
    if (updated.emailId.trim()) setEmail(updated.emailId);
    if (updated.uid.trim()) setAadhaar(formatAadhaarInput(updated.uid));
    if (updated.resDoorNo.trim()) setStreet(updated.resDoorNo);
    if (updated.resLocality.trim()) setTown(updated.resLocality);
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast("Changes Saved", "Updated Ration Card PDF draft saved.", "success");
  };

  const handleConfirmRationSubmit = (
    finalDraft: RationCardFormDraft,
    cleanedSigDataUrl: string | null
  ) => {
    setRationDraft(finalDraft);
    const finalName = finalDraft.headName.trim() || fullName.trim();
    const finalPhone = finalDraft.mobileNo.replace(/\D/g, "") || phoneDigits;
    const finalEmail = finalDraft.emailId.trim() || email.trim();
    const finalAddress = [
      finalDraft.resDoorNo.trim(),
      finalDraft.resLocality.trim(),
      finalDraft.resMandal.trim(),
      finalDraft.resDistrict.trim(),
      [stateName, finalDraft.resPinCode.trim()].filter(Boolean).join(" - "),
    ]
      .filter(Boolean)
      .join(", ");

    const activeMembers = finalDraft.members.filter((m) => m.name.trim()).length;
    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";
    const docsList = Object.values(attachedDocs).map((d) => {
      if (
        cleanedSigDataUrl &&
        cleanedSigDataUrl.length < MAX_INLINE_DATA_URL_BYTES &&
        (d.docLabel.toLowerCase().includes("signature") ||
          d.fileName.toLowerCase().includes("sign"))
      ) {
        const cleanName = d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`;
        return {
          ...d,
          fileName: cleanName,
          mimeType: "image/png",
          dataUrl: cleanedSigDataUrl,
        };
      }
      return d;
    });

    const record = submitOrPrompt({
      service,
      customerName: finalName,
      customerPhone: finalPhone,
      customerEmail: finalEmail,
      customerAddress: finalAddress || formattedAddress,
      formData: {
        ...formData,
        aadhaarNumber: finalDraft.uid || formatAadhaarInput(aadhaarDigits),
        district: finalDraft.resDistrict || district,
        mandal: finalDraft.resMandal || mandal,
        village: finalDraft.resVillage || village,
        townLocality: town.trim() || finalDraft.resLocality.trim(),
        pinCode: finalDraft.resPinCode || pinCode,
        cardType: finalDraft.cardType,
        eid: finalDraft.eid,
        gasStatus: finalDraft.gasStatus,
        fpShopNo: finalDraft.fpShopNo,
        oldRationCardNo: finalDraft.oldRationCardNo,
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 164x38px (44x10mm print) on 210px baseline, 2px gap",
        memberCount: String(activeMembers || formData.memberCount || 1),
        rationCardPdfDraft: JSON.stringify(finalDraft),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setRationPreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveCorrectionDraft = (updated: RationCorrectionDraft) => {
    setCorrectionDraft(updated);
    const mobDigits = updated.mobileNumber.replace(/\D/g, "").slice(0, 10);
    if (mobDigits) setPhone(mobDigits);
    if (updated.houseNumber.trim()) setStreet(updated.houseNumber);
    if (updated.informantName.trim()) setFullName(updated.informantName);
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast("Changes Saved", "Updated Ration Card Correction PDF draft saved.", "success");
  };

  const handleConfirmCorrectionSubmit = (
    finalDraft: RationCorrectionDraft,
    cleanedSigDataUrl: string | null
  ) => {
    // Redact any raw Aadhaar digits inside member addition rows before persisting
    const redactedDraft: RationCorrectionDraft = {
      ...finalDraft,
      aadhaarMasked: maskAadhaarRedacted(finalDraft.aadhaarMasked || aadhaarDigits),
      addMembers: finalDraft.addMembers.map((m) => ({
        ...m,
        aadhaarNo: m.aadhaarNo ? maskAadhaarRedacted(m.aadhaarNo) : "",
      })),
    };
    setCorrectionDraft(finalDraft);

    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";
    const docsList = Object.values(attachedDocs).map((d) => {
      if (
        cleanedSigDataUrl &&
        cleanedSigDataUrl.length < MAX_INLINE_DATA_URL_BYTES &&
        (d.docLabel.toLowerCase().includes("signature") ||
          d.fileName.toLowerCase().includes("sign"))
      ) {
        const cleanName = d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`;
        return {
          ...d,
          fileName: cleanName,
          mimeType: "image/png",
          dataUrl: cleanedSigDataUrl,
        };
      }
      return d;
    });

    const modsSummary = [
      finalDraft.modAddressChange && "Address Change",
      finalDraft.modMemberModification && "Member Details Modifications",
      finalDraft.modMemberAddition && "Member Addition",
      finalDraft.modCardTypeChange && "Card Type Change",
    ]
      .filter(Boolean)
      .join(", ");

    const record = submitOrPrompt({
      service,
      customerName: finalDraft.informantName.trim() || fullName.trim(),
      customerPhone: finalDraft.mobileNumber.replace(/\D/g, "") || phoneDigits,
      customerEmail: finalDraft.emailId.trim() || email.trim(),
      customerAddress: [
        finalDraft.houseNumber.trim(),
        finalDraft.localityLandmark.trim(),
        finalDraft.villageWard.trim(),
        finalDraft.mandal.trim(),
        finalDraft.district.trim(),
        [stateName, pinCode].filter(Boolean).join(" - "),
      ]
        .filter(Boolean)
        .join(", "),
      formData: {
        ...formData,
        fscNumber: finalDraft.fscNo,
        modifications: modsSummary || "Not specified",
        aadhaarNumber: redactedDraft.aadhaarMasked,
        district: finalDraft.district || district,
        mandal: finalDraft.mandal || mandal,
        village: finalDraft.villageWard || village,
        pinCode,
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 164x38px (44x10mm print) on 210px baseline, 2px gap",
        rationCorrectionPdfDraft: JSON.stringify(redactedDraft),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setCorrectionPreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveDeathDraft = (updated: DeathCertDraft) => {
    setDeathDraft(updated);
    const mobDigits = updated.telephoneNo.replace(/\D/g, "").slice(0, 10);
    if (mobDigits) setPhone(mobDigits);
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast("Changes Saved", "Updated Death Certificate PDF draft saved.", "success");
  };

  const handleConfirmDeathSubmit = (
    finalDraft: DeathCertDraft,
    cleanedSigDataUrl: string | null
  ) => {
    setDeathDraft(finalDraft);
    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";
    const docsList = Object.values(attachedDocs).map((d) => {
      if (
        cleanedSigDataUrl &&
        cleanedSigDataUrl.length < MAX_INLINE_DATA_URL_BYTES &&
        (d.docLabel.toLowerCase().includes("signature") ||
          d.fileName.toLowerCase().includes("sign"))
      ) {
        const cleanName = d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`;
        return {
          ...d,
          fileName: cleanName,
          mimeType: "image/png",
          dataUrl: cleanedSigDataUrl,
        };
      }
      return d;
    });

    const placeDetail =
      finalDraft.placeOfDeathType === "a"
        ? finalDraft.hospitalName
        : finalDraft.placeOfDeathType === "b"
          ? finalDraft.houseAddress
          : finalDraft.otherPlace;

    const record = submitOrPrompt({
      service,
      customerName: finalDraft.applicantName.trim() || fullName.trim(),
      customerPhone: finalDraft.telephoneNo.replace(/\D/g, "") || phoneDigits,
      customerEmail: finalDraft.applicantEmail.trim() || email.trim(),
      customerAddress:
        finalDraft.wantCourier === "Yes" && finalDraft.courierAddress.trim()
          ? `${finalDraft.courierAddress.trim()}, PIN - ${finalDraft.courierPinCode.trim()}`
          : formattedAddress,
      formData: {
        ...formData,
        circleLocality: finalDraft.circleLocality,
        deceasedName: finalDraft.deceasedName.toUpperCase(),
        dateOfDeath: finalDraft.dateOfDeath,
        sexOfDeceased: finalDraft.sexOfDeceased,
        placeOfDeath: placeDetail,
        copiesRequired: finalDraft.copiesRequired,
        wantCourier: finalDraft.wantCourier,
        aadhaarNumber: maskAadhaarRedacted(aadhaarDigits),
        district,
        mandal,
        village,
        pinCode,
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 164x38px (44x10mm print) on 210px baseline, 2px gap",
        deathCertPdfDraft: JSON.stringify(finalDraft),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setDeathPreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveBirthDraft = (updated: BirthCertDraft) => {
    setBirthDraft(updated);
    const mobDigits = updated.telephoneNo.replace(/\D/g, "").slice(0, 10);
    if (mobDigits) setPhone(mobDigits);
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast("Changes Saved", "Updated Birth Certificate PDF draft saved.", "success");
  };

  const handleConfirmBirthSubmit = (
    finalDraft: BirthCertDraft,
    cleanedSigDataUrl: string | null
  ) => {
    setBirthDraft(finalDraft);
    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";
    const docsList = Object.values(attachedDocs).map((d) => {
      if (
        cleanedSigDataUrl &&
        cleanedSigDataUrl.length < MAX_INLINE_DATA_URL_BYTES &&
        (d.docLabel.toLowerCase().includes("signature") ||
          d.fileName.toLowerCase().includes("sign"))
      ) {
        const cleanName = d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`;
        return {
          ...d,
          fileName: cleanName,
          mimeType: "image/png",
          dataUrl: cleanedSigDataUrl,
        };
      }
      return d;
    });

    const placeDetail =
      finalDraft.placeOfBirthType === "a"
        ? finalDraft.hospitalName
        : finalDraft.placeOfBirthType === "b"
          ? finalDraft.houseAddress
          : finalDraft.otherPlace;

    const record = submitOrPrompt({
      service,
      customerName: finalDraft.applicantName.trim() || fullName.trim(),
      customerPhone: finalDraft.telephoneNo.replace(/\D/g, "") || phoneDigits,
      customerEmail: finalDraft.applicantEmail.trim() || email.trim(),
      customerAddress:
        finalDraft.wantCourier === "Yes" && finalDraft.courierAddress.trim()
          ? `${finalDraft.courierAddress.trim()}, PIN - ${finalDraft.courierPinCode.trim()}`
          : formattedAddress,
      formData: {
        ...formData,
        circleLocality: finalDraft.circleLocality,
        childName:
          finalDraft.childNameMode === "not_included"
            ? "NOT INCLUDED (SEPARATE FORM BY PARENTS)"
            : finalDraft.childName.toUpperCase(),
        dateOfBirth: finalDraft.dateOfBirth,
        sex: finalDraft.sex,
        placeOfBirth: placeDetail,
        copiesRequired: finalDraft.copiesRequired,
        wantCourier: finalDraft.wantCourier,
        aadhaarNumber: maskAadhaarRedacted(aadhaarDigits),
        district,
        mandal,
        village,
        pinCode,
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 164x38px (44x10mm print) on 210px baseline, 2px gap",
        birthCertPdfDraft: JSON.stringify(finalDraft),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setBirthPreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveMissingDraft = (updated: MissingDocDraft) => {
    setMissingDraft(updated);
    const mobDigits = updated.contactNumber.replace(/\D/g, "").slice(0, 10);
    if (mobDigits) setPhone(mobDigits);
    if (updated.email.trim()) setEmail(updated.email);
    if (updated.addressLine1.trim()) setStreet(updated.addressLine1);
    const pinDigits = updated.pinCode.replace(/\D/g, "").slice(0, 6);
    if (pinDigits.length === 6) setPinCode(pinDigits);
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast("Changes Saved", "Updated Missing Document File PDF draft saved.", "success");
  };

  const handleConfirmMissingSubmit = (
    finalDraft: MissingDocDraft,
    cleanedSigDataUrl: string | null
  ) => {
    setMissingDraft(finalDraft);
    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";
    const docsList = Object.values(attachedDocs).map((d) => {
      if (
        cleanedSigDataUrl &&
        cleanedSigDataUrl.length < MAX_INLINE_DATA_URL_BYTES &&
        (d.docLabel.toLowerCase().includes("signature") ||
          d.fileName.toLowerCase().includes("sign"))
      ) {
        const cleanName = d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`;
        return {
          ...d,
          fileName: cleanName,
          mimeType: "image/png",
          dataUrl: cleanedSigDataUrl,
        };
      }
      return d;
    });

    const applicantFullName =
      [finalDraft.firstName.trim(), finalDraft.surname.trim()].filter(Boolean).join(" ") ||
      fullName.trim();
    const finalAddress = [
      finalDraft.addressLine1.trim(),
      finalDraft.addressLine2.trim(),
      finalDraft.city.trim(),
      finalDraft.district.trim(),
      [finalDraft.stateUt.trim() || stateName, finalDraft.pinCode.trim()]
        .filter(Boolean)
        .join(" - "),
    ]
      .filter(Boolean)
      .join(", ");

    const record = submitOrPrompt({
      service,
      customerName: applicantFullName,
      customerPhone: finalDraft.contactNumber.replace(/\D/g, "") || phoneDigits,
      customerEmail: finalDraft.email.trim() || email.trim(),
      customerAddress: finalAddress || formattedAddress,
      formData: {
        ...formData,
        documentLost: finalDraft.missingItem,
        lostLocation: finalDraft.nearestLandmark || finalDraft.reason,
        policeStation: finalDraft.policeStation,
        districtCommissionerate: finalDraft.districtCommissionerate,
        serviceFee: finalDraft.serviceFee || `₹${service.price}`,
        aadhaarNumber: maskAadhaarRedacted(aadhaarDigits),
        district: finalDraft.district || district,
        mandal,
        village,
        pinCode: finalDraft.pinCode || pinCode,
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 164x38px (44x10mm print) on 210px baseline, 2px gap",
        missingDocPdfDraft: JSON.stringify(finalDraft),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setMissingPreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveIncomeDraft = (updated: IncomeCertDraft) => {
    setIncomeDraft(updated);
    if (updated.applicantName.trim()) setFullName(updated.applicantName);
    const mobDigits = updated.mobileNo.replace(/\D/g, "").slice(0, 10);
    if (mobDigits) setPhone(mobDigits);
    if (updated.doorNo.trim()) setStreet(updated.doorNo);
    const pinDigits = updated.pinCode.replace(/\D/g, "").slice(0, 6);
    if (pinDigits.length === 6) setPinCode(pinDigits);
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast("Changes Saved", "Updated Income Certificate PDF draft saved.", "success");
  };

  const handleConfirmIncomeSubmit = (
    finalDraft: IncomeCertDraft,
    cleanedApplicantSigUrl: string | null,
    cleanedParentsSigUrl: string | null
  ) => {
    setIncomeDraft(finalDraft);
    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";

    const docsList = Object.values(attachedDocs).map((d) => {
      const label = d.docLabel.toLowerCase();
      const name = d.fileName.toLowerCase();
      const isParents =
        (label.includes("parent") && label.includes("signature")) ||
        (name.includes("parent") && name.includes("sign"));
      const isApplicantSig =
        !isParents && (label.includes("signature") || name.includes("sign"));

      if (
        isParents &&
        cleanedParentsSigUrl &&
        cleanedParentsSigUrl.length < MAX_INLINE_DATA_URL_BYTES
      ) {
        return {
          ...d,
          fileName: d.fileName.replace(/\.[^.]+$/, "") + `_parents_${inkKey}_ink.png`,
          mimeType: "image/png",
          dataUrl: cleanedParentsSigUrl,
        };
      }
      if (
        isApplicantSig &&
        cleanedApplicantSigUrl &&
        cleanedApplicantSigUrl.length < MAX_INLINE_DATA_URL_BYTES
      ) {
        return {
          ...d,
          fileName: d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`,
          mimeType: "image/png",
          dataUrl: cleanedApplicantSigUrl,
        };
      }
      return d;
    });

    const totalIncome = computeTotalIncome(finalDraft);
    const finalAddress = [
      finalDraft.doorNo.trim(),
      finalDraft.localityLandmark.trim(),
      finalDraft.village.trim(),
      finalDraft.mandal.trim(),
      finalDraft.district.trim(),
      [stateName, finalDraft.pinCode.trim()].filter(Boolean).join(" - "),
    ]
      .filter(Boolean)
      .join(", ");

    const record = submitOrPrompt({
      service,
      customerName: finalDraft.applicantName.trim() || fullName.trim(),
      customerPhone: finalDraft.mobileNo.replace(/\D/g, "") || phoneDigits,
      customerEmail: email.trim(),
      customerAddress: finalAddress || formattedAddress,
      formData: {
        ...formData,
        aadhaarLast4: aadhaarDigits.slice(-4),
        aadhaarNumber: maskAadhaarRedacted(aadhaarDigits),
        annualIncome: totalIncome > 0 ? String(totalIncome) : "",
        totalIncomeFormatted:
          totalIncome > 0 ? `Rs. ${formatRupeesPlain(totalIncome)}` : "Rs. 0",
        mandal: finalDraft.mandal || mandal,
        district: finalDraft.district || district,
        village: finalDraft.village || village,
        pinCode: finalDraft.pinCode || pinCode,
        purpose: finalDraft.purpose,
        rationCardNo: finalDraft.rationCardNo,
        dateOfBirth: finalDraft.dateOfBirth,
        relation: `${finalDraft.relationPrefix} ${finalDraft.relationName.trim()}`.trim(),
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 160x36px (44x10mm print) on 196px baseline, 2px gap",
        incomeCertPdfDraft: JSON.stringify(finalDraft),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setIncomePreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveCasteDraft = (updated: CasteCertDraft) => {
    setCasteDraft(updated);
    if (updated.applicantName.trim()) setFullName(updated.applicantName);
    const mobDigits = updated.mobileNo.replace(/\D/g, "").slice(0, 10);
    if (mobDigits) setPhone(mobDigits);
    if (updated.houseNo.trim()) setStreet(updated.houseNo);
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast("Changes Saved", "Updated Caste Certificate Form-2 draft saved.", "success");
  };

  const handleConfirmCasteSubmit = (
    finalDraft: CasteCertDraft,
    cleanedApplicantSigUrl: string | null,
    cleanedGuardianSigUrl: string | null
  ) => {
    setCasteDraft(finalDraft);
    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";

    const docsList = Object.values(attachedDocs).map((d) => {
      const label = d.docLabel.toLowerCase();
      const name = d.fileName.toLowerCase();
      const isGuardian =
        (label.includes("parent") ||
          label.includes("guardian") ||
          label.includes("father") ||
          label.includes("husband") ||
          name.includes("parent") ||
          name.includes("guardian")) &&
        (label.includes("signature") || name.includes("sign"));
      const isApplicantSig =
        !isGuardian && (label.includes("signature") || name.includes("sign"));

      if (
        isGuardian &&
        cleanedGuardianSigUrl &&
        cleanedGuardianSigUrl.length < MAX_INLINE_DATA_URL_BYTES
      ) {
        return {
          ...d,
          fileName: d.fileName.replace(/\.[^.]+$/, "") + `_guardian_${inkKey}_ink.png`,
          mimeType: "image/png",
          dataUrl: cleanedGuardianSigUrl,
        };
      }
      if (
        isApplicantSig &&
        cleanedApplicantSigUrl &&
        cleanedApplicantSigUrl.length < MAX_INLINE_DATA_URL_BYTES
      ) {
        return {
          ...d,
          fileName: d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`,
          mimeType: "image/png",
          dataUrl: cleanedApplicantSigUrl,
        };
      }
      return d;
    });

    const finalAddress = [
      finalDraft.houseNo.trim(),
      finalDraft.streetWard.trim(),
      finalDraft.villageTown.trim(),
      finalDraft.mandalOrDivision.trim(),
      finalDraft.district.trim(),
      [stateName, pinCode].filter(Boolean).join(" - "),
    ]
      .filter(Boolean)
      .join(", ");

    const record = submitOrPrompt({
      service,
      customerName: finalDraft.applicantName.trim() || fullName.trim(),
      customerPhone: finalDraft.mobileNo.replace(/\D/g, "") || phoneDigits,
      customerEmail: email.trim(),
      customerAddress: finalAddress || formattedAddress,
      formData: {
        ...formData,
        category: finalDraft.communityCategory,
        subCaste: finalDraft.requestedCasteSubCaste,
        mandal: finalDraft.mandalOrDivision || mandal,
        district: finalDraft.district || district,
        aadhaarNumber: maskAadhaarRedacted(aadhaarDigits),
        rationCardNo: finalDraft.rationCardNo,
        applicantReligion: finalDraft.applicantReligion,
        statutoryRule: "Rule 10 under Act 16 of 1993",
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 160x36px (44x10mm print) on 196px baseline, 2px gap",
        casteCertPdfDraft: JSON.stringify(finalDraft),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setCastePreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveSchemaDraft = (updated: CertDraftState) => {
    setSchemaDraft(updated);
    if (schemaCert) {
      for (const sec of schemaCert.sections) {
        for (const f of sec.fields) {
          const val = updated.values[f.key] ?? "";
          if (f.syncCore === "fullName" && val.trim()) setFullName(val);
          if (f.syncCore === "phone" && val.replace(/\D/g, "")) {
            setPhone(val.replace(/\D/g, "").slice(0, 10));
          }
          if (f.syncCore === "email" && val.trim()) setEmail(val);
          if (f.syncCore === "street" && val.trim()) setStreet(val);
          if (f.syncCore === "pinCode" && val.replace(/\D/g, "").length === 6) {
            setPinCode(val.replace(/\D/g, "").slice(0, 6));
          }
        }
      }
    }
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast(
      "Changes Saved",
      `Updated ${schemaCert?.shortTitle ?? "certificate"} PDF draft saved.`,
      "success"
    );
  };

  const handleConfirmSchemaSubmit = (
    finalDraft: CertDraftState,
    cleanedAppSigUrl: string | null,
    cleanedParentSigUrl: string | null
  ) => {
    if (!schemaCert) return;
    setSchemaDraft(finalDraft);
    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";

    const parentLabels = new Set(
      schemaCert.docSlots
        .filter((s) => s.isSignature && s.signatureRole === "parent")
        .map((s) => s.label)
    );
    const appLabels = new Set(
      schemaCert.docSlots
        .filter((s) => s.isSignature && s.signatureRole !== "parent")
        .map((s) => s.label)
    );

    const docsList = Object.values(attachedDocs).map((d) => {
      if (
        parentLabels.has(d.docLabel) &&
        cleanedParentSigUrl &&
        cleanedParentSigUrl.length < MAX_INLINE_DATA_URL_BYTES
      ) {
        return {
          ...d,
          fileName: d.fileName.replace(/\.[^.]+$/, "") + `_parent_${inkKey}_ink.png`,
          mimeType: "image/png",
          dataUrl: cleanedParentSigUrl,
        };
      }
      if (
        appLabels.has(d.docLabel) &&
        cleanedAppSigUrl &&
        cleanedAppSigUrl.length < MAX_INLINE_DATA_URL_BYTES
      ) {
        return {
          ...d,
          fileName: d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`,
          mimeType: "image/png",
          dataUrl: cleanedAppSigUrl,
        };
      }
      return d;
    });

    const summaryExtras: Record<string, string> = {};
    for (const sk of schemaCert.summaryKeys ?? []) {
      const val = finalDraft.values[sk.fieldKey];
      if (val) summaryExtras[sk.outKey] = val;
    }

    const record = submitOrPrompt({
      service,
      customerName: fullName.trim(),
      customerPhone: phoneDigits,
      customerEmail: email.trim(),
      customerAddress: formattedAddress,
      formData: {
        ...formData,
        ...summaryExtras,
        aadhaarNumber: AADHAAR_REDACTED,
        district,
        mandal,
        village,
        pinCode,
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 160x36px (44x10mm print) on 196px baseline, 2px gap",
        schemaPdfDraft: JSON.stringify(finalDraft),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setSchemaPreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSavePanDraft = (updated: Pan49aDraft) => {
    setPanDraft(updated);
    const mobDigits = updated.mobileNo.replace(/\D/g, "").slice(0, 10);
    if (mobDigits) setPhone(mobDigits);
    if (updated.emailId.trim()) setEmail(updated.emailId);
    if (updated.resDoorNo.trim()) setStreet(updated.resDoorNo);
    const pinDigits = updated.resPinCode.replace(/\D/g, "").slice(0, 6);
    if (pinDigits.length === 6) setPinCode(pinDigits);
    if (updated.verificationNotes !== notes) setNotes(updated.verificationNotes);
    pushToast("Changes Saved", "Updated Form No. 49A PAN draft saved.", "success");
  };

  const handleConfirmPanSubmit = (
    finalDraft: Pan49aDraft,
    crossSigUrl: string | null,
    mainSigUrl: string | null,
    declSigUrl: string | null
  ) => {
    setPanDraft(finalDraft);
    const inkKey = finalDraft.signatureInk === "blue" ? "blue" : "black";
    const inkLabel = inkKey === "blue" ? "Blue Ink (#0f3d91)" : "Black Ink (#111827)";

    const docsList = Object.entries(attachedDocs).map(([slotKey, d]) => {
      if (slotKey === "cross_photo_signature" && crossSigUrl && crossSigUrl.length < MAX_INLINE_DATA_URL_BYTES) {
        return { ...d, fileName: d.fileName.replace(/\.[^.]+$/, "") + `_cross_${inkKey}_ink.png`, mimeType: "image/png", dataUrl: crossSigUrl };
      }
      if (slotKey === "declaration_signature" && declSigUrl && declSigUrl.length < MAX_INLINE_DATA_URL_BYTES) {
        return { ...d, fileName: d.fileName.replace(/\.[^.]+$/, "") + `_decl_${inkKey}_ink.png`, mimeType: "image/png", dataUrl: declSigUrl };
      }
      if (slotKey === "signature_lti" && mainSigUrl && mainSigUrl.length < MAX_INLINE_DATA_URL_BYTES) {
        return { ...d, fileName: d.fileName.replace(/\.[^.]+$/, "") + `_${inkKey}_ink.png`, mimeType: "image/png", dataUrl: mainSigUrl };
      }
      return d;
    });

    const canonicalDocKeys = {
      poi: attachedDocs.poi?.fileName ?? "",
      poa: attachedDocs.poa?.fileName ?? "",
      pob: attachedDocs.pob?.fileName ?? "",
      photo_35x25: attachedDocs.photo_35x25?.fileName ?? "",
      signature_lti: attachedDocs.signature_lti?.fileName ?? "",
    };

    const fullApplicant =
      [finalDraft.firstName, finalDraft.middleName, finalDraft.lastName]
        .filter(Boolean)
        .join(" ") || fullName.trim();

    const record = submitOrPrompt({
      service,
      customerName: fullApplicant,
      customerPhone: finalDraft.mobileNo.replace(/\D/g, "") || phoneDigits,
      customerEmail: finalDraft.emailId.trim() || email.trim(),
      customerAddress: [
        finalDraft.resDoorNo,
        finalDraft.resPremises,
        finalDraft.resRoad,
        finalDraft.resArea,
        finalDraft.resCity,
        `${finalDraft.resState} - ${finalDraft.resPinCode}`,
      ]
        .filter(Boolean)
        .join(", "),
      formData: {
        ...formData,
        applicantStatus: finalDraft.applicantStatus,
        printName: finalDraft.printName,
        aoCode: [finalDraft.aoAreaCode, finalDraft.aoType, finalDraft.aoRangeCode, finalDraft.aoNo].filter(Boolean).join(" / "),
        aadhaarNumber: AADHAAR_REDACTED,
        statutoryNotice: "Section 272B Income Tax Act 1961 (Rs. 10,000 penalty)",
        signatureInk: inkLabel,
        signatureInkKey: inkKey,
        signatureScale: "max 160x36px (44x10mm print), transparent PNG",
        pan49aApplicationState: JSON.stringify({
          ...finalDraft,
          docKeys: canonicalDocKeys,
          aadhaarMasked: finalDraft.aadhaarMasked ? AADHAAR_REDACTED : "",
        }),
      },
      uploadedDocs: docsList,
      notes: finalDraft.verificationNotes || notes,
    });
    setPanPreviewOpen(false);
    if (!record) return;
    setSubmitted(record);
    setOpeningCashfree(true);
    void Promise.resolve(onPayNow(record)).finally(() => {
      setOpeningCashfree(false);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const visitNoteText =
    service.ownerInstructions?.trim() ||
    (service.group === "meeseva"
      ? `Note: ${service.description}`
      : `Note: Expected processing time ${service.waitingTime} · Online submission via ${service.categoryName}`);

  const iconBg =
    service.group === "meeseva"
      ? MEESEVA_ICON_BG[service.id] ?? "rgba(59, 130, 246, 0.12)"
      : "var(--category-icon-bg)";

  // In-page confirmation screen after submit
  if (submitted) {
    return (
      <section className="mx-auto max-w-2xl space-y-6 py-4 animate-fade-up">
        <div className="locker-section-card text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="mt-4 text-2xl font-extrabold text-[var(--text-primary)] sm:text-3xl">
            Application Submitted Successfully
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            SMS confirmation logged to your Inbox for{" "}
            <strong className="text-[var(--text-primary)]">{submitted.serviceTitle}</strong>.
          </p>

          <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">
              Tracking ID
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-500">
              {submitted.id}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-left text-xs sm:text-sm">
            <div>
              <span className="text-[var(--text-muted)]">Service Fee</span>
              <p className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                ₹{submitted.fee}
              </p>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Estimated Time</span>
              <p className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                {submitted.waitingTime}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              disabled={openingCashfree}
              onClick={() => {
                setOpeningCashfree(true);
                void Promise.resolve(onPayNow(submitted)).finally(() => {
                  setOpeningCashfree(false);
                });
              }}
              className="app-submit-pill disabled:opacity-60"
            >
              {openingCashfree ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Opening Cashfree...
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4" />
                  Pay Now (Cashfree)
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onViewHistory}
              className="back-pill-btn justify-center"
            >
              <History className="h-4 w-4" />
              View History
            </button>
            <button
              type="button"
              onClick={onBack}
              className="back-pill-btn justify-center"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Services
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <form
      ref={formRootRef}
      noValidate
      onSubmit={handleSubmit}
      className="service-app-fullscreen service-form-mobile-pad mx-auto w-full max-w-6xl space-y-6 animate-fade-up"
    >
      {/* Top Header (Desktop full header / Mobile & Tablet locked compact 2-row header) */}
      <div className="service-app-header">
        {/* Desktop Header (>= 1025px — unchanged) */}
        <div className="service-header-desktop relative flex flex-col items-start gap-4 sm:items-center">
          <button
            type="button"
            onClick={onBack}
            className="back-pill-btn group sm:absolute sm:top-1 sm:left-0"
          >
            <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
            Back
          </button>

          <div className="mx-auto w-full max-w-2xl text-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-3">
              <span
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{ background: iconBg }}
              >
                {service.group === "meeseva" ? (
                  <MeesevaVectorIcon id={service.id} />
                ) : (
                  <DynamicIcon name={service.iconName} className="h-5 w-5 text-sky-500" />
                )}
              </span>
              <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                {service.title} Application
              </h2>
            </div>
            <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--text-muted)]">
              Complete the required verified documents and citizen information below
            </p>
          </div>
        </div>

        {/* Mobile & Tablet Locked Header (<= 1024px) */}
        <div className="service-header-compact no-print">
          {/* Row 1: Compact Back Button + Single-line Truncated Service Name */}
          <div className="flex min-w-0 items-center gap-2.5 px-3.5 py-2.5 md:px-5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to services"
              className="back-pill-btn !min-h-[38px] shrink-0 !gap-1.5 !px-3 !py-1.5 !text-xs font-bold"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{ background: iconBg }}
            >
              {service.group === "meeseva" ? (
                <MeesevaVectorIcon id={service.id} />
              ) : (
                <DynamicIcon name={service.iconName} className="h-4 w-4 text-sky-500" />
              )}
            </span>
            <h2
              title={`${service.title} Application`}
              className="min-w-0 flex-1 truncate whitespace-nowrap text-sm font-extrabold tracking-tight text-[var(--text-primary)] sm:text-base"
            >
              {service.title}
            </h2>
            <span className="service-price-pill shrink-0 !px-2.5 !py-0.5 !text-xs">
              ₹{service.price}
            </span>
          </div>

          {/* Row 2: Fixed Section Tab Strip (Documents | Application Info) with synced sliding underline */}
          <div
            ref={tabsStripRef}
            className="mobile-panel-tabs-bar"
            role="tablist"
            aria-label="Application sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMobilePanel === 0}
              data-active={activeMobilePanel === 0 ? "true" : "false"}
              onClick={() => scrollToMobilePanel(0)}
              className="mobile-panel-tab"
            >
              Documents
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMobilePanel === 1}
              data-active={activeMobilePanel === 1 ? "true" : "false"}
              onClick={() => scrollToMobilePanel(1)}
              className="mobile-panel-tab"
            >
              Application Info
            </button>
            <span className="mobile-panel-underline" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Middle Scrollable/Swipeable Box (locked remaining height on <= 1024px) */}
      <div className="service-app-middle">
        {/* Animated Swipe Hint Pill (fades out after first swipe / tab tap) */}
        <div
          className="mobile-swipe-hint no-print"
          data-side={activeMobilePanel === 0 ? "right" : "left"}
          data-hidden={hasSwiped ? "true" : "false"}
          aria-hidden="true"
        >
          {activeMobilePanel === 0 ? (
            <>
              <span>Swipe Left</span>
              <ArrowRight className="swipe-arrow-right h-3.5 w-3.5" />
            </>
          ) : (
            <>
              <ArrowLeft className="swipe-arrow-left h-3.5 w-3.5" />
              <span>Swipe Right</span>
            </>
          )}
        </div>

        {/* Two-Column 50/50 Form Layout (desktop) / Horizontal Swipeable Two-Panel Layout (<= 1024px) */}
        <div
          ref={panelsScrollRef}
          onScroll={handlePanelsScroll}
          onTouchStart={handlePanelsTouchStart}
          onTouchEnd={handlePanelsTouchEnd}
          className="service-panels-container grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
        {/* LEFT CARD / PANEL 1: Required Documents */}
        <section className="service-panel locker-section-card flex flex-col lg:col-span-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-[var(--text-primary)]">
              {isPan49a
                ? "Required Documents, Photos & Signatures"
                : isIncomeCert || isCasteCert || schemaCert
                  ? "Required Documents & Signatures"
                  : isDeathCert || isBirthCert || isMissingDoc
                    ? "Required Documents & Verification"
                    : "Required Documents"}
            </h3>
            <span className="service-price-pill">₹{service.price}</span>
          </div>

          {/* Dynamic Amber/Yellow Note Callout Banner */}
          <div
            className="mt-3.5 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium sm:text-[13px]"
            style={{
              background: "var(--app-amber-bg)",
              borderColor: "var(--app-amber-border)",
              color: "var(--app-amber-text)",
            }}
          >
            <Pin className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{visitNoteText}</span>
          </div>

          {/* MeeSeva Ration Card Upload Rules & Live 50 KB Counter */}
          {isRationCard && (
            <div
              className={`mt-3 rounded-xl border px-3.5 py-2.5 text-[11.5px] ${
                exceeds50Kb || nonPdfDocCount > 0
                  ? "border-rose-500/40 bg-rose-500/10 text-[var(--text-primary)]"
                  : "border-sky-500/30 bg-sky-500/10 text-[var(--text-primary)]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  {(exceeds50Kb || nonPdfDocCount > 0) && (
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                  )}
                  <span>Upload Size Limit (MeeSeva Rule)</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                    exceeds50Kb
                      ? "bg-rose-500/20 text-rose-500"
                      : "bg-emerald-500/20 text-emerald-500"
                  }`}
                >
                  {totalUploadedKb.toFixed(1)} KB / 50 KB
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    exceeds50Kb ? "bg-rose-500" : "bg-emerald-500"
                  }`}
                  style={{ width: `${Math.min(100, (totalUploadedKb / 50) * 100)}%` }}
                />
              </div>
              <p className="mt-1.5 leading-snug text-[var(--text-secondary)]">
                Total size of all uploaded documents should not exceed{" "}
                <strong>50 KB</strong>. Official MeeSeva rule requires{" "}
                <strong>PDF format only</strong> for documents (Note: the official form also
                lists <strong>Photo</strong> as a checkbox item under the same note).
                Vault/local preview remains available before export.
              </p>
              {nonPdfDocCount > 0 && (
                <p className="mt-1 text-[11px] font-semibold text-rose-500">
                  {nonPdfDocCount} attached document{nonPdfDocCount === 1 ? " is" : "s are"}{" "}
                  not PDF format — compress/convert to PDF before final portal upload.
                </p>
              )}
              {/* Quick Signature Ink Selector synced to PDF preview & owner payload */}
              {rationDraft && (
                <SignatureInkToggle
                  label="Applicant's Signature Ink (Baseline Preview):"
                  value={rationDraft.signatureInk}
                  onChange={(ink) =>
                    setRationDraft((prev) => (prev ? { ...prev, signatureInk: ink } : prev))
                  }
                />
              )}
            </div>
          )}

          {/* MeeSeva Ration Card Correction Upload Rules & Live 3 MB Counter */}
          {isRationCorrection && (
            <div
              className={`mt-3 rounded-xl border px-3.5 py-2.5 text-[11.5px] ${
                exceeds3Mb || nonPdfDocCount > 0
                  ? "border-rose-500/40 bg-rose-500/10 text-[var(--text-primary)]"
                  : "border-sky-500/30 bg-sky-500/10 text-[var(--text-primary)]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  {(exceeds3Mb || nonPdfDocCount > 0) && (
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                  )}
                  <span>Upload Size Limit (Correction Rule)</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                    exceeds3Mb
                      ? "bg-rose-500/20 text-rose-500"
                      : "bg-emerald-500/20 text-emerald-500"
                  }`}
                >
                  {totalUploadedMb.toFixed(2)} MB / 3.00 MB
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    exceeds3Mb ? "bg-rose-500" : "bg-emerald-500"
                  }`}
                  style={{
                    width: `${Math.min(100, (totalUploadedBytes / CORRECTION_MAX_BYTES) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-1.5 leading-snug text-[var(--text-secondary)]">
                Total size of all uploaded documents must not exceed <strong>3 MB</strong>. All
                uploaded documents must be in <strong>PDF format only</strong>.
              </p>
              {nonPdfDocCount > 0 && (
                <p className="mt-1 text-[11px] font-semibold text-rose-500">
                  {nonPdfDocCount} attached document{nonPdfDocCount === 1 ? " is" : "s are"}{" "}
                  not PDF format — please upload PDF files for official MeeSeva acceptance.
                </p>
              )}
              {correctionDraft && (
                <SignatureInkToggle
                  label="Applicant's Signature Ink (Compact Baseline):"
                  value={correctionDraft.signatureInk}
                  onChange={(ink) =>
                    setCorrectionDraft((prev) =>
                      prev ? { ...prev, signatureInk: ink } : prev
                    )
                  }
                />
              )}
            </div>
          )}

          {/* GHMC Notice & Signature Ink Toggle for Death Certificate */}
          {isDeathCert && (
            <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-[11.5px] text-[var(--text-primary)]">
              <p className="font-bold text-sky-600 dark:text-sky-300">
                GHMC Registration Notice
              </p>
              <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                Death certificate will be issued subject to the death entry being found{" "}
                <strong>Registered with GHMC records</strong>. Supporting reference proofs
                below are optional via Vault or local upload.
              </p>
              {deathDraft && (
                <SignatureInkToggle
                  label="Signature of the Applicant Ink:"
                  value={deathDraft.signatureInk}
                  onChange={(ink) =>
                    setDeathDraft((prev) => (prev ? { ...prev, signatureInk: ink } : prev))
                  }
                />
              )}
            </div>
          )}

          {/* C&DMA / Panchayats Notice & Signature Ink Toggle for Birth Certificate */}
          {isBirthCert && (
            <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-[11.5px] text-[var(--text-primary)]">
              <p className="font-bold text-sky-600 dark:text-sky-300">
                Birth Records Notice (C&amp;DMA / Panchayats)
              </p>
              <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                Birth certificate will be issued subject to the birth entry being found{" "}
                <strong>Registered in BIRTH RECORDS – C&amp;DMA / PANCHYATS</strong>.{" "}
                <strong>Application Form</strong> is{" "}
                <em>NOT MANDATORY FOR CITIZEN LOGIN</em>.
              </p>
              {birthDraft && (
                <SignatureInkToggle
                  label="Signature of the Applicant Ink:"
                  value={birthDraft.signatureInk}
                  onChange={(ink) =>
                    setBirthDraft((prev) => (prev ? { ...prev, signatureInk: ink } : prev))
                  }
                />
              )}
            </div>
          )}

          {/* Missing Document File Notice & Signature Ink Toggle */}
          {isMissingDoc && (
            <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-[11.5px] text-[var(--text-primary)]">
              <p className="font-bold text-sky-600 dark:text-sky-300">
                Missing Document File Verification Note
              </p>
              <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                The official <strong>Missing Document File</strong> form has{" "}
                <strong>no separate enclosure checklist</strong>. Optional supporting
                reference copies can be attached below via Vault or Select, and{" "}
                <strong>Applicant&apos;s Signature</strong> is cleaned onto the PDF
                baseline at natural paper scale.
              </p>
              {missingDraft && (
                <SignatureInkToggle
                  label="Applicant's Signature Ink (Compact Baseline):"
                  value={missingDraft.signatureInk}
                  onChange={(ink) =>
                    setMissingDraft((prev) =>
                      prev ? { ...prev, signatureInk: ink } : prev
                    )
                  }
                />
              )}
            </div>
          )}

          {/* Income Certificate Notice & Shared Signature Ink Toggle */}
          {isIncomeCert && (
            <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-[11.5px] text-[var(--text-primary)]">
              <p className="font-bold text-sky-600 dark:text-sky-300">
                Revenue Dept. / Tahsildar Document Checklist
              </p>
              <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                Attach all <strong>5 required documents</strong> plus both{" "}
                <strong>Signature of the Applicant</strong> and{" "}
                <strong>Parents Signature</strong>. Signatures are background-removed and
                placed neatly on the declaration block baselines at compact paper scale.
              </p>
              {incomeDraft && (
                <SignatureInkToggle
                  label="Signature Ink (Applicant & Parents):"
                  value={incomeDraft.signatureInk}
                  onChange={(ink) =>
                    setIncomeDraft((prev) => (prev ? { ...prev, signatureInk: ink } : prev))
                  }
                />
              )}
            </div>
          )}

          {/* Caste Certificate (Form-2) Official Reference Notice & Ink Toggle */}
          {isCasteCert && (
            <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-[11.5px] text-[var(--text-primary)]">
              <p className="font-bold text-sky-600 dark:text-sky-300">
                Telangana Form-2 (SC / BC) &amp; Read-Only Official Endorsements
              </p>
              <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                Attach supporting proof plus both{" "}
                <strong>Parent / Father / Husband / Guardian Signature</strong> and{" "}
                <strong>Signature of the Applicant</strong>. Page 2 endorsement blocks (
                <strong>VRO report</strong>, <strong>MRI report</strong>, and{" "}
                <strong>Section Assistant / Deputy Tahsildar / Tahsildar</strong>{" "}
                approval section) are kept strictly <strong>read-only</strong> for
                officials.
              </p>
              {casteDraft && (
                <SignatureInkToggle
                  label="Signature Ink (Applicant & Parent/Guardian):"
                  value={casteDraft.signatureInk}
                  onChange={(ink) =>
                    setCasteDraft((prev) => (prev ? { ...prev, signatureInk: ink } : prev))
                  }
                />
              )}
            </div>
          )}

          {/* Schema-Driven Certificates Notice, Upload Limits & Ink Toggle */}
          {schemaCert && (
            <div
              className={`mt-3 rounded-xl border px-3.5 py-2.5 text-[11.5px] text-[var(--text-primary)] ${
                (schemaCert.uploadPolicy?.maxTotalBytes &&
                  totalUploadedBytes > schemaCert.uploadPolicy.maxTotalBytes) ||
                (schemaCert.uploadPolicy?.pdfOnly && nonPdfDocCount > 0)
                  ? "border-rose-500/40 bg-rose-500/10"
                  : "border-sky-500/30 bg-sky-500/10"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-sky-600 dark:text-sky-300">
                  {schemaCert.noticeTitle}
                </p>
                {schemaCert.uploadPolicy?.maxTotalBytes && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                      totalUploadedBytes > schemaCert.uploadPolicy.maxTotalBytes
                        ? "bg-rose-500/20 text-rose-500"
                        : "bg-emerald-500/20 text-emerald-500"
                    }`}
                  >
                    {totalUploadedMb.toFixed(2)} MB / {schemaCert.uploadPolicy.maxLabel ?? "3.00 MB"}
                  </span>
                )}
              </div>
              {schemaCert.uploadPolicy?.maxTotalBytes && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      totalUploadedBytes > schemaCert.uploadPolicy.maxTotalBytes
                        ? "bg-rose-500"
                        : "bg-emerald-500"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        (totalUploadedBytes / schemaCert.uploadPolicy.maxTotalBytes) * 100
                      )}%`,
                    }}
                  />
                </div>
              )}
              <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                {schemaCert.noticeBody}
              </p>
              {schemaCert.uploadPolicy?.singlePdfNote && (
                <p className="mt-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                  {schemaCert.uploadPolicy.singlePdfNote}
                </p>
              )}
              {schemaCert.uploadPolicy?.pdfOnly && nonPdfDocCount > 0 && (
                <p className="mt-1 text-[11px] font-semibold text-rose-500">
                  {nonPdfDocCount} non-PDF document{nonPdfDocCount === 1 ? "" : "s"} attached — upload PDF format only for official acceptance.
                </p>
              )}
              {schemaDraft && (
                <SignatureInkToggle
                  label="Signature Ink (Compact Baseline):"
                  value={schemaDraft.signatureInk}
                  onChange={(ink) =>
                    setSchemaDraft((prev) => (prev ? { ...prev, signatureInk: ink } : prev))
                  }
                />
              )}
            </div>
          )}

          {/* PAN Form 49A Statutory Notice (Sec 272B) & Ink Toggle */}
          {isPan49a && (
            <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[11.5px] text-[var(--text-primary)]">
              <p className="font-bold text-amber-600 dark:text-amber-300">
                Section 272B Statutory Notice (Income Tax Act, 1961)
              </p>
              <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                A penalty of <strong>₹10,000</strong> may be levied under{" "}
                <strong>Section 272B</strong> for possessing more than one PAN. Upload POI,
                POA, POB (Rule 114), <strong>3.5 cm × 2.5 cm</strong> photos, and
                signature / left thumb impression. Aadhaar stays redacted as{" "}
                <strong>{AADHAAR_REDACTED}</strong>.
              </p>
              {panDraft && (
                <div className="mt-2 space-y-2 border-t border-[var(--border-subtle)] pt-2">
                  <div className="flex flex-col gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={panDraft.reusePhotoBothBoxes}
                        onChange={(e) =>
                          setPanDraft((prev) =>
                            prev ? { ...prev, reusePhotoBothBoxes: e.target.checked } : prev
                          )
                        }
                        className="h-3.5 w-3.5 accent-emerald-500"
                      />
                      <span>
                        <strong>Reuse for Form 49A Photo Boxes</strong> (fills both Page 1 boxes)
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={panDraft.reuseSignatureAllBoxes}
                        onChange={(e) =>
                          setPanDraft((prev) =>
                            prev
                              ? { ...prev, reuseSignatureAllBoxes: e.target.checked }
                              : prev
                          )
                        }
                        className="h-3.5 w-3.5 accent-emerald-500"
                      />
                      <span>
                        <strong>Reuse across Photo, Main Form &amp; Declaration</strong>
                      </span>
                    </label>
                  </div>

                  <SignatureInkToggle
                    label="Signature / LTI Ink:"
                    value={panDraft.signatureInk}
                    onChange={(ink) =>
                      setPanDraft((prev) => (prev ? { ...prev, signatureInk: ink } : prev))
                    }
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setPanDraft((prev) =>
                        prev
                          ? { ...prev, showAdvancedOverrides: !prev.showAdvancedOverrides }
                          : prev
                      )
                    }
                    className="text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-300"
                  >
                    {panDraft.showAdvancedOverrides
                      ? "Hide Advanced Overrides"
                      : "Advanced Overrides (Separate photo / signature / Annexure A/B/C)"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Active Family / Document Vault Profile Selector (shown when user has added profiles) */}
          {allVaultProfiles.length > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <FolderLock className="h-3.5 w-3.5 text-sky-500" />
                Vault Profile:
              </span>
              {allVaultProfiles.map((prof) => {
                const isActive = prof.id === activeProfile.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => handleSwitchVaultProfile(prof.id)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                      isActive
                        ? "border-orange-500/45 bg-orange-500/15 text-orange-600 dark:text-orange-300"
                        : "border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:border-sky-500/45 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {prof.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Document Upload Rows (swipeable carousel on <= 1023px, vertical stack on desktop) */}
          <div className="required-docs-swipe mt-5">
            {docSlots.map((slot) => {
              const attached = attachedDocs[slot.key];
              const isDrag = dragOverKey === slot.key;
              const isVaultOpen = vaultOpenFor === slot.key;
              const isValidating = validatingSlotKey === slot.key;
              const slotError = slotErrors[slot.key];
              const mapping = slotMappings[slot.key] ?? null;
              const activeDocTypeId =
                selectedDocTypeBySlot[slot.key] ?? mapping?.primaryDocTypeId ?? "";
              const activeDocTypeDef = mapping
                ? getDocumentTypeById(activeDocTypeId) ?? mapping.primaryDocType
                : null;

              const isPassportPhotoSlot =
                isPassportPhotoDocId(activeDocTypeDef?.id) ||
                activeDocTypeId === PASSPORT_PHOTO_DOC_ID;
              const scanningPreview = validatingPreviewBySlot[slot.key];
              const isMissingRequired =
                submitAttempted &&
                slot.required &&
                (!attached || Boolean(slotError) || Boolean(mapping && !attached.verified));
              const isUnverifiedMapped = Boolean(attached && mapping && !attached.verified);

              return (
                <div
                  key={slot.key}
                  id={`doc-slot-${slot.key}`}
                  className={`required-doc-card space-y-1.5 rounded-xl transition ${
                    isMissingRequired ? "ring-2 ring-rose-500/60 p-2 -m-2 bg-rose-500/5" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)] sm:text-[13px]">
                      {slot.label}{" "}
                      {slot.required && <span className="text-rose-500">*</span>}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isValidating ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10.5px] font-bold text-sky-600 dark:text-sky-300">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Verifying...
                        </span>
                      ) : attached ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                            isUnverifiedMapped
                              ? "border-amber-500/35 bg-amber-500/12 text-amber-600 dark:text-amber-300"
                              : "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300"
                          }`}
                        >
                          {attached.verified ? (
                            <ShieldCheck className="h-3 w-3" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          {attached.verified
                            ? "Verified"
                            : isUnverifiedMapped
                              ? "Unverified"
                              : "Uploaded"}
                        </span>
                      ) : slotError ? (
                        <span className="rounded-full border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[10.5px] font-bold text-rose-500">
                          Failed
                        </span>
                      ) : isMissingRequired ? (
                        <span className="rounded-full border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[10.5px] font-bold text-rose-500">
                          Missing
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-semibold ${
                            slot.required ? "text-rose-500" : "text-[var(--text-muted)]"
                          }`}
                        >
                          {slot.required ? "Required" : "Optional"}
                        </span>
                      )}
                    </div>
                  </div>
                  {slot.helper && (
                    <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                      {slot.helper}
                    </p>
                  )}

                  {/* Composite / Alternate Slot Type Picker (e.g., POI / POA / POB / Residence Proof / Alternate) */}
                  {!attached && mapping && !mapping.isStrictSingle && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10.5px] font-semibold text-[var(--text-muted)]">
                        {mapping.isAlternateSlot ? "Document type:" : "Verify as:"}
                      </span>
                      <select
                        aria-label={`Select document type for ${slot.label}`}
                        disabled={isValidating}
                        value={activeDocTypeId}
                        onChange={(e) => {
                          setSelectedDocTypeBySlot((prev) => ({
                            ...prev,
                            [slot.key]: e.target.value,
                          }));
                          setSlotErrors((prev) => {
                            if (!prev[slot.key]) return prev;
                            const next = { ...prev };
                            delete next[slot.key];
                            return next;
                          });
                        }}
                        className="portal-input !h-7 !w-auto !max-w-full !rounded-lg !px-2 !py-0.5 !text-[11px] font-semibold"
                      >
                        {mapping.candidateIds.map((cid) => {
                          const def = getDocumentTypeById(cid);
                          if (!def) return null;
                          return (
                            <option key={cid} value={cid}>
                              {def.label}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  {attached ? (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 ${
                        isUnverifiedMapped
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "border-emerald-500/35 bg-emerald-500/10"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        {isPassportPhotoSlot && attached.dataUrl ? (
                          <img
                            src={attached.dataUrl}
                            alt={slot.label}
                            className="h-11 w-11 shrink-0 rounded-lg border border-emerald-500/40 object-cover shadow-xs"
                          />
                        ) : (
                          <FileCheck2
                            className={`h-4 w-4 shrink-0 ${
                              isUnverifiedMapped ? "text-amber-500" : "text-emerald-500"
                            }`}
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {attached.fileName}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {formatFileSize(attached.sizeBytes)}
                            {attached.lockerDocId
                              ? attached.syncedToVault
                                ? ` · Synced (${activeProfile.label})`
                                : " · From Vault"
                              : ""}
                            {attached.validationConfidence
                              ? ` · ${Math.round(attached.validationConfidence * 100)}% match`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <label
                          className={`portal-btn-secondary !rounded-lg !px-2.5 !py-1 !text-[11px] ${
                            isValidating || Boolean(validatingSlotKey)
                              ? "pointer-events-none opacity-65"
                              : "cursor-pointer"
                          }`}
                        >
                          {isValidating ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Upload className="h-3 w-3" />
                          )}
                          {isValidating ? "Verifying..." : "Replace"}
                          <input
                            type="file"
                            disabled={isValidating || Boolean(validatingSlotKey)}
                            accept={STRICT_DOC_ACCEPT_ATTR}
                            className="hidden"
                            onChange={(e) => {
                              void handleAttachFile(slot, e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          disabled={isValidating}
                          onClick={() => {
                            dismissedPrefillsRef.current.add(slot.key);
                            setSlotErrors((prev) => {
                              if (!prev[slot.key]) return prev;
                              const next = { ...prev };
                              delete next[slot.key];
                              return next;
                            });
                            setAttachedDocs((prev) => {
                              const next = { ...prev };
                              delete next[slot.key];
                              return next;
                            });
                          }}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500 disabled:opacity-50"
                          aria-label={`Remove ${slot.label}`}
                          title="Remove"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!isValidating) setDragOverKey(slot.key);
                      }}
                      onDragLeave={() => setDragOverKey(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverKey(null);
                        if (!isValidating) {
                          void handleAttachFile(slot, e.dataTransfer.files?.[0]);
                        }
                      }}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-3.5 py-3 transition ${
                        isDrag
                          ? "border-sky-500 bg-sky-500/10"
                          : slotError
                            ? "border-rose-500/50 bg-rose-500/5"
                            : ""
                      } ${isValidating ? "opacity-80" : ""}`}
                      style={
                        isDrag || slotError
                          ? undefined
                          : {
                              background: "var(--app-dropzone-bg)",
                              borderColor: "var(--app-dropzone-border)",
                            }
                      }
                    >
                      <label
                        className={`flex min-w-[140px] flex-1 items-center gap-2.5 ${
                          isValidating ? "pointer-events-none" : "cursor-pointer"
                        }`}
                      >
                        {isValidating && scanningPreview && (
                          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-sky-500/40 shadow-xs">
                            <img
                              src={scanningPreview}
                              alt="Captured preview"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-slate-900/35">
                              <Loader2 className="h-4 w-4 animate-spin text-white" />
                            </span>
                          </div>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                            {isValidating
                              ? `Verifying ${activeDocTypeDef?.label ?? slot.label}...`
                              : isPassportPhotoSlot
                                ? "Take a clear photo or upload portrait..."
                                : "Click or Drop to Attach..."}
                          </span>
                          <span className="block text-[11px] text-[var(--text-muted)]">
                            {isPassportPhotoSlot
                              ? "White, off-white, grey or blue background · Auto-compressed"
                              : activeDocTypeDef
                                ? `Strict AI check (${activeDocTypeDef.label}) · PDF, JPG, PNG (Max 5 MB)`
                                : "PDF, JPG, PNG (Max 5 MB)"}
                          </span>
                        </span>
                        <input
                          type="file"
                          disabled={isValidating || Boolean(validatingSlotKey)}
                          accept={isPassportPhotoSlot ? "image/*" : STRICT_DOC_ACCEPT_ATTR}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleAttachFile(slot, f);
                            e.target.value = "";
                          }}
                        />
                      </label>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {isPassportPhotoSlot && (
                          <>
                            <label
                              className={`inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/12 px-2.5 py-1.5 text-xs font-bold text-sky-600 transition hover:bg-sky-500/20 dark:text-sky-300 ${
                                isValidating || Boolean(validatingSlotKey)
                                  ? "pointer-events-none opacity-65"
                                  : "cursor-pointer"
                              }`}
                            >
                              <Camera className="h-3.5 w-3.5" />
                              Take Photo
                              <input
                                type="file"
                                accept="image/*"
                                capture="user"
                                disabled={isValidating || Boolean(validatingSlotKey)}
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleAttachFile(slot, f);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <label
                              title="Use rear camera to photograph a printed passport photo"
                              className={`inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-bold text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300 ${
                                isValidating || Boolean(validatingSlotKey)
                                  ? "pointer-events-none opacity-65"
                                  : "cursor-pointer"
                              }`}
                            >
                              <Camera className="h-3.5 w-3.5" />
                              Rear Cam
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                disabled={isValidating || Boolean(validatingSlotKey)}
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleAttachFile(slot, f);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                          </>
                        )}

                        <button
                          type="button"
                          disabled={isValidating}
                          onClick={() => {
                            if (lockerEntries.length === 0) {
                              pushToast(
                                "Vault is Empty",
                                `Upload documents inside the Document Locker tab (${activeProfile.label}) to reuse them here.`,
                                "info"
                              );
                              return;
                            }
                            setVaultOpenFor(isVaultOpen ? null : slot.key);
                          }}
                          className="app-vault-btn disabled:opacity-50"
                        >
                          <FolderLock className="h-3.5 w-3.5" />
                          Use from Vault
                        </button>

                        <label
                          className={`portal-btn-secondary !rounded-lg !px-3 !py-1.5 !text-xs ${
                            isValidating || Boolean(validatingSlotKey)
                              ? "pointer-events-none opacity-65"
                              : "cursor-pointer"
                          }`}
                        >
                          {isValidating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {isValidating ? "Checking" : "Select"}
                          <input
                            type="file"
                            disabled={isValidating || Boolean(validatingSlotKey)}
                            accept={isPassportPhotoSlot ? "image/*" : STRICT_DOC_ACCEPT_ATTR}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleAttachFile(slot, f);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {slotError && !attached && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11px] leading-relaxed text-rose-600 dark:text-rose-300"
                    >
                      <div className="flex items-start gap-1.5 font-semibold">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                        <span>{slotError.message}</span>
                      </div>
                      {slotError.detectedDocumentType && (
                        <p className="mt-1 pl-5 text-[10px] font-medium text-rose-500/90">
                          Detected: {slotError.detectedDocumentType}
                        </p>
                      )}
                      {slotError.failedChecks.length > 0 && (
                        <ul className="mt-1 list-disc space-y-0.5 pl-8 text-[10px]">
                          {slotError.failedChecks.slice(0, 3).map((fc, idx) => (
                            <li key={idx}>{fc}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {/* Inline Vault Picker */}
                  {isVaultOpen && lockerEntries.length > 0 && (
                    <div className="rounded-xl border border-emerald-500/30 bg-[var(--bg-surface-strong)] p-2.5 shadow-lg">
                      <div className="mb-1.5 flex items-center justify-between px-1">
                        <span className="text-[11px] font-semibold text-emerald-500">
                          Choose from Document Locker Vault ({activeProfile.label})
                        </span>
                        <button
                          type="button"
                          onClick={() => setVaultOpenFor(null)}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          aria-label="Close vault picker"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="max-h-40 space-y-1 overflow-y-auto">
                        {[...lockerEntries]
                          .sort((a, b) => {
                            const aMatch = mapping?.candidateIds.includes(a.docTypeId) ? 0 : 1;
                            const bMatch = mapping?.candidateIds.includes(b.docTypeId) ? 0 : 1;
                            return aMatch - bMatch;
                          })
                          .map((entry) => {
                            const isSlotMatch =
                              !mapping || mapping.candidateIds.includes(entry.docTypeId);
                            return (
                              <button
                                key={entry.docTypeId}
                                type="button"
                                onClick={() => handleSelectFromVault(slot, entry.docTypeId)}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                  isSlotMatch
                                    ? "hover:bg-emerald-500/12"
                                    : "opacity-60 hover:bg-rose-500/10"
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--text-primary)]">
                                  {entry.verified && (
                                    <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-500" />
                                  )}
                                  <span className="truncate">{entry.docLabel}</span>
                                  {mapping && isSlotMatch && (
                                    <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-600 dark:text-emerald-300">
                                      Match
                                    </span>
                                  )}
                                </span>
                                <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                                  {formatFileSize(entry.sizeBytes)}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Custom Service Info / Note / Checklist Boxes configured by Super Admin */}
          {service.customBoxes && service.customBoxes.length > 0 && (
            <div className="mt-5 space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
              {service.customBoxes.map((box) => {
                const isNote = box.style === "note";
                const isChecklist = box.style === "checklist";
                const BoxIcon = isNote ? StickyNote : isChecklist ? ListChecks : Info;
                const toneClass = isNote
                  ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : isChecklist
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300";

                return (
                  <div key={box.id} className={`rounded-xl border px-3.5 py-3 text-xs ${toneClass}`}>
                    <div className="flex items-center gap-1.5 font-bold">
                      <BoxIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{box.title}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-line leading-relaxed text-[var(--text-secondary)]">
                      {box.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Note / Special Instructions for Owner */}
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
            <label className="mb-1.5 block text-xs font-bold text-[var(--text-primary)] sm:text-[13px]">
              Note / Special Instructions for Owner
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="If any matter will give to us owner, customer can fill the details here..."
              className="portal-input resize-none"
            />
          </div>
        </section>

        {/* RIGHT CARD / PANEL 2: Applicant Information */}
        <section className="service-panel locker-section-card flex flex-col lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-[var(--text-primary)]">
              {isPan49a
                ? "Application Details"
                : isDeathCert ||
                    isBirthCert ||
                    isMissingDoc ||
                    isIncomeCert ||
                    isCasteCert ||
                    schemaCert
                  ? "Application Details & Jurisdiction"
                  : "Applicant Information"}
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500">
              <ShieldCheck className="h-3.5 w-3.5" />
              All fields verified by portal
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Full Name */}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => {
                  const val = e.target.value;
                  setFullName(val);
                  if (isMissingDoc) {
                    const split = splitFullName(val);
                    setMissingDraft((prev) =>
                      prev
                        ? { ...prev, firstName: split.firstName, surname: split.surname }
                        : prev
                    );
                  }
                }}
                placeholder="Enter full name as per Aadhaar"
                className="portal-input !h-11 !rounded-xl font-semibold"
              />
            </div>

            {/* Phone Number */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                {isPhoneValid && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-500">
                    <Check className="h-3 w-3" />
                    10 Digits Set
                  </span>
                )}
              </div>
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phoneDigits}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit mobile number"
                className="portal-input !h-11 !rounded-xl font-mono font-semibold"
              />
            </div>

            {/* State */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                State <span className="text-rose-500">*</span>
              </label>
              <select
                value={stateName}
                disabled
                className="portal-input !h-11 !rounded-xl cursor-not-allowed font-semibold opacity-85"
              >
                <option value="Telangana">Telangana</option>
              </select>
            </div>

            {/* Aadhaar Number */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Aadhaar Number <span className="text-rose-500">*</span>
                </label>
                {isRationCorrection && aadhaarDigits.length >= 4 && (
                  <span className="font-mono text-[10px] font-semibold text-emerald-500">
                    Masked: {maskAadhaarRedacted(aadhaarDigits)}
                  </span>
                )}
              </div>
              <input
                required
                inputMode="numeric"
                maxLength={14}
                value={aadhaar}
                onChange={(e) => setAadhaar(formatAadhaarInput(e.target.value))}
                placeholder="XXXX XXXX XXXX"
                className="portal-input !h-11 !rounded-xl font-mono font-semibold tracking-wider"
              />
            </div>

            {/* Email ID */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Email ID <span className="text-rose-500">*</span>
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="citizen@example.com"
                className="portal-input !h-11 !rounded-xl font-semibold"
              />
            </div>
          </div>

          {/* Telangana Jurisdiction Card: Cascading District -> Mandal -> Village -> Auto PIN */}
          <div
            className="mt-5 rounded-2xl border p-5 shadow-sm"
            style={{
              background: "var(--app-jurisdiction-bg)",
              borderColor: "var(--app-jurisdiction-border)",
            }}
          >
            {/* Card Header */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 pb-3.5"
              style={{ borderBottom: "1px solid var(--locker-divider)" }}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-orange-500"
                  style={{ background: "var(--app-pin-icon-bg)" }}
                >
                  <MapPin className="h-[18px] w-[18px]" />
                </span>
                <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                  Telangana Jurisdiction{" "}
                  <span className="font-normal text-[var(--text-muted)]">(33 Districts)</span>
                </p>
              </div>
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium"
                style={{
                  background: "var(--app-pin-pill-bg)",
                  borderColor: "var(--app-pin-pill-border)",
                  color: "var(--app-pin-pill-text)",
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                PIN Auto-Fill
              </span>
            </div>

            {/* 2 Columns × 2 Rows Grid: PIN & Village on Row 1, District & Mandal on Row 2 */}
            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {/* Row 1 Left: PIN Code * */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    PIN Code <span className="text-rose-500">*</span>
                  </label>
                  {pinCode.length === 6 && (
                    <span className="text-[11px] font-semibold text-emerald-500">
                      ✓ 6 Digits
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={pinCode}
                    onChange={(e) => handlePinChange(e.target.value)}
                    placeholder="6-digit PIN"
                    className={`portal-input !h-11 !rounded-xl font-mono font-bold tracking-wider ${
                      pinVerified
                        ? "!border-[#22c55e] !pr-24 focus:!border-[#16a34a]"
                        : ""
                    }`}
                  />
                  {pinVerified && (
                    <span
                      className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        background: "var(--app-pin-pill-bg)",
                        borderColor: "var(--app-pin-pill-border)",
                        color: "var(--app-pin-pill-text)",
                      }}
                    >
                      ✓ Verified
                    </span>
                  )}
                </div>
              </div>

              {/* Row 1 Right: Village / Locality * */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                    <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                    <span>
                      Village / Locality <span className="text-rose-500">*</span>
                    </span>
                  </label>
                  <span className="text-[11px] font-semibold text-indigo-500">
                    {villageOptions.length} linked
                  </span>
                </div>
                <select
                  value={village}
                  onChange={(e) => handleVillageChange(e.target.value)}
                  className="portal-input !h-11 !rounded-xl font-semibold"
                >
                  {villageOptions.map((v) => (
                    <option key={`${v.name}-${v.pin}`} value={v.name}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 2 Left: District * (Always unlocked, subtle blue outline) */}
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  <Building2 className="h-3.5 w-3.5 text-blue-500" />
                  <span>
                    District <span className="text-rose-500">*</span>
                  </span>
                </label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="portal-input !h-11 !rounded-xl !border-blue-400/80 font-semibold focus:!border-blue-500"
                >
                  {TELANGANA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 2 Right: Mandal * (Always unlocked, subtle blue outline) */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                    <Compass className="h-3.5 w-3.5 text-blue-500" />
                    <span>
                      Mandal <span className="text-rose-500">*</span>
                    </span>
                  </label>
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {mandalOptions.length} Mandals
                  </span>
                </div>
                <select
                  value={mandal}
                  onChange={(e) => handleMandalChange(e.target.value)}
                  className="portal-input !h-11 !rounded-xl !border-blue-400/80 font-semibold focus:!border-blue-500"
                >
                  {mandalOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              {/* Full Width Row: Colony / Street / House No. * */}
              <div className="sm:col-span-2">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                    <Home className="h-3.5 w-3.5 text-sky-500" />
                    <span>
                      Colony / Street / House No. <span className="text-rose-500">*</span>
                    </span>
                  </label>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {street.length}/100
                  </span>
                </div>
                <input
                  required
                  maxLength={100}
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="e.g. H.No 4-21, Gandhi Nagar"
                  className="portal-input !h-11 !rounded-xl font-semibold"
                />
              </div>
            </div>

            {/* Address Preview Footer Bar */}
            <div
              className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
              style={{
                background: "var(--app-address-bg)",
                borderColor: "var(--locker-divider)",
              }}
            >
              <span
                className="shrink-0 rounded px-2 py-0.5 text-[11px] font-bold"
                style={{
                  background: "var(--app-addr-tag-bg)",
                  color: "var(--app-addr-tag-text)",
                }}
              >
                ADDRESS:
              </span>
              <p
                className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--text-primary)]"
                title={formattedAddress}
              >
                {formattedAddress}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyAddress()}
                className="portal-btn-secondary shrink-0 !rounded-lg !px-2.5 !py-1 !text-[11px]"
              >
                {copiedAddr ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Compact Town / Locality Box below Telangana Jurisdiction */}
          {(isRationCard ||
            isDeathCert ||
            isBirthCert ||
            isMissingDoc ||
            isIncomeCert ||
            isCasteCert ||
            isPan49a ||
            Boolean(schemaCert)) && (
            <>
              <div
                className="mt-3.5 rounded-2xl border px-4 py-3 shadow-sm"
                style={{
                  background: "var(--app-jurisdiction-bg)",
                  borderColor: "var(--app-jurisdiction-border)",
                }}
              >
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  <MapPin className="h-3.5 w-3.5 text-orange-500" />
                  <span>Town / Locality</span>
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={town}
                  onChange={(e) => setTown(e.target.value)}
                  placeholder="Enter Town / Area / Landmark"
                  className="portal-input !h-10 !rounded-xl font-semibold"
                />
              </div>

              {isRationCard && rationDraft && (
                <RationCardDetailsAccordions
                  draft={rationDraft}
                  onChange={(updater) =>
                    setRationDraft((prev) => (prev ? updater(prev) : prev))
                  }
                  sameAsResidence={sameAsResidence}
                  onToggleSameAsResidence={(checked) => {
                    setSameAsResidence(checked);
                    if (checked) {
                      setRationDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              permDoorNo: prev.resDoorNo,
                              permLocality: prev.resLocality,
                              permDistrict: prev.resDistrict,
                              permMandal: prev.resMandal,
                              permVillage: prev.resVillage,
                              permPinCode: prev.resPinCode,
                            }
                          : prev
                      );
                    }
                  }}
                  onSyncCoreField={(key, val) => {
                    if (key === "headName") setFullName(val);
                    if (key === "uid") setAadhaar(formatAadhaarInput(val));
                    if (key === "mobileNo") setPhone(val.replace(/\D/g, "").slice(0, 10));
                    if (key === "resDoorNo") setStreet(val);
                    if (key === "resPinCode") setPinCode(val.replace(/\D/g, "").slice(0, 6));
                    if (key === "resDistrict") {
                      const matchD = TELANGANA_DISTRICTS.find(
                        (d) => d.toLowerCase() === val.trim().toLowerCase()
                      );
                      if (matchD) setDistrict(matchD);
                    }
                    if (key === "resMandal") {
                      const matchM = mandalOptions.find(
                        (m) => m.toLowerCase() === val.trim().toLowerCase()
                      );
                      if (matchM) setMandal(matchM);
                    }
                    if (key === "resVillage") {
                      const matchV = villageOptions.find(
                        (v) => v.name.toLowerCase() === val.trim().toLowerCase()
                      );
                      if (matchV) setVillage(matchV.name);
                    }
                  }}
                />
              )}
            </>
          )}

          {/* 6 Collapsible Sections for Ration Card Correction */}
          {isRationCorrection && correctionDraft && (
            <RationCorrectionDetailsAccordions
              draft={correctionDraft}
              onChange={(updater) =>
                setCorrectionDraft((prev) => (prev ? updater(prev) : prev))
              }
              onSyncCoreField={(key, val) => {
                if (key === "mobileNumber") setPhone(val.replace(/\D/g, "").slice(0, 10));
                if (key === "houseNumber") setStreet(val);
                if (key === "informantName") setFullName(val);
                if (key === "district") {
                  const matchD = TELANGANA_DISTRICTS.find(
                    (d) => d.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchD) setDistrict(matchD);
                }
                if (key === "mandal") {
                  const matchM = mandalOptions.find(
                    (m) => m.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchM) setMandal(matchM);
                }
                if (key === "villageWard") {
                  const matchV = villageOptions.find(
                    (v) => v.name.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchV) setVillage(matchV.name);
                }
              }}
            />
          )}
          {/* Death Certificate Sections */}
          {isDeathCert && deathDraft && (
            <DeathCertDetailsSections
              draft={deathDraft}
              onChange={(updater) =>
                setDeathDraft((prev) => (prev ? updater(prev) : prev))
              }
              onSyncPhone={(digits) => setPhone(digits)}
            />
          )}

          {/* Birth Certificate Sections */}
          {isBirthCert && birthDraft && (
            <BirthCertDetailsSections
              draft={birthDraft}
              onChange={(updater) =>
                setBirthDraft((prev) => (prev ? updater(prev) : prev))
              }
              onSyncPhone={(digits) => setPhone(digits)}
            />
          )}

          {/* Missing Document File Sections */}
          {isMissingDoc && missingDraft && (
            <MissingDocDetailsSections
              draft={missingDraft}
              onChange={(updater) =>
                setMissingDraft((prev) => (prev ? updater(prev) : prev))
              }
              onSyncCoreField={(key, val) => {
                if (key === "contactNumber") setPhone(val);
                if (key === "email") setEmail(val);
                if (key === "addressLine1") setStreet(val);
                if (key === "pinCode") setPinCode(val);
              }}
            />
          )}

          {/* Income Certificate Sections */}
          {isIncomeCert && incomeDraft && (
            <IncomeCertDetailsSections
              draft={incomeDraft}
              onChange={(updater) =>
                setIncomeDraft((prev) => (prev ? updater(prev) : prev))
              }
              onSyncCoreField={(key, val) => {
                if (key === "applicantName") setFullName(val);
                if (key === "mobileNo") setPhone(val);
                if (key === "doorNo") setStreet(val);
                if (key === "pinCode") setPinCode(val);
                if (key === "district") {
                  const matchD = TELANGANA_DISTRICTS.find(
                    (d) => d.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchD) setDistrict(matchD);
                }
                if (key === "mandal") {
                  const matchM = mandalOptions.find(
                    (m) => m.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchM) setMandal(matchM);
                }
                if (key === "village") {
                  const matchV = villageOptions.find(
                    (v) => v.name.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchV) setVillage(matchV.name);
                }
              }}
            />
          )}

          {/* Caste Certificate (Form-2) Sections */}
          {isCasteCert && casteDraft && (
            <CasteCertDetailsSections
              draft={casteDraft}
              onChange={(updater) =>
                setCasteDraft((prev) => (prev ? updater(prev) : prev))
              }
              onSyncCoreField={(key, val) => {
                if (key === "applicantName") setFullName(val);
                if (key === "mobileNo") setPhone(val);
                if (key === "houseNo") setStreet(val);
                if (key === "district") {
                  const matchD = TELANGANA_DISTRICTS.find(
                    (d) => d.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchD) setDistrict(matchD);
                }
                if (key === "mandalOrDivision") {
                  const matchM = mandalOptions.find(
                    (m) => m.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchM) setMandal(matchM);
                }
              }}
            />
          )}

          {/* Schema-Driven Certificate Accordions (NCL, EWS, OBC, Agri Income, NA Birth/Death, UBC, Gap, Nativity) */}
          {schemaCert && schemaDraft && (
            <SchemaCertDetailsSections
              schema={schemaCert}
              draft={schemaDraft}
              onChange={(updater) =>
                setSchemaDraft((prev) => (prev ? updater(prev) : prev))
              }
              onSyncCoreField={(target, val) => {
                if (target === "fullName") setFullName(val);
                if (target === "phone") setPhone(val.replace(/\D/g, "").slice(0, 10));
                if (target === "email") setEmail(val);
                if (target === "street") setStreet(val);
                if (target === "town") setTown(val);
                if (target === "pinCode") setPinCode(val.replace(/\D/g, "").slice(0, 6));
                if (target === "district") {
                  const matchD = TELANGANA_DISTRICTS.find(
                    (d) => d.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchD) setDistrict(matchD);
                }
                if (target === "mandal") {
                  const matchM = mandalOptions.find(
                    (m) => m.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchM) setMandal(matchM);
                }
                if (target === "village") {
                  const matchV = villageOptions.find(
                    (v) => v.name.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matchV) setVillage(matchV.name);
                }
              }}
            />
          )}

          {/* New PAN Card (Form No. 49A) Sections */}
          {isPan49a && panDraft && (
            <Pan49aDetailsSections
              draft={panDraft}
              onChange={(updater) =>
                setPanDraft((prev) => (prev ? updater(prev) : prev))
              }
              onSyncCoreField={(key, val) => {
                if (key === "mobileNo") setPhone(val);
                if (key === "emailId") setEmail(val);
                if (key === "resDoorNo") setStreet(val);
                if (key === "resPinCode") setPinCode(val);
              }}
            />
          )}
        </section>
        </div>
      </div>

      {error && (
        <div className="service-error-slot">
          <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-500 sm:text-sm">
            {error}
          </p>
        </div>
      )}

      {/* Bottom Action Bar: Cancel (Left) | Submit Application (Right) */}
      <div className="service-action-row border-t border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={onBack}
          className="back-pill-btn shrink-0 justify-center"
        >
          <ArrowLeft className="h-4 w-4" />
          Cancel
        </button>

        <button
          type="submit"
          disabled={openingCashfree || Boolean(validatingSlotKey)}
          className="app-submit-pill shrink-0 disabled:opacity-70"
        >
          {validatingSlotKey ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying Doc...
            </>
          ) : openingCashfree ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Opening Cashfree...
            </>
          ) : (
            <>
              Submit Application
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>

      {isRationCard && rationDraft && (
        <RationCardPdfModal
          open={rationPreviewOpen}
          initialDraft={rationDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setRationPreviewOpen(false)}
          onSaveDraft={handleSaveRationDraft}
          onConfirmSubmit={handleConfirmRationSubmit}
        />
      )}

      {isRationCorrection && correctionDraft && (
        <RationCorrectionPdfModal
          open={correctionPreviewOpen}
          initialDraft={correctionDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setCorrectionPreviewOpen(false)}
          onSaveDraft={handleSaveCorrectionDraft}
          onConfirmSubmit={handleConfirmCorrectionSubmit}
        />
      )}

      {isDeathCert && deathDraft && (
        <DeathCertPdfModal
          open={deathPreviewOpen}
          initialDraft={deathDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setDeathPreviewOpen(false)}
          onSaveDraft={handleSaveDeathDraft}
          onConfirmSubmit={handleConfirmDeathSubmit}
        />
      )}

      {isBirthCert && birthDraft && (
        <BirthCertPdfModal
          open={birthPreviewOpen}
          initialDraft={birthDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setBirthPreviewOpen(false)}
          onSaveDraft={handleSaveBirthDraft}
          onConfirmSubmit={handleConfirmBirthSubmit}
        />
      )}

      {isMissingDoc && missingDraft && (
        <MissingDocPdfModal
          open={missingPreviewOpen}
          initialDraft={missingDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setMissingPreviewOpen(false)}
          onSaveDraft={handleSaveMissingDraft}
          onConfirmSubmit={handleConfirmMissingSubmit}
        />
      )}

      {isIncomeCert && incomeDraft && (
        <IncomeCertPdfModal
          open={incomePreviewOpen}
          initialDraft={incomeDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setIncomePreviewOpen(false)}
          onSaveDraft={handleSaveIncomeDraft}
          onConfirmSubmit={handleConfirmIncomeSubmit}
        />
      )}

      {isCasteCert && casteDraft && (
        <CasteCertPdfModal
          open={castePreviewOpen}
          initialDraft={casteDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setCastePreviewOpen(false)}
          onSaveDraft={handleSaveCasteDraft}
          onConfirmSubmit={handleConfirmCasteSubmit}
        />
      )}

      {schemaCert && schemaDraft && (
        <SchemaCertPdfModal
          open={schemaPreviewOpen}
          schema={schemaCert}
          initialDraft={schemaDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setSchemaPreviewOpen(false)}
          onSaveDraft={handleSaveSchemaDraft}
          onConfirmSubmit={handleConfirmSchemaSubmit}
        />
      )}

      {isPan49a && panDraft && (
        <Pan49aPdfModal
          open={panPreviewOpen}
          initialDraft={panDraft}
          user={user}
          uploadedDocs={Object.values(attachedDocs)}
          onClose={() => setPanPreviewOpen(false)}
          onSaveDraft={handleSavePanDraft}
          onConfirmSubmit={handleConfirmPanSubmit}
        />
      )}
    </form>
  );
}
