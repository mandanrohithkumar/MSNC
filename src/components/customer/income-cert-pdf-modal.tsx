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
  computeTotalIncome,
  findApplicantSignatureDoc,
  findParentsSignatureDoc,
  findPassportPhotoDoc,
  formatRupeesPlain,
  runIncomeCertVerification,
  type IncomeCertDraft,
  type IncomeRelationPrefix,
} from "@/lib/income-cert-form";
import {
  SIGNATURE_INK_HEX,
  extractSignatureMask,
  renderSignatureFromMask,
  type ExtractedSignatureMask,
  type SignatureInkColor,
} from "@/lib/signature-cleanup";
import type { UploadedFileRef, UserAccount } from "@/lib/types";

interface IncomeCertPdfModalProps {
  open: boolean;
  initialDraft: IncomeCertDraft;
  user: UserAccount | null;
  uploadedDocs: UploadedFileRef[];
  onClose: () => void;
  onSaveDraft: (draft: IncomeCertDraft) => void;
  onConfirmSubmit: (
    draft: IncomeCertDraft,
    cleanedApplicantSigUrl: string | null,
    cleanedParentsSigUrl: string | null
  ) => void;
}

const SIGNATURE_BOX_WIDTH = 196;
const SIGNATURE_MAX_WIDTH = 160;
const SIGNATURE_MAX_HEIGHT = 36;
const SIGNATURE_STAGE_HEIGHT = 42;
const SIGNATURE_BASELINE_GAP = 2;

const MEESEVA_SEAL_SVG = `
<svg viewBox="0 0 92 92" xmlns="http://www.w3.org/2000/svg" aria-label="MeeSeva Seal">
  <circle cx="46" cy="46" r="42" fill="#f0fdf4" stroke="#15803d" stroke-width="2.5"/>
  <circle cx="46" cy="46" r="32" fill="none" stroke="#15803d" stroke-width="1" stroke-dasharray="2.5 1.5"/>
  <text x="46" y="21" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.4" font-weight="800" fill="#15803d">GOVT. OF TELANGANA</text>
  <rect x="26" y="34" width="40" height="24" rx="4" fill="#ffffff" stroke="#15803d" stroke-width="1.2"/>
  <text x="46" y="45" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" font-weight="900" fill="#15803d">MEE</text>
  <text x="46" y="55" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" font-weight="900" fill="#0f766e">SEVA</text>
  <text x="46" y="73" text-anchor="middle" font-family="Arial, sans-serif" font-size="5.8" font-weight="700" fill="#15803d">CITIZEN SERVICE</text>
</svg>`.trim();

const TELANGANA_EMBLEM_SVG = `
<svg viewBox="0 0 92 92" xmlns="http://www.w3.org/2000/svg" aria-label="Government of Telangana">
  <circle cx="46" cy="46" r="42" fill="#ecfdf5" stroke="#15803d" stroke-width="2.5"/>
  <circle cx="46" cy="46" r="31" fill="#ffffff" stroke="#15803d" stroke-width="1.4"/>
  <path d="M36 56 L36 42 L41 37 L41 30 L46 25 L51 30 L51 37 L56 42 L56 56 Z" fill="#15803d" opacity="0.22" stroke="#15803d" stroke-width="1.3"/>
  <line x1="33" y1="56" x2="59" y2="56" stroke="#15803d" stroke-width="1.8"/>
  <text x="46" y="19" text-anchor="middle" font-family="Arial, sans-serif" font-size="5.6" font-weight="800" fill="#15803d">GOVERNMENT OF TELANGANA</text>
  <text x="46" y="70" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.4" font-weight="800" fill="#15803d">REVENUE DEPT.</text>
</svg>`.trim();

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function lineMarkup(value: string, minWidth = "40px"): string {
  return `<span style="flex:1;min-width:${minWidth};border-bottom:1px solid #111;padding:0 4px 1px;min-height:15px;font-size:11px;font-weight:700;color:#0f172a;display:inline-block;">${
    value ? esc(value) : "&nbsp;"
  }</span>`;
}

async function resolveDocSourceUrl(doc: UploadedFileRef): Promise<{
  url: string;
  revoke: () => void;
}> {
  const direct = doc.dataUrl || doc.fileUrl || "";
  if (direct) return { url: direct, revoke: () => undefined };
  if (doc.fileId) {
    const stored = await getUploadedFile(doc.fileId);
    if (stored?.blob) {
      const obj = URL.createObjectURL(stored.blob);
      return { url: obj, revoke: () => URL.revokeObjectURL(obj) };
    }
  }
  return { url: "", revoke: () => undefined };
}

function buildPrintableIncomeCertHtml(
  draft: IncomeCertDraft,
  applicantSigUrl: string | null,
  parentsSigUrl: string | null,
  photoUrl: string | null
): string {
  const total = computeTotalIncome(draft);
  const totalStr = total > 0 ? formatRupeesPlain(total) : "";
  const relationLine = draft.relationName.trim()
    ? `${draft.relationPrefix} ${draft.relationName.trim()}`
    : "";

  const sigImg = (url: string | null, alt: string) =>
    url
      ? `<img src="${url}" alt="${alt}" style="max-width:44mm;max-height:10mm;width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;background:transparent;border:none;outline:none;box-shadow:none;filter:none;" />`
      : `<div style="height:10mm;"></div>`;

  const photoHtml = photoUrl
    ? `<img src="${photoUrl}" alt="Applicant Photo" style="width:100%;height:100%;object-fit:cover;display:block;" />`
    : ``;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Income Certificate Application - Government of Telangana</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #111; font-family: Arial, Helvetica, sans-serif; }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 8mm 14mm 10mm;
    margin: 0 auto;
    background: #fff;
    position: relative;
    overflow: hidden;
    font-size: 11px;
    line-height: 1.35;
  }
  .top-row { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 4px; }
  .seal { width: 64px; height: 64px; flex-shrink: 0; }
  .headings { text-align: center; flex: 1; padding: 6px 10px 0; }
  .headings p { margin: 1px 0; font-size: 12.5px; font-weight: 800; text-decoration: underline; letter-spacing: 0.2px; }
  .to-row { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 2px; }
  .to-left { width: 62%; font-size: 11px; }
  .photo-col { width: 32mm; text-align: center; }
  .photo-box { width: 30mm; height: 35mm; border: 1.2px solid #111; margin: 0 auto 2px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: #fff; }
  .row { display: flex; align-items: flex-end; gap: 6px; margin-bottom: 9px; font-size: 11px; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 8px; }
  .two-col .row { margin-bottom: 0; }
  .sec-u { font-size: 11.5px; font-weight: 800; text-decoration: underline; margin: 8px 0 6px; }
  .sec-center { text-align: center; font-size: 11.5px; font-weight: 800; text-decoration: underline; margin: 10px 0 8px; }
  .inc-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; margin-bottom: 6px; font-size: 11px; }
  .inc-left { flex: 1.25; display: flex; align-items: flex-end; gap: 5px; }
  .inc-right { width: 205px; display: flex; align-items: flex-end; gap: 4px; }
  .decl { margin: 12px 0 6px; font-size: 11px; line-height: 1.45; text-indent: 28px; }
  .sig-row { display: flex; justify-content: space-between; align-items: flex-end; padding: 0 18px; margin-top: 6px; }
  .sig-col { width: ${SIGNATURE_BOX_WIDTH}px; text-align: center; }
  .sig-stage { display: flex; align-items: flex-end; justify-content: center; height: 12mm; padding-bottom: 2px; overflow: hidden; }
  .sig-label { border-top: 1px solid #111; padding-top: 3px; font-size: 11px; font-weight: 800; }
  .docs { margin-top: 12px; font-size: 9.8px; line-height: 1.42; }
  .docs ul { margin: 4px 0 0; padding-left: 18px; }
  .docs li { margin-bottom: 4px; }
  .req { color: #dc2626; font-weight: 800; }
</style>
</head>
<body>
  <div class="page">
    <div class="top-row">
      <div class="seal">${MEESEVA_SEAL_SVG}</div>
      <div class="headings">
        <p>GOVERNMENT OF TELANGANA</p>
        <p style="margin-top:8px;">REVENUE DEPARTMENT</p>
        <p>APPLICATION</p>
        <p>INCOME CERTIFICATE</p>
      </div>
      <div class="seal">${TELANGANA_EMBLEM_SVG}</div>
    </div>

    <div class="to-row">
      <div class="to-left">
        <p style="margin:0;">To</p>
        <p style="margin:1px 0 4px;">The Tahsildar</p>
        <div class="row" style="margin-bottom:5px;">${lineMarkup(draft.tahsildarMandal, "90px")}<span>Mandal,</span></div>
        <div class="row" style="margin-bottom:8px;">
          ${lineMarkup(draft.tahsildarDistrict, "90px")}
          <span style="white-space:nowrap;">Dist Telangana.</span>
        </div>
        <div style="margin-top:6px;display:flex;align-items:center;gap:4px;">
          <span style="font-weight:700;">Date :</span>
          <span style="border-bottom:1px solid #111;min-width:26px;text-align:center;font-weight:700;">${esc(draft.dateDay)}</span>
          <span>/</span>
          <span style="border-bottom:1px solid #111;min-width:26px;text-align:center;font-weight:700;">${esc(draft.dateMonth)}</span>
          <span>/ 20</span>
          <span style="border-bottom:1px solid #111;min-width:26px;text-align:center;font-weight:700;">${esc(draft.dateYearShort)}</span>
        </div>
      </div>
      <div class="photo-col">
        <div class="photo-box">${photoHtml}</div>
        <strong style="font-size:11px;">Photo</strong>
      </div>
    </div>

    <div class="row" style="margin-top:10px;">
      <span style="width:240px;font-weight:800;flex-shrink:0;">Applicant Name</span><span>:</span>${lineMarkup(draft.applicantName)}
    </div>
    <div class="row">
      <span style="width:240px;font-weight:700;flex-shrink:0;"><strong>Relation</strong> : S/o,D/o,W/o,H/o,F/o,C/o,(with Name)</span><span>:</span>${lineMarkup(relationLine)}
    </div>
    <div class="two-col" style="margin-top:6px;">
      <div class="row">
        <span style="font-weight:800;">Gender :</span>
        <span style="margin-left:8px;">
          <span style="${draft.gender === "Male" ? "font-weight:800;text-decoration:underline;" : "opacity:0.55;"}">Male</span>
          &nbsp;/&nbsp;
          <span style="${draft.gender === "Female" ? "font-weight:800;text-decoration:underline;" : "opacity:0.55;"}">Female</span>
        </span>
      </div>
      <div class="row">
        <span style="font-weight:800;white-space:nowrap;">Date of Birth <span class="req">*</span> :</span>${lineMarkup(draft.dateOfBirth)}
      </div>
    </div>

    <div class="sec-u">ADDRESS:</div>
    <div class="two-col">
      <div class="row"><span style="font-weight:700;white-space:nowrap;">Door No :</span>${lineMarkup(draft.doorNo)}</div>
      <div class="row"><span style="font-weight:700;white-space:nowrap;">Locality/ Land Mark :</span>${lineMarkup(draft.localityLandmark)}</div>
    </div>
    <div class="two-col">
      <div class="row"><span style="font-weight:700;white-space:nowrap;">District :</span>${lineMarkup(draft.district)}</div>
      <div class="row"><span style="font-weight:700;white-space:nowrap;">Mandal :</span>${lineMarkup(draft.mandal)}</div>
    </div>
    <div class="two-col">
      <div class="row"><span style="font-weight:700;white-space:nowrap;">Village :</span>${lineMarkup(draft.village)}</div>
      <div class="row"><span style="font-weight:700;white-space:nowrap;">Pin code :</span>${lineMarkup(draft.pinCode)}</div>
    </div>

    <div style="margin-top:10px;width:72%;">
      <div class="row"><span style="width:128px;font-weight:800;flex-shrink:0;">Ration Card No</span><span>:</span>${lineMarkup(draft.rationCardNo)}</div>
      <div class="row"><span style="width:128px;font-weight:800;flex-shrink:0;">Mobile No</span><span>:</span>${lineMarkup(draft.mobileNo)}</div>
      <div class="row"><span style="width:128px;font-weight:800;flex-shrink:0;">AADHAAR NO</span><span>:</span>${lineMarkup(draft.aadhaarMasked)}</div>
    </div>

    <div class="sec-center">INCOME FROM ALL SOURCES (JOB, BUSINESS OR OTHERS) :</div>

    <div class="inc-row">
      <div class="inc-left"><span>Income from Land and Buildings</span></div>
      <div class="inc-right"><span>Rs.</span>${lineMarkup(draft.incomeLandBuildings)}</div>
    </div>
    <div class="inc-row">
      <div class="inc-left">${lineMarkup(draft.businessType, "65px")}<span style="white-space:nowrap;">By Business</span></div>
      <div class="inc-right"><span>Rs.</span>${lineMarkup(draft.incomeBusiness)}</div>
    </div>
    <div class="inc-row">
      <div class="inc-left"><span>Total Income of husband and Wife</span></div>
      <div class="inc-right"><span>Rs.</span>${lineMarkup(draft.incomeHusbandWife)}</div>
    </div>
    <div class="inc-row">
      <div class="inc-left">${lineMarkup(draft.dailyWageNote, "65px")}<span style="white-space:nowrap;">Daily wage Earner</span></div>
      <div class="inc-right"><span>Rs.</span>${lineMarkup(draft.incomeDailyWage)}</div>
    </div>
    <div class="inc-row">
      <div class="inc-left"><span>Income from Others Source&apos;s</span></div>
      <div class="inc-right"><span>Rs.</span>${lineMarkup(draft.incomeOtherSources)}</div>
    </div>
    <p style="margin:2px 0 4px;font-size:10.5px;">(Total Income Details)</p>
    <div class="inc-row" style="margin-top:4px;">
      <div class="inc-left" style="justify-content:center;font-weight:800;">Total &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</div>
      <div class="inc-right"><strong>Rs.</strong>${lineMarkup(totalStr)}</div>
    </div>

    <div class="row" style="margin-top:10px;">
      <span style="width:190px;font-weight:800;flex-shrink:0;">Purpose of Certificate</span><span>:</span>${lineMarkup(draft.purpose)}
    </div>

    <p class="decl">
      The information submitted is true and accurate to the best of my knowledge. If the information found incorrect, legal action as deemed fit.
    </p>

    <div class="sig-row">
      <div class="sig-col">
        <div class="sig-stage">${sigImg(parentsSigUrl, "Parents Signature")}</div>
        <div class="sig-label">Parents Signature.</div>
      </div>
      <div class="sig-col">
        <div class="sig-stage">${sigImg(applicantSigUrl, "Signature of the Applicant")}</div>
        <div class="sig-label">Signature of the Applicant</div>
      </div>
    </div>

    <div class="docs">
      <div class="sec-u" style="margin:0 0 4px;font-size:10.8px;">DOCUMENTS :</div>
      <ul>
        <li><strong>Application Form</strong><span class="req">*</span></li>
        <li><strong>Proof of Address</strong><span class="req">*</span>: Aadhaar Card/ EPIC Card/ Gas Bill/ Electricity Bill/ Bank Passbook/ Ration Card/ Driving License/ Post Office Account Statement/ Government-Issued Photo ID or PSU-Issued Service Photo ID Card.</li>
        <li><strong>Proof of Identity</strong><span class="req">*</span>: Aadhaar Card/ EPIC Card or Any Other Identity Proof.</li>
        <li><strong>Proof of Income</strong><span class="req">*</span>: FSC Card/ Copy of IT Returns/ Pay Slip or Any Other Document Showing Income.</li>
        <li><strong>Passport Size Photo</strong><span class="req">*</span></li>
      </ul>
    </div>
  </div>
</body>
</html>`;
}

export function IncomeCertPdfModal({
  open,
  initialDraft,
  user,
  uploadedDocs,
  onClose,
  onSaveDraft,
  onConfirmSubmit,
}: IncomeCertPdfModalProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<IncomeCertDraft>(initialDraft);
  const [editMode, setEditMode] = useState(false);

  const [appSigMask, setAppSigMask] = useState<ExtractedSignatureMask | null>(null);
  const [appSigUrl, setAppSigUrl] = useState<string | null>(null);

  const [parentsSigMask, setParentsSigMask] = useState<ExtractedSignatureMask | null>(null);
  const [parentsSigUrl, setParentsSigUrl] = useState<string | null>(null);

  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setDraft(initialDraft);
    setEditMode(false);
  }, [open, initialDraft]);

  // Process Applicant Signature, Parents Signature, and Passport Photo
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const revokers: Array<() => void> = [];

    const loadAssets = async () => {
      const appDoc = findApplicantSignatureDoc(uploadedDocs);
      if (
        appDoc &&
        (appDoc.mimeType.startsWith("image/") ||
          /\.(png|jpe?g|webp|gif|bmp)$/i.test(appDoc.fileName))
      ) {
        const res = await resolveDocSourceUrl(appDoc);
        revokers.push(res.revoke);
        if (res.url && !cancelled) {
          const mask = await extractSignatureMask(res.url);
          if (!cancelled) setAppSigMask(mask);
        } else if (!cancelled) {
          setAppSigMask(null);
          setAppSigUrl(null);
        }
      } else if (!cancelled) {
        setAppSigMask(null);
        setAppSigUrl(null);
      }

      const parentsDoc = findParentsSignatureDoc(uploadedDocs);
      if (
        parentsDoc &&
        (parentsDoc.mimeType.startsWith("image/") ||
          /\.(png|jpe?g|webp|gif|bmp)$/i.test(parentsDoc.fileName))
      ) {
        const res = await resolveDocSourceUrl(parentsDoc);
        revokers.push(res.revoke);
        if (res.url && !cancelled) {
          const mask = await extractSignatureMask(res.url);
          if (!cancelled) setParentsSigMask(mask);
        } else if (!cancelled) {
          setParentsSigMask(null);
          setParentsSigUrl(null);
        }
      } else if (!cancelled) {
        setParentsSigMask(null);
        setParentsSigUrl(null);
      }

      const photoDoc = findPassportPhotoDoc(uploadedDocs);
      if (photoDoc) {
        const res = await resolveDocSourceUrl(photoDoc);
        revokers.push(res.revoke);
        if (!cancelled) setPhotoUrl(res.url || null);
      } else if (!cancelled) {
        setPhotoUrl(null);
      }
    };

    void loadAssets();
    return () => {
      cancelled = true;
      for (const r of revokers) r();
    };
  }, [open, uploadedDocs]);

  useEffect(() => {
    const ink = draft.signatureInk ?? "black";
    if (appSigMask) setAppSigUrl(renderSignatureFromMask(appSigMask, ink) || null);
    if (parentsSigMask) setParentsSigUrl(renderSignatureFromMask(parentsSigMask, ink) || null);
  }, [appSigMask, parentsSigMask, draft.signatureInk]);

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
    () => runIncomeCertVerification(draft, user, uploadedDocs),
    [draft, user, uploadedDocs]
  );

  const mismatchCount = verificationItems.filter((i) => i.status === "mismatch").length;
  const warningCount = verificationItems.filter((i) => i.status === "warning").length;
  const totalIncome = computeTotalIncome(draft);
  const totalStr = totalIncome > 0 ? formatRupeesPlain(totalIncome) : "";

  const setField = <K extends keyof IncomeCertDraft>(
    key: K,
    value: IncomeCertDraft[K]
  ) => {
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
    const html = buildPrintableIncomeCertHtml(draft, appSigUrl, parentsSigUrl, photoUrl);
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
      aria-label="Income Certificate PDF Preview"
      className="ration-print-host fixed inset-0 z-[90] flex flex-col bg-slate-950/75 backdrop-blur-md"
    >
      {/* Top Preview Controls Bar */}
      <div className="shrink-0 border-b border-white/10 bg-slate-900/95 px-4 py-3 text-white shadow-lg no-print sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold sm:text-base">
              Review Income Certificate PDF Before Dispatch
            </h2>
            <p className="text-[11px] text-slate-300 sm:text-xs">
              Verify Tahsildar jurisdiction, income totals, declaration, and signatures before submitting.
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
              onClick={() => onConfirmSubmit(draft, appSigUrl, parentsSigUrl)}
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
        {/* Verification Strip */}
        <div className="mx-auto mb-5 max-w-[210mm] rounded-2xl border border-white/15 bg-slate-900/90 p-3.5 text-white shadow-xl no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Income Certificate Verification Check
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

              {/* Shared Signature Ink Toggle */}
              <div className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5">
                <span className="mr-0.5 text-[10px] text-slate-300">Ink:</span>
                {(
                  [
                    { id: "black", label: "Black", color: SIGNATURE_INK_HEX.black },
                    { id: "blue", label: "Blue", color: SIGNATURE_INK_HEX.blue },
                  ] as Array<{ id: SignatureInkColor; label: string; color: string }>
                ).map((opt) => {
                  const active = (draft.signatureInk ?? "black") === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setField("signatureInk", opt.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold transition ${
                        active ? "bg-white text-slate-900" : "text-slate-300 hover:text-white"
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full ring-1 ring-slate-400/50"
                        style={{ backgroundColor: opt.color }}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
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
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[14mm] pt-[8mm] pb-[10mm] font-sans text-[11px] leading-snug text-[#111] shadow-2xl">
            {/* Top Government of Telangana / MeeSeva Seals & Titles */}
            <div className="mb-1 flex items-start justify-between">
              <div
                className="h-[64px] w-[64px] shrink-0"
                dangerouslySetInnerHTML={{ __html: MEESEVA_SEAL_SVG }}
              />
              <div className="flex-1 px-2 pt-1 text-center font-extrabold tracking-wide">
                <p className="text-[12.5px] underline underline-offset-2">
                  GOVERNMENT OF TELANGANA
                </p>
                <p className="mt-2 text-[12.5px] underline underline-offset-2">
                  REVENUE DEPARTMENT
                </p>
                <p className="text-[12.5px] underline underline-offset-2">APPLICATION</p>
                <p className="text-[12.5px] underline underline-offset-2">
                  INCOME CERTIFICATE
                </p>
              </div>
              <div
                className="h-[64px] w-[64px] shrink-0"
                dangerouslySetInnerHTML={{ __html: TELANGANA_EMBLEM_SVG }}
              />
            </div>

            {/* To The Tahsildar / Date / Photo Box */}
            <div className="mt-1 flex items-start justify-between gap-4">
              <div className="w-[64%]">
                <p>To</p>
                <p className="mb-1">The Tahsildar</p>
                <div className="mb-1.5 flex items-end gap-1.5">
                  <PdfInlineInput
                    value={draft.tahsildarMandal}
                    editable={editMode}
                    onChange={(v) => setField("tahsildarMandal", v)}
                    className="min-w-[100px] flex-1"
                  />
                  <span>Mandal,</span>
                </div>
                <div className="mb-2 flex items-end gap-1.5">
                  <PdfInlineInput
                    value={draft.tahsildarDistrict}
                    editable={editMode}
                    onChange={(v) => setField("tahsildarDistrict", v)}
                    className="min-w-[100px] flex-1"
                  />
                  <span className="whitespace-nowrap">Dist Telangana.</span>
                </div>
                <div className="mt-2 flex items-center gap-1">
                  <span className="font-bold">Date :</span>
                  <PdfTinyInput
                    value={draft.dateDay}
                    editable={editMode}
                    onChange={(v) => setField("dateDay", v.replace(/\D/g, "").slice(0, 2))}
                  />
                  <span>/</span>
                  <PdfTinyInput
                    value={draft.dateMonth}
                    editable={editMode}
                    onChange={(v) => setField("dateMonth", v.replace(/\D/g, "").slice(0, 2))}
                  />
                  <span>/ 20</span>
                  <PdfTinyInput
                    value={draft.dateYearShort}
                    editable={editMode}
                    onChange={(v) =>
                      setField("dateYearShort", v.replace(/\D/g, "").slice(0, 2))
                    }
                  />
                </div>
              </div>

              <div className="w-[32mm] shrink-0 text-center">
                <div className="mx-auto mb-0.5 flex h-[35mm] w-[30mm] items-center justify-center overflow-hidden border border-[#111] bg-white">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="Passport Size Photo"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <strong className="text-[11px]">Photo</strong>
              </div>
            </div>

            {/* Applicant Lines */}
            <div className="mt-3 space-y-2.5">
              <div className="flex items-end gap-1.5">
                <span className="w-[242px] shrink-0 font-extrabold">Applicant Name</span>
                <span>:</span>
                <PdfInlineInput
                  value={draft.applicantName}
                  editable={editMode}
                  onChange={(v) => setField("applicantName", v)}
                  className="flex-1"
                />
              </div>

              <div className="flex items-end gap-1.5">
                <span className="w-[242px] shrink-0 font-bold">
                  <strong>Relation</strong> : S/o,D/o,W/o,H/o,F/o,C/o,(with Name)
                </span>
                <span>:</span>
                {editMode ? (
                  <div className="flex flex-1 items-end gap-1">
                    <select
                      value={draft.relationPrefix}
                      onChange={(e) =>
                        setField("relationPrefix", e.target.value as IncomeRelationPrefix)
                      }
                      className="border-b border-dashed border-sky-600 bg-sky-50/75 px-1 pb-0.5 text-[10.5px] font-bold"
                    >
                      {(["S/o", "D/o", "W/o", "H/o", "F/o", "C/o"] as const).map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={draft.relationName}
                      onChange={(e) => setField("relationName", e.target.value)}
                      className="min-w-[60px] flex-1 border-b border-dashed border-sky-600 bg-sky-50/75 px-1.5 pb-0.5 text-[11px] font-bold focus:outline-none"
                    />
                  </div>
                ) : (
                  <span className="min-h-[15px] flex-1 border-b border-[#111] px-1.5 pb-0.5 text-[11px] font-bold text-slate-900">
                    {draft.relationName.trim()
                      ? `${draft.relationPrefix} ${draft.relationName.trim()}`
                      : "\u00A0"}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 pt-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold">Gender :</span>
                  <button
                    type="button"
                    disabled={!editMode}
                    onClick={() => setField("gender", "Male")}
                    className={`${
                      draft.gender === "Male"
                        ? "font-extrabold underline underline-offset-2"
                        : "opacity-60"
                    } ${editMode ? "cursor-pointer" : "cursor-default"}`}
                  >
                    Male
                  </button>
                  <span>/</span>
                  <button
                    type="button"
                    disabled={!editMode}
                    onClick={() => setField("gender", "Female")}
                    className={`${
                      draft.gender === "Female"
                        ? "font-extrabold underline underline-offset-2"
                        : "opacity-60"
                    } ${editMode ? "cursor-pointer" : "cursor-default"}`}
                  >
                    Female
                  </button>
                </div>

                <div className="flex items-end gap-1.5">
                  <span className="shrink-0 font-extrabold whitespace-nowrap">
                    Date of Birth <span className="text-red-600">*</span> :
                  </span>
                  <PdfInlineInput
                    value={draft.dateOfBirth}
                    editable={editMode}
                    onChange={(v) => setField("dateOfBirth", v)}
                    className="flex-1"
                  />
                </div>
              </div>
            </div>

            {/* ADDRESS */}
            <p className="mt-3 mb-2 text-[11.5px] font-extrabold underline underline-offset-2">
              ADDRESS:
            </p>
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <PdfRow label="Door No" value={draft.doorNo} editable={editMode} onChange={(v) => setField("doorNo", v)} />
                <PdfRow label="Locality/ Land Mark" value={draft.localityLandmark} editable={editMode} onChange={(v) => setField("localityLandmark", v)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <PdfRow label="District" value={draft.district} editable={editMode} onChange={(v) => setField("district", v)} />
                <PdfRow label="Mandal" value={draft.mandal} editable={editMode} onChange={(v) => setField("mandal", v)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <PdfRow label="Village" value={draft.village} editable={editMode} onChange={(v) => setField("village", v)} />
                <PdfRow label="Pin code" value={draft.pinCode} editable={editMode} onChange={(v) => setField("pinCode", v.replace(/\D/g, "").slice(0, 6))} />
              </div>
            </div>

            {/* Ration / Mobile / Aadhaar (Masked) */}
            <div className="mt-3 w-[72%] space-y-2">
              <div className="flex items-end gap-1.5">
                <span className="w-[128px] shrink-0 font-extrabold">Ration Card No</span>
                <span>:</span>
                <PdfInlineInput
                  value={draft.rationCardNo}
                  editable={editMode}
                  onChange={(v) => setField("rationCardNo", v.toUpperCase())}
                  className="flex-1"
                />
              </div>
              <div className="flex items-end gap-1.5">
                <span className="w-[128px] shrink-0 font-extrabold">Mobile No</span>
                <span>:</span>
                <PdfInlineInput
                  value={draft.mobileNo}
                  editable={editMode}
                  onChange={(v) => setField("mobileNo", v.replace(/\D/g, "").slice(0, 10))}
                  className="flex-1"
                />
              </div>
              <div className="flex items-end gap-1.5">
                <span className="w-[128px] shrink-0 font-extrabold">AADHAAR NO</span>
                <span>:</span>
                <span className="min-h-[15px] flex-1 border-b border-[#111] px-1.5 pb-0.5 font-mono text-[11px] font-bold text-slate-900">
                  {draft.aadhaarMasked || "\u00A0"}
                </span>
              </div>
            </div>

            {/* INCOME FROM ALL SOURCES */}
            <p className="mt-3.5 mb-2.5 text-center text-[11.5px] font-extrabold underline underline-offset-2">
              INCOME FROM ALL SOURCES (JOB, BUSINESS OR OTHERS) :
            </p>
            <div className="space-y-1.5">
              <PdfIncomeRow
                label="Income from Land and Buildings"
                value={draft.incomeLandBuildings}
                editable={editMode}
                onChange={(v) => setField("incomeLandBuildings", v)}
              />
              <div className="flex items-end justify-between gap-2.5">
                <div className="flex flex-[1.25] items-end gap-1.5">
                  <PdfInlineInput
                    value={draft.businessType}
                    editable={editMode}
                    onChange={(v) => setField("businessType", v)}
                    className="min-w-[80px] flex-1"
                  />
                  <span className="whitespace-nowrap">By Business</span>
                </div>
                <div className="flex w-[205px] items-end gap-1">
                  <span>Rs.</span>
                  <PdfInlineInput
                    value={draft.incomeBusiness}
                    editable={editMode}
                    onChange={(v) =>
                      setField("incomeBusiness", v.replace(/[^0-9]/g, ""))
                    }
                    className="flex-1"
                  />
                </div>
              </div>
              <PdfIncomeRow
                label="Total Income of husband and Wife"
                value={draft.incomeHusbandWife}
                editable={editMode}
                onChange={(v) => setField("incomeHusbandWife", v)}
              />
              <div className="flex items-end justify-between gap-2.5">
                <div className="flex flex-[1.25] items-end gap-1.5">
                  <PdfInlineInput
                    value={draft.dailyWageNote}
                    editable={editMode}
                    onChange={(v) => setField("dailyWageNote", v)}
                    className="min-w-[80px] flex-1"
                  />
                  <span className="whitespace-nowrap">Daily wage Earner</span>
                </div>
                <div className="flex w-[205px] items-end gap-1">
                  <span>Rs.</span>
                  <PdfInlineInput
                    value={draft.incomeDailyWage}
                    editable={editMode}
                    onChange={(v) =>
                      setField("incomeDailyWage", v.replace(/[^0-9]/g, ""))
                    }
                    className="flex-1"
                  />
                </div>
              </div>
              <PdfIncomeRow
                label="Income from Others Source's"
                value={draft.incomeOtherSources}
                editable={editMode}
                onChange={(v) => setField("incomeOtherSources", v)}
              />
              <p className="pt-0.5 text-[10.5px]">(Total Income Details)</p>
              <div className="flex items-end justify-between gap-2.5 pt-1">
                <div className="flex-[1.25] text-center font-extrabold">
                  Total &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:
                </div>
                <div className="flex w-[205px] items-end gap-1">
                  <strong>Rs.</strong>
                  <span className="min-h-[15px] flex-1 border-b border-[#111] px-1.5 pb-0.5 font-mono text-[11px] font-extrabold text-slate-900">
                    {totalStr || "\u00A0"}
                  </span>
                </div>
              </div>
            </div>

            {/* Purpose */}
            <div className="mt-3 flex items-end gap-1.5">
              <span className="w-[190px] shrink-0 font-extrabold">
                Purpose of Certificate
              </span>
              <span>:</span>
              <PdfInlineInput
                value={draft.purpose}
                editable={editMode}
                onChange={(v) => setField("purpose", v)}
                className="flex-1"
              />
            </div>

            {/* Declaration */}
            <p className="mt-3 indent-7 text-[11px] leading-relaxed">
              The information submitted is true and accurate to the best of my knowledge.
              If the information found incorrect, legal action as deemed fit.
            </p>

            {/* Dual Compact Paper-Sized Signatures */}
            <div className="mt-2 flex items-end justify-between px-4">
              <div className="text-center" style={{ width: `${SIGNATURE_BOX_WIDTH}px` }}>
                <div
                  className="flex w-full items-end justify-center overflow-hidden"
                  style={{
                    height: `${SIGNATURE_STAGE_HEIGHT}px`,
                    paddingBottom: `${SIGNATURE_BASELINE_GAP}px`,
                  }}
                >
                  {parentsSigUrl ? (
                    <img
                      src={parentsSigUrl}
                      alt="Parents Signature"
                      className="block h-auto w-auto border-0 bg-transparent object-contain shadow-none outline-none"
                      style={{
                        maxWidth: `${SIGNATURE_MAX_WIDTH}px`,
                        maxHeight: `${SIGNATURE_MAX_HEIGHT}px`,
                      }}
                    />
                  ) : null}
                </div>
                <div className="border-t border-[#111] pt-1 text-[11px] font-extrabold">
                  Parents Signature.
                </div>
              </div>

              <div className="text-center" style={{ width: `${SIGNATURE_BOX_WIDTH}px` }}>
                <div
                  className="flex w-full items-end justify-center overflow-hidden"
                  style={{
                    height: `${SIGNATURE_STAGE_HEIGHT}px`,
                    paddingBottom: `${SIGNATURE_BASELINE_GAP}px`,
                  }}
                >
                  {appSigUrl ? (
                    <img
                      src={appSigUrl}
                      alt="Signature of the Applicant"
                      className="block h-auto w-auto border-0 bg-transparent object-contain shadow-none outline-none"
                      style={{
                        maxWidth: `${SIGNATURE_MAX_WIDTH}px`,
                        maxHeight: `${SIGNATURE_MAX_HEIGHT}px`,
                      }}
                    />
                  ) : null}
                </div>
                <div className="border-t border-[#111] pt-1 text-[11px] font-extrabold">
                  Signature of the Applicant
                </div>
              </div>
            </div>

            {/* Official Documents Checklist */}
            <div className="mt-3 text-[9.8px] leading-snug">
              <p className="mb-1 text-[10.8px] font-extrabold underline underline-offset-2">
                DOCUMENTS :
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>Application Form</strong>
                  <span className="font-extrabold text-red-600">*</span>
                </li>
                <li>
                  <strong>Proof of Address</strong>
                  <span className="font-extrabold text-red-600">*</span>: Aadhaar Card/
                  EPIC Card/ Gas Bill/ Electricity Bill/ Bank Passbook/ Ration Card/
                  Driving License/ Post Office Account Statement/ Government-Issued Photo
                  ID or PSU-Issued Service Photo ID Card.
                </li>
                <li>
                  <strong>Proof of Identity</strong>
                  <span className="font-extrabold text-red-600">*</span>: Aadhaar Card/
                  EPIC Card or Any Other Identity Proof.
                </li>
                <li>
                  <strong>Proof of Income</strong>
                  <span className="font-extrabold text-red-600">*</span>: FSC Card/ Copy
                  of IT Returns/ Pay Slip or Any Other Document Showing Income.
                </li>
                <li>
                  <strong>Passport Size Photo</strong>
                  <span className="font-extrabold text-red-600">*</span>
                </li>
              </ul>
            </div>
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}

function PdfInlineInput({
  value,
  editable,
  onChange,
  className = "",
}: {
  value: string;
  editable: boolean;
  onChange: (next: string) => void;
  className?: string;
}) {
  if (editable) {
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`min-w-[36px] border-b border-dashed border-sky-600 bg-sky-50/75 px-1 pb-0.5 text-[11px] font-bold text-slate-900 focus:outline-none ${className}`}
      />
    );
  }
  return (
    <span
      className={`inline-block min-h-[15px] min-w-[36px] border-b border-[#111] px-1 pb-0.5 text-[11px] font-bold text-slate-900 ${className}`}
    >
      {value || "\u00A0"}
    </span>
  );
}

function PdfTinyInput({
  value,
  editable,
  onChange,
}: {
  value: string;
  editable: boolean;
  onChange: (next: string) => void;
}) {
  if (editable) {
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-7 border-b border-dashed border-sky-600 bg-sky-50/75 text-center text-[11px] font-bold focus:outline-none"
      />
    );
  }
  return (
    <span className="inline-block min-w-[24px] border-b border-[#111] text-center text-[11px] font-bold">
      {value || "\u00A0"}
    </span>
  );
}

function PdfRow({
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
      <span className="shrink-0 font-bold whitespace-nowrap">{label} :</span>
      <PdfInlineInput value={value} editable={editable} onChange={onChange} className="flex-1" />
    </div>
  );
}

function PdfIncomeRow({
  label,
  value,
  editable,
  onChange,
}: {
  label: string;
  value: string;
  editable: boolean;
  onChange: (digitsOnly: string) => void;
}) {
  return (
    <div className="flex items-end justify-between gap-2.5">
      <div className="flex-[1.25]">{label}</div>
      <div className="flex w-[205px] items-end gap-1">
        <span>Rs.</span>
        <PdfInlineInput
          value={value}
          editable={editable}
          onChange={(v) => onChange(v.replace(/[^0-9]/g, ""))}
          className="flex-1"
        />
      </div>
    </div>
  );
}
