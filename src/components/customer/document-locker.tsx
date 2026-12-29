"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
} from "lucide-react";
import { formatFileSize, formatShortDate } from "@/lib/constants";
import {
  ALLOWED_DOC_EXTENSIONS,
  MAX_DOCUMENT_BYTES,
  formatRejectionMessage,
  getFileExtensionLower,
  type DocumentValidationResult,
} from "@/lib/document-validation-rules";
import {
  ALL_DOCUMENT_TYPES,
  DOCUMENT_CATEGORIES,
  TOTAL_DOCUMENT_COUNT,
} from "@/lib/documents-catalog";
import {
  MAX_INLINE_DATA_URL_BYTES,
  deleteUploadedFile,
  fileToDataUrl,
  getUploadedFile,
  saveUploadedFile,
} from "@/lib/file-storage";
import { DynamicIcon } from "@/lib/icon-map";
import { usePortal } from "@/lib/portal-store";
import type { DocumentCategoryDef, LockerEntry } from "@/lib/types";
import { DocumentPreviewModal } from "../modals/document-preview-modal";
import { ModalShell } from "../modals/modal-shell";

const LOCKER_CATEGORY_ICON_COLORS: Record<string, string> = {
  identity: "text-blue-500",
  vehicles: "text-sky-500",
  academic: "text-violet-500",
  family: "text-emerald-500",
  employment: "text-amber-500",
  financial: "text-rose-500",
};

interface VaultProfile {
  id: string;
  label: string;
  createdAt: string;
}

const SELF_PROFILE_ID = "self";
const QUICK_PROFILE_SUGGESTIONS = ["Mom", "Dad", "Spouse", "Brother", "Sister", "Child"];

function profilesStorageKey(userKey: string): string {
  return `msn_doc_profiles_v1_${userKey}`;
}

function profileVaultStorageKey(userKey: string, profileId: string): string {
  return `msn_doc_profile_vault_v1_${userKey}_${profileId}`;
}

function safeReadProfiles(userKey: string): VaultProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(profilesStorageKey(userKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is VaultProfile =>
        Boolean(p) &&
        typeof (p as VaultProfile).id === "string" &&
        typeof (p as VaultProfile).label === "string" &&
        (p as VaultProfile).id !== SELF_PROFILE_ID
    );
  } catch {
    return [];
  }
}

function safeWriteProfiles(userKey: string, profiles: VaultProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(profilesStorageKey(userKey), JSON.stringify(profiles));
  } catch {
    // ignore storage quota errors
  }
}

function safeReadProfileVault(userKey: string, profileId: string): Record<string, LockerEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(profileVaultStorageKey(userKey, profileId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, LockerEntry>;
  } catch {
    return {};
  }
}

function safeWriteProfileVault(
  userKey: string,
  profileId: string,
  vault: Record<string, LockerEntry>
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(profileVaultStorageKey(userKey, profileId), JSON.stringify(vault));
  } catch {
    // ignore storage quota errors
  }
}

function safeDeleteProfileVault(userKey: string, profileId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(profileVaultStorageKey(userKey, profileId));
  } catch {
    // ignore
  }
}

export function DocumentLocker({ searchQuery = "" }: { searchQuery?: string }) {
  const {
    state,
    t,
    saveLockerDocument,
    removeLockerDocument,
    clearLocker,
    pushToast,
    isGuest,
    promptGuestSignIn,
  } = usePortal();

  const user = state.currentUser;
  const userKey = useMemo(
    () => (user?.id || user?.email || "guest").replace(/[^a-zA-Z0-9_-]/g, "_"),
    [user?.id, user?.email]
  );

  // Multi-person profile list (Self is always present and maps to state.locker)
  const [profiles, setProfiles] = useState<VaultProfile[]>([]);
  const [profileVaults, setProfileVaults] = useState<Record<string, Record<string, LockerEntry>>>(
    {}
  );
  const [activeProfileId, setActiveProfileId] = useState<string>(SELF_PROFILE_ID);

  // Profile modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");
  const [addProfileError, setAddProfileError] = useState("");

  const [renameTarget, setRenameTarget] = useState<VaultProfile | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<VaultProfile | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<DocumentCategoryDef | null>(null);
  const [previewEntry, setPreviewEntry] = useState<LockerEntry | null>(null);
  const [validatingDocId, setValidatingDocId] = useState<string | null>(null);
  const [slotErrors, setSlotErrors] = useState<
    Record<
      string,
      {
        message: string;
        detectedType?: string;
        failedChecks: string[];
      }
    >
  >({});

  // Load saved family member profiles & their independent vaults scoped to the logged-in user
  useEffect(() => {
    const loadedProfiles = safeReadProfiles(userKey);
    const loadedVaults: Record<string, Record<string, LockerEntry>> = {};
    for (const p of loadedProfiles) {
      loadedVaults[p.id] = safeReadProfileVault(userKey, p.id);
    }
    setProfiles(loadedProfiles);
    setProfileVaults(loadedVaults);
    setActiveProfileId(SELF_PROFILE_ID);
    setSlotErrors({});
    setPreviewEntry(null);
  }, [userKey]);

  const selfDisplayName = useMemo(() => {
    if (!user || user.isGuest) return "Self";
    const first = user.name?.trim().split(/\s+/)[0];
    return first && first.length <= 16 ? first : "Self";
  }, [user]);

  const allProfiles = useMemo<VaultProfile[]>(
    () => [
      { id: SELF_PROFILE_ID, label: selfDisplayName, createdAt: "" },
      ...profiles,
    ],
    [selfDisplayName, profiles]
  );

  const activeProfile = useMemo(
    () => allProfiles.find((p) => p.id === activeProfileId) ?? allProfiles[0],
    [allProfiles, activeProfileId]
  );

  const isSelfActive = activeProfile.id === SELF_PROFILE_ID;

  // Active person's completely isolated 45-document vault
  const activeLocker: Record<string, LockerEntry> = isSelfActive
    ? state.locker
    : profileVaults[activeProfile.id] ?? {};

  const getProfileUploadedCount = useCallback(
    (profileId: string): number => {
      const vault = profileId === SELF_PROFILE_ID ? state.locker : profileVaults[profileId] ?? {};
      return ALL_DOCUMENT_TYPES.filter((d) => Boolean(vault[d.id])).length;
    },
    [state.locker, profileVaults]
  );

  const uploadedCount = useMemo(
    () => ALL_DOCUMENT_TYPES.filter((d) => Boolean(activeLocker[d.id])).length,
    [activeLocker]
  );

  const switchProfile = (profileId: string) => {
    if (profileId === activeProfileId) return;
    setActiveProfileId(profileId);
    setSlotErrors({});
    setPreviewEntry(null);
  };

  const handleOpenAddModal = () => {
    if (isGuest) {
      promptGuestSignIn("add family member document profiles");
      return;
    }
    setNewProfileName("");
    setAddProfileError("");
    setAddModalOpen(true);
  };

  const handleCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newProfileName.trim().replace(/\s+/g, " ");
    if (!cleaned) {
      setAddProfileError("Please enter a name or label (e.g., Mom, Dad, Sister).");
      return;
    }
    if (cleaned.length > 28) {
      setAddProfileError("Please keep the label under 28 characters.");
      return;
    }
    const duplicate = allProfiles.some(
      (p) => p.label.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (duplicate) {
      setAddProfileError(`A profile named "${cleaned}" already exists.`);
      return;
    }

    const newProfile: VaultProfile = {
      id: `prof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleaned,
      createdAt: new Date().toISOString(),
    };

    const nextProfiles = [...profiles, newProfile];
    setProfiles(nextProfiles);
    safeWriteProfiles(userKey, nextProfiles);
    setProfileVaults((prev) => ({ ...prev, [newProfile.id]: {} }));
    safeWriteProfileVault(userKey, newProfile.id, {});

    setAddModalOpen(false);
    setNewProfileName("");
    setAddProfileError("");
    setActiveProfileId(newProfile.id);
    setSlotErrors({});
    setPreviewEntry(null);
    pushToast(
      "Profile Added",
      `Created independent 45-document locker for ${newProfile.label}.`,
      "success"
    );
  };

  const handleOpenRename = (profile: VaultProfile) => {
    if (profile.id === SELF_PROFILE_ID) return;
    setRenameTarget(profile);
    setRenameValue(profile.label);
    setRenameError("");
  };

  const handleSaveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const cleaned = renameValue.trim().replace(/\s+/g, " ");
    if (!cleaned) {
      setRenameError("Name cannot be empty.");
      return;
    }
    if (cleaned.length > 28) {
      setRenameError("Please keep the label under 28 characters.");
      return;
    }
    const duplicate = allProfiles.some(
      (p) =>
        p.id !== renameTarget.id && p.label.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (duplicate) {
      setRenameError(`A profile named "${cleaned}" already exists.`);
      return;
    }

    const nextProfiles = profiles.map((p) =>
      p.id === renameTarget.id ? { ...p, label: cleaned } : p
    );
    setProfiles(nextProfiles);
    safeWriteProfiles(userKey, nextProfiles);
    setRenameTarget(null);
    pushToast("Profile Renamed", `Updated profile name to ${cleaned}.`, "success");
  };

  const handleConfirmDeleteProfile = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    const targetLabel = deleteTarget.label;

    // Delete only this profile's stored IndexedDB blobs
    const targetVault = profileVaults[targetId] ?? {};
    await Promise.all(
      Object.values(targetVault).map((entry) => deleteUploadedFile(entry.fileId))
    );

    const nextProfiles = profiles.filter((p) => p.id !== targetId);
    setProfiles(nextProfiles);
    safeWriteProfiles(userKey, nextProfiles);

    setProfileVaults((prev) => {
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    safeDeleteProfileVault(userKey, targetId);

    if (activeProfileId === targetId) {
      setActiveProfileId(SELF_PROFILE_ID);
      setSlotErrors({});
      setPreviewEntry(null);
    }
    setDeleteTarget(null);
    pushToast("Profile Removed", `Removed "${targetLabel}" and its uploaded files.`, "info");
  };

  const clearSlotError = (docId: string) => {
    setSlotErrors((prev) => {
      if (!prev[docId]) return prev;
      const next = { ...prev };
      delete next[docId];
      return next;
    });
  };

  const saveForActiveProfile = async (
    doc: (typeof ALL_DOCUMENT_TYPES)[number],
    file: File,
    validationMeta: {
      verified: boolean;
      detectedDocumentType?: string;
      validationConfidence?: number;
      passedChecks?: string[];
    }
  ): Promise<boolean> => {
    if (isSelfActive) {
      return await saveLockerDocument(doc, file, validationMeta);
    }

    const targetProfileId = activeProfile.id;
    const existing = (profileVaults[targetProfileId] ?? {})[doc.id];
    if (existing) {
      await deleteUploadedFile(existing.fileId);
    }

    const customBlobId = `prof-${userKey}-${targetProfileId}-${doc.id}-${Date.now()}`;
    const fileId = await saveUploadedFile(file, customBlobId);
    let dataUrl: string | undefined;
    if (file.size <= MAX_INLINE_DATA_URL_BYTES) {
      try {
        dataUrl = await fileToDataUrl(file);
      } catch {
        dataUrl = undefined;
      }
    }

    const entry: LockerEntry = {
      docTypeId: doc.id,
      docLabel: doc.label,
      categoryName: doc.categoryName,
      fileId,
      dataUrl,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      uploadedAt: new Date().toISOString(),
      verified: validationMeta.verified,
      detectedDocumentType: validationMeta.detectedDocumentType,
      validationConfidence: validationMeta.validationConfidence,
      passedChecks: validationMeta.passedChecks,
    };

    setProfileVaults((prev) => {
      const nextForProfile = { ...(prev[targetProfileId] ?? {}), [doc.id]: entry };
      safeWriteProfileVault(userKey, targetProfileId, nextForProfile);
      return { ...prev, [targetProfileId]: nextForProfile };
    });

    return true;
  };

  const removeForActiveProfile = async (docTypeId: string) => {
    if (isSelfActive) {
      await removeLockerDocument(docTypeId);
      return;
    }

    const targetProfileId = activeProfile.id;
    const existing = (profileVaults[targetProfileId] ?? {})[docTypeId];
    if (!existing) return;
    await deleteUploadedFile(existing.fileId);

    setProfileVaults((prev) => {
      const nextForProfile = { ...(prev[targetProfileId] ?? {}) };
      delete nextForProfile[docTypeId];
      safeWriteProfileVault(userKey, targetProfileId, nextForProfile);
      return { ...prev, [targetProfileId]: nextForProfile };
    });
    pushToast("Document Removed", `${existing.docLabel} (${activeProfile.label})`, "info");
  };

  const clearForActiveProfile = async () => {
    if (isSelfActive) {
      await clearLocker();
      return;
    }
    const targetProfileId = activeProfile.id;
    const targetVault = profileVaults[targetProfileId] ?? {};
    await Promise.all(
      Object.values(targetVault).map((entry) => deleteUploadedFile(entry.fileId))
    );
    setProfileVaults((prev) => ({ ...prev, [targetProfileId]: {} }));
    safeWriteProfileVault(userKey, targetProfileId, {});
    pushToast("Locker Cleared", `Removed all documents for ${activeProfile.label}.`, "info");
  };

  const handleValidatedUpload = async (
    doc: (typeof ALL_DOCUMENT_TYPES)[number],
    file: File
  ) => {
    if (isGuest) {
      promptGuestSignIn("upload documents to your locker");
      return;
    }

    clearSlotError(doc.id);

    const ext = getFileExtensionLower(file.name);
    if (!ALLOWED_DOC_EXTENSIONS.has(ext)) {
      const msg = formatRejectionMessage(
        doc.label,
        "Only PDF, JPG, JPEG, and PNG files are allowed."
      );
      setSlotErrors((prev) => ({
        ...prev,
        [doc.id]: {
          message: msg,
          failedChecks: [`Unsupported file format (.${ext || "unknown"}).`],
        },
      }));
      pushToast("Invalid Document", msg, "error");
      return;
    }

    if (file.size <= 0) {
      const msg = formatRejectionMessage(doc.label, "Uploaded file is empty (0 bytes).");
      setSlotErrors((prev) => ({
        ...prev,
        [doc.id]: { message: msg, failedChecks: ["File is empty (0 bytes)."] },
      }));
      pushToast("Invalid Document", msg, "error");
      return;
    }

    if (file.size > MAX_DOCUMENT_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      const msg = formatRejectionMessage(
        doc.label,
        `File size (${sizeMb} MB) exceeds the strict 5 MB limit.`
      );
      setSlotErrors((prev) => ({
        ...prev,
        [doc.id]: {
          message: msg,
          failedChecks: [`File size (${sizeMb} MB) exceeds maximum 5 MB limit.`],
        },
      }));
      pushToast("File Too Large", msg, "error");
      return;
    }

    setValidatingDocId(doc.id);
    try {
      const formData = new FormData();
      formData.append("docTypeId", doc.id);
      formData.append("expectedDocumentType", doc.label);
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
        const msg =
          data?.rejectionReason || formatRejectionMessage(doc.label, failedChecks[0]);
        setSlotErrors((prev) => ({
          ...prev,
          [doc.id]: {
            message: msg,
            detectedType: data?.detectedDocumentType,
            failedChecks,
          },
        }));
        pushToast("Invalid Document", msg, "error");
        return;
      }

      const savedOk = await saveForActiveProfile(doc, file, {
        verified: true,
        detectedDocumentType: data.detectedDocumentType,
        validationConfidence: data.confidence,
        passedChecks: data.passedChecks,
      });
      if (savedOk) {
        clearSlotError(doc.id);
        pushToast(
          "Verified & Uploaded",
          `${doc.label} saved for ${activeProfile.label} (${Math.round(
            data.confidence * 100
          )}% match).`,
          "success"
        );
      }
    } catch {
      const msg = formatRejectionMessage(
        doc.label,
        "Unable to reach document verification service. Please try again."
      );
      setSlotErrors((prev) => ({
        ...prev,
        [doc.id]: {
          message: msg,
          failedChecks: ["Network or server error during OCR & Vision AI check."],
        },
      }));
      pushToast("Verification Failed", msg, "error");
    } finally {
      setValidatingDocId(null);
    }
  };

  const handleDownload = async (entry: LockerEntry) => {
    const stored = await getUploadedFile(entry.fileId);
    if (!stored?.blob) {
      pushToast("Download Unavailable", "Please re-upload this document.", "error");
      return;
    }
    const url = URL.createObjectURL(stored.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = entry.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Shared iOS / glassmorphism horizontal scrollable Profile Switcher Bar
  const profileSwitcherBar = (
    <div className="space-y-2.5 no-print">
      <div className="glass-panel flex items-center gap-2 rounded-2xl p-2">
        <span className="hidden shrink-0 items-center gap-1.5 pl-2 pr-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] sm:inline-flex">
          <Users className="h-3.5 w-3.5 text-sky-500" />
          Profiles
        </span>

        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          {allProfiles.map((prof) => {
            const isActive = prof.id === activeProfile.id;
            const count = getProfileUploadedCount(prof.id);
            const isSelf = prof.id === SELF_PROFILE_ID;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => switchProfile(prof.id)}
                aria-pressed={isActive}
                className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-all active:scale-[0.97] ${
                  isActive
                    ? "pill-nav-active shadow-sm ring-1 ring-orange-500/30"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-sky-500/45 hover:text-[var(--text-primary)]"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    isActive
                      ? "bg-orange-500 text-white"
                      : "bg-[var(--bg-surface-strong)] text-[var(--text-muted)]"
                  }`}
                >
                  {isSelf ? <User className="h-3 w-3" /> : prof.label.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[120px] truncate whitespace-nowrap">{prof.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    isActive
                      ? "bg-white/60 text-orange-700 dark:bg-black/25 dark:text-orange-200"
                      : "bg-[var(--bg-surface-strong)] text-[var(--text-muted)]"
                  }`}
                >
                  {count}/{TOTAL_DOCUMENT_COUNT}
                </span>
              </button>
            );
          })}

          {/* "+ Add" Profile Button */}
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-sky-500/50 bg-sky-500/10 px-3.5 text-xs font-bold text-sky-600 transition hover:border-sky-500 hover:bg-sky-500/20 active:scale-[0.97] dark:text-sky-300"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Clear Active Profile Indicator Strip + Rename / Delete for Added Profiles */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <p className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
          <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
          <span>Viewing Documents for:</span>
          <strong className="font-extrabold text-[var(--text-primary)]">
            {activeProfile.label}
          </strong>
          {isSelfActive && (
            <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
              Primary
            </span>
          )}
        </p>

        {!isSelfActive && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenRename(activeProfile)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:border-sky-500/45 hover:text-[var(--text-primary)]"
            >
              <Pencil className="h-3 w-3" />
              <span>Rename</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(activeProfile)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3 w-3" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  // Shared modals for Add / Rename / Delete Profile
  const profileModals = (
    <>
      {/* Add New Person Modal */}
      <ModalShell
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Family Member Profile"
        subtitle="Creates a separate, independent 45-document vault"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateProfile} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Person Name / Label <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              autoFocus
              maxLength={28}
              value={newProfileName}
              onChange={(e) => {
                setNewProfileName(e.target.value);
                setAddProfileError("");
              }}
              placeholder="e.g., Mom, Dad, Sister, or full name"
              className="portal-input"
            />
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
              Quick labels
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROFILE_SUGGESTIONS.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setNewProfileName(label);
                    setAddProfileError("");
                  }}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-sky-500/45 hover:text-[var(--text-primary)]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {addProfileError && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {addProfileError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="portal-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="portal-btn-primary">
              <Plus className="h-4 w-4" />
              Save Profile
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Rename Profile Modal */}
      <ModalShell
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Profile"
        subtitle={renameTarget ? `Renaming "${renameTarget.label}"` : ""}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveRename} className="space-y-4">
          <input
            type="text"
            autoFocus
            maxLength={28}
            value={renameValue}
            onChange={(e) => {
              setRenameValue(e.target.value);
              setRenameError("");
            }}
            placeholder="Enter new label"
            className="portal-input"
          />
          {renameError && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {renameError}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="portal-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="portal-btn-primary">
              Save Name
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Delete Profile Confirmation Modal */}
      <ModalShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Profile"
        subtitle={deleteTarget ? `Remove "${deleteTarget.label}" and its uploaded files?` : ""}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            This will permanently delete{" "}
            <strong className="text-[var(--text-primary)]">{deleteTarget?.label}</strong>&apos;s
            document profile and all uploaded files stored under it. Your{" "}
            <strong className="text-[var(--text-primary)]">{selfDisplayName}</strong> locker and
            other profiles will not be affected.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="portal-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDeleteProfile()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Profile
            </button>
          </div>
        </div>
      </ModalShell>
    </>
  );

  // Step 2: Category Detail View (In-Page)
  if (selectedCategory) {
    const cat =
      DOCUMENT_CATEGORIES.find((c) => c.id === selectedCategory.id) ?? selectedCategory;
    const catUploaded = cat.documents.filter((d) => Boolean(activeLocker[d.id])).length;

    return (
      <div className="space-y-5 animate-fade-up">
        {profileSwitcherBar}

        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <button
            type="button"
            onClick={() => setSelectedCategory(null)}
            className="back-pill-btn group"
          >
            <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
            Back to Categories
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="portal-btn-secondary !rounded-full !px-3.5 !py-1.5 !text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Record
            </button>
          </div>
        </div>

        <section className="locker-section-card">
          {/* Section Header (Top Bar) */}
          <div
            className="mb-6 flex flex-wrap items-center justify-between gap-3 pb-5"
            style={{ borderBottom: "1px solid var(--locker-divider)" }}
          >
            <div className="flex min-w-0 items-center gap-4">
              <div className="locker-header-icon flex shrink-0 items-center justify-center">
                <DynamicIcon name={cat.iconName} className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h2 className="line-clamp-1 text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                  {cat.name}
                </h2>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)] sm:text-sm">
                  {cat.description}
                </p>
              </div>
            </div>
            <span className="locker-progress-pill shrink-0">
              {catUploaded} / {cat.documents.length} Saved
            </span>
          </div>

          {/* Responsive 3-column Document Card Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {cat.documents.map((doc) => {
              const saved = activeLocker[doc.id];
              const isScanning = validatingDocId === doc.id;
              const slotError = slotErrors[doc.id];
              return (
                <article
                  key={`${activeProfile.id}-${doc.id}`}
                  className={`locker-doc-card flex h-full flex-col justify-between ${
                    saved ? "locker-doc-card-saved" : slotError ? "!border-rose-500/45" : ""
                  }`}
                >
                  {/* Top + Middle */}
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold leading-snug text-[var(--text-primary)]">
                        {doc.label}
                      </h3>
                      <div className="flex shrink-0 items-center gap-1">
                        {isScanning ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-600 dark:text-sky-300">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Scanning
                          </span>
                        ) : saved ? (
                          <span className="service-price-pill inline-flex shrink-0 items-center gap-1 !px-2.5 !py-0.5 !text-xs">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Uploaded
                          </span>
                        ) : (
                          <span className="locker-empty-pill shrink-0">Empty</span>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 flex-1 text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
                      {doc.description}
                    </p>

                    {slotError && (
                      <div
                        role="alert"
                        className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11px] leading-relaxed text-rose-600 dark:text-rose-300"
                      >
                        <div className="flex items-start gap-1.5 font-semibold">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                          <span>{slotError.message}</span>
                        </div>
                        {slotError.detectedType && (
                          <p className="mt-1 pl-5 text-[10px] font-medium text-rose-500/90">
                            Detected: {slotError.detectedType}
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
                  </div>

                  {/* Divider + Footer Row */}
                  <div
                    className="mt-4 pt-3.5"
                    style={{ borderTop: "1px solid var(--locker-divider)" }}
                  >
                    {saved ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-[var(--text-secondary)]">
                            {saved.fileName} · {formatFileSize(saved.sizeBytes)} ·{" "}
                            {formatShortDate(saved.uploadedAt)}
                          </p>
                          {saved.verified && (
                            <span
                              title={
                                saved.validationConfidence
                                  ? `AI Verified (${Math.round(
                                      saved.validationConfidence * 100
                                    )}% match)`
                                  : "AI Verified"
                              }
                              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              Verified
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 no-print">
                          <button
                            type="button"
                            onClick={() => setPreviewEntry(saved)}
                            className="portal-btn-secondary !rounded-full !px-2.5 !py-1 !text-[11px]"
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownload(saved)}
                            className="portal-btn-secondary !rounded-full !px-2.5 !py-1 !text-[11px]"
                          >
                            <Download className="h-3 w-3" />
                            Download
                          </button>
                          <label
                            onClick={(e) => {
                              if (isScanning) {
                                e.preventDefault();
                                return;
                              }
                              if (isGuest) {
                                e.preventDefault();
                                promptGuestSignIn("replace locker documents");
                              }
                            }}
                            className={`portal-btn-secondary !rounded-full !px-2.5 !py-1 !text-[11px] ${
                              isScanning ? "pointer-events-none opacity-60" : "cursor-pointer"
                            }`}
                          >
                            {isScanning ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Upload className="h-3 w-3" />
                            )}
                            {isScanning ? "Checking..." : "Replace"}
                            <input
                              type="file"
                              disabled={isScanning}
                              accept=".pdf,.jpg,.jpeg,.png"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleValidatedUpload(doc, f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={isScanning}
                            onClick={() => {
                              clearSlotError(doc.id);
                              void removeForActiveProfile(doc.id);
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-rose-500/25 text-rose-500 transition hover:bg-rose-500/10 disabled:opacity-50"
                            aria-label={`Delete ${doc.label}`}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2.5 no-print">
                        <span className="min-w-0 truncate text-[11px] text-[var(--text-muted)]">
                          {doc.acceptedHint}
                        </span>
                        <label
                          onClick={(e) => {
                            if (isScanning) {
                              e.preventDefault();
                              return;
                            }
                            if (isGuest) {
                              e.preventDefault();
                              promptGuestSignIn("upload documents to your locker");
                            }
                          }}
                          className={`locker-upload-pill shrink-0 ${
                            isScanning ? "pointer-events-none opacity-75" : ""
                          }`}
                        >
                          {isScanning ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {isScanning ? "Validating..." : "Upload"}
                          <input
                            type="file"
                            disabled={isScanning}
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleValidatedUpload(doc, f);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <DocumentPreviewModal entry={previewEntry} onClose={() => setPreviewEntry(null)} />
        {profileModals}
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const visibleCategories = q
    ? DOCUMENT_CATEGORIES.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.documents.some(
            (d) =>
              d.label.toLowerCase().includes(q) ||
              d.description.toLowerCase().includes(q)
          )
      )
    : DOCUMENT_CATEGORIES;

  // Step 1: Document Categories Grid (Default View)
  return (
    <div className="space-y-6 animate-fade-up">
      {/* Page Header & Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            {t.lockerHeading}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)] sm:text-base">
            {t.lockerSubheading}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <span className="locker-progress-pill">
            {uploadedCount} / {TOTAL_DOCUMENT_COUNT} Uploaded
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="portal-btn-secondary !rounded-full !px-4 !py-2 !text-xs sm:!text-sm"
          >
            <Printer className="h-4 w-4" />
            Print Record
          </button>
          <button
            type="button"
            disabled={uploadedCount === 0}
            onClick={() => {
              if (isGuest) {
                promptGuestSignIn("clear your document locker");
                return;
              }
              if (
                window.confirm(
                  `Remove ALL uploaded documents for "${activeProfile.label}"?`
                )
              ) {
                void clearForActiveProfile();
              }
            }}
            className="portal-btn-secondary !rounded-full !px-4 !py-2 !text-xs text-rose-500 hover:!border-rose-500/40 disabled:opacity-40 sm:!text-sm"
          >
            <Trash2 className="h-4 w-4" />
            Clear Locker
          </button>
        </div>
      </div>

      {/* Multi-Person / Family Member Profile Switcher Bar */}
      {profileSwitcherBar}

      {/* Responsive 3-column Document Categories Grid */}
      {visibleCategories.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-sm text-[var(--text-muted)]">
          No document categories match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {visibleCategories.map((cat) => {
            const savedCount = cat.documents.filter((d) => Boolean(activeLocker[d.id])).length;
            const totalCount = cat.documents.length;
            const iconColor = LOCKER_CATEGORY_ICON_COLORS[cat.id] ?? "text-sky-500";

            return (
              <button
                key={`${activeProfile.id}-${cat.id}`}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="category-card group flex w-full items-center gap-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <div className="category-icon-box flex shrink-0 items-center justify-center">
                  <DynamicIcon name={cat.iconName} className={`h-6 w-6 ${iconColor}`} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-1 text-[15px] font-bold leading-snug text-[var(--text-primary)] sm:text-base">
                    {cat.name}
                  </h3>
                  {savedCount > 0 ? (
                    <p className="mt-1 text-[13px] font-semibold text-emerald-500">
                      {savedCount} / {totalCount} Saved
                    </p>
                  ) : (
                    <p
                      className="mt-1 text-[13px]"
                      style={{ color: "var(--category-count-text)" }}
                    >
                      {totalCount} documents &nbsp; Empty
                    </p>
                  )}
                </div>

                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-1 sm:h-[18px] sm:w-[18px]"
                  style={{ color: "var(--category-arrow)" }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      )}

      <DocumentPreviewModal entry={previewEntry} onClose={() => setPreviewEntry(null)} />
      {profileModals}
    </div>
  );
}
