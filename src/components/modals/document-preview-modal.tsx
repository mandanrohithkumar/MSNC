"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Maximize2,
  Minimize2,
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
import type { LockerEntry } from "@/lib/types";
import { ModalShell } from "./modal-shell";

interface DocumentPreviewModalProps {
  entry: LockerEntry | null;
  onClose: () => void;
}

export function DocumentPreviewModal({ entry, onClose }: DocumentPreviewModalProps) {
  const entryRef = useRef(entry);
  entryRef.current = entry;

  const fileId = entry?.fileId ?? "";
  const entryKey = entry
    ? `${entry.fileId}|${entry.dataUrl ? "d1" : "d0"}|${entry.fileName}|${entry.mimeType}`
    : "";

  const [viewer, setViewer] = useState<{
    key: string;
    objectUrl: string | null;
    loading: boolean;
  }>({ key: "", objectUrl: null, loading: false });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setZoom(1);
    setImgLoaded(false);
    setLightboxOpen(false);

    if (!entryKey || !fileId || !entryRef.current) {
      setViewer({ key: "", objectUrl: null, loading: false });
      return;
    }

    let cancelled = false;
    const current = entryRef.current;

    setViewer((prev) =>
      prev.key === entryKey ? prev : { key: entryKey, objectUrl: null, loading: true }
    );

    const resolve = async (): Promise<string | null> => {
      const stored = await getUploadedFile(fileId);
      if (stored?.blob) {
        return getOrCreateSessionBlobUrl(fileId, stored.blob);
      }
      if (current.dataUrl?.startsWith("data:")) {
        const blob = dataUrlToBlob(current.dataUrl, current.mimeType);
        if (blob) {
          return getOrCreateSessionBlobUrl(fileId, blob);
        }
      }
      if (
        current.fileUrl &&
        (current.fileUrl.startsWith("https://") ||
          current.fileUrl.startsWith("http://") ||
          current.fileUrl.startsWith("data:"))
      ) {
        return current.fileUrl;
      }
      return null;
    };

    void resolve()
      .then((url) => {
        if (!cancelled) {
          setViewer({ key: entryKey, objectUrl: url, loading: false });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setViewer({ key: entryKey, objectUrl: null, loading: false });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [entryKey, fileId]);

  if (!entry) return null;

  const kind = detectDocumentKind(entry.mimeType, entry.fileName);
  const formatBadge = getFormatLabel(entry.fileName, entry.mimeType);
  const isSpreadsheet = ["CSV", "XLS", "XLSX"].includes(formatBadge);
  const canZoom = Boolean(viewer.objectUrl) && (kind === "image" || kind === "pdf");

  return (
    <>
      <ModalShell
        open={Boolean(entry)}
        onClose={onClose}
        title={entry.docLabel}
        subtitle={`${entry.categoryName} · ${entry.fileName} (${formatFileSize(entry.sizeBytes)})`}
        maxWidthClass="max-w-4xl"
        printable
        headerRight={
          <div className="flex flex-wrap items-center gap-1.5">
            {canZoom && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                  title="Zoom out"
                  aria-label="Zoom out"
                  className="portal-btn-secondary !px-2 !py-1.5 !text-xs"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  title="Reset zoom to fit"
                  className="min-w-[46px] rounded-lg px-1.5 py-1 text-center font-mono text-[11px] font-bold text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)]"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  title="Zoom in"
                  aria-label="Zoom in"
                  className="portal-btn-secondary !px-2 !py-1.5 !text-xs"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  title="Fullscreen preview"
                  aria-label="Fullscreen preview"
                  className="portal-btn-secondary !px-2 !py-1.5 !text-xs"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            {viewer.objectUrl && (
              <a
                href={viewer.objectUrl}
                download={entry.fileName}
                className="portal-btn-secondary !px-2.5 !py-1.5 !text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="portal-btn-secondary !px-2.5 !py-1.5 !text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-400">
              {formatBadge}
            </span>
            <span>
              <strong className="text-[var(--text-primary)]">Uploaded:</strong>{" "}
              {formatDateTime(entry.uploadedAt)}
            </span>
            <span>•</span>
            <span>
              <strong className="text-[var(--text-primary)]">Size:</strong>{" "}
              {formatFileSize(entry.sizeBytes)}
            </span>
          </div>

          <div className="flex min-h-[360px] flex-col items-center justify-center overflow-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3">
            {viewer.loading ? (
              <p className="text-sm font-medium text-[var(--text-muted)]">Loading document...</p>
            ) : !viewer.objectUrl ? (
              <div className="text-center text-sm text-[var(--text-muted)]">
                <FileText className="mx-auto mb-2 h-10 w-10 opacity-50" />
                Demo record — no file uploaded. Please upload a file to preview it here.
              </div>
            ) : kind === "image" ? (
              <img
                src={viewer.objectUrl}
                alt={entry.fileName}
                onLoad={() => setImgLoaded(true)}
                style={{
                  objectFit: "contain",
                  imageRendering: "auto",
                  transform: zoom === 1 ? undefined : `scale(${zoom})`,
                  transformOrigin: "center center",
                  opacity: imgLoaded ? 1 : 0,
                  transition: "opacity 120ms ease-out",
                }}
                className="max-h-[62vh] max-w-full rounded-xl"
              />
            ) : kind === "pdf" ? (
              <div className="flex w-full flex-col gap-2.5">
                <div className="w-full overflow-auto rounded-xl border border-[var(--border-subtle)] bg-white">
                  <iframe
                    src={viewer.objectUrl}
                    title={entry.fileName}
                    style={{
                      width: zoom === 1 ? "100%" : `${Math.round(zoom * 100)}%`,
                      height: `${Math.round(62 * Math.max(1, zoom))}vh`,
                      minHeight: "420px",
                    }}
                    className="block border-0 bg-white"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
                  <span>Embedded PDF blocked? Open or download it directly:</span>
                  <div className="flex items-center gap-2">
                    <a
                      href={viewer.objectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 font-semibold text-sky-400 transition hover:bg-sky-500/25"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open in new tab
                    </a>
                    <a
                      href={viewer.objectUrl}
                      download={entry.fileName}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-400 transition hover:bg-emerald-500/25"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PDF
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] p-6 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
                  {isSpreadsheet ? (
                    <FileSpreadsheet className="h-7 w-7" />
                  ) : (
                    <FileText className="h-7 w-7" />
                  )}
                </span>
                <p className="mt-4 break-all text-sm font-bold text-[var(--text-primary)]">
                  {entry.fileName}
                </p>
                <div className="mt-2 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                  <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--text-secondary)]">
                    {formatBadge}
                  </span>
                  <span>{formatFileSize(entry.sizeBytes)}</span>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  <a
                    href={viewer.objectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="portal-btn-secondary !px-4 !py-2 !text-xs"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open
                  </a>
                  <a
                    href={viewer.objectUrl}
                    download={entry.fileName}
                    className="portal-btn-primary !px-4 !py-2 !text-xs"
                  >
                    <Download className="h-4 w-4" />
                    Download
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </ModalShell>

      {lightboxOpen && canZoom && viewer.objectUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${entry.docLabel} fullscreen preview`}
          className="fixed inset-0 z-[120] flex flex-col bg-black/94 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 text-white">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{entry.docLabel}</p>
              <p className="truncate text-xs text-slate-300">
                {entry.fileName} · {formatBadge} · {formatFileSize(entry.sizeBytes)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={viewer.objectUrl}
                download={entry.fileName}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-xs font-semibold text-white transition hover:bg-white/25"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </a>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-xs font-semibold text-white transition hover:bg-white/25"
              >
                <Minimize2 className="h-4 w-4" />
                Exit
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div
            className="flex flex-1 items-center justify-center overflow-auto"
            onClick={() => setLightboxOpen(false)}
          >
            {kind === "pdf" ? (
              <iframe
                src={viewer.objectUrl}
                title={entry.fileName}
                onClick={(e) => e.stopPropagation()}
                className="h-[88vh] w-[94vw] rounded-xl border-0 bg-white"
              />
            ) : (
              <img
                src={viewer.objectUrl}
                alt={entry.fileName}
                onClick={(e) => e.stopPropagation()}
                style={{ objectFit: "contain", imageRendering: "auto" }}
                className="max-h-[88vh] max-w-[94vw] rounded-xl"
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
