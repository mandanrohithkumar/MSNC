import {
  ALLOWED_DOC_EXTENSIONS,
  MAX_DOCUMENT_BYTES,
  detectRealMimeFromMagicBytes,
  formatRejectionMessage,
  getFileExtensionLower,
  type DocumentValidationResult,
} from "./document-validation-rules";
import {
  MAX_INLINE_DATA_URL_BYTES,
  fileToDataUrl,
  saveUploadedFile,
} from "./file-storage";
import { SELF_PROFILE_ID, upsertProfileVaultEntry } from "./doc-profiles";
import type { DocumentTypeDef, LockerEntry, UploadedFileRef } from "./types";

export const STRICT_DOC_ACCEPT_ATTR = ".pdf,.jpg,.jpeg,.png";

export interface ValidationFailure {
  ok: false;
  message: string;
  detectedDocumentType?: string;
  failedChecks: string[];
  code: "format" | "empty" | "size" | "magic_bytes" | "ai_rejected" | "network";
}

export interface ValidationSuccess {
  ok: true;
  validation: DocumentValidationResult;
}

export type ServerValidationOutcome = ValidationSuccess | ValidationFailure;

/**
 * Exact universal client-side file constraints shared across the Documents Tab,
 * MeeSeva Services, and Online Works (PDF, JPG, JPEG, PNG only, max 5 MB strictly,
 * magic-byte check to block renamed/corrupted files).
 */
export async function precheckDocumentFile(
  file: File,
  expectedDocumentType: string
): Promise<ValidationFailure | null> {
  const ext = getFileExtensionLower(file.name);
  if (!ALLOWED_DOC_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      code: "format",
      message: formatRejectionMessage(
        expectedDocumentType,
        "Only PDF, JPG, JPEG, and PNG files are allowed."
      ),
      failedChecks: [`Unsupported file format (.${ext || "unknown"}).`],
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      code: "empty",
      message: formatRejectionMessage(
        expectedDocumentType,
        "Uploaded file is empty (0 bytes)."
      ),
      failedChecks: ["File is empty (0 bytes)."],
    };
  }

  if (file.size > MAX_DOCUMENT_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      ok: false,
      code: "size",
      message: formatRejectionMessage(
        expectedDocumentType,
        `File size (${sizeMb} MB) exceeds the strict 5 MB limit.`
      ),
      failedChecks: [`File size (${sizeMb} MB) exceeds maximum 5 MB limit.`],
    };
  }

  // Magic-byte signature verification (prevents spoofed/renamed non-PDF/image files)
  try {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const realMime = detectRealMimeFromMagicBytes(head);
    if (!realMime) {
      return {
        ok: false,
        code: "magic_bytes",
        message: formatRejectionMessage(
          expectedDocumentType,
          "File content does not match a valid PDF, JPG, or PNG file."
        ),
        failedChecks: ["Corrupted or spoofed file signature (invalid magic bytes)."],
      };
    }
    const extMatchesMime =
      (realMime === "application/pdf" && ext === "pdf") ||
      (realMime === "image/jpeg" && (ext === "jpg" || ext === "jpeg")) ||
      (realMime === "image/png" && ext === "png");
    if (!extMatchesMime) {
      return {
        ok: false,
        code: "magic_bytes",
        message: formatRejectionMessage(
          expectedDocumentType,
          `File extension .${ext} does not match its actual format (${realMime}).`
        ),
        failedChecks: [`Extension .${ext} does not match real content type (${realMime}).`],
      };
    }
  } catch {
    // Allow server-side magic-byte check to handle fallback if slice fails
  }

  return null;
}

/**
 * Calls the exact same backend OCR & Vision AI validation endpoint used by the
 * Citizen Document Locker (POST /api/documents/validate). Fail-closed.
 */
export async function validateDocumentWithServer(
  docTypeId: string,
  expectedDocumentType: string,
  file: File
): Promise<ServerValidationOutcome> {
  const precheck = await precheckDocumentFile(file, expectedDocumentType);
  if (precheck) return precheck;

  try {
    const formData = new FormData();
    formData.append("docTypeId", docTypeId);
    formData.append("expectedDocumentType", expectedDocumentType);
    formData.append("file", file);

    const res = await fetch("/api/documents/validate", {
      method: "POST",
      body: formData,
    });

    const data = (await res.json().catch(() => null)) as DocumentValidationResult | null;

    if (
      !res.ok ||
      !data ||
      data.decision !== "APPROVED" ||
      !data.isExactMatch ||
      (data.failedChecks?.length ?? 0) > 0
    ) {
      const failedChecks = data?.failedChecks?.length
        ? data.failedChecks
        : ["Document verification failed. Please upload a clear, matching document."];
      return {
        ok: false,
        code: "ai_rejected",
        message:
          data?.rejectionReason ||
          formatRejectionMessage(expectedDocumentType, failedChecks[0]),
        detectedDocumentType: data?.detectedDocumentType,
        failedChecks,
      };
    }

    return { ok: true, validation: data };
  } catch {
    return {
      ok: false,
      code: "network",
      message: formatRejectionMessage(
        expectedDocumentType,
        "Unable to reach document verification service. Please try again."
      ),
      failedChecks: ["Network or server error during OCR & Vision AI check."],
    };
  }
}

export interface ValidateAndUploadParams {
  file: File;
  slotLabel: string;
  /** Canonical 45-doc type definition, or null for non-index custom attachments (e.g. Affidavit) */
  docTypeDef: DocumentTypeDef | null;
  /** Whether to auto-sync the validated upload back into the active profile's 45-doc Locker */
  syncToLocker: boolean;
  /** Active user storage key (from getUserVaultKey) */
  userKey: string;
  /** Active profile ID ("self" or added family member profile ID) */
  profileId: string;
  /** Callback to persist into Self locker (state.locker) via portal-store */
  onSaveToSelfLocker?: (
    docDef: DocumentTypeDef,
    file: File,
    meta: {
      verified: boolean;
      detectedDocumentType?: string;
      validationConfidence?: number;
      passedChecks?: string[];
      existingFileId?: string;
      existingDataUrl?: string;
      silent?: boolean;
    }
  ) => Promise<boolean>;
}

export interface ValidateAndUploadSuccess {
  ok: true;
  ref: UploadedFileRef;
  syncedToVault: boolean;
  verified: boolean;
  validation?: DocumentValidationResult;
}

export type ValidateAndUploadResult = ValidateAndUploadSuccess | ValidationFailure;

/**
 * Unified upload + strict OCR/Vision AI validation + two-way Locker auto-sync handler
 * used by MeeSeva Services, Online Works, and Dynamic Application Modal.
 */
export async function validateAndUploadDocument(
  params: ValidateAndUploadParams
): Promise<ValidateAndUploadResult> {
  const {
    file,
    slotLabel,
    docTypeDef,
    syncToLocker,
    userKey,
    profileId,
    onSaveToSelfLocker,
  } = params;

  const expectedLabel = docTypeDef?.label ?? slotLabel;

  // 1. Strict universal file constraints (all slots)
  const precheck = await precheckDocumentFile(file, expectedLabel);
  if (precheck) return precheck;

  // 2. Strict OCR / Vision AI validation for every canonical 45-doc slot
  let validation: DocumentValidationResult | undefined;
  let verified = false;
  if (docTypeDef) {
    const outcome = await validateDocumentWithServer(docTypeDef.id, docTypeDef.label, file);
    if (!outcome.ok) {
      return outcome;
    }
    validation = outcome.validation;
    verified = true;
  }

  // 3. Persist file blob ONCE in IndexedDB (profile-scoped ID when syncing to non-Self profile)
  const isSelf = profileId === SELF_PROFILE_ID;
  const customBlobId =
    docTypeDef && syncToLocker && !isSelf
      ? `prof-${userKey}-${profileId}-${docTypeDef.id}-${Date.now()}`
      : undefined;
  const fileId = await saveUploadedFile(file, customBlobId);

  let dataUrl: string | undefined;
  if (file.size <= MAX_INLINE_DATA_URL_BYTES) {
    try {
      dataUrl = await fileToDataUrl(file);
    } catch {
      dataUrl = undefined;
    }
  }

  // 4. Auto-sync validated document back to the customer's active profile 45-doc Locker
  let syncedToVault = false;
  if (docTypeDef && syncToLocker && validation) {
    const meta = {
      verified: true,
      detectedDocumentType: validation.detectedDocumentType,
      validationConfidence: validation.confidence,
      passedChecks: validation.passedChecks,
    };

    if (isSelf && onSaveToSelfLocker) {
      syncedToVault = await onSaveToSelfLocker(docTypeDef, file, {
        ...meta,
        existingFileId: fileId,
        existingDataUrl: dataUrl,
        silent: true,
      });
    } else if (!isSelf) {
      const entry: LockerEntry = {
        docTypeId: docTypeDef.id,
        docLabel: docTypeDef.label,
        categoryName: docTypeDef.categoryName,
        fileId,
        dataUrl,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
        verified: true,
        detectedDocumentType: validation.detectedDocumentType,
        validationConfidence: validation.confidence,
        passedChecks: validation.passedChecks,
      };
      upsertProfileVaultEntry(userKey, profileId, entry);
      syncedToVault = true;
    }
  }

  const ref: UploadedFileRef = {
    id: fileId,
    fileId,
    dataUrl,
    docLabel: slotLabel,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    lockerDocId: syncedToVault && docTypeDef ? docTypeDef.id : undefined,
    uploadedAt: new Date().toISOString(),
    verified,
    detectedDocumentType: validation?.detectedDocumentType,
    validationConfidence: validation?.confidence,
    syncedToVault,
  };

  return {
    ok: true,
    ref,
    syncedToVault,
    verified,
    validation,
  };
}
