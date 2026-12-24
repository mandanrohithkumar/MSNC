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
import {
  findSignatureDoc,
  runRationCardVerification,
  type RationCardFormDraft,
  type RationCardMemberRow,
} from "@/lib/ration-card-form";
import {
  SIGNATURE_INK_HEX,
  extractSignatureMask,
  renderSignatureFromMask,
  type ExtractedSignatureMask,
  type SignatureInkColor,
} from "@/lib/signature-cleanup";
import type { UploadedFileRef, UserAccount } from "@/lib/types";

interface RationCardPdfModalProps {
  open: boolean;
  initialDraft: RationCardFormDraft;
  user: UserAccount | null;
  uploadedDocs: UploadedFileRef[];
  onClose: () => void;
  onSaveDraft: (draft: RationCardFormDraft) => void;
  onConfirmSubmit: (draft: RationCardFormDraft, cleanedSignatureDataUrl: string | null) => void;
}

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

const SIGNATURE_BOX_WIDTH = 210;
const SIGNATURE_MAX_WIDTH = 164;
const SIGNATURE_MAX_HEIGHT = 38;
const SIGNATURE_STAGE_HEIGHT = 44;
const SIGNATURE_BASELINE_GAP = 2;

function buildPrintableRationCardHtml(
  draft: RationCardFormDraft,
  signatureUrl: string | null
): string {
  const memberRowsHtml = draft.members
    .map(
      (m) => `<tr>
        <td>${esc(m.name)}</td>
        <td>${esc(m.gender)}</td>
        <td>${esc(m.dob)}</td>
        <td>${esc(m.motherName)}</td>
        <td>${esc(m.fatherName)}</td>
        <td>${esc(m.spouseName)}</td>
        <td>${esc(m.optingCommodity)}</td>
        <td>${esc(m.age)}</td>
        <td>${esc(m.eid)}</td>
        <td>${esc(m.uid)}</td>
        <td>${esc(m.relationship)}</td>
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
<title>New Ration Card Application Form - MeeSeva</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #ffffff; color: #111111; font-family: "Times New Roman", Calibri, Arial, sans-serif; }
  .page {
    width: 210mm;
    min-height: 297mm;
    height: 297mm;
    padding: 12mm 16mm;
    margin: 0 auto;
    background: #fff;
    position: relative;
    page-break-after: always;
    overflow: hidden;
  }
  .page:last-child { page-break-after: auto; }
  .emblem { width: 128px; height: 68px; margin: 0 auto 2px; display: block; }
  .doc-title { text-align: center; font-size: 16px; font-weight: 800; text-decoration: underline; margin: 2px 0 14px; }
  .sec-title { font-size: 14px; font-weight: 800; text-decoration: underline; margin: 13px 0 7px; }
  .row { display: flex; align-items: flex-end; gap: 6px; margin-bottom: 9px; font-size: 11.5px; }
  .lbl { font-weight: 700; white-space: nowrap; }
  .star { color: #dc2626; }
  table.members { width: 100%; border-collapse: collapse; margin-top: 6px; table-layout: fixed; }
  table.members th, table.members td {
    border: 1px solid #111;
    padding: 4px 2px;
    font-size: 8.8px;
    vertical-align: middle;
    word-wrap: break-word;
  }
  table.members th { font-weight: 700; text-align: center; background: #f8fafc; line-height: 1.25; }
  table.members td { height: 42px; text-align: center; font-weight: 600; }
  .note-red { color: #dc2626; font-weight: 700; font-size: 10px; }
  .sig-wrap { position: absolute; right: 20mm; bottom: 26mm; width: ${SIGNATURE_BOX_WIDTH}px; text-align: center; }
  .sig-stage { display: flex; align-items: flex-end; justify-content: center; height: 12mm; padding-bottom: 2px; width: 100%; overflow: hidden; }
  .sig-line { border-top: 1px solid #111; padding-top: 4px; font-size: 12px; font-weight: 800; text-align: center; }
  @media print {
    body { margin: 0; }
    .page { margin: 0; border: none; }
  }
</style>
</head>
<body>
  <div class="page">
    <div class="emblem">${MEESEVA_EMBLEM_SVG}</div>
    <h1 class="doc-title">New Ration Card Application Form</h1>

    <div class="sec-title">Head of the Household Details</div>
    <div class="row" style="align-items:center;">
      <span class="lbl">Card Type<span class="star">*</span>:</span>
      ${checkboxMarkup(draft.cardType === "APL", "APL")}
      ${checkboxMarkup(draft.cardType === "BPL", "BPL")}
      ${checkboxMarkup(draft.cardType === "AAY", "AAY")}
      ${checkboxMarkup(draft.cardType === "AAP", "AAP")}
    </div>
    <div class="row">
      <span class="lbl">EID<span class="star">*</span>:</span>${lineMarkup(draft.eid, 1.1)}
      <span class="lbl" style="margin-left:8px;">UID<span class="star">*</span>:</span>${lineMarkup(draft.uid, 1)}
    </div>
    <div class="row"><span class="lbl">Name of Head of the Family<span class="star">*</span>:</span>${lineMarkup(draft.headName)}</div>
    <div class="row"><span class="lbl">Name of Head of the Family (In local language)<span class="star">*</span>:</span>${lineMarkup(draft.headNameLocal)}</div>
    <div class="row"><span class="lbl">Mother's Name<span class="star">*</span>:</span>${lineMarkup(draft.motherName)}</div>
    <div class="row"><span class="lbl">Mother's Name (In local language)<span class="star">*</span>:</span>${lineMarkup(draft.motherNameLocal)}</div>
    <div class="row"><span class="lbl">Father's Name<span class="star">*</span>:</span>${lineMarkup(draft.fatherName)}</div>
    <div class="row"><span class="lbl">Father's Name (In local language)<span class="star">*</span>:</span>${lineMarkup(draft.fatherNameLocal)}</div>
    <div class="row" style="align-items:center;">
      <span class="lbl">Gender<span class="star">*</span>:</span>
      ${checkboxMarkup(draft.gender === "Male", "Male")}
      ${checkboxMarkup(draft.gender === "Female", "Female")}
    </div>
    <div class="row"><span class="lbl">Spouse's Name<span class="star">*</span>:</span>${lineMarkup(draft.spouseName)}</div>
    <div class="row">
      <span class="lbl">DOB<span class="star">*</span>:</span>${lineMarkup(draft.dob, 1.2)}
      <span class="lbl" style="margin-left:8px;">Age<span class="star">*</span>:</span>${lineMarkup(draft.age, 0.5)}
    </div>

    <div class="sec-title">Professional Details</div>
    <div class="row"><span class="lbl">Occupation<span class="star">*</span>:</span>${lineMarkup(draft.occupation)}</div>
    <div class="row"><span class="lbl">Annual Income<span class="star">*</span>:</span>${lineMarkup(draft.annualIncome)}</div>

    <div class="sec-title">Gas Connection Details</div>
    <div class="row" style="align-items:center;">
      <span class="lbl">Gas Connection Status<span class="star">*</span>:</span>
      ${checkboxMarkup(draft.gasStatus === "Deepam", "Deepam")}
      ${checkboxMarkup(draft.gasStatus === "Double", "Double")}
      ${checkboxMarkup(draft.gasStatus === "Single", "Single")}
      ${checkboxMarkup(draft.gasStatus === "No Cylinder", "No Cylinder")}
    </div>
    <div class="row">
      <span class="lbl">Gas Company Name<span class="star">*</span>:</span>${lineMarkup(draft.gasCompanyName, 1)}
      <span class="lbl" style="margin-left:8px;">Gas Agency Name<span class="star">*</span>:</span>${lineMarkup(draft.gasAgencyName, 1.2)}
    </div>
    <div class="row"><span class="lbl">Consumer No<span class="star">*</span>:</span>${lineMarkup(draft.consumerNo, 0.7)}<span style="flex:0.7;"></span></div>

    <div class="sec-title">Residence Address</div>
    <div class="row">
      <span class="lbl">Door No<span class="star">*</span>:</span>${lineMarkup(draft.resDoorNo, 0.9)}
      <span class="lbl" style="margin-left:8px;">Locality / Land Mark<span class="star">*</span>:</span>${lineMarkup(draft.resLocality, 1.3)}
    </div>
    <div class="row">
      <span class="lbl">District<span class="star">*</span>:</span>${lineMarkup(draft.resDistrict, 1)}
      <span class="lbl" style="margin-left:8px;">Mandal<span class="star">*</span>:</span>${lineMarkup(draft.resMandal, 1)}
    </div>
    <div class="row">
      <span class="lbl">Village / Ward<span class="star">*</span>:</span>${lineMarkup(draft.resVillage, 1.2)}
      <span class="lbl" style="margin-left:8px;">Pin Code:</span>${lineMarkup(draft.resPinCode, 0.8)}
    </div>
    <div class="row"><span class="lbl">FP Shop No<span class="star">*</span>:</span>${lineMarkup(draft.fpShopNo, 0.6)}<span style="flex:1;"></span></div>

    <div class="sec-title">Permanent Address</div>
    <div class="row">
      <span class="lbl">Door No<span class="star">*</span>:</span>${lineMarkup(draft.permDoorNo, 0.9)}
      <span class="lbl" style="margin-left:8px;">Locality / Land Mark<span class="star">*</span>:</span>${lineMarkup(draft.permLocality, 1.3)}
    </div>
    <div class="row">
      <span class="lbl">District<span class="star">*</span>:</span>${lineMarkup(draft.permDistrict, 1)}
      <span class="lbl" style="margin-left:8px;">Mandal<span class="star">*</span>:</span>${lineMarkup(draft.permMandal, 1)}
    </div>
    <div class="row">
      <span class="lbl">Village / Ward<span class="star">*</span>:</span>${lineMarkup(draft.permVillage, 1.2)}
      <span class="lbl" style="margin-left:8px;">Pin Code:</span>${lineMarkup(draft.permPinCode, 0.8)}
    </div>
  </div>

  <div class="page">
    <div class="emblem">${MEESEVA_EMBLEM_SVG}</div>

    <div class="row" style="align-items:center;margin-top:12px;">
      <span class="sec-title" style="margin:0 8px 0 0;">Add Member Details:</span>
      ${checkboxMarkup(draft.addMemberChoice === "YES", "YES")}
      ${checkboxMarkup(draft.addMemberChoice === "NO", "NO")}
    </div>
    <p style="font-size:10.5px;font-weight:700;margin:4px 0 6px;">If Yes, Please Enter Member Details</p>

    <table class="members">
      <thead>
        <tr>
          <th style="width:12%;">Member Name</th>
          <th style="width:6%;">Gender</th>
          <th style="width:9%;">DOB (DD/MM/YYYY)</th>
          <th style="width:10%;">Mother Name</th>
          <th style="width:10%;">Father Name</th>
          <th style="width:9%;">Spouse Name</th>
          <th style="width:10%;">Opting to Lift Commodity (True/False)</th>
          <th style="width:5%;">Age</th>
          <th style="width:9%;">EID</th>
          <th style="width:10%;">UID</th>
          <th style="width:10%;">Relationship with Head of the Family</th>
        </tr>
      </thead>
      <tbody>${memberRowsHtml}</tbody>
    </table>

    <div class="sec-title" style="margin-top:20px;">Other Details</div>
    <div class="row"><span class="lbl">Old Ration Card No. (If any):</span>${lineMarkup(draft.oldRationCardNo)}</div>

    <div class="sec-title">Informant Details</div>
    <div class="row">
      <span class="lbl">Informant Name<span class="star">*</span>:</span>${lineMarkup(draft.informantName, 1.1)}
      <span class="lbl" style="margin-left:8px;">Informant Relation<span class="star">*</span>:</span>${lineMarkup(draft.informantRelation, 0.9)}
    </div>
    <div class="row">
      <span class="lbl">Delivery Type<span class="star">*</span>:</span>${lineMarkup(draft.deliveryType, 1)}
      <span class="lbl" style="margin-left:8px;">Mobile No<span class="star">*</span>:</span>${lineMarkup(draft.mobileNo, 1)}
    </div>
    <div class="row"><span class="lbl">Proof Document<span class="star">*</span>:</span>${lineMarkup(draft.proofDocument, 0.7)}<span style="flex:0.6;"></span></div>

    <div class="sec-title" style="margin-top:16px;">Documents List <span class="note-red">(NOTE: 1.Total size of all Upload Documents should not be exceeding up to 50 KB.<br/><span style="margin-left:110px;">2. All Upload Documents should be in PDF format only.)</span></span></div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;font-size:11.5px;font-weight:700;">
      ${checkboxMarkup(draft.docMeesevaForm, "Meeseva Application Form*")}
      ${checkboxMarkup(draft.docProof, "Proof Document*")}
      ${checkboxMarkup(draft.docPhoto, "Photo*")}
    </div>

    <div class="sig-wrap">
      <div class="sig-stage">${signatureHtml}</div>
      <div class="sig-line">Applicant's Signature</div>
    </div>
  </div>
</body>
</html>`;
}

export function RationCardPdfModal({
  open,
  initialDraft,
  user,
  uploadedDocs,
  onClose,
  onSaveDraft,
  onConfirmSubmit,
}: RationCardPdfModalProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<RationCardFormDraft>(initialDraft);
  const [editMode, setEditMode] = useState(false);
  const [cleanedSigUrl, setCleanedSigUrl] = useState<string | null>(null);
  const [sigMask, setSigMask] = useState<ExtractedSignatureMask | null>(null);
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

    const processSignature = async () => {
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
      let objectUrlToRevoke: string | null = null;

      if (!sourceUrl && sigDoc.fileId) {
        const stored = await getUploadedFile(sigDoc.fileId);
        if (stored?.blob) {
          objectUrlToRevoke = URL.createObjectURL(stored.blob);
          sourceUrl = objectUrlToRevoke;
        }
      }

      if (!sourceUrl || cancelled) {
        if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
        if (!cancelled) setSigStatus("none");
        return;
      }

      const mask = await extractSignatureMask(sourceUrl);
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);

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

    void processSignature();
    return () => {
      cancelled = true;
    };
  }, [open, uploadedDocs]);

  // Dynamically recolor cached mask between Black Ink (#111827) and Blue Ink (#0f3d91)
  useEffect(() => {
    if (!sigMask) return;
    const recolored = renderSignatureFromMask(sigMask, draft.signatureInk ?? "black");
    setCleanedSigUrl(recolored || null);
  }, [sigMask, draft.signatureInk]);

  // Lock background scroll & support Escape to close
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
    () => runRationCardVerification(draft, user, uploadedDocs),
    [draft, user, uploadedDocs]
  );

  const mismatchCount = verificationItems.filter((i) => i.status === "mismatch").length;
  const warningCount = verificationItems.filter((i) => i.status === "warning").length;

  const updateField = <K extends keyof RationCardFormDraft>(
    key: K,
    value: RationCardFormDraft[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateMember = (rowIdx: number, col: keyof RationCardMemberRow, value: string) => {
    setDraft((prev) => ({
      ...prev,
      members: prev.members.map((row, idx) =>
        idx === rowIdx ? { ...row, [col]: value } : row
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

  const openCleanPrintWindow = (autoCloseHint: boolean) => {
    const html = buildPrintableRationCardHtml(draft, cleanedSigUrl);
    const win = window.open("", "_blank", "width=920,height=1020");
    if (!win) {
      // Popup blocked fallback: use in-page print CSS
      window.print();
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    window.setTimeout(() => {
      win.print();
      if (autoCloseHint) {
        // Leave tab open so user can finish saving PDF in browser print dialog
      }
    }, 350);
  };

  if (!mounted || !open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ration Card Application PDF Preview"
      className="ration-print-host fixed inset-0 z-[90] flex flex-col bg-slate-100 text-slate-900"
    >
      {/* Top Preview Notification & Controls Bar (Clean Light Theme) */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-3 text-slate-900 shadow-xs no-print sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
              Review Submitted Ration Card PDF Before Dispatch
            </h2>
            <p className="text-[11px] text-slate-600 sm:text-xs">
              Verify auto-filled lines against your documents, use{" "}
              <strong className="text-amber-600">Edit</strong> to adjust fields inline, then confirm submission.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleEditOrSave}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                editMode
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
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
              onClick={() => openCleanPrintWindow(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={() => openCleanPrintWindow(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Form</span>
            </button>

            <button
              type="button"
              onClick={() => onConfirmSubmit(draft, cleanedSigUrl)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Confirm &amp; Submit to Owner Queue</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Side-by-Side Split Workspace: Verification Panel (Left) + Locked 2-Page A4 Preview (Right) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6 lg:overflow-hidden">
        <div className="mx-auto grid h-full max-w-[1440px] grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* LEFT: Light-Theme Auto-Fill & Document Verification Check */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm no-print lg:h-full lg:overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Auto-Fill &amp; Document Verification Check
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                {mismatchCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700 ring-1 ring-rose-200">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {mismatchCount} Mismatch{mismatchCount === 1 ? "" : "es"}
                  </span>
                ) : warningCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 ring-1 ring-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {warningCount} Notice{warningCount === 1 ? "" : "s"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    All Checks Verified
                  </span>
                )}
                {sigStatus === "ready" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 ring-1 ring-emerald-200">
                    <span>Shadow &amp; Noise Removed</span>
                    <span
                      className="h-2 w-2 rounded-full ring-1 ring-slate-300"
                      style={{
                        backgroundColor: SIGNATURE_INK_HEX[draft.signatureInk ?? "black"],
                      }}
                    />
                    <span>{draft.signatureInk === "blue" ? "Blue Ink" : "Black Ink"}</span>
                  </span>
                )}
                {sigStatus === "processing" && (
                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sky-700 ring-1 ring-sky-200">
                    Cleaning Signature...
                  </span>
                )}
                {sigStatus === "non-image" && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 ring-1 ring-amber-200">
                    PDF signature attached (upload image for transparent line placement)
                  </span>
                )}
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {verificationItems.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border px-3 py-2.5 text-[11px] ${
                    item.status === "mismatch"
                      ? "border-rose-200 bg-rose-50 text-rose-900"
                      : item.status === "warning"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : "border-emerald-200 bg-emerald-50 text-emerald-900"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    {item.status === "verified" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : item.status === "warning" ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                    )}
                    <span>{item.label}</span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] opacity-85">{item.detail}</p>
                </div>
              ))}
            </div>

            {/* Scoped Edit-mode metadata fields */}
            {editMode && (
              <div className="mt-3 space-y-2.5 border-t border-slate-200 pt-3">
                <label className="block text-[11px]">
                  <span className="mb-1 block font-semibold text-slate-700">
                    Applicant Email ID (Verification Record)
                  </span>
                  <input
                    type="email"
                    value={draft.emailId}
                    onChange={(e) => updateField("emailId", e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
                <label className="block text-[11px]">
                  <span className="mb-1 block font-semibold text-slate-700">
                    Verification Notes for Owner
                  </span>
                  <input
                    type="text"
                    value={draft.verificationNotes}
                    onChange={(e) => updateField("verificationNotes", e.target.value)}
                    placeholder="Optional verification notes..."
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>
            )}
          </aside>

          {/* RIGHT: Scrollable Official 2-Page A4 PDF Preview */}
          <div className="min-w-0 lg:h-full lg:overflow-y-auto lg:pr-1">
            {/* Locked Exact 2-Page A4 PDF Replica (protected from UI auto-translation) */}
            <div
              id="ration-pdf-print-root"
              data-no-translate="true"
              className="mx-auto flex flex-col items-center gap-6 overflow-x-auto pb-8"
            >
          {/* ================= PAGE 1 ================= */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[16mm] py-[12mm] text-[#111] shadow-2xl">
            <div
              className="mx-auto mb-0.5 h-[68px] w-[128px]"
              dangerouslySetInnerHTML={{ __html: MEESEVA_EMBLEM_SVG }}
            />
            <h1 className="mb-4 text-center text-[16px] font-extrabold underline underline-offset-2">
              New Ration Card Application Form
            </h1>

            {/* Head of the Household Details */}
            <h2 className="mb-2 text-[14px] font-extrabold underline underline-offset-2">
              Head of the Household Details
            </h2>

            <div className="mb-2.5 flex flex-wrap items-center gap-2 text-[11.5px]">
              <span className="font-bold">
                Card Type<span className="text-red-600">*</span>:
              </span>
              {(["APL", "BPL", "AAY", "AAP"] as const).map((type) => (
                <PdfCheckbox
                  key={type}
                  label={type}
                  checked={draft.cardType === type}
                  editable={editMode}
                  onToggle={() => updateField("cardType", draft.cardType === type ? "" : type)}
                />
              ))}
            </div>

            <div className="space-y-2.5 text-[11.5px]">
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="EID"
                  required
                  value={draft.eid}
                  editable={editMode}
                  onChange={(v) => updateField("eid", v)}
                  className="flex-[1.1]"
                />
                <PdfLineField
                  label="UID"
                  required
                  value={draft.uid}
                  editable={editMode}
                  onChange={(v) => updateField("uid", v)}
                  className="flex-1"
                />
              </div>
              <PdfLineField
                label="Name of Head of the Family"
                required
                value={draft.headName}
                editable={editMode}
                onChange={(v) => updateField("headName", v)}
              />
              <PdfLineField
                label="Name of Head of the Family (In local language)"
                required
                value={draft.headNameLocal}
                editable={editMode}
                onChange={(v) => updateField("headNameLocal", v)}
              />
              <PdfLineField
                label="Mother's Name"
                required
                value={draft.motherName}
                editable={editMode}
                onChange={(v) => updateField("motherName", v)}
              />
              <PdfLineField
                label="Mother's Name (In local language)"
                required
                value={draft.motherNameLocal}
                editable={editMode}
                onChange={(v) => updateField("motherNameLocal", v)}
              />
              <PdfLineField
                label="Father's Name"
                required
                value={draft.fatherName}
                editable={editMode}
                onChange={(v) => updateField("fatherName", v)}
              />
              <PdfLineField
                label="Father's Name (In local language)"
                required
                value={draft.fatherNameLocal}
                editable={editMode}
                onChange={(v) => updateField("fatherNameLocal", v)}
              />

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="font-bold">
                  Gender<span className="text-red-600">*</span>:
                </span>
                {(["Male", "Female"] as const).map((g) => (
                  <PdfCheckbox
                    key={g}
                    label={g}
                    checked={draft.gender === g}
                    editable={editMode}
                    onToggle={() => updateField("gender", draft.gender === g ? "" : g)}
                  />
                ))}
              </div>

              <PdfLineField
                label="Spouse's Name"
                required
                value={draft.spouseName}
                editable={editMode}
                onChange={(v) => updateField("spouseName", v)}
              />

              <div className="flex items-end gap-2">
                <PdfLineField
                  label="DOB"
                  required
                  value={draft.dob}
                  editable={editMode}
                  onChange={(v) => updateField("dob", v)}
                  placeholder={editMode ? "DD/MM/YYYY" : ""}
                  className="flex-[1.2]"
                />
                <PdfLineField
                  label="Age"
                  required
                  value={draft.age}
                  editable={editMode}
                  onChange={(v) => updateField("age", v)}
                  className="flex-[0.55]"
                />
              </div>
            </div>

            {/* Professional Details */}
            <h2 className="mt-4 mb-2 text-[14px] font-extrabold underline underline-offset-2">
              Professional Details
            </h2>
            <div className="space-y-2.5 text-[11.5px]">
              <PdfLineField
                label="Occupation"
                required
                value={draft.occupation}
                editable={editMode}
                onChange={(v) => updateField("occupation", v)}
              />
              <PdfLineField
                label="Annual Income"
                required
                value={draft.annualIncome}
                editable={editMode}
                onChange={(v) => updateField("annualIncome", v)}
              />
            </div>

            {/* Gas Connection Details */}
            <h2 className="mt-4 mb-2 text-[14px] font-extrabold underline underline-offset-2">
              Gas Connection Details
            </h2>
            <div className="space-y-2.5 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  Gas Connection Status<span className="text-red-600">*</span>:
                </span>
                {(["Deepam", "Double", "Single", "No Cylinder"] as const).map((st) => (
                  <PdfCheckbox
                    key={st}
                    label={st}
                    checked={draft.gasStatus === st}
                    editable={editMode}
                    onToggle={() => updateField("gasStatus", draft.gasStatus === st ? "" : st)}
                  />
                ))}
              </div>
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="Gas Company Name"
                  required
                  value={draft.gasCompanyName}
                  editable={editMode}
                  onChange={(v) => updateField("gasCompanyName", v)}
                  className="flex-1"
                />
                <PdfLineField
                  label="Gas Agency Name"
                  required
                  value={draft.gasAgencyName}
                  editable={editMode}
                  onChange={(v) => updateField("gasAgencyName", v)}
                  className="flex-[1.2]"
                />
              </div>
              <div className="flex items-end">
                <PdfLineField
                  label="Consumer No"
                  required
                  value={draft.consumerNo}
                  editable={editMode}
                  onChange={(v) => updateField("consumerNo", v)}
                  className="w-[52%]"
                />
              </div>
            </div>

            {/* Residence Address */}
            <h2 className="mt-4 mb-2 text-[14px] font-extrabold underline underline-offset-2">
              Residence Address
            </h2>
            <div className="space-y-2.5 text-[11.5px]">
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="Door No"
                  required
                  value={draft.resDoorNo}
                  editable={editMode}
                  onChange={(v) => updateField("resDoorNo", v)}
                  className="flex-[0.9]"
                />
                <PdfLineField
                  label="Locality / Land Mark"
                  required
                  value={draft.resLocality}
                  editable={editMode}
                  onChange={(v) => updateField("resLocality", v)}
                  className="flex-[1.3]"
                />
              </div>
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="District"
                  required
                  value={draft.resDistrict}
                  editable={editMode}
                  onChange={(v) => updateField("resDistrict", v)}
                  className="flex-1"
                />
                <PdfLineField
                  label="Mandal"
                  required
                  value={draft.resMandal}
                  editable={editMode}
                  onChange={(v) => updateField("resMandal", v)}
                  className="flex-1"
                />
              </div>
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="Village / Ward"
                  required
                  value={draft.resVillage}
                  editable={editMode}
                  onChange={(v) => updateField("resVillage", v)}
                  className="flex-[1.2]"
                />
                <PdfLineField
                  label="Pin Code"
                  value={draft.resPinCode}
                  editable={editMode}
                  onChange={(v) => updateField("resPinCode", v)}
                  className="flex-[0.8]"
                />
              </div>
              <div className="flex items-end">
                <PdfLineField
                  label="FP Shop No"
                  required
                  value={draft.fpShopNo}
                  editable={editMode}
                  onChange={(v) => updateField("fpShopNo", v)}
                  className="w-[48%]"
                />
              </div>
            </div>

            {/* Permanent Address */}
            <h2 className="mt-4 mb-2 text-[14px] font-extrabold underline underline-offset-2">
              Permanent Address
            </h2>
            <div className="space-y-2.5 text-[11.5px]">
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="Door No"
                  required
                  value={draft.permDoorNo}
                  editable={editMode}
                  onChange={(v) => updateField("permDoorNo", v)}
                  className="flex-[0.9]"
                />
                <PdfLineField
                  label="Locality / Land Mark"
                  required
                  value={draft.permLocality}
                  editable={editMode}
                  onChange={(v) => updateField("permLocality", v)}
                  className="flex-[1.3]"
                />
              </div>
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="District"
                  required
                  value={draft.permDistrict}
                  editable={editMode}
                  onChange={(v) => updateField("permDistrict", v)}
                  className="flex-1"
                />
                <PdfLineField
                  label="Mandal"
                  required
                  value={draft.permMandal}
                  editable={editMode}
                  onChange={(v) => updateField("permMandal", v)}
                  className="flex-1"
                />
              </div>
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="Village / Ward"
                  required
                  value={draft.permVillage}
                  editable={editMode}
                  onChange={(v) => updateField("permVillage", v)}
                  className="flex-[1.2]"
                />
                <PdfLineField
                  label="Pin Code"
                  value={draft.permPinCode}
                  editable={editMode}
                  onChange={(v) => updateField("permPinCode", v)}
                  className="flex-[0.8]"
                />
              </div>
            </div>
          </article>

          {/* ================= PAGE 2 ================= */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[16mm] py-[12mm] text-[#111] shadow-2xl">
            <div
              className="mx-auto mb-3 h-[68px] w-[128px]"
              dangerouslySetInnerHTML={{ __html: MEESEVA_EMBLEM_SVG }}
            />

            {/* Add Member Details */}
            <div className="flex items-center gap-3 text-[13px]">
              <h2 className="text-[14px] font-extrabold underline underline-offset-2">
                Add Member Details:
              </h2>
              <PdfCheckbox
                label="YES"
                checked={draft.addMemberChoice === "YES"}
                editable={editMode}
                onToggle={() =>
                  updateField("addMemberChoice", draft.addMemberChoice === "YES" ? "" : "YES")
                }
              />
              <PdfCheckbox
                label="NO"
                checked={draft.addMemberChoice === "NO"}
                editable={editMode}
                onToggle={() =>
                  updateField("addMemberChoice", draft.addMemberChoice === "NO" ? "" : "NO")
                }
              />
            </div>
            <p className="mt-1 mb-2 text-[10.5px] font-bold">
              If Yes, Please Enter Member Details
            </p>

            {/* Exact 11-column, 5-row bordered member table */}
            <table className="w-full table-fixed border-collapse border border-[#111] text-[8.8px]">
              <thead>
                <tr className="bg-slate-50 font-bold leading-tight">
                  <th className="w-[12%] border border-[#111] px-1 py-1.5">Member Name</th>
                  <th className="w-[6%] border border-[#111] px-0.5 py-1.5">Gender</th>
                  <th className="w-[9%] border border-[#111] px-0.5 py-1.5">DOB (DD/MM/YYYY)</th>
                  <th className="w-[10%] border border-[#111] px-0.5 py-1.5">Mother Name</th>
                  <th className="w-[10%] border border-[#111] px-0.5 py-1.5">Father Name</th>
                  <th className="w-[9%] border border-[#111] px-0.5 py-1.5">Spouse Name</th>
                  <th className="w-[10%] border border-[#111] px-0.5 py-1.5">
                    Opting to Lift Commodity (True/False)
                  </th>
                  <th className="w-[5%] border border-[#111] px-0.5 py-1.5">Age</th>
                  <th className="w-[9%] border border-[#111] px-0.5 py-1.5">EID</th>
                  <th className="w-[10%] border border-[#111] px-0.5 py-1.5">UID</th>
                  <th className="w-[10%] border border-[#111] px-0.5 py-1.5">
                    Relationship with Head of the Family
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.members.map((row, rowIdx) => (
                  <tr key={rowIdx}>
                    {(
                      [
                        "name",
                        "gender",
                        "dob",
                        "motherName",
                        "fatherName",
                        "spouseName",
                        "optingCommodity",
                        "age",
                        "eid",
                        "uid",
                        "relationship",
                      ] as const
                    ).map((col) => (
                      <td
                        key={col}
                        className="h-[42px] border border-[#111] p-0.5 text-center align-middle"
                      >
                        {editMode ? (
                          <input
                            type="text"
                            value={row[col]}
                            onChange={(e) => updateMember(rowIdx, col, e.target.value)}
                            className="h-full w-full rounded bg-sky-50 px-0.5 text-center text-[8.5px] font-semibold text-slate-900 focus:bg-sky-100 focus:outline-none"
                          />
                        ) : (
                          <span className="block break-words text-[8.5px] font-semibold text-slate-900">
                            {row[col]}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Other Details */}
            <h2 className="mt-6 mb-2 text-[14px] font-extrabold underline underline-offset-2">
              Other Details
            </h2>
            <div className="text-[11.5px]">
              <PdfLineField
                label="Old Ration Card No. (If any)"
                value={draft.oldRationCardNo}
                editable={editMode}
                onChange={(v) => updateField("oldRationCardNo", v)}
              />
            </div>

            {/* Informant Details */}
            <h2 className="mt-5 mb-2 text-[14px] font-extrabold underline underline-offset-2">
              Informant Details
            </h2>
            <div className="space-y-2.5 text-[11.5px]">
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="Informant Name"
                  required
                  value={draft.informantName}
                  editable={editMode}
                  onChange={(v) => updateField("informantName", v)}
                  className="flex-[1.1]"
                />
                <PdfLineField
                  label="Informant Relation"
                  required
                  value={draft.informantRelation}
                  editable={editMode}
                  onChange={(v) => updateField("informantRelation", v)}
                  className="flex-[0.9]"
                />
              </div>
              <div className="flex items-end gap-2">
                <PdfLineField
                  label="Delivery Type"
                  required
                  value={draft.deliveryType}
                  editable={editMode}
                  onChange={(v) => updateField("deliveryType", v)}
                  className="flex-1"
                />
                <PdfLineField
                  label="Mobile No"
                  required
                  value={draft.mobileNo}
                  editable={editMode}
                  onChange={(v) => updateField("mobileNo", v)}
                  className="flex-1"
                />
              </div>
              <div className="flex items-end">
                <PdfLineField
                  label="Proof Document"
                  required
                  value={draft.proofDocument}
                  editable={editMode}
                  onChange={(v) => updateField("proofDocument", v)}
                  className="w-[56%]"
                />
              </div>
            </div>

            {/* Documents List */}
            <div className="mt-5">
              <div className="text-[13px] font-bold">
                <span className="text-[14px] font-extrabold underline underline-offset-2">
                  Documents List
                </span>{" "}
                <span className="text-[10.5px] font-bold text-red-600">
                  (NOTE: 1.Total size of all Upload Documents should not be exceeding up to 50 KB.
                </span>
                <span className="block pl-[104px] text-[10.5px] font-bold text-red-600">
                  2. All Upload Documents should be in PDF format only.)
                </span>
              </div>

              <div className="mt-2.5 flex flex-col gap-2 text-[11.5px]">
                <PdfCheckbox
                  label="Meeseva Application Form*"
                  checked={draft.docMeesevaForm}
                  editable={editMode}
                  onToggle={() => updateField("docMeesevaForm", !draft.docMeesevaForm)}
                />
                <PdfCheckbox
                  label="Proof Document*"
                  checked={draft.docProof}
                  editable={editMode}
                  onToggle={() => updateField("docProof", !draft.docProof)}
                />
                <PdfCheckbox
                  label="Photo*"
                  checked={draft.docPhoto}
                  editable={editMode}
                  onToggle={() => updateField("docPhoto", !draft.docPhoto)}
                />
              </div>
            </div>

            {/* Applicant's Signature: Ink Toggle (no-print) + Compact Natural Transparent Signature on Baseline */}
            <div
              className="absolute right-[20mm] bottom-[26mm] text-center"
              style={{ width: `${SIGNATURE_BOX_WIDTH}px` }}
            >
              {/* Blue / Black Ink Toggle — hidden in print/PDF export so form stays strictly locked */}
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
                      onClick={() => updateField("signatureInk", opt.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold transition ${
                        active
                          ? opt.id === "blue"
                            ? "border-[#0f3d91] bg-blue-50 text-[#0f3d91] shadow-2xs"
                            : "border-[#111827] bg-slate-100 text-[#111827] shadow-2xs"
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
                Applicant&apos;s Signature
              </div>
            </div>
          </article>
            </div>
          </div>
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
  placeholder = "",
  className = "w-full",
}: {
  label: string;
  required?: boolean;
  value: string;
  editable: boolean;
  onChange: (next: string) => void;
  placeholder?: string;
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
          placeholder={placeholder}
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
