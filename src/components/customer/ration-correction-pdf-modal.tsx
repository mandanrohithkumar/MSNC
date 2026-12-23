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
import { getUploadedFile } from "@/lib/file-storage";
import { findSignatureDoc } from "@/lib/ration-card-form";
import {
  maskAadhaarRedacted,
  runRationCorrectionVerification,
  type CorrectionAddMemberRow,
  type CorrectionGasCompany,
  type CorrectionGasStatus,
  type CorrectionModifyMemberRow,
  type CorrectionSocialStatus,
  type RationCorrectionDraft,
} from "@/lib/ration-correction-form";
import {
  SIGNATURE_INK_HEX,
  extractSignatureMask,
  renderSignatureFromMask,
  type ExtractedSignatureMask,
  type SignatureInkColor,
} from "@/lib/signature-cleanup";
import type { UploadedFileRef, UserAccount } from "@/lib/types";

interface RationCorrectionPdfModalProps {
  open: boolean;
  initialDraft: RationCorrectionDraft;
  user: UserAccount | null;
  uploadedDocs: UploadedFileRef[];
  onClose: () => void;
  onSaveDraft: (draft: RationCorrectionDraft) => void;
  onConfirmSubmit: (draft: RationCorrectionDraft, cleanedSignatureDataUrl: string | null) => void;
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
  <text x="90" y="81" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="700" letter-spacing="0.4" fill="#ea580c">సులభతర... వేగవంతం...</text>
</svg>`.trim();

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function checkboxMarkup(checked: boolean, label: string): string {
  return `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px;white-space:nowrap;">
    <span style="display:inline-flex;width:11px;height:11px;border:1.3px solid #111;align-items:center;justify-content:center;font-size:9px;font-weight:700;line-height:1;">${
      checked ? "&#10003;" : ""
    }</span>
    <span>${esc(label)}</span>
  </span>`;
}

function lineMarkup(value: string, flexGrow = 1): string {
  return `<span style="flex:${flexGrow};min-width:40px;border-bottom:1.1px solid #111;padding:0 4px 1px;min-height:15px;font-size:11px;font-weight:600;color:#0f172a;display:inline-block;">${
    value ? esc(value) : "&nbsp;"
  }</span>`;
}

function buildPrintableCorrectionHtml(
  draft: RationCorrectionDraft,
  signatureUrl: string | null
): string {
  const modifyRowsHtml = draft.modifyMembers
    .map(
      (m) => `<tr>
        <td>${esc(m.name)}</td>
        <td>${esc(m.age)}</td>
        <td>${esc(m.gender)}</td>
        <td>${esc(m.relationWithHead)}</td>
      </tr>`
    )
    .join("");

  const addRows1Html = draft.addMembers
    .map(
      (m) => `<tr>
        <td>${esc(m.aadhaarNo ? maskAadhaarRedacted(m.aadhaarNo) : "")}</td>
        <td>${esc(m.eid)}</td>
        <td>${esc(m.memberName)}</td>
        <td>${esc(m.srdhStatus)}</td>
      </tr>`
    )
    .join("");

  const addRows2Html = draft.addMembers
    .map(
      (m) => `<tr>
        <td>${esc(m.nameAsPerAadhaar)}</td>
        <td>${esc(m.age)}</td>
        <td>${esc(m.gender)}</td>
      </tr>`
    )
    .join("");

  const signatureHtml = signatureUrl
    ? `<img src="${signatureUrl}" alt="Applicant Signature" style="max-width:44mm;max-height:10mm;width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;background:transparent;border:none;outline:none;box-shadow:none;filter:none;" />`
    : `<div style="height:10mm;"></div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Corrections in Food Security Card - MeeSeva</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #111; font-family: "Times New Roman", Calibri, Arial, sans-serif; }
  .page {
    width: 210mm;
    min-height: 297mm;
    height: 297mm;
    padding: 13mm 18mm;
    margin: 0 auto;
    background: #fff;
    position: relative;
    page-break-after: always;
    overflow: hidden;
  }
  .page:last-child { page-break-after: auto; }
  .emblem { width: 128px; height: 68px; margin: 0 auto 2px; display: block; }
  .doc-title { text-align: center; font-size: 16px; font-weight: 800; text-decoration: underline; margin: 2px 0 18px; letter-spacing: 0.2px; }
  .sec-title { font-size: 13.5px; font-weight: 800; text-decoration: underline; margin: 16px 0 10px; }
  .row { display: flex; align-items: flex-end; gap: 6px; margin-bottom: 12px; font-size: 11.5px; }
  .lbl { font-weight: 700; white-space: nowrap; }
  .star { color: #dc2626; }
  table.grid { width: 100%; border-collapse: collapse; margin-top: 8px; table-layout: fixed; }
  table.grid th, table.grid td { border: 1px solid #111; padding: 6px; font-size: 10.5px; vertical-align: middle; word-wrap: break-word; }
  table.grid th { font-weight: 700; text-align: left; }
  table.grid.center th { text-align: center; }
  table.grid td { height: 34px; font-weight: 600; }
  .note-red { color: #dc2626; font-weight: 700; font-size: 10px; margin: 6px 0 12px; }
  .doc-list { margin: 0; padding-left: 22px; font-size: 12px; font-weight: 700; line-height: 1.75; }
  .sig-wrap { position: absolute; right: 22mm; top: 96mm; width: ${SIGNATURE_BOX_WIDTH}px; text-align: center; }
  .sig-stage { display: flex; align-items: flex-end; justify-content: center; height: 12mm; padding-bottom: 2px; width: 100%; overflow: hidden; }
  .sig-label { border-top: 1px solid #111; padding-top: 4px; font-size: 12.5px; font-weight: 800; color: #111; }
</style>
</head>
<body>
  <!-- PAGE 1 -->
  <div class="page">
    <div class="emblem">${MEESEVA_EMBLEM_SVG}</div>
    <h1 class="doc-title">CORRECTIONS IN FOOD SECURITY CARD</h1>

    <div class="sec-title">Request Details</div>
    <div class="row" style="margin-top:20px;">
      <span class="lbl">FSC No<span class="star">*</span>:</span>${lineMarkup(draft.fscNo, 0.7)}<span style="flex:0.5;"></span>
    </div>

    <div class="sec-title" style="margin-top:24px;">Please check the below modifications if required<span class="star">*</span>:</div>
    <div class="row" style="align-items:center;margin-top:8px;">
      ${checkboxMarkup(draft.modAddressChange, "Address Change")}
      ${checkboxMarkup(draft.modMemberModification, "Member Details Modifications")}
      ${checkboxMarkup(draft.modMemberAddition, "Member Addition")}
    </div>

    <div class="sec-title" style="margin-top:22px;">Applicant Details:</div>
    <div class="row">
      <span class="lbl">District<span class="star">*</span>:</span>${lineMarkup(draft.district, 1)}
      <span class="lbl" style="margin-left:10px;">Mandal<span class="star">*</span>:</span>${lineMarkup(draft.mandal, 1)}
    </div>
    <div class="row">
      <span class="lbl">Village/Ward<span class="star">*</span>:</span>${lineMarkup(draft.villageWard, 0.6)}<span style="flex:0.8;"></span>
    </div>

    <div class="sec-title" style="margin-top:22px;">FSC Information (As per Existing Records):</div>
    <div class="row">
      <span class="lbl">SKS Form:</span>${lineMarkup(draft.sksForm, 0.9)}
      <span class="lbl" style="margin-left:10px;">Mobile Number<span class="star">*</span>:</span>${lineMarkup(draft.mobileNumber, 1)}
    </div>
    <div class="row">
      <span class="lbl">House Number<span class="star">*</span>:</span>${lineMarkup(draft.houseNumber, 0.6)}
      <span class="lbl" style="margin-left:10px;">Locality/Landmark/colony<span class="star">*</span>:</span>${lineMarkup(draft.localityLandmark, 1.3)}
    </div>
    <div class="row" style="align-items:center;">
      <span class="lbl">Religion<span class="star">*</span>:</span>${lineMarkup(draft.religion, 0.75)}
      <span class="lbl" style="margin-left:10px;">Social Status<span class="star">*</span>:</span>
      ${checkboxMarkup(draft.socialStatus === "General", "General")}
      ${checkboxMarkup(draft.socialStatus === "BC", "BC")}
      ${checkboxMarkup(draft.socialStatus === "SC", "SC")}
      ${checkboxMarkup(draft.socialStatus === "ST", "ST")}
      ${checkboxMarkup(draft.socialStatus === "OTHERS", "OTHERS")}
    </div>
    <div class="row">
      <span class="lbl">HOF Father / Spouse Name<span class="star">*</span>:</span>${lineMarkup(draft.hofFatherSpouseName, 0.6)}<span style="flex:0.7;"></span>
    </div>

    <div class="sec-title" style="margin-top:24px;">&nbsp;For Address Change</div>
    <div class="row" style="align-items:center;">
      <span class="lbl">If Gas Connection is available:</span>
      ${checkboxMarkup(draft.hasGasConnection === "YES", "YES")}
      ${checkboxMarkup(draft.hasGasConnection === "NO", "NO")}
      <span class="lbl">IF YES</span>
    </div>
    <div class="row" style="align-items:center;">
      <span class="lbl">Gas Connection Status<span class="star">*</span>:</span>
      ${checkboxMarkup(draft.gasStatus === "Deepam", "Deepam")}
      ${checkboxMarkup(draft.gasStatus === "Double", "Double")}
      ${checkboxMarkup(draft.gasStatus === "No Cylinder", "No Cylinder")}
      ${checkboxMarkup(draft.gasStatus === "Single", "Single")}
    </div>
    <div class="row" style="align-items:center;">
      <span class="lbl">Gas Company Name<span class="star">*</span>:</span>
      ${checkboxMarkup(draft.gasCompany === "BPCL", "BPCL")}
      ${checkboxMarkup(draft.gasCompany === "HPCL", "HPCL")}
      ${checkboxMarkup(draft.gasCompany === "IBP", "IBP")}
      ${checkboxMarkup(draft.gasCompany === "IOCL", "IOCL")}
      ${checkboxMarkup(draft.gasCompany === "NA", "NA")}
    </div>
    <div class="row"><span class="lbl">Consumer No<span class="star">*</span>:</span>${lineMarkup(draft.consumerNo)}</div>
    <div class="row"><span class="lbl">Gas Agency Name<span class="star">*</span>:</span>${lineMarkup(draft.gasAgencyName)}</div>
    <div class="row" style="align-items:center;">
      <span class="lbl">Wish to Change FP Shop No :</span>
      ${checkboxMarkup(draft.changeFpShop === "YES", "YES")}
      ${checkboxMarkup(draft.changeFpShop === "NO", "NO")}
      <span class="lbl">IF YES</span>
    </div>
    <div class="row">
      <span class="lbl">Mandal to be changed<span class="star">*</span>:</span>${lineMarkup(draft.mandalToBeChanged, 1)}
      <span class="lbl" style="margin-left:10px;">F.P Shop No<span class="star">*</span>:</span>${lineMarkup(draft.fpShopNo, 0.9)}
    </div>
  </div>

  <!-- PAGE 2 -->
  <div class="page">
    <div class="emblem">${MEESEVA_EMBLEM_SVG}</div>

    <div class="sec-title">&nbsp;For Member Details Modifications</div>
    <p style="font-size:10.5px;font-weight:700;margin:0 0 12px;">Enter Need to modify member details as below (here we can modify only Member name, Age, Gender, Relation with Head)</p>
    <table class="grid">
      <thead>
        <tr>
          <th style="width:34%;">Member Name</th>
          <th style="width:10%;">Age</th>
          <th style="width:16%;">Gender</th>
          <th style="width:40%;">Relation with Head</th>
        </tr>
      </thead>
      <tbody>${modifyRowsHtml}</tbody>
    </table>

    <div class="sec-title" style="margin-top:26px;">For member addition</div>
    <table class="grid center">
      <thead>
        <tr>
          <th style="width:27%;text-align:left;">AADHAAR NO.</th>
          <th style="width:24%;">EID</th>
          <th style="width:31%;">MEMBER NAME</th>
          <th style="width:18%;">SRDH STATUS</th>
        </tr>
      </thead>
      <tbody>${addRows1Html}</tbody>
    </table>

    <table class="grid center" style="margin-top:22px;">
      <thead>
        <tr>
          <th style="width:52%;">MEMBER NAME AS PER AADHAAR</th>
          <th style="width:16%;">AGE</th>
          <th style="width:32%;">GENDER</th>
        </tr>
      </thead>
      <tbody>${addRows2Html}</tbody>
    </table>

    <div class="sec-title" style="margin-top:36px;">Informant Details:</div>
    <div class="row" style="align-items:center;">
      <span class="lbl">Informant Name<span class="star">*</span>:</span>${lineMarkup(draft.informantName, 1)}
      <span class="lbl" style="margin-left:12px;">Delivery Type<span class="star">*</span>:</span>
      ${checkboxMarkup(draft.deliveryTypeManual, "Manual")}
      <span style="flex:0.4;"></span>
    </div>
    <div class="row">
      <span class="lbl">Address Proof Document<span class="star">*</span>:</span>${lineMarkup(draft.addressProofDocument, 0.8)}<span style="flex:0.5;"></span>
    </div>
  </div>

  <!-- PAGE 3 -->
  <div class="page">
    <div class="emblem">${MEESEVA_EMBLEM_SVG}</div>

    <div class="sec-title">Documents List:</div>
    <p class="note-red">(NOTE: 1.Total size of Upload Document should not exceed 3 MB.2. All Upload Documents should be in PDF Format Only)</p>
    <ol class="doc-list">
      <li>Application Form<span class="star">*</span></li>
      <li>Proof for address change/card transfer ( for address change modification) <span class="star">*</span></li>
      <li>Proof for member modification ( for member details modification) <span class="star">*</span></li>
      <li>Proof for card type change ( for card Type change modification) <span class="star">*</span></li>
      <li>Proof for Member addition ( for Member addition modification) <span class="star">*</span></li>
    </ol>

    <div class="sig-wrap">
      <div class="sig-stage">${signatureHtml}</div>
      <div class="sig-label">Applicant&rsquo;s Signature</div>
    </div>
  </div>
</body>
</html>`;
}

export function RationCorrectionPdfModal({
  open,
  initialDraft,
  user,
  uploadedDocs,
  onClose,
  onSaveDraft,
  onConfirmSubmit,
}: RationCorrectionPdfModalProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<RationCorrectionDraft>(initialDraft);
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

  // Extract clean transparent ink mask once per uploaded signature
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
    () => runRationCorrectionVerification(draft, user, uploadedDocs),
    [draft, user, uploadedDocs]
  );

  const mismatchCount = verificationItems.filter((i) => i.status === "mismatch").length;
  const warningCount = verificationItems.filter((i) => i.status === "warning").length;

  const setField = <K extends keyof RationCorrectionDraft>(
    key: K,
    value: RationCorrectionDraft[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const setModifyCell = (
    idx: number,
    col: keyof CorrectionModifyMemberRow,
    value: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      modifyMembers: prev.modifyMembers.map((r, i) =>
        i === idx ? { ...r, [col]: value } : r
      ),
    }));
  };

  const setAddCell = (
    idx: number,
    col: keyof CorrectionAddMemberRow,
    value: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      addMembers: prev.addMembers.map((r, i) =>
        i === idx ? { ...r, [col]: value } : r
      ),
    }));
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
    const html = buildPrintableCorrectionHtml(draft, cleanedSigUrl);
    const win = window.open("", "_blank", "width=920,height=1020");
    if (!win) {
      window.print();
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    window.setTimeout(() => {
      win.print();
    }, 350);
  };

  if (!mounted || !open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ration Card Correction PDF Preview"
      className="ration-print-host fixed inset-0 z-[90] flex flex-col bg-slate-950/75 backdrop-blur-md"
    >
      {/* Top Preview Controls Bar */}
      <div className="shrink-0 border-b border-white/10 bg-slate-900/95 px-4 py-3 text-white shadow-lg no-print sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold sm:text-base">
              Review Ration Card Correction PDF Before Dispatch
            </h2>
            <p className="text-[11px] text-slate-300 sm:text-xs">
              3-page locked FSC correction form. Aadhaar numbers are automatically masked in exports.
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
              Correction Form Verification Check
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

        {/* Locked Exact 3-Page A4 Replica */}
        <div
          data-no-translate="true"
          className="mx-auto flex flex-col items-center gap-6 overflow-x-auto pb-8"
        >
          {/* ================= PAGE 1 ================= */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[18mm] py-[13mm] text-[#111] shadow-2xl">
            <div
              className="mx-auto mb-0.5 h-[68px] w-[128px]"
              dangerouslySetInnerHTML={{ __html: MEESEVA_EMBLEM_SVG }}
            />
            <h1 className="mb-5 text-center text-[16px] font-extrabold underline underline-offset-2">
              CORRECTIONS IN FOOD SECURITY CARD
            </h1>

            <h2 className="mb-3 text-[13.5px] font-extrabold underline underline-offset-2">
              Request Details
            </h2>
            <div className="mb-6 flex items-end text-[11.5px]">
              <PdfLineField
                label="FSC No"
                required
                value={draft.fscNo}
                editable={editMode}
                onChange={(v) => setField("fscNo", v)}
                className="w-[62%]"
              />
            </div>

            <h2 className="mb-2 text-[13.5px] font-extrabold underline underline-offset-2">
              Please check the below modifications if required<span className="text-red-600">*</span>:
            </h2>
            <div className="mb-5 flex flex-wrap items-center gap-3 text-[11.5px]">
              <PdfCheckbox
                label="Address Change"
                checked={draft.modAddressChange}
                editable={editMode}
                onToggle={() => setField("modAddressChange", !draft.modAddressChange)}
              />
              <PdfCheckbox
                label="Member Details Modifications"
                checked={draft.modMemberModification}
                editable={editMode}
                onToggle={() =>
                  setField("modMemberModification", !draft.modMemberModification)
                }
              />
              <PdfCheckbox
                label="Member Addition"
                checked={draft.modMemberAddition}
                editable={editMode}
                onToggle={() => setField("modMemberAddition", !draft.modMemberAddition)}
              />
            </div>

            <h2 className="mb-2.5 text-[13.5px] font-extrabold underline underline-offset-2">
              Applicant Details:
            </h2>
            <div className="mb-5 space-y-3 text-[11.5px]">
              <div className="flex items-end gap-3">
                <PdfLineField
                  label="District"
                  required
                  value={draft.district}
                  editable={editMode}
                  onChange={(v) => setField("district", v)}
                  className="flex-1"
                />
                <PdfLineField
                  label="Mandal"
                  required
                  value={draft.mandal}
                  editable={editMode}
                  onChange={(v) => setField("mandal", v)}
                  className="flex-1"
                />
              </div>
              <PdfLineField
                label="Village/Ward"
                required
                value={draft.villageWard}
                editable={editMode}
                onChange={(v) => setField("villageWard", v)}
                className="w-[48%]"
              />
            </div>

            <h2 className="mb-2.5 text-[13.5px] font-extrabold underline underline-offset-2">
              FSC Information (As per Existing Records):
            </h2>
            <div className="mb-6 space-y-3 text-[11.5px]">
              <div className="flex items-end gap-3">
                <PdfLineField
                  label="SKS Form"
                  value={draft.sksForm}
                  editable={editMode}
                  onChange={(v) => setField("sksForm", v)}
                  className="flex-[0.9]"
                />
                <PdfLineField
                  label="Mobile Number"
                  required
                  value={draft.mobileNumber}
                  editable={editMode}
                  onChange={(v) => setField("mobileNumber", v)}
                  className="flex-1"
                />
              </div>
              <div className="flex items-end gap-3">
                <PdfLineField
                  label="House Number"
                  required
                  value={draft.houseNumber}
                  editable={editMode}
                  onChange={(v) => setField("houseNumber", v)}
                  className="flex-[0.7]"
                />
                <PdfLineField
                  label="Locality/Landmark/colony"
                  required
                  value={draft.localityLandmark}
                  editable={editMode}
                  onChange={(v) => setField("localityLandmark", v)}
                  className="flex-[1.3]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <PdfLineField
                  label="Religion"
                  required
                  value={draft.religion}
                  editable={editMode}
                  onChange={(v) => setField("religion", v)}
                  className="w-[34%]"
                />
                <span className="ml-1 font-bold">
                  Social Status<span className="text-red-600">*</span>:
                </span>
                {(["General", "BC", "SC", "ST", "OTHERS"] as CorrectionSocialStatus[])
                  .filter(Boolean)
                  .map((st) => (
                    <PdfCheckbox
                      key={st}
                      label={st}
                      checked={draft.socialStatus === st}
                      editable={editMode}
                      onToggle={() =>
                        setField("socialStatus", draft.socialStatus === st ? "" : st)
                      }
                    />
                  ))}
              </div>
              <PdfLineField
                label="HOF Father / Spouse Name"
                required
                value={draft.hofFatherSpouseName}
                editable={editMode}
                onChange={(v) => setField("hofFatherSpouseName", v)}
                className="w-[54%]"
              />
            </div>

            <h2 className="mb-2.5 text-[13.5px] font-extrabold underline underline-offset-2">
              &nbsp;For Address Change
            </h2>
            <div className="space-y-3 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">If Gas Connection is available:</span>
                <PdfCheckbox
                  label="YES"
                  checked={draft.hasGasConnection === "YES"}
                  editable={editMode}
                  onToggle={() =>
                    setField(
                      "hasGasConnection",
                      draft.hasGasConnection === "YES" ? "" : "YES"
                    )
                  }
                />
                <PdfCheckbox
                  label="NO"
                  checked={draft.hasGasConnection === "NO"}
                  editable={editMode}
                  onToggle={() =>
                    setField(
                      "hasGasConnection",
                      draft.hasGasConnection === "NO" ? "" : "NO"
                    )
                  }
                />
                <span className="font-bold">IF YES</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  Gas Connection Status<span className="text-red-600">*</span>:
                </span>
                {(["Deepam", "Double", "No Cylinder", "Single"] as CorrectionGasStatus[])
                  .filter(Boolean)
                  .map((st) => (
                    <PdfCheckbox
                      key={st}
                      label={st}
                      checked={draft.gasStatus === st}
                      editable={editMode}
                      onToggle={() =>
                        setField("gasStatus", draft.gasStatus === st ? "" : st)
                      }
                    />
                  ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  Gas Company Name<span className="text-red-600">*</span>:
                </span>
                {(["BPCL", "HPCL", "IBP", "IOCL", "NA"] as CorrectionGasCompany[])
                  .filter(Boolean)
                  .map((co) => (
                    <PdfCheckbox
                      key={co}
                      label={co}
                      checked={draft.gasCompany === co}
                      editable={editMode}
                      onToggle={() =>
                        setField("gasCompany", draft.gasCompany === co ? "" : co)
                      }
                    />
                  ))}
              </div>

              <PdfLineField
                label="Consumer No"
                required
                value={draft.consumerNo}
                editable={editMode}
                onChange={(v) => setField("consumerNo", v)}
              />
              <PdfLineField
                label="Gas Agency Name"
                required
                value={draft.gasAgencyName}
                editable={editMode}
                onChange={(v) => setField("gasAgencyName", v)}
              />

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">Wish to Change FP Shop No :</span>
                <PdfCheckbox
                  label="YES"
                  checked={draft.changeFpShop === "YES"}
                  editable={editMode}
                  onToggle={() =>
                    setField("changeFpShop", draft.changeFpShop === "YES" ? "" : "YES")
                  }
                />
                <PdfCheckbox
                  label="NO"
                  checked={draft.changeFpShop === "NO"}
                  editable={editMode}
                  onToggle={() =>
                    setField("changeFpShop", draft.changeFpShop === "NO" ? "" : "NO")
                  }
                />
                <span className="font-bold">IF YES</span>
              </div>

              <div className="flex items-end gap-3">
                <PdfLineField
                  label="Mandal to be changed"
                  required
                  value={draft.mandalToBeChanged}
                  editable={editMode}
                  onChange={(v) => setField("mandalToBeChanged", v)}
                  className="flex-1"
                />
                <PdfLineField
                  label="F.P Shop No"
                  required
                  value={draft.fpShopNo}
                  editable={editMode}
                  onChange={(v) => setField("fpShopNo", v)}
                  className="flex-[0.9]"
                />
              </div>
            </div>
          </article>

          {/* ================= PAGE 2 ================= */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[18mm] py-[13mm] text-[#111] shadow-2xl">
            <div
              className="mx-auto mb-2 h-[68px] w-[128px]"
              dangerouslySetInnerHTML={{ __html: MEESEVA_EMBLEM_SVG }}
            />

            <h2 className="mb-1 text-[13.5px] font-extrabold underline underline-offset-2">
              &nbsp;For Member Details Modifications
            </h2>
            <p className="mb-3 text-[10.5px] font-bold">
              Enter Need to modify member details as below (here we can modify only Member name,
              Age, Gender, Relation with Head)
            </p>

            <table className="w-full table-fixed border-collapse border border-[#111] text-[10.5px]">
              <thead>
                <tr className="font-bold">
                  <th className="w-[34%] border border-[#111] px-2 py-1.5 text-left">
                    Member Name
                  </th>
                  <th className="w-[10%] border border-[#111] px-2 py-1.5 text-left">Age</th>
                  <th className="w-[16%] border border-[#111] px-2 py-1.5 text-left">
                    Gender
                  </th>
                  <th className="w-[40%] border border-[#111] px-2 py-1.5 text-left">
                    Relation with Head
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.modifyMembers.map((row, idx) => (
                  <tr key={idx}>
                    {(["name", "age", "gender", "relationWithHead"] as const).map((col) => (
                      <td
                        key={col}
                        className="h-[34px] border border-[#111] px-1.5 py-1 align-middle"
                      >
                        {editMode ? (
                          <input
                            type="text"
                            value={row[col]}
                            onChange={(e) => setModifyCell(idx, col, e.target.value)}
                            className="h-full w-full rounded bg-sky-50 px-1 text-[10.5px] font-semibold text-slate-900 focus:bg-sky-100 focus:outline-none"
                          />
                        ) : (
                          <span className="block break-words text-[10.5px] font-semibold text-slate-900">
                            {row[col]}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            <h2 className="mt-7 mb-2 text-[13.5px] font-extrabold underline underline-offset-2">
              For member addition
            </h2>

            {/* Table 1: AADHAAR NO. (MASKED) | EID | MEMBER NAME | SRDH STATUS */}
            <table className="w-full table-fixed border-collapse border border-[#111] text-[10.5px]">
              <thead>
                <tr className="font-bold">
                  <th className="w-[27%] border border-[#111] px-2 py-1.5 text-left">
                    AADHAAR NO.
                  </th>
                  <th className="w-[24%] border border-[#111] px-2 py-1.5 text-center">EID</th>
                  <th className="w-[31%] border border-[#111] px-2 py-1.5 text-center">
                    MEMBER NAME
                  </th>
                  <th className="w-[18%] border border-[#111] px-2 py-1.5 text-center">
                    SRDH STATUS
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.addMembers.map((row, idx) => (
                  <tr key={idx}>
                    <td className="h-[34px] border border-[#111] px-1.5 py-1 font-mono text-[10px] font-semibold">
                      {editMode ? (
                        <input
                          type="text"
                          value={row.aadhaarNo}
                          onChange={(e) =>
                            setAddCell(
                              idx,
                              "aadhaarNo",
                              e.target.value.replace(/\D/g, "").slice(0, 12)
                            )
                          }
                          placeholder="Masked in export"
                          className="h-full w-full rounded bg-sky-50 px-1 text-[10px] font-semibold text-slate-900 focus:outline-none"
                        />
                      ) : (
                        <span>{row.aadhaarNo ? maskAadhaarRedacted(row.aadhaarNo) : ""}</span>
                      )}
                    </td>
                    {(["eid", "memberName", "srdhStatus"] as const).map((col) => (
                      <td
                        key={col}
                        className="h-[34px] border border-[#111] px-1.5 py-1 text-center align-middle"
                      >
                        {editMode ? (
                          <input
                            type="text"
                            value={row[col]}
                            onChange={(e) => setAddCell(idx, col, e.target.value)}
                            className="h-full w-full rounded bg-sky-50 px-1 text-center text-[10.5px] font-semibold text-slate-900 focus:outline-none"
                          />
                        ) : (
                          <span className="block break-words text-[10.5px] font-semibold text-slate-900">
                            {row[col]}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Table 2: MEMBER NAME AS PER AADHAAR | AGE | GENDER */}
            <table className="mt-5 w-full table-fixed border-collapse border border-[#111] text-[10.5px]">
              <thead>
                <tr className="font-bold">
                  <th className="w-[52%] border border-[#111] px-2 py-1.5 text-center">
                    MEMBER NAME AS PER AADHAAR
                  </th>
                  <th className="w-[16%] border border-[#111] px-2 py-1.5 text-center">AGE</th>
                  <th className="w-[32%] border border-[#111] px-2 py-1.5 text-center">
                    GENDER
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.addMembers.map((row, idx) => (
                  <tr key={idx}>
                    {(["nameAsPerAadhaar", "age", "gender"] as const).map((col) => (
                      <td
                        key={col}
                        className="h-[34px] border border-[#111] px-1.5 py-1 text-center align-middle"
                      >
                        {editMode ? (
                          <input
                            type="text"
                            value={row[col]}
                            onChange={(e) => setAddCell(idx, col, e.target.value)}
                            className="h-full w-full rounded bg-sky-50 px-1 text-center text-[10.5px] font-semibold text-slate-900 focus:outline-none"
                          />
                        ) : (
                          <span className="block break-words text-[10.5px] font-semibold text-slate-900">
                            {row[col]}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            <h2 className="mt-9 mb-3 text-[13.5px] font-extrabold underline underline-offset-2">
              Informant Details:
            </h2>
            <div className="space-y-3 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-3">
                <PdfLineField
                  label="Informant Name"
                  required
                  value={draft.informantName}
                  editable={editMode}
                  onChange={(v) => setField("informantName", v)}
                  className="w-[52%]"
                />
                <span className="font-bold">
                  Delivery Type<span className="text-red-600">*</span>:
                </span>
                <PdfCheckbox
                  label="Manual"
                  checked={draft.deliveryTypeManual}
                  editable={editMode}
                  onToggle={() =>
                    setField("deliveryTypeManual", !draft.deliveryTypeManual)
                  }
                />
              </div>
              <PdfLineField
                label="Address Proof Document"
                required
                value={draft.addressProofDocument}
                editable={editMode}
                onChange={(v) => setField("addressProofDocument", v)}
                className="w-[62%]"
              />
            </div>
          </article>

          {/* ================= PAGE 3 ================= */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[18mm] py-[13mm] text-[#111] shadow-2xl">
            <div
              className="mx-auto mb-3 h-[68px] w-[128px]"
              dangerouslySetInnerHTML={{ __html: MEESEVA_EMBLEM_SVG }}
            />

            <h2 className="mb-1.5 text-[14px] font-extrabold underline underline-offset-2">
              Documents List:
            </h2>
            <p className="mb-3 text-[10px] font-bold text-red-600">
              (NOTE: 1.Total size of Upload Document should not exceed 3 MB.2. All Upload Documents
              should be in PDF Format Only)
            </p>
            <ol className="list-decimal space-y-1.5 pl-6 text-[12px] font-bold">
              <li>
                Application Form<span className="text-red-600">*</span>
              </li>
              <li>
                Proof for address change/card transfer ( for address change modification){" "}
                <span className="text-red-600">*</span>
              </li>
              <li>
                Proof for member modification ( for member details modification){" "}
                <span className="text-red-600">*</span>
              </li>
              <li>
                Proof for card type change ( for card Type change modification){" "}
                <span className="text-red-600">*</span>
              </li>
              <li>
                Proof for Member addition ( for Member addition modification){" "}
                <span className="text-red-600">*</span>
              </li>
            </ol>

            {/* Compact Paper-Sized Applicant's Signature */}
            <div
              className="absolute right-[22mm] top-[92mm] text-center"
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
              <div className="border-t border-[#111] pt-1 text-center text-[12px] font-extrabold">
                Applicant&rsquo;s Signature
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}

function PdfCheckbox({
  label,
  checked,
  editable,
  onToggle,
}: {
  label: string;
  checked: boolean;
  editable: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!editable}
      onClick={onToggle}
      className={`inline-flex items-center gap-1.5 font-bold text-[#111] ${
        editable ? "cursor-pointer rounded px-0.5 hover:bg-sky-50" : "cursor-default"
      }`}
    >
      <span
        className={`inline-flex h-[12px] w-[12px] shrink-0 items-center justify-center border border-[#111] ${
          editable && checked ? "bg-sky-100" : "bg-transparent"
        }`}
      >
        {checked && <Check className="h-[10px] w-[10px] stroke-[3] text-[#111]" />}
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

function PdfLineField({
  label,
  required = false,
  value,
  editable,
  onChange,
  className = "w-full",
}: {
  label: string;
  required?: boolean;
  value: string;
  editable: boolean;
  onChange: (next: string) => void;
  className?: string;
}) {
  return (
    <div className={`flex items-end gap-1.5 ${className}`}>
      <span className="shrink-0 font-bold whitespace-nowrap">
        {label}
        {required && <span className="text-red-600">*</span>}:
      </span>
      {editable ? (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-[40px] flex-1 border-b border-dashed border-sky-600 bg-sky-50/75 px-1 pb-0.5 text-[11px] font-semibold text-slate-900 focus:border-sky-700 focus:bg-sky-100/80 focus:outline-none"
        />
      ) : (
        <span className="min-h-[16px] min-w-[40px] flex-1 border-b border-[#111] px-1 pb-0.5 text-[11px] font-semibold text-slate-900">
          {value || "\u00A0"}
        </span>
      )}
    </div>
  );
}
