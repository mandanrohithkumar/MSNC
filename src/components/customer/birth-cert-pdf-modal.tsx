"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Pencil,
  Printer,
  Save,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  runBirthCertVerification,
  type BirthCertDraft,
} from "@/lib/birth-cert-form";
import { getUploadedFile } from "@/lib/file-storage";
import { findSignatureDoc } from "@/lib/ration-card-form";
import {
  SIGNATURE_INK_HEX,
  extractSignatureMask,
  renderSignatureFromMask,
  type ExtractedSignatureMask,
  type SignatureInkColor,
} from "@/lib/signature-cleanup";
import type { UploadedFileRef, UserAccount } from "@/lib/types";

interface BirthCertPdfModalProps {
  open: boolean;
  initialDraft: BirthCertDraft;
  user: UserAccount | null;
  uploadedDocs: UploadedFileRef[];
  onClose: () => void;
  onSaveDraft: (draft: BirthCertDraft) => void;
  onConfirmSubmit: (draft: BirthCertDraft, cleanedSignatureDataUrl: string | null) => void;
}

const SIGNATURE_BOX_WIDTH = 210;
const SIGNATURE_MAX_WIDTH = 164;
const SIGNATURE_MAX_HEIGHT = 38;
const SIGNATURE_STAGE_HEIGHT = 44;
const SIGNATURE_BASELINE_GAP = 2;

const MEESEVA_EMBLEM_SVG = `
<svg viewBox="0 0 180 96" xmlns="http://www.w3.org/2000/svg" aria-label="MeeSeva">
  <ellipse cx="90" cy="60" rx="68" ry="30" fill="#ffffff" stroke="#16a34a" stroke-width="5"/>
  <path d="M26 52 C38 30, 142 30, 154 52" fill="none" stroke="#f97316" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M24 68 C40 88, 140 88, 156 68" fill="none" stroke="#16a34a" stroke-width="5.5" stroke-linecap="round"/>
  <circle cx="90" cy="24" r="19" fill="#f97316" stroke="#ffffff" stroke-width="2"/>
  <circle cx="83" cy="19" r="3" fill="#431407"/>
  <circle cx="97" cy="19" r="3" fill="#431407"/>
  <path d="M79 28 Q90 38 101 28" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
  <text x="90" y="67" text-anchor="middle" font-family="Noto Sans Telugu, Gautami, Nirmala UI, sans-serif" font-size="27" font-weight="800" fill="#15803d">మీ సేవ</text>
  <text x="90" y="81" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="700" letter-spacing="0.4" fill="#ea580c">సులభంగా, వేగంగా</text>
</svg>`.trim();

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function lineMarkup(value: string, flexGrow = 1): string {
  return `<span style="flex:${flexGrow};min-width:50px;border-bottom:1.1px solid #111;padding:0 5px 2px;min-height:18px;font-size:12.5px;font-weight:700;color:#0f172a;display:inline-block;">${
    value ? esc(value) : "&nbsp;"
  }</span>`;
}

function checkMark(checked: boolean): string {
  return `<span style="display:inline-flex;width:13px;height:13px;border:1.3px solid #111;align-items:center;justify-content:center;font-size:10px;font-weight:800;margin-right:5px;line-height:1;">${
    checked ? "&#10003;" : ""
  }</span>`;
}

function buildPrintableBirthCertHtml(
  draft: BirthCertDraft,
  signatureUrl: string | null
): string {
  const courierLine =
    draft.wantCourier === "Yes"
      ? [
          draft.courierName.trim(),
          draft.courierAddress.trim(),
          draft.courierPinCode.trim() ? `PIN: ${draft.courierPinCode.trim()}` : "",
        ]
          .filter(Boolean)
          .join(", ")
      : "";

  const childDisplay =
    draft.childNameMode === "not_included"
      ? "NOT INCLUDED (SEPARATE FORM BY PARENTS)"
      : draft.childName.toUpperCase();

  const signatureHtml = signatureUrl
    ? `<img src="${signatureUrl}" alt="Applicant Signature" style="max-width:44mm;max-height:10mm;width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;background:transparent;border:none;outline:none;box-shadow:none;filter:none;" />`
    : `<div style="height:10mm;"></div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Application for Birth Certificate - MeeSeva</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #111; font-family: Arial, Helvetica, sans-serif; }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 12mm 16mm 14mm;
    margin: 0 auto;
    background: #fff;
    position: relative;
    page-break-after: always;
    overflow: hidden;
  }
  .page:last-child { page-break-after: auto; }
  .emblem { width: 132px; height: 70px; margin: 0 auto 4px; display: block; }
  .title { text-align: center; font-size: 19px; font-weight: 700; margin: 2px 0 2px; letter-spacing: 0.3px; }
  .subtitle { text-align: center; font-size: 16px; font-weight: 600; margin: 0 0 18px; }
  .row { display: flex; align-items: flex-end; gap: 8px; margin-bottom: 13px; font-size: 13.5px; }
  .lbl { font-weight: 500; white-space: nowrap; }
  .helper { font-size: 12.5px; line-height: 1.65; margin: 6px 0 11px; }
  .bottom-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; margin-top: 22px; }
  .sig-wrap { width: ${SIGNATURE_BOX_WIDTH}px; text-align: center; flex-shrink: 0; }
  .sig-stage { display: flex; align-items: flex-end; justify-content: center; height: 12mm; padding-bottom: 2px; overflow: hidden; }
  .sig-label { border-top: 1px solid #111; padding-top: 5px; font-size: 13px; font-weight: 600; }
</style>
</head>
<body>
  <!-- PAGE 1 -->
  <div class="page">
    <div class="emblem">${MEESEVA_EMBLEM_SVG}</div>
    <h1 class="title">APPLICATION FOR BIRTH CERTIFICATE</h1>
    <p class="subtitle">(Write in Capital Letters)</p>

    <div class="row" style="margin-bottom:16px;"><span class="lbl">CIRCLE/LOCALITY :</span>${lineMarkup(draft.circleLocality)}</div>
    <div class="row"><span class="lbl">1. Date of Birth :</span>${lineMarkup(draft.dateOfBirth)}</div>
    <div class="row"><span class="lbl">2. Sex :</span>${lineMarkup(draft.sex)}</div>
    <div class="row" style="margin-bottom:8px;"><span class="lbl">3. Child Name :</span>${lineMarkup(childDisplay)}</div>
    <p class="helper" style="padding-left:42px;margin:2px 0 6px;">${checkMark(draft.childNameMode === "included")}a) If Registered Mention the Child Name.</p>
    <p class="helper" style="padding-left:42px;margin:0 0 12px;">${checkMark(draft.childNameMode === "not_included")}b) If Child Name not included a separate form to be filled by the Father and Mother of the child :</p>

    <div class="row"><span class="lbl">4. Name of the Father :</span>${lineMarkup(draft.fatherName)}</div>
    <div class="row"><span class="lbl">5. Name of the Mother :</span>${lineMarkup(draft.motherName)}</div>
    <div class="row" style="margin-bottom:4px;"><span class="lbl">6. Place of Birth :</span></div>
    <p class="helper">(Tick the appropriate entry a, b, c below and give the name of the Hospital/institute or the Address of the House where the Birth took place. If other place gives location)</p>

    <div class="row"><span class="lbl">${checkMark(draft.placeOfBirthType === "a")}a) Hospital/Institution Name :</span>${lineMarkup(draft.hospitalName)}</div>
    <div class="row"><span class="lbl">${checkMark(draft.placeOfBirthType === "b")}b) House Address :</span>${lineMarkup(draft.houseAddress)}</div>
    <div class="row"><span class="lbl">${checkMark(draft.placeOfBirthType === "c")}c) Other place :</span>${lineMarkup(draft.otherPlace)}</div>

    <div class="row" style="margin-top:12px;"><span class="lbl">7. No. Of Copies Required :</span>${lineMarkup(draft.copiesRequired, 0.45)}<span style="flex:0.85;"></span></div>

    <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px;">
      <span class="lbl">8. a) Do you want the Birth Certificate by Courier-</span>
      <span class="lbl" style="display:inline-flex;align-items:center;gap:6px;">
        <span style="${draft.wantCourier === "Yes" ? "text-decoration:underline;font-weight:800;" : "opacity:0.55;"}">Yes</span>
        <span>/</span>
        <span style="${draft.wantCourier === "No" ? "text-decoration:underline;font-weight:800;" : "opacity:0.55;"}">No</span>
      </span>
    </div>
    <p class="helper" style="margin:0 0 12px;">b) If Yes give Name and Address with Pin Code</p>

    <div class="bottom-row">
      <div style="flex:1;">
        <div class="row" style="margin-bottom:28px;">
          <span class="lbl">Name &amp; address,</span>${lineMarkup(courierLine)}
        </div>
        <div class="row" style="margin-bottom:0;">
          <span class="lbl">Telephone No:</span>${lineMarkup(draft.telephoneNo, 0.85)}<span style="flex:0.35;"></span>
        </div>
      </div>
      <div class="sig-wrap">
        <div class="sig-stage">${signatureHtml}</div>
        <div class="sig-label">(Signature of the Applicant)</div>
      </div>
    </div>
  </div>

  <!-- PAGE 2 -->
  <div class="page">
    <h2 style="font-size:15px;font-weight:800;margin:10px 0 18px;">Documents Required :</h2>
    <p style="font-size:14px;padding-left:22px;margin:0 0 28px;">
      1. Application Form *( <strong>NOT MANDATORY FOR CITIZEN LOGIN</strong> )
    </p>
    <p style="font-size:13.5px;line-height:1.9;">
      Note:- Birth certificate will be issued subject to entry found Registered in BIRTH RECORDS- C&amp;DMA/PANCHYATS.
    </p>
  </div>
</body>
</html>`;
}

export function BirthCertPdfModal({
  open,
  initialDraft,
  user,
  uploadedDocs,
  onClose,
  onSaveDraft,
  onConfirmSubmit,
}: BirthCertPdfModalProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<BirthCertDraft>(initialDraft);
  const [editMode, setEditMode] = useState(false);
  const [sigMask, setSigMask] = useState<ExtractedSignatureMask | null>(null);
  const [cleanedSigUrl, setCleanedSigUrl] = useState<string | null>(null);
  const [sigStatus, setSigStatus] = useState<"none" | "processing" | "ready" | "non-image">("none");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setDraft(initialDraft);
    setEditMode(false);
  }, [open, initialDraft]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const process = async () => {
      const sigDoc = findSignatureDoc(uploadedDocs);
      if (!sigDoc) {
        setSigMask(null);
        setCleanedSigUrl(null);
        setSigStatus("none");
        return;
      }

      const isImage =
        sigDoc.mimeType.startsWith("image/") ||
        /\.(png|jpe?g|webp|gif|bmp)$/i.test(sigDoc.fileName);

      if (!isImage) {
        setSigMask(null);
        setCleanedSigUrl(null);
        setSigStatus("non-image");
        return;
      }

      setSigStatus("processing");
      let sourceUrl = sigDoc.dataUrl || sigDoc.fileUrl || "";
      let objectUrl: string | null = null;
      if (!sourceUrl && sigDoc.fileId) {
        const stored = await getUploadedFile(sigDoc.fileId);
        if (stored?.blob) {
          objectUrl = URL.createObjectURL(stored.blob);
          sourceUrl = objectUrl;
        }
      }
      if (!sourceUrl || cancelled) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        if (!cancelled) setSigStatus("none");
        return;
      }

      const mask = await extractSignatureMask(sourceUrl);
      if (objectUrl) URL.revokeObjectURL(objectUrl);

      if (!cancelled) {
        if (mask) {
          setSigMask(mask);
          setSigStatus("ready");
        } else {
          setSigMask(null);
          setCleanedSigUrl(null);
          setSigStatus("none");
        }
      }
    };

    void process();
    return () => {
      cancelled = true;
    };
  }, [open, uploadedDocs]);

  useEffect(() => {
    if (!sigMask) return;
    const url = renderSignatureFromMask(sigMask, draft.signatureInk ?? "black");
    setCleanedSigUrl(url || null);
  }, [sigMask, draft.signatureInk]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !editMode) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, editMode, onClose]);

  const verificationItems = useMemo(
    () => runBirthCertVerification(draft, user, uploadedDocs),
    [draft, user, uploadedDocs]
  );

  const mismatchCount = verificationItems.filter((i) => i.status === "mismatch").length;
  const warningCount = verificationItems.filter((i) => i.status === "warning").length;

  const setField = <K extends keyof BirthCertDraft>(key: K, value: BirthCertDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const courierCombined =
    draft.wantCourier === "Yes"
      ? [
          draft.courierName.trim(),
          draft.courierAddress.trim(),
          draft.courierPinCode.trim() ? `PIN: ${draft.courierPinCode.trim()}` : "",
        ]
          .filter(Boolean)
          .join(", ")
      : "";

  const handleToggleEditOrSave = () => {
    if (editMode) {
      onSaveDraft(draft);
      setEditMode(false);
    } else {
      setEditMode(true);
    }
  };

  const openPrintWindow = () => {
    const html = buildPrintableBirthCertHtml(draft, cleanedSigUrl);
    const win = window.open("", "_blank", "width=920,height=1020");
    if (!win) {
      window.print();
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    window.setTimeout(() => win.print(), 350);
  };

  if (!mounted || !open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Birth Certificate PDF Preview"
      className="ration-print-host fixed inset-0 z-[90] flex flex-col bg-slate-950/75 backdrop-blur-md"
    >
      {/* Top Preview Controls Bar */}
      <div className="shrink-0 border-b border-white/10 bg-slate-900/95 px-4 py-3 text-white shadow-lg no-print sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold sm:text-base">
              Review Birth Certificate PDF Before Dispatch
            </h2>
            <p className="text-[11px] text-slate-300 sm:text-xs">
              2-page locked C&amp;DMA / Panchayats Birth Certificate application. Edit inline if needed, then confirm submission.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleEditOrSave}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                editMode
                  ? "bg-emerald-500 text-white hover:bg-emerald-600"
                  : "border border-white/20 bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              {editMode ? (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Changes</span>
                </>
              ) : (
                <>
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={openPrintWindow}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3.5 py-2 text-xs font-bold text-sky-200 transition hover:bg-sky-500/30"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={openPrintWindow}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Form</span>
            </button>

            <button
              type="button"
              onClick={() => onConfirmSubmit(draft, cleanedSigUrl)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-lg transition hover:brightness-110"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Confirm &amp; Submit to Owner Queue</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Preview Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        {/* Verification Strip (outside A4 pages) */}
        <div className="mx-auto mb-5 max-w-[210mm] rounded-2xl border border-white/15 bg-slate-900/90 p-3.5 text-white shadow-xl no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Birth Certificate Verification Check
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              {mismatchCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-rose-300">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {mismatchCount} Mismatch{mismatchCount === 1 ? "" : "es"}
                </span>
              ) : warningCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {warningCount} Notice{warningCount === 1 ? "" : "s"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  All Checks Verified
                </span>
              )}
              {sigStatus === "ready" && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-300">
                  <span>Signature Cleaned</span>
                  <span
                    className="h-2 w-2 rounded-full ring-1 ring-white/50"
                    style={{
                      backgroundColor: SIGNATURE_INK_HEX[draft.signatureInk ?? "black"],
                    }}
                  />
                  <span>{draft.signatureInk === "blue" ? "Blue Ink" : "Black Ink"}</span>
                </span>
              )}
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {verificationItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border px-2.5 py-2 text-[11px] ${
                  item.status === "mismatch"
                    ? "border-rose-500/40 bg-rose-500/12 text-rose-100"
                    : item.status === "warning"
                      ? "border-amber-500/35 bg-amber-500/10 text-amber-100"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-100"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  {item.status === "verified" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : item.status === "warning" ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                  )}
                  <span>{item.label}</span>
                </div>
                <p className="mt-0.5 text-[10.5px] opacity-90">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Locked Exact 2-Page A4 Replica */}
        <div
          data-no-translate="true"
          className="mx-auto flex flex-col items-center gap-6 overflow-x-auto pb-8"
        >
          {/* ================= PAGE 1 ================= */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[16mm] pt-[12mm] pb-[14mm] font-sans text-[#111] shadow-2xl">
            <div
              className="mx-auto mb-1 h-[70px] w-[132px]"
              dangerouslySetInnerHTML={{ __html: MEESEVA_EMBLEM_SVG }}
            />
            <h1 className="text-center text-[19px] font-bold tracking-wide">
              APPLICATION FOR BIRTH CERTIFICATE
            </h1>
            <p className="mb-5 text-center text-[16px] font-semibold">
              (Write in Capital Letters)
            </p>

            <div className="mb-4 text-[13.5px]">
              <PdfLineField
                label="CIRCLE/LOCALITY "
                value={draft.circleLocality}
                editable={editMode}
                uppercase
                onChange={(v) => setField("circleLocality", v.toUpperCase())}
              />
            </div>

            <div className="space-y-3 text-[13.5px]">
              <PdfLineField
                label="1. Date of Birth "
                value={draft.dateOfBirth}
                editable={editMode}
                onChange={(v) => setField("dateOfBirth", v)}
              />
              <PdfLineField
                label="2. Sex "
                value={draft.sex}
                editable={editMode}
                onChange={(v) =>
                  setField(
                    "sex",
                    v === "Male" || v === "Female" || v === "Other" ? v : ""
                  )
                }
              />
              <PdfLineField
                label="3. Child Name "
                value={
                  draft.childNameMode === "not_included"
                    ? "NOT INCLUDED (SEPARATE FORM BY PARENTS)"
                    : draft.childName.toUpperCase()
                }
                editable={editMode && draft.childNameMode === "included"}
                uppercase
                onChange={(v) => setField("childName", v.toUpperCase())}
              />

              <div className="space-y-1.5 pl-10 text-[12.5px]">
                <button
                  type="button"
                  disabled={!editMode}
                  onClick={() => setField("childNameMode", "included")}
                  className={`flex items-center gap-2 text-left ${
                    editMode ? "cursor-pointer hover:underline" : "cursor-default"
                  }`}
                >
                  <span className="inline-flex h-[13px] w-[13px] shrink-0 items-center justify-center border border-[#111]">
                    {draft.childNameMode === "included" && (
                      <Check className="h-[10px] w-[10px] stroke-[3]" />
                    )}
                  </span>
                  <span>a) If Registered Mention the Child Name.</span>
                </button>
                <button
                  type="button"
                  disabled={!editMode}
                  onClick={() => setField("childNameMode", "not_included")}
                  className={`flex items-start gap-2 text-left ${
                    editMode ? "cursor-pointer hover:underline" : "cursor-default"
                  }`}
                >
                  <span className="mt-0.5 inline-flex h-[13px] w-[13px] shrink-0 items-center justify-center border border-[#111]">
                    {draft.childNameMode === "not_included" && (
                      <Check className="h-[10px] w-[10px] stroke-[3]" />
                    )}
                  </span>
                  <span>
                    b) If Child Name not included a separate form to be filled by the Father and
                    Mother of the child :
                  </span>
                </button>
              </div>

              <PdfLineField
                label="4. Name of the Father "
                value={draft.fatherName}
                editable={editMode}
                uppercase
                onChange={(v) => setField("fatherName", v.toUpperCase())}
              />
              <PdfLineField
                label="5. Name of the Mother "
                value={draft.motherName}
                editable={editMode}
                uppercase
                onChange={(v) => setField("motherName", v.toUpperCase())}
              />
            </div>

            <p className="mt-3.5 text-[13.5px] font-medium">6. Place of Birth :</p>
            <p className="mt-1.5 mb-2.5 text-[12.5px] leading-relaxed">
              (Tick the appropriate entry a, b, c below and give the name of the
              Hospital/institute or the Address of the House where the Birth took place. If
              other place gives location)
            </p>

            <div className="space-y-2.5 text-[13px]">
              {(
                [
                  { id: "a", label: "a) Hospital/Institution Name ", field: "hospitalName" as const },
                  { id: "b", label: "b) House Address ", field: "houseAddress" as const },
                  { id: "c", label: "c) Other place ", field: "otherPlace" as const },
                ] as const
              ).map((entry) => (
                <div key={entry.id} className="flex items-end gap-2">
                  <button
                    type="button"
                    disabled={!editMode}
                    onClick={() => setField("placeOfBirthType", entry.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap ${
                      editMode ? "cursor-pointer rounded px-0.5 hover:bg-sky-50" : "cursor-default"
                    }`}
                  >
                    <span className="inline-flex h-[13px] w-[13px] items-center justify-center border border-[#111]">
                      {draft.placeOfBirthType === entry.id && (
                        <Check className="h-[10px] w-[10px] stroke-[3]" />
                      )}
                    </span>
                    <span>{entry.label}:</span>
                  </button>
                  {editMode ? (
                    <input
                      type="text"
                      value={draft[entry.field]}
                      onChange={(e) => setField(entry.field, e.target.value.toUpperCase())}
                      className="min-w-[60px] flex-1 border-b border-dashed border-sky-600 bg-sky-50/75 px-1.5 pb-0.5 text-[12px] font-bold uppercase text-slate-900 focus:outline-none"
                    />
                  ) : (
                    <span className="min-h-[18px] min-w-[60px] flex-1 border-b border-[#111] px-1.5 pb-0.5 text-[12px] font-bold uppercase text-slate-900">
                      {draft[entry.field] || "\u00A0"}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-3.5 flex items-end text-[13.5px]">
              <PdfLineField
                label="7. No. Of Copies Required "
                value={draft.copiesRequired}
                editable={editMode}
                onChange={(v) =>
                  setField("copiesRequired", v.replace(/\D/g, "").slice(0, 2))
                }
                className="w-[46%]"
              />
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
              <span>8. a) Do you want the Birth Certificate by Courier-</span>
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!editMode}
                  onClick={() => setField("wantCourier", "Yes")}
                  className={`${
                    draft.wantCourier === "Yes"
                      ? "font-extrabold underline underline-offset-2"
                      : "opacity-60"
                  } ${editMode ? "cursor-pointer" : "cursor-default"}`}
                >
                  Yes
                </button>
                <span>/</span>
                <button
                  type="button"
                  disabled={!editMode}
                  onClick={() => setField("wantCourier", "No")}
                  className={`${
                    draft.wantCourier === "No"
                      ? "font-extrabold underline underline-offset-2"
                      : "opacity-60"
                  } ${editMode ? "cursor-pointer" : "cursor-default"}`}
                >
                  No
                </button>
              </span>
            </div>

            <p className="mt-2 text-[13px]">
              b) If Yes give Name and Address with Pin Code
            </p>

            {/* Bottom Name & address + Telephone + Right Signature */}
            <div className="mt-6 flex items-end justify-between gap-6">
              <div className="min-w-0 flex-1 space-y-6 text-[13px]">
                <PdfLineField
                  label="Name & address,"
                  value={courierCombined}
                  editable={editMode && draft.wantCourier === "Yes"}
                  uppercase
                  onChange={(v) => setField("courierAddress", v.toUpperCase())}
                />
                <PdfLineField
                  label="Telephone No"
                  value={draft.telephoneNo}
                  editable={editMode}
                  onChange={(v) =>
                    setField("telephoneNo", v.replace(/\D/g, "").slice(0, 10))
                  }
                  className="w-[78%]"
                />
              </div>

              <div
                className="shrink-0 text-center"
                style={{ width: `${SIGNATURE_BOX_WIDTH}px` }}
              >
                <div className="mb-1.5 flex items-center justify-center gap-1 no-print">
                  <span className="mr-1 text-[9.5px] font-bold uppercase tracking-wide text-slate-500">
                    Signature Ink:
                  </span>
                  {(
                    [
                      { id: "black", label: "Black Ink", color: SIGNATURE_INK_HEX.black },
                      { id: "blue", label: "Blue Ink", color: SIGNATURE_INK_HEX.blue },
                    ] as Array<{ id: SignatureInkColor; label: string; color: string }>
                  ).map((opt) => {
                    const active = (draft.signatureInk ?? "black") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setField("signatureInk", opt.id)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold transition ${
                          active
                            ? opt.id === "blue"
                              ? "border-[#0f3d91] bg-blue-50 text-[#0f3d91]"
                              : "border-[#111827] bg-slate-100 text-[#111827]"
                            : "border-slate-300 bg-white text-slate-500 hover:border-slate-400"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: opt.color }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className="flex w-full items-end justify-center overflow-hidden"
                  style={{
                    height: `${SIGNATURE_STAGE_HEIGHT}px`,
                    paddingBottom: `${SIGNATURE_BASELINE_GAP}px`,
                  }}
                >
                  {cleanedSigUrl ? (
                    <img
                      src={cleanedSigUrl}
                      alt="Applicant Signature"
                      className="block h-auto w-auto border-0 bg-transparent object-contain shadow-none outline-none"
                      style={{
                        maxWidth: `${SIGNATURE_MAX_WIDTH}px`,
                        maxHeight: `${SIGNATURE_MAX_HEIGHT}px`,
                      }}
                    />
                  ) : null}
                </div>
                <div className="border-t border-[#111] pt-1 text-[13px] font-semibold">
                  (Signature of the Applicant)
                </div>
              </div>
            </div>
          </article>

          {/* ================= PAGE 2 ================= */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[16mm] pt-[14mm] pb-[14mm] font-sans text-[#111] shadow-2xl">
            <h2 className="mb-5 text-[15px] font-extrabold">Documents Required :</h2>
            <p className="mb-7 pl-6 text-[14px]">
              1. Application Form *( <strong>NOT MANDATORY FOR CITIZEN LOGIN</strong> )
            </p>
            <p className="text-[13.5px] leading-loose">
              Note:- Birth certificate will be issued subject to entry found Registered in{" "}
              <strong>BIRTH RECORDS- C&amp;DMA/PANCHYATS</strong>.
            </p>
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}

function PdfLineField({
  label,
  value,
  editable,
  onChange,
  uppercase = false,
  className = "w-full",
}: {
  label: string;
  value: string;
  editable: boolean;
  onChange: (next: string) => void;
  uppercase?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex items-end gap-2 ${className}`}>
      <span className="shrink-0 whitespace-nowrap">{label}:</span>
      {editable ? (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`min-w-[40px] flex-1 border-b border-dashed border-sky-600 bg-sky-50/75 px-1.5 pb-0.5 text-[12px] font-bold text-slate-900 focus:outline-none ${
            uppercase ? "uppercase" : ""
          }`}
        />
      ) : (
        <span
          className={`min-h-[18px] min-w-[40px] flex-1 border-b border-[#111] px-1.5 pb-0.5 text-[12px] font-bold text-slate-900 ${
            uppercase ? "uppercase" : ""
          }`}
        >
          {value || "\u00A0"}
        </span>
      )}
    </div>
  );
}
