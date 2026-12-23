"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Printer,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatDateTime, formatFileSize } from "@/lib/constants";
import { detectDocumentKind, getFormatLabel } from "@/lib/document-kind";
import {
  dataUrlToBlob,
  getOrCreateSessionBlobUrl,
  getUploadedFile,
} from "@/lib/file-storage";
import type { ApplicationRecord, LockerEntry, UploadedFileRef } from "@/lib/types";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export interface ResolvedDocSource {
  hasRealFile: boolean;
  url: string | null;
  fileName: string;
  mimeType: string;
}

export async function resolveApplicationDocSource(
  doc: UploadedFileRef,
  locker: Record<string, LockerEntry>
): Promise<ResolvedDocSource> {
  const candidateFileId = doc.fileId || doc.id;
  const lockerEntry = doc.lockerDocId ? locker[doc.lockerDocId] : undefined;

  if (candidateFileId) {
    const direct = await getUploadedFile(candidateFileId);
    if (direct?.blob) {
      const mimeType = direct.mimeType || doc.mimeType || "application/octet-stream";
      const fileName = direct.fileName || doc.fileName;
      return {
        hasRealFile: true,
        url: getOrCreateSessionBlobUrl(candidateFileId, direct.blob),
        fileName,
        mimeType,
      };
    }
  }

  if (lockerEntry?.fileId) {
    const linked = await getUploadedFile(lockerEntry.fileId);
    if (linked?.blob) {
      const mimeType =
        linked.mimeType || lockerEntry.mimeType || doc.mimeType || "application/octet-stream";
      const fileName = linked.fileName || lockerEntry.fileName || doc.fileName;
      return {
        hasRealFile: true,
        url: getOrCreateSessionBlobUrl(lockerEntry.fileId, linked.blob),
        fileName,
        mimeType,
      };
    }
  }

  const rawDataUrl = doc.dataUrl || lockerEntry?.dataUrl;
  if (rawDataUrl && rawDataUrl.startsWith("data:")) {
    const blob = dataUrlToBlob(rawDataUrl, doc.mimeType || "application/octet-stream");
    if (blob) {
      const cacheKey = candidateFileId || `data-${doc.fileName}-${doc.sizeBytes}`;
      return {
        hasRealFile: true,
        url: getOrCreateSessionBlobUrl(cacheKey, blob),
        fileName: doc.fileName,
        mimeType: blob.type || doc.mimeType || "application/octet-stream",
      };
    }
  }

  if (
    doc.fileUrl &&
    (doc.fileUrl.startsWith("https://") ||
      doc.fileUrl.startsWith("http://") ||
      doc.fileUrl.startsWith("data:"))
  ) {
    return {
      hasRealFile: true,
      url: doc.fileUrl,
      fileName: doc.fileName,
      mimeType: doc.mimeType || "application/octet-stream",
    };
  }

  return {
    hasRealFile: false,
    url: null,
    fileName: doc.fileName,
    mimeType: doc.mimeType || "application/octet-stream",
  };
}

export async function downloadApplicationDoc(
  doc: UploadedFileRef,
  app: ApplicationRecord | undefined,
  locker: Record<string, LockerEntry>
): Promise<boolean> {
  const source = await resolveApplicationDocSource(doc, locker);
  if (!source.hasRealFile || !source.url) {
    return false;
  }
  const link = document.createElement("a");
  link.href = source.url;
  link.download = source.fileName || doc.fileName;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

export async function printApplicationDoc(
  doc: UploadedFileRef,
  app: ApplicationRecord | undefined,
  locker: Record<string, LockerEntry>
): Promise<void> {
  const source = await resolveApplicationDocSource(doc, locker);
  const safeTitle = escapeHtml(doc.docLabel);
  const safeFile = escapeHtml(source.fileName);
  const safeApp = escapeHtml(app?.id ?? "");
  const win = window.open("", "_blank", "width=960,height=740");
  if (!win) {
    window.print();
    return;
  }

  if (!source.hasRealFile || !source.url) {
    win.document.write(`<!doctype html>
<html>
<head>
  <title>Demo Record Summary — ${safeTitle}</title>
  <style>
    body { margin: 32px; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; }
    .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 24px; max-width: 640px; }
    .badge { display: inline-block; background: #fef3c7; color: #92400e; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; margin-bottom: 12px; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    dt { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-top: 12px; }
    dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; }
  </style>
</head>
<body onload="window.print();">
  <div class="card">
    <span class="badge">Demo record — no file uploaded.</span>
    <h1>${safeTitle}</h1>
    <dl>
      <dt>Application ID</dt><dd>${safeApp || "N/A"}</dd>
      <dt>Applicant</dt><dd>${escapeHtml(app?.customerName ?? "N/A")}</dd>
      <dt>File Reference</dt><dd>${safeFile}</dd>
      <dt>Type / Size</dt><dd>${escapeHtml(doc.mimeType)} · ${escapeHtml(formatFileSize(doc.sizeBytes))}</dd>
      <dt>Uploaded At</dt><dd>${escapeHtml(formatDateTime(doc.uploadedAt))}</dd>
    </dl>
  </div>
</body>
</html>`);
    win.document.close();
    return;
  }

  const kind = detectDocumentKind(source.mimeType, source.fileName);
  if (kind === "pdf") {
    win.location.href = source.url;
    window.setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        // user can print from browser PDF viewer toolbar
      }
    }, 650);
    return;
  }

  if (kind === "image") {
    win.document.write(`<!doctype html>
<html>
<head>
  <title>Print — ${safeTitle} (${safeApp})</title>
  <style>
    body { margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    img { max-width: 100%; max-height: 100vh; object-fit: contain; image-rendering: auto; }
  </style>
</head>
<body>
  <img src="${source.url}" alt="${safeTitle}" onload="window.print();" />
</body>
</html>`);
    win.document.close();
    return;
  }

  win.document.write(`<!doctype html>
<html>
<head>
  <title>Print Record — ${safeTitle} (${safeApp})</title>
  <style>
    body { margin: 32px; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    dt { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-top: 12px; }
    dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; }
  </style>
</head>
<body onload="window.print();">
  <h1>${safeTitle}</h1>
  <dl>
    <dt>Application ID</dt><dd>${safeApp || "N/A"}</dd>
    <dt>File Name</dt><dd>${safeFile}</dd>
    <dt>Format / MIME</dt><dd>${escapeHtml(source.mimeType)}</dd>
    <dt>File Size</dt><dd>${escapeHtml(formatFileSize(doc.sizeBytes))}</dd>
    <dt>Uploaded At</dt><dd>${escapeHtml(formatDateTime(doc.uploadedAt))}</dd>
  </dl>
</body>
</html>`);
  win.document.close();
}

interface ApplicationDocumentModalProps {
  doc: UploadedFileRef | null;
  app: ApplicationRecord | null;
  locker: Record<string, LockerEntry>;
  onClose: () => void;
}

export function ApplicationDocumentModal({
  doc,
  app,
  locker,
  onClose,
}: ApplicationDocumentModalProps) {
  const docRef = useRef(doc);
  const lockerRef = useRef(locker);
  docRef.current = doc;
  lockerRef.current = locker;

  const lockerFileId = doc?.lockerDocId ? locker[doc.lockerDocId]?.fileId ?? "" : "";
  const docKey = doc
    ? `${doc.fileId || doc.id}|${lockerFileId}|${doc.dataUrl ? "d1" : "d0"}|${doc.fileName}|${doc.mimeType}|${app?.id ?? ""}`
    : "";

  const [sourceState, setSourceState] = useState<{
    key: string;
    loading: boolean;
    source: ResolvedDocSource | null;
  }>({ key: "", loading: false, source: null });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
    setImgLoaded(false);

    if (!docKey || !docRef.current) {
      setSourceState({ key: "", loading: false, source: null });
      return;
    }

    let cancelled = false;
    const currentDoc = docRef.current;
    const currentLocker = lockerRef.current;

    setSourceState((prev) =>
      prev.key === docKey ? prev : { key: docKey, loading: true, source: null }
    );

    void resolveApplicationDocSource(currentDoc, currentLocker).then((source) => {
      if (cancelled) return;
      setSourceState({ key: docKey, loading: false, source });
    });

    return () => {
      cancelled = true;
    };
  }, [docKey]);

  // Escape key & body scroll lock (no backdrop blur, instant clean dismiss)
  useEffect(() => {
    if (!doc) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [doc, onClose]);

  if (!doc || typeof document === "undefined") return null;

  const source = sourceState.source;
  const hasRealFile = Boolean(source?.hasRealFile && source.url);
  const fileUrl = source?.url ?? null;
  const displayFileName = source?.fileName || doc.fileName;
  const displayMime = source?.mimeType || doc.mimeType;
  const kind = detectDocumentKind(displayMime, displayFileName);
  const formatBadge = getFormatLabel(displayFileName, displayMime);
  const isSpreadsheet = ["CSV", "XLS", "XLSX"].includes(formatBadge);

  const solidBg = kind === "pdf" && hasRealFile ? "#ffffff" : "var(--bg-page)";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={doc.fileName}
      onClick={onClose}
      style={{ background: solidBg, backdropFilter: "none", WebkitBackdropFilter: "none" }}
      className="fixed inset-0 z-[120] h-dvh w-screen overflow-hidden"
    >
      {/* Document-Only Full-Viewport Canvas */}
      {sourceState.loading ? (
        <div className="flex h-full w-full items-center justify-center">
          <p className="text-sm font-medium text-[var(--text-muted)]">Loading...</p>
        </div>
      ) : !hasRealFile || !fileUrl ? (
        <div
          className="flex h-full w-full items-center justify-center p-6"
          onClick={onClose}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-w-sm flex-col items-center gap-3 text-center"
          >
            <AlertCircle className="h-10 w-10 text-amber-500" />
            <p className="text-base font-bold text-[var(--text-primary)]">
              Demo record — no file uploaded.
            </p>
            <p className="break-all font-mono text-xs text-[var(--text-muted)]">
              {doc.fileName} · {formatBadge} · {formatFileSize(doc.sizeBytes)}
            </p>
          </div>
        </div>
      ) : kind === "pdf" ? (
        <iframe
          src={fileUrl}
          title={displayFileName}
          onClick={(e) => e.stopPropagation()}
          className="block h-dvh w-screen border-0 bg-white"
        />
      ) : kind === "image" ? (
        <div
          onClick={onClose}
          className="flex h-dvh w-screen items-center justify-center overflow-auto"
        >
          <img
            src={fileUrl}
            alt={displayFileName}
            onLoad={() => setImgLoaded(true)}
            onClick={(e) => e.stopPropagation()}
            style={{
              objectFit: "contain",
              imageRendering: "auto",
              transform: zoom === 1 ? undefined : `scale(${zoom})`,
              transformOrigin: "center center",
              opacity: imgLoaded ? 1 : 0,
              transition: "opacity 100ms ease-out",
            }}
            className="block max-h-dvh max-w-screen select-none"
          />
        </div>
      ) : (
        <div
          onClick={onClose}
          className="flex h-dvh w-screen items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-w-sm flex-col items-center gap-4 text-center"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
              {isSpreadsheet ? (
                <FileSpreadsheet className="h-8 w-8" />
              ) : (
                <FileText className="h-8 w-8" />
              )}
            </span>
            <p className="break-all text-base font-bold text-[var(--text-primary)]">
              {displayFileName}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {formatBadge} · {formatFileSize(doc.sizeBytes)}
            </p>
            <div className="flex items-center gap-2.5">
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-slate-800 px-5 text-xs font-semibold text-white transition hover:bg-slate-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open
              </a>
              <a
                href={fileUrl}
                download={displayFileName}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-indigo-600 px-5 text-xs font-semibold text-white transition hover:bg-indigo-500"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Unobtrusive Floating Close Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Close viewer"
        title="Close (Esc)"
        className="fixed top-4 right-4 z-[130] flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-black/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <X className="h-5 w-5" />
      </button>

      {/* Auto-fading Minimal Floating Corner Controls (No Frame/Header Bar) */}
      {hasRealFile && fileUrl && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed right-4 bottom-4 z-[130] flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-white opacity-45 transition-opacity duration-200 hover:opacity-100 focus-within:opacity-100"
        >
          {kind === "image" && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                aria-label="Zoom out"
                title="Zoom out"
                className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/15"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom"
                className="min-w-[40px] text-center font-mono text-[11px] font-bold hover:text-sky-300"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                aria-label="Zoom in"
                title="Zoom in"
                className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/15"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </>
          )}
          {kind === "pdf" && (
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open PDF in new tab"
              title="Open in new tab"
              className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/15"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
          <a
            href={fileUrl}
            download={displayFileName}
            aria-label="Download file"
            title="Download"
            className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/15"
          >
            <Download className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={() => void printApplicationDoc(doc, app ?? undefined, locker)}
            aria-label="Print document"
            title="Print"
            className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/15"
          >
            <Printer className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>,
    document.body
  );
}
