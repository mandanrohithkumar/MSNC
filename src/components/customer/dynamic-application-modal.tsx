"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  FolderLock,
  History,
  IndianRupee,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { formatFileSize } from "@/lib/constants";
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
} from "@/lib/doc-slot-mapping";
import {
  STRICT_DOC_ACCEPT_ATTR,
  isPassportPhotoDocId,
  validateAndUploadDocument,
} from "@/lib/validated-document-upload";
import { usePortal } from "@/lib/portal-store";
import type { ApplicationRecord, LockerEntry, ServiceItem, UploadedFileRef } from "@/lib/types";
import { ModalShell } from "../modals/modal-shell";

interface DynamicApplicationModalProps {
  service: ServiceItem | null;
  onClose: () => void;
  onPayNow: (app: ApplicationRecord) => void;
  onViewHistory: () => void;
}

export function DynamicApplicationModal({
  service,
  onClose,
  onPayNow,
  onViewHistory,
}: DynamicApplicationModalProps) {
  const { state, submitApplication, saveLockerDocument, pushToast, isGuest, promptGuestSignIn } =
    usePortal();
  const user = state.currentUser;
  const userKey = useMemo(() => getUserVaultKey(user), [user?.id, user?.email]);

  const [vaultProfiles, setVaultProfiles] = useState<VaultProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>(SELF_PROFILE_ID);
  const [externalProfileVault, setExternalProfileVault] = useState<Record<string, LockerEntry>>(
    {}
  );

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [uploadedDocs, setUploadedDocs] = useState<Record<string, UploadedFileRef>>({});
  const [validatingLabel, setValidatingLabel] = useState<string | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [selectedDocTypeByLabel, setSelectedDocTypeByLabel] = useState<Record<string, string>>({});
  const [slotErrors, setSlotErrors] = useState<
    Record<string, { message: string; detectedDocumentType?: string; failedChecks: string[] }>
  >({});
  const dismissedPrefillsRef = useRef<Set<string>>(new Set());
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<ApplicationRecord | null>(null);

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
    window.addEventListener(DOC_VAULT_UPDATED_EVENT, onVaultUpdated);
    return () => window.removeEventListener(DOC_VAULT_UPDATED_EVENT, onVaultUpdated);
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
    () => (activeProfile.id === SELF_PROFILE_ID ? state.locker : externalProfileVault),
    [activeProfile.id, state.locker, externalProfileVault]
  );

  const lockerEntries = useMemo(() => Object.values(activeLocker), [activeLocker]);

  useEffect(() => {
    if (!service) {
      setSubmitted(null);
      return;
    }
    setCustomerName(user?.name ?? "");
    setCustomerPhone(user?.phone ?? "");
    setCustomerEmail(user?.email ?? "");
    setCustomerAddress(user?.address ?? "");
    const defaults: Record<string, string> = {};
    for (const f of service.fields) {
      defaults[f.name] = f.options?.[0] ?? "";
    }
    setFormData(defaults);
    setUploadedDocs({});
    setSlotErrors({});
    setSelectedDocTypeByLabel({});
    setValidatingLabel(null);
    setSubmitAttempted(false);
    dismissedPrefillsRef.current.clear();
    setNotes("");
    setError("");
    setSubmitted(null);
  }, [service, user]);

  // Auto-prefill matching verified docs from active profile's 45-doc Locker
  useEffect(() => {
    if (!service) return;
    setUploadedDocs((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const docLabel of service.requiredDocs) {
        if (next[docLabel] || dismissedPrefillsRef.current.has(docLabel)) continue;
        const mapping = resolveCanonicalDocMapping(docLabel);
        const match = findBestLockerMatch(mapping, activeLocker);
        if (!match) continue;
        next[docLabel] = {
          id: match.fileId,
          fileId: match.fileId,
          fileUrl: match.fileUrl,
          dataUrl: match.dataUrl,
          docLabel,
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
  }, [service, activeLocker, activeProfile.id]);

  if (!service) return null;

  const handleFileUpload = async (docLabel: string, file: File | undefined) => {
    if (!file || validatingLabel) return;
    const mapping = resolveCanonicalDocMapping(docLabel);
    const chosenId = selectedDocTypeByLabel[docLabel] ?? mapping?.primaryDocTypeId ?? "";
    const targetDocDef = mapping ? getDocumentTypeById(chosenId) ?? mapping.primaryDocType : null;

    setSlotErrors((prev) => {
      if (!prev[docLabel]) return prev;
      const next = { ...prev };
      delete next[docLabel];
      return next;
    });

    setValidatingLabel(docLabel);
    try {
      const outcome = await validateAndUploadDocument({
        file,
        slotLabel: docLabel,
        docTypeDef: targetDocDef,
        syncToLocker: Boolean(mapping?.syncWithLocker && !isGuest),
        userKey,
        profileId: activeProfile.id,
        onSaveToSelfLocker: saveLockerDocument,
      });

      if (!outcome.ok) {
        setSlotErrors((prev) => ({
          ...prev,
          [docLabel]: {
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

      dismissedPrefillsRef.current.delete(docLabel);
      setUploadedDocs((prev) => ({ ...prev, [docLabel]: outcome.ref }));
      if (outcome.syncedToVault && targetDocDef) {
        pushToast(
          "Verified & Synced to Vault",
          `${targetDocDef.label} saved to ${activeProfile.label}'s Document Locker.`,
          "success"
        );
      } else if (outcome.verified) {
        pushToast("Document Verified", `${docLabel} passed strict AI verification.`, "success");
      } else {
        pushToast("Document Attached", `${docLabel}: ${file.name}`, "success");
      }
    } finally {
      setValidatingLabel(null);
    }
  };

  const handleAttachFromLocker = (docLabel: string, lockerDocId: string) => {
    const entry = activeLocker[lockerDocId];
    if (!entry) return;
    const mapping = resolveCanonicalDocMapping(docLabel);
    if (mapping && !mapping.candidateIds.includes(entry.docTypeId)) {
      const msg = `Wrong document type — expected ${mapping.primaryDocType.label}. Selected "${entry.docLabel}" from vault.`;
      setSlotErrors((prev) => ({
        ...prev,
        [docLabel]: {
          message: msg,
          detectedDocumentType: entry.docLabel,
          failedChecks: [`Vault item "${entry.docLabel}" does not match "${docLabel}".`],
        },
      }));
      pushToast("Wrong Document Type", msg, "error");
      return;
    }
    if (mapping && !entry.verified) {
      const msg = `"${entry.docLabel}" in your vault has not been verified yet. Please re-upload it to run strict AI verification.`;
      setSlotErrors((prev) => ({
        ...prev,
        [docLabel]: {
          message: msg,
          detectedDocumentType: entry.docLabel,
          failedChecks: ["Document in vault is missing AI verification status."],
        },
      }));
      pushToast("Verification Required", msg, "error");
      return;
    }
    dismissedPrefillsRef.current.delete(docLabel);
    setSlotErrors((prev) => {
      if (!prev[docLabel]) return prev;
      const next = { ...prev };
      delete next[docLabel];
      return next;
    });
    setUploadedDocs((prev) => ({
      ...prev,
      [docLabel]: {
        id: entry.fileId,
        fileId: entry.fileId,
        fileUrl: entry.fileUrl,
        dataUrl: entry.dataUrl,
        docLabel,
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
    pushToast(
      "Verified from Locker",
      `${entry.docLabel} (${activeProfile.label}) attached to ${docLabel}`,
      "success"
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (validatingLabel) {
      setError("Please wait for document verification to finish before submitting.");
      return;
    }
    const invalidDocs = service.requiredDocs.filter((label) => {
      const attached = uploadedDocs[label];
      if (!attached) return true;
      if (slotErrors[label]) return true;
      const mapping = resolveCanonicalDocMapping(label);
      if (mapping && !attached.verified) return true;
      return false;
    });
    if (invalidDocs.length > 0) {
      setSubmitAttempted(true);
      setError(
        `Please upload and verify all required documents before submitting: ${invalidDocs.join(
          ", "
        )}.`
      );
      return;
    }
    if (!customerName.trim() || !customerPhone.trim() || !customerEmail.trim()) {
      setError("Please fill applicant name, phone, and email.");
      return;
    }
    for (const f of service.fields) {
      if (f.required && !(formData[f.name] ?? "").trim()) {
        setError(`Please complete the required field: "${f.label}".`);
        return;
      }
    }
    if (isGuest) {
      promptGuestSignIn("submit an application");
      return;
    }
    const record = submitApplication({
      service,
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      formData,
      uploadedDocs: Object.values(uploadedDocs),
      notes,
    });
    setSubmitted(record);
  };

  if (submitted) {
    return (
      <ModalShell
        open={Boolean(service)}
        onClose={onClose}
        title="Application Submitted Successfully"
        subtitle="SMS confirmation logged to your Inbox"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-5 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Unique Tracking ID
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold tracking-wide text-emerald-400">
              {submitted.id}
            </p>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Your application for <strong>{submitted.serviceTitle}</strong> has been queued for an
              authorized MeeSeva operator.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-left text-xs">
            <div>
              <span className="text-[var(--text-muted)]">Service Fee</span>
              <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                ₹{submitted.fee}
              </p>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Expected Waiting Time</span>
              <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                {submitted.waitingTime}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => onPayNow(submitted)}
              className="portal-btn-primary flex-1 !py-2.5"
            >
              <CreditCard className="h-4 w-4" />
              Pay Now (Gateway)
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewHistory();
              }}
              className="portal-btn-secondary flex-1 !py-2.5"
            >
              <History className="h-4 w-4" />
              View History
            </button>
          </div>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell
      open={Boolean(service)}
      onClose={onClose}
      title={service.title}
      subtitle={`${service.categoryName} · ${service.description}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs">
        <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
          <IndianRupee className="h-3.5 w-3.5" />
          Service Fee: ₹{service.price}
        </span>
        <span className="text-[var(--text-muted)]">|</span>
        <span className="inline-flex items-center gap-1 font-semibold text-sky-400">
          <Clock className="h-3.5 w-3.5" />
          Expected Waiting Time: {service.waitingTime}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Applicant Details */}
        <section>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Applicant Details (Pre-filled)
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Full Name *
              </label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="portal-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Mobile Number *
              </label>
              <input
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="portal-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Email Address *
              </label>
              <input
                required
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="portal-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Address
              </label>
              <input
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                className="portal-input"
              />
            </div>
          </div>
        </section>

        {/* Service-specific Dynamic Fields */}
        <section>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Service-Specific Information
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {service.fields.map((field) => (
              <div
                key={field.name}
                className={field.type === "textarea" ? "sm:col-span-2" : ""}
              >
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {field.label} {field.required && <span className="text-rose-400">*</span>}
                </label>
                {field.type === "select" ? (
                  <select
                    value={formData[field.name] ?? ""}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className="portal-input"
                  >
                    {(field.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea
                    rows={3}
                    value={formData[field.name] ?? ""}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className="portal-input resize-none"
                  />
                ) : (
                  <input
                    type={field.type}
                    value={formData[field.name] ?? ""}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className="portal-input"
                  />
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Mandatory Documents */}
        <section>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Supporting Documents (Strict AI Check · PDF, JPG, PNG · Max 5 MB)
            </h4>
            {allVaultProfiles.length > 1 && (
              <div className="flex items-center gap-1">
                {allVaultProfiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (p.id === activeProfileId) return;
                      dismissedPrefillsRef.current.clear();
                      setSlotErrors({});
                      setUploadedDocs((prev) => {
                        const next = { ...prev };
                        for (const [k, v] of Object.entries(next)) {
                          if (v.lockerDocId) delete next[k];
                        }
                        return next;
                      });
                      setActiveProfileId(p.id);
                      writeActiveProfileId(userKey, p.id);
                      setExternalProfileVault(
                        p.id === SELF_PROFILE_ID ? {} : readProfileVault(userKey, p.id)
                      );
                    }}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                      p.id === activeProfile.id
                        ? "border-orange-500/45 bg-orange-500/15 text-orange-600 dark:text-orange-300"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="required-docs-swipe">
            {service.requiredDocs.map((docLabel) => {
              const attached = uploadedDocs[docLabel];
              const isValidating = validatingLabel === docLabel;
              const slotError = slotErrors[docLabel];
              const mapping = resolveCanonicalDocMapping(docLabel);
              const activeDocTypeId =
                selectedDocTypeByLabel[docLabel] ?? mapping?.primaryDocTypeId ?? "";
              const activeDocTypeDef = mapping
                ? getDocumentTypeById(activeDocTypeId) ?? mapping.primaryDocType
                : null;

              const isMissingRequired =
                submitAttempted &&
                (!attached || Boolean(slotError) || Boolean(mapping && !attached.verified));

              return (
                <div
                  key={docLabel}
                  className={`required-doc-card flex flex-col gap-2 rounded-xl border bg-[var(--bg-elevated)] p-3 ${
                    (slotError && !attached) || isMissingRequired
                      ? "border-rose-500/60 ring-1 ring-rose-500/35"
                      : "border-[var(--border-subtle)]"
                  }`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {docLabel}
                        </p>
                        {isValidating && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-300">
                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            Validating
                          </span>
                        )}
                        {!isValidating && attached?.verified && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                            <ShieldCheck className="h-2.5 w-2.5" />
                            Verified
                          </span>
                        )}
                      </div>
                      {attached ? (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-500">
                          <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {attached.fileName} ({formatFileSize(attached.sizeBytes)})
                            {attached.syncedToVault ? ` · Synced (${activeProfile.label})` : ""}
                          </span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {activeDocTypeDef
                            ? `Strict check (${activeDocTypeDef.label}) · PDF, JPG, PNG`
                            : "PDF, JPG, or PNG (Max 5 MB)"}
                        </p>
                      )}
                      {!attached && mapping && !mapping.isStrictSingle && (
                        <select
                          aria-label={`Select document type for ${docLabel}`}
                          disabled={isValidating}
                          value={activeDocTypeId}
                          onChange={(e) => {
                            setSelectedDocTypeByLabel((prev) => ({
                              ...prev,
                              [docLabel]: e.target.value,
                            }));
                            setSlotErrors((prev) => {
                              if (!prev[docLabel]) return prev;
                              const next = { ...prev };
                              delete next[docLabel];
                              return next;
                            });
                          }}
                          className="portal-input mt-1 !h-7 !w-auto !rounded-lg !px-2 !py-0.5 !text-[10.5px]"
                        >
                          {mapping.candidateIds.map((cid) => {
                            const def = getDocumentTypeById(cid);
                            return def ? (
                              <option key={cid} value={cid}>
                                Verify as: {def.label}
                              </option>
                            ) : null;
                          })}
                        </select>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {lockerEntries.length > 0 && (
                        <div className="relative flex items-center">
                          <FolderLock className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-sky-400" />
                          <select
                            aria-label={`Attach ${docLabel} from locker`}
                            disabled={isValidating}
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) handleAttachFromLocker(docLabel, e.target.value);
                            }}
                            className="portal-input !w-auto !py-1.5 !pl-8 !pr-6 !text-[11px]"
                          >
                            <option value="">From Locker ({activeProfile.label})...</option>
                            {lockerEntries.map((item) => (
                              <option key={item.docTypeId} value={item.docTypeId}>
                                {item.docLabel}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {isPassportPhotoDocId(activeDocTypeDef?.id) && (
                        <label
                          className={`inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/12 px-2.5 py-1.5 text-xs font-bold text-sky-600 transition hover:bg-sky-500/20 dark:text-sky-300 ${
                            isValidating || Boolean(validatingLabel)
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
                            disabled={isValidating || Boolean(validatingLabel)}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleFileUpload(docLabel, f);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      )}
                      <label
                        className={`portal-btn-secondary !px-3 !py-1.5 !text-xs ${
                          isValidating || Boolean(validatingLabel)
                            ? "pointer-events-none opacity-65"
                            : "cursor-pointer"
                        }`}
                      >
                        {isValidating ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {isValidating ? "Checking..." : attached ? "Replace" : "Upload"}
                        <input
                          type="file"
                          disabled={isValidating || Boolean(validatingLabel)}
                          accept={
                            isPassportPhotoDocId(activeDocTypeDef?.id)
                              ? "image/*"
                              : STRICT_DOC_ACCEPT_ATTR
                          }
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleFileUpload(docLabel, f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {attached && (
                        <button
                          type="button"
                          disabled={isValidating}
                          onClick={() => {
                            dismissedPrefillsRef.current.add(docLabel);
                            setSlotErrors((prev) => {
                              if (!prev[docLabel]) return prev;
                              const next = { ...prev };
                              delete next[docLabel];
                              return next;
                            });
                            setUploadedDocs((prev) => {
                              const next = { ...prev };
                              delete next[docLabel];
                              return next;
                            });
                          }}
                          className="portal-btn-secondary !px-2.5 !py-1.5 !text-xs text-rose-500 hover:!border-rose-500/40 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  {slotError && !attached && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-2 text-[11px] leading-relaxed text-rose-600 dark:text-rose-300"
                    >
                      <div className="flex items-start gap-1.5 font-semibold">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                        <span>{slotError.message}</span>
                      </div>
                      {slotError.detectedDocumentType && (
                        <p className="mt-0.5 pl-5 text-[10px]">
                          Detected: {slotError.detectedDocumentType}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Operator Notes */}
        <section>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Optional Notes for Operator
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any urgency, preferred slot time, or special instruction..."
            className="portal-input resize-none"
          />
        </section>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            {error}
          </p>
        )}

        <div className="service-action-row border-t border-[var(--border-subtle)]">
          <button type="button" onClick={onClose} className="portal-btn-secondary shrink-0">
            Cancel
          </button>
          <button
            type="submit"
            disabled={Boolean(validatingLabel)}
            className="portal-btn-primary shrink-0 disabled:opacity-70"
          >
            {validatingLabel ? "Verifying Doc..." : `Submit Application (₹${service.price})`}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
