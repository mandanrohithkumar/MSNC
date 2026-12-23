"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Pencil,
  Printer,
  Save,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { getUploadedFile } from "@/lib/file-storage";
import {
  runMissingDocVerification,
  type MissingDocDraft,
} from "@/lib/missing-doc-form";
import { findSignatureDoc } from "@/lib/ration-card-form";
import {
  SIGNATURE_INK_HEX,
  extractSignatureMask,
  renderSignatureFromMask,
  type ExtractedSignatureMask,
  type SignatureInkColor,
} from "@/lib/signature-cleanup";
import type { UploadedFileRef, UserAccount } from "@/lib/types";

interface MissingDocPdfModalProps {
  open: boolean;
  initialDraft: MissingDocDraft;
  user: UserAccount | null;
  uploadedDocs: UploadedFileRef[];
  onClose: () => void;
  onSaveDraft: (draft: MissingDocDraft) => void;
  onConfirmSubmit: (draft: MissingDocDraft, cleanedSignatureDataUrl: string | null) => void;
}

const SIGNATURE_BOX_WIDTH = 210;
const SIGNATURE_MAX_WIDTH = 164;
const SIGNATURE_MAX_HEIGHT = 38;
const SIGNATURE_STAGE_HEIGHT = 44;
const SIGNATURE_BASELINE_GAP = 2;

const MEESEVA_EMBLEM_SVG = `
<svg viewBox="0 0 180 102" xmlns="http://www.w3.org/2000/svg" aria-label="MeeSeva">
  <ellipse cx="90" cy="65" rx="68" ry="30" fill="#ffffff" stroke="#16a34a" stroke-width="5"/>
  <path d="M26 57 C38 35, 142 35, 154 57" fill="none" stroke="#f97316" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M24 73 C40 93, 140 93, 156 73" fill="none" stroke="#16a34a" stroke-width="5.5" stroke-linecap="round"/>
  <circle cx="72" cy="27" r="14" fill="#f97316" stroke="#ffffff" stroke-width="1.8"/>
  <circle cx="67" cy="23.5" r="2.2" fill="#431407"/>
  <circle cx="77" cy="23.5" r="2.2" fill="#431407"/>
  <path d="M64 30 Q72 37 80 30" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="101" cy="21" r="16" fill="#ecfdf5" stroke="#15803d" stroke-width="2.2"/>
  <circle cx="101" cy="21" r="10.5" fill="none" stroke="#15803d" stroke-width="1.2" stroke-dasharray="2 1.5"/>
  <text x="101" y="24" text-anchor="middle" font-family="Arial, sans-serif" font-size="7" font-weight="800" fill="#15803d">TG</text>
  <text x="90" y="72" text-anchor="middle" font-family="Noto Sans Telugu, Gautami, Nirmala UI, sans-serif" font-size="27" font-weight="800" fill="#15803d">మీ సేవ</text>
  <text x="90" y="86" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="700" letter-spacing="0.4" fill="#ea580c">సులభంగా, వేగంగా</text>
</svg>`.trim();

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function lineMarkup(value: string): string {
  return `<span style="flex:1;min-width:44px;border-bottom:1px solid #111;padding:0 4px 2px;min-height:17px;font-size:11.5px;font-weight:700;color:#0f172a;display:inline-block;">${
    value ? esc(value) : "&nbsp;"
  }</span>`;
}

function buildPrintableMissingDocHtml(
  draft: MissingDocDraft,
  signatureUrl: string | null
): string {
  const signatureHtml = signatureUrl
    ? `<img src="${signatureUrl}" alt="Applicant Signature" style="max-width:44mm;max-height:10mm;width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;background:transparent;border:none;outline:none;box-shadow:none;filter:none;" />`
    : `<div style="height:10mm;"></div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Application for Missing / Lost Documents / Articles - MeeSeva</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #111; font-family: Arial, Helvetica, sans-serif; }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 8mm 10mm 10mm;
    margin: 0 auto;
    background: #fff;
    position: relative;
    overflow: hidden;
  }
  .emblem { width: 146px; height: 84px; margin: 0 auto 4px; display: block; }
  .frame {
    border: 1.1px solid #111;
    padding: 14px 20px 20px;
    min-height: 252mm;
    position: relative;
  }
  .title { text-align: center; font-size: 13.5px; font-weight: 800; letter-spacing: 0.25px; margin: 0 0 18px; }
  .sec-title { font-size: 12.5px; font-weight: 800; margin: 16px 0 12px; }
  .row { display: flex; align-items: flex-end; gap: 6px; margin-bottom: 13px; font-size: 11.5px; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 13px; font-size: 11.5px; }
  .two-col .row { margin-bottom: 0; }
  .lbl { white-space: nowrap; font-weight: 500; color: #111; }
  .sig-block { position: absolute; right: 20px; bottom: 20px; width: ${SIGNATURE_BOX_WIDTH}px; text-align: center; }
  .sig-stage { display: flex; align-items: flex-end; justify-content: center; height: 12mm; padding-bottom: 2px; overflow: hidden; }
  .sig-line { border-top: 1px solid #111; padding-top: 4px; font-size: 11px; font-weight: 700; }
  .meta-note { position: absolute; left: 20px; bottom: 20px; font-size: 9.5px; color: #475569; max-width: 60%; line-height: 1.4; }
</style>
</head>
<body>
  <div class="page">
    <div class="emblem">${MEESEVA_EMBLEM_SVG}</div>
    <div class="frame">
      <h1 class="title">APPLICATION FOR MISSING / LOST DOCUMENTS / ARTICLES</h1>

      <h2 class="sec-title" style="margin-top:0;">Applicant&apos;s Detail</h2>
      <div class="row"><span class="lbl">Name :</span>${lineMarkup(draft.firstName)}</div>
      <div class="row"><span class="lbl">Surname :</span>${lineMarkup(draft.surname)}</div>
      <div class="row"><span class="lbl">Gender :</span>${lineMarkup(draft.gender)}</div>
      <div class="row"><span class="lbl">Age :</span>${lineMarkup(draft.age)}</div>
      <div class="row"><span class="lbl">Occupation :</span>${lineMarkup(draft.occupation)}</div>

      <h2 class="sec-title">Father/Mother/Spouse Details</h2>
      <div class="row"><span class="lbl">Relationship With Applicant :</span>${lineMarkup(draft.relationship)}</div>
      <div class="row"><span class="lbl">Relative&apos;s Last Name :</span>${lineMarkup(draft.relativeLastName)}</div>
      <div class="row"><span class="lbl">Relative&apos;s First Name :</span>${lineMarkup(draft.relativeFirstName)}</div>

      <h2 class="sec-title">Address and Contact Details</h2>
      <div class="two-col">
        <div class="row"><span class="lbl">Address Line 1 :</span>${lineMarkup(draft.addressLine1)}</div>
        <div class="row"><span class="lbl">Address Line 2 :</span>${lineMarkup(draft.addressLine2)}</div>
      </div>
      <div class="two-col">
        <div class="row"><span class="lbl">State/UT :</span>${lineMarkup(draft.stateUt)}</div>
        <div class="row"><span class="lbl">District :</span>${lineMarkup(draft.district)}</div>
      </div>
      <div class="two-col">
        <div class="row"><span class="lbl">City :</span>${lineMarkup(draft.city)}</div>
        <div class="row"><span class="lbl">Pin Code :</span>${lineMarkup(draft.pinCode)}</div>
      </div>
      <div class="row"><span class="lbl">Email Address(If any) :</span>${lineMarkup(draft.email)}</div>
      <div class="row"><span class="lbl">Contact Number :</span>${lineMarkup(draft.contactNumber)}</div>

      <h2 class="sec-title">Service Details</h2>
      <div class="row"><span class="lbl">Missing/ Lost Document/ Article :</span>${lineMarkup(draft.missingItem)}</div>
      <div class="row"><span class="lbl">District/Commissionerate :</span>${lineMarkup(draft.districtCommissionerate)}</div>
      <div class="row"><span class="lbl">Police Station Jurisdiction Known :</span>${lineMarkup(draft.policeStation)}</div>
      <div class="row"><span class="lbl">Service Fee :</span>${lineMarkup(draft.serviceFee)}</div>
      <div class="row"><span class="lbl">Reason for missing document/article :</span>${lineMarkup(draft.reason)}</div>
      <div class="row"><span class="lbl">Nearest Landmark/ Area Description :</span>${lineMarkup(draft.nearestLandmark)}</div>

      <div class="meta-note">
        ${draft.aadhaarMasked ? `Applicant UID (Redacted): <strong>${esc(draft.aadhaarMasked)}</strong><br/>` : ""}
        Official form has no separate enclosure checklist. Reference proofs submitted via portal queue if attached.
      </div>

      <div class="sig-block">
        <div class="sig-stage">${signatureHtml}</div>
        <div class="sig-line">Applicant&apos;s Signature</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function MissingDocPdfModal({
  open,
  initialDraft,
  user,
  uploadedDocs,
  onClose,
  onSaveDraft,
  onConfirmSubmit,
}: MissingDocPdfModalProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<MissingDocDraft>(initialDraft);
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
    () => runMissingDocVerification(draft, user, uploadedDocs),
    [draft, user, uploadedDocs]
  );

  const mismatchCount = verificationItems.filter((i) => i.status === "mismatch").length;
  const warningCount = verificationItems.filter((i) => i.status === "warning").length;

  const setField = <K extends keyof MissingDocDraft>(key: K, value: MissingDocDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleToggleEditOrSave = () => {
    if (editMode) {
      onSaveDraft(draft);
      setEditMode(false);
    } else {
      setEditMode(true);
    }
  };

  const openPrintWindow = () => {
    const html = buildPrintableMissingDocHtml(draft, cleanedSigUrl);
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
      aria-label="Missing Document File PDF Preview"
      className="ration-print-host fixed inset-0 z-[90] flex flex-col bg-slate-950/75 backdrop-blur-md"
    >
      {/* Top Preview Controls Bar */}
      <div className="shrink-0 border-b border-white/10 bg-slate-900/95 px-4 py-3 text-white shadow-lg no-print sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold sm:text-base">
              Review Missing Document File PDF Before Dispatch
            </h2>
            <p className="text-[11px] text-slate-300 sm:text-xs">
              Verify applicant, relative, address, and police station details, edit inline if needed, then confirm submission.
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

      {/* Scrollable Preview Area */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        {/* Verification Strip (outside A4 page) */}
        <div className="mx-auto mb-5 max-w-[210mm] rounded-2xl border border-white/15 bg-slate-900/90 p-3.5 text-white shadow-xl no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Missing Document File Verification Check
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

        {/* Locked Exact 1-Page A4 Replica */}
        <div
          data-no-translate="true"
          className="mx-auto flex flex-col items-center overflow-x-auto pb-8"
        >
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[10mm] pt-[8mm] pb-[10mm] font-sans text-[#111] shadow-2xl">
            <div
              className="mx-auto mb-1 h-[84px] w-[146px]"
              dangerouslySetInnerHTML={{ __html: MEESEVA_EMBLEM_SVG }}
            />

            <div className="relative min-h-[252mm] border border-[#111] px-5 pt-4 pb-6">
              <h1 className="mb-5 text-center text-[13.5px] font-extrabold tracking-wide">
                APPLICATION FOR MISSING / LOST DOCUMENTS / ARTICLES
              </h1>

              {/* Applicant's Detail */}
              <h2 className="mb-3 text-[12.5px] font-extrabold">Applicant&apos;s Detail</h2>
              <div className="space-y-3 text-[11.5px]">
                <PdfLineField
                  label="Name"
                  value={draft.firstName}
                  editable={editMode}
                  onChange={(v) => setField("firstName", v)}
                />
                <PdfLineField
                  label="Surname"
                  value={draft.surname}
                  editable={editMode}
                  onChange={(v) => setField("surname", v)}
                />
                <PdfLineField
                  label="Gender"
                  value={draft.gender}
                  editable={editMode}
                  onChange={(v) =>
                    setField(
                      "gender",
                      v === "Male" || v === "Female" || v === "Other" ? v : ""
                    )
                  }
                />
                <PdfLineField
                  label="Age"
                  value={draft.age}
                  editable={editMode}
                  onChange={(v) => setField("age", v.replace(/\D/g, "").slice(0, 3))}
                />
                <PdfLineField
                  label="Occupation"
                  value={draft.occupation}
                  editable={editMode}
                  onChange={(v) => setField("occupation", v)}
                />
              </div>

              {/* Father/Mother/Spouse Details */}
              <h2 className="mt-5 mb-3 text-[12.5px] font-extrabold">
                Father/Mother/Spouse Details
              </h2>
              <div className="space-y-3 text-[11.5px]">
                <PdfLineField
                  label="Relationship With Applicant"
                  value={draft.relationship}
                  editable={editMode}
                  onChange={(v) =>
                    setField(
                      "relationship",
                      v === "Father" || v === "Mother" || v === "Spouse" ? v : ""
                    )
                  }
                />
                <PdfLineField
                  label="Relative's Last Name"
                  value={draft.relativeLastName}
                  editable={editMode}
                  onChange={(v) => setField("relativeLastName", v)}
                />
                <PdfLineField
                  label="Relative's First Name"
                  value={draft.relativeFirstName}
                  editable={editMode}
                  onChange={(v) => setField("relativeFirstName", v)}
                />
              </div>

              {/* Address and Contact Details */}
              <h2 className="mt-5 mb-3 text-[12.5px] font-extrabold">
                Address and Contact Details
              </h2>
              <div className="space-y-3 text-[11.5px]">
                <div className="grid grid-cols-2 gap-3.5">
                  <PdfLineField
                    label="Address Line 1"
                    value={draft.addressLine1}
                    editable={editMode}
                    onChange={(v) => setField("addressLine1", v)}
                  />
                  <PdfLineField
                    label="Address Line 2"
                    value={draft.addressLine2}
                    editable={editMode}
                    onChange={(v) => setField("addressLine2", v)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <PdfLineField
                    label="State/UT"
                    value={draft.stateUt}
                    editable={editMode}
                    onChange={(v) => setField("stateUt", v)}
                  />
                  <PdfLineField
                    label="District"
                    value={draft.district}
                    editable={editMode}
                    onChange={(v) => setField("district", v)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <PdfLineField
                    label="City"
                    value={draft.city}
                    editable={editMode}
                    onChange={(v) => setField("city", v)}
                  />
                  <PdfLineField
                    label="Pin Code"
                    value={draft.pinCode}
                    editable={editMode}
                    onChange={(v) =>
                      setField("pinCode", v.replace(/\D/g, "").slice(0, 6))
                    }
                  />
                </div>

                <PdfLineField
                  label="Email Address(If any)"
                  value={draft.email}
                  editable={editMode}
                  onChange={(v) => setField("email", v)}
                />
                <PdfLineField
                  label="Contact Number"
                  value={draft.contactNumber}
                  editable={editMode}
                  onChange={(v) =>
                    setField("contactNumber", v.replace(/\D/g, "").slice(0, 10))
                  }
                />
              </div>

              {/* Service Details */}
              <h2 className="mt-5 mb-3 text-[12.5px] font-extrabold">Service Details</h2>
              <div className="space-y-3 text-[11.5px]">
                <PdfLineField
                  label="Missing/ Lost Document/ Article"
                  value={draft.missingItem}
                  editable={editMode}
                  onChange={(v) => setField("missingItem", v)}
                />
                <PdfLineField
                  label="District/Commissionerate"
                  value={draft.districtCommissionerate}
                  editable={editMode}
                  onChange={(v) => setField("districtCommissionerate", v)}
                />
                <PdfLineField
                  label="Police Station Jurisdiction Known"
                  value={draft.policeStation}
                  editable={editMode}
                  onChange={(v) => setField("policeStation", v)}
                />
                <PdfLineField
                  label="Service Fee"
                  value={draft.serviceFee}
                  editable={editMode}
                  onChange={(v) => setField("serviceFee", v)}
                />
                <PdfLineField
                  label="Reason for missing document/article"
                  value={draft.reason}
                  editable={editMode}
                  onChange={(v) => setField("reason", v)}
                />
                <PdfLineField
                  label="Nearest Landmark/ Area Description"
                  value={draft.nearestLandmark}
                  editable={editMode}
                  onChange={(v) => setField("nearestLandmark", v)}
                />
              </div>

              {/* Footer metadata note */}
              <p className="absolute bottom-5 left-5 max-w-[58%] text-[9.5px] leading-snug text-slate-600">
                {draft.aadhaarMasked && (
                  <>
                    Applicant UID (Redacted):{" "}
                    <strong className="font-mono text-slate-800">
                      {draft.aadhaarMasked}
                    </strong>
                    <br />
                  </>
                )}
                Official form has no separate enclosure checklist. Optional reference copies
                attached in the portal are routed with this submission.
              </p>

              {/* Compact Natural-Scaled Signature Block */}
              <div
                className="absolute right-5 bottom-5 text-center"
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
                <div className="border-t border-[#111] pt-1 text-[11px] font-bold">
                  Applicant&apos;s Signature
                </div>
              </div>
            </div>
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
}: {
  label: string;
  value: string;
  editable: boolean;
  onChange: (next: string) => void;
}) {
  return (
    <div className="flex items-end gap-1.5">
      <span className="shrink-0 font-normal whitespace-nowrap text-[#111]">{label} :</span>
      {editable ? (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-[40px] flex-1 border-b border-dashed border-sky-600 bg-sky-50/75 px-1.5 pb-0.5 text-[11.5px] font-bold text-slate-900 focus:outline-none"
        />
      ) : (
        <span className="min-h-[17px] min-w-[40px] flex-1 border-b border-[#111] px-1.5 pb-0.5 text-[11.5px] font-bold text-slate-900">
          {value || "\u00A0"}
        </span>
      )}
    </div>
  );
}
