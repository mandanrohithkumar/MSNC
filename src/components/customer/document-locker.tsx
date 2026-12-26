"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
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
import { getUploadedFile } from "@/lib/file-storage";
import { DynamicIcon } from "@/lib/icon-map";
import { usePortal } from "@/lib/portal-store";
import type { DocumentCategoryDef, LockerEntry } from "@/lib/types";
import { DocumentPreviewModal } from "../modals/document-preview-modal";

const LOCKER_CATEGORY_ICON_COLORS: Record<string, string> = {
  identity: "text-blue-500",
  vehicles: "text-sky-500",
  academic: "text-violet-500",
  family: "text-emerald-500",
  employment: "text-amber-500",
  financial: "text-rose-500",
};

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
  const [selectedCategory, setSelectedCategory] = useState<DocumentCategoryDef | null>(
    null
  );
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

  const uploadedCount = ALL_DOCUMENT_TYPES.filter((d) => Boolean(state.locker[d.id])).length;

  const clearSlotError = (docId: string) => {
    setSlotErrors((prev) => {
      if (!prev[docId]) return prev;
      const next = { ...prev };
      delete next[docId];
      return next;
    });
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

    // Client-side pre-checks before calling OCR / Vision AI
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
          data?.rejectionReason ||
          formatRejectionMessage(doc.label, failedChecks[0]);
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

      const savedOk = await saveLockerDocument(doc, file, {
        verified: true,
        detectedDocumentType: data.detectedDocumentType,
        validationConfidence: data.confidence,
        passedChecks: data.passedChecks,
      });
      if (savedOk) {
        clearSlotError(doc.id);
        pushToast(
          "Verified & Uploaded",
          `${doc.label} passed strict AI verification (${Math.round(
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

  // Step 2: Category Detail View (In-Page)
  if (selectedCategory) {
    const cat =
      DOCUMENT_CATEGORIES.find((c) => c.id === selectedCategory.id) ?? selectedCategory;
    const catUploaded = cat.documents.filter((d) => Boolean(state.locker[d.id])).length;

    return (
      <div className="space-y-5 animate-fade-up">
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
              const saved = state.locker[doc.id];
              const isScanning = validatingDocId === doc.id;
              const slotError = slotErrors[doc.id];
              return (
                <article
                  key={doc.id}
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

                  {/* Divider + Footer Row (evenly aligned across every card) */}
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
                              void removeLockerDocument(doc.id);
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
                  "Remove ALL uploaded documents from your Citizen Document Locker?"
                )
              ) {
                void clearLocker();
              }
            }}
            className="portal-btn-secondary !rounded-full !px-4 !py-2 !text-xs text-rose-500 hover:!border-rose-500/40 disabled:opacity-40 sm:!text-sm"
          >
            <Trash2 className="h-4 w-4" />
            Clear Locker
          </button>
        </div>
      </div>

      {/* Responsive 3-column Document Categories Grid */}
      {visibleCategories.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-sm text-[var(--text-muted)]">
          No document categories match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {visibleCategories.map((cat) => {
          const savedCount = cat.documents.filter((d) => Boolean(state.locker[d.id])).length;
          const totalCount = cat.documents.length;
          const iconColor = LOCKER_CATEGORY_ICON_COLORS[cat.id] ?? "text-sky-500";

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="category-card group flex w-full items-center gap-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {/* Left: 48x48 rounded-[14px] icon badge */}
              <div className="category-icon-box flex shrink-0 items-center justify-center">
                <DynamicIcon name={cat.iconName} className={`h-6 w-6 ${iconColor}`} />
              </div>

              {/* Middle: Bold readable title + dynamic count & status line */}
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

              {/* Right: Minimal muted right arrow shifting on hover */}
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
    </div>
  );
}
