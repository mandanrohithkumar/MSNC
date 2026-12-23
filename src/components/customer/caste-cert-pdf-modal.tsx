"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Pencil,
  Printer,
  Save,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { getUploadedFile } from "@/lib/file-storage";
import {
  findCasteApplicantSignatureDoc,
  findCasteGuardianSignatureDoc,
  runCasteCertVerification,
  type CasteCertDraft,
} from "@/lib/caste-cert-form";
import {
  SIGNATURE_INK_HEX,
  extractSignatureMask,
  renderSignatureFromMask,
  type ExtractedSignatureMask,
  type SignatureInkColor,
} from "@/lib/signature-cleanup";
import type { UploadedFileRef, UserAccount } from "@/lib/types";

interface CasteCertPdfModalProps {
  open: boolean;
  initialDraft: CasteCertDraft;
  user: UserAccount | null;
  uploadedDocs: UploadedFileRef[];
  onClose: () => void;
  onSaveDraft: (draft: CasteCertDraft) => void;
  onConfirmSubmit: (
    draft: CasteCertDraft,
    cleanedApplicantSigUrl: string | null,
    cleanedGuardianSigUrl: string | null
  ) => void;
}

const SIGNATURE_BOX_WIDTH = 196;
const SIGNATURE_MAX_WIDTH = 160;
const SIGNATURE_MAX_HEIGHT = 36;
const SIGNATURE_STAGE_HEIGHT = 42;
const SIGNATURE_BASELINE_GAP = 2;

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function dotLine(value: string, minWidth = "44px"): string {
  return `<span style="flex:1;min-width:${minWidth};border-bottom:1.1px dotted #111;padding:0 4px 1px;min-height:15px;font-size:10.8px;font-weight:700;color:#0f172a;display:inline-block;">${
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

function buildPrintableCasteCertHtml(
  draft: CasteCertDraft,
  applicantSigUrl: string | null,
  guardianSigUrl: string | null
): string {
  const genderTelugu =
    draft.gender === "Female"
      ? "స్త్రీ (Female)"
      : draft.gender === "Male"
        ? "పురుషుడు (Male)"
        : "";
  const prevNote =
    draft.previousCertIssued === "Yes"
      ? `Yes${draft.previousCertOfficer ? ` — ${draft.previousCertOfficer}` : ""}`
      : "No";

  const sigImg = (url: string | null, alt: string) =>
    url
      ? `<img src="${url}" alt="${alt}" style="max-width:44mm;max-height:10mm;width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;background:transparent;border:none;outline:none;box-shadow:none;filter:none;" />`
      : `<div style="height:10mm;"></div>`;

  return `<!DOCTYPE html>
<html lang="te">
<head>
<meta charset="utf-8" />
<title>Telangana Form-2 Caste Certificate Application</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #111; font-family: "Nirmala UI", "Noto Sans Telugu", Gautami, Arial, sans-serif; }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 12mm 16mm 12mm;
    margin: 0 auto;
    background: #fff;
    position: relative;
    overflow: hidden;
    page-break-after: always;
    font-size: 11px;
    line-height: 1.5;
  }
  .page:last-child { page-break-after: auto; }
  .title { text-align: center; font-size: 20px; font-weight: 800; margin: 0; }
  .subtitle { text-align: center; font-size: 12.5px; font-weight: 700; margin: 2px 0 10px; }
  .row { display: flex; align-items: flex-end; gap: 6px; margin-bottom: 5px; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 5px; }
  .two-col .row { margin-bottom: 0; }
  .indent { text-indent: 28px; margin: 4px 0 6px; }
  .decl-title { text-align: center; font-size: 12px; font-weight: 800; margin: 8px 0 4px; }
  .footer-sigs { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 8px; gap: 10px; }
  .place-col { width: 170px; font-size: 10.5px; }
  .sig-col { width: ${SIGNATURE_BOX_WIDTH}px; text-align: center; }
  .sig-stage { display: flex; align-items: flex-end; justify-content: center; height: 12mm; padding-bottom: 2px; overflow: hidden; }
  .sig-label { border-top: 1px solid #111; padding-top: 3px; font-size: 10px; font-weight: 700; }
  .p2-title { text-align: center; font-size: 13px; font-weight: 800; margin: 16px 0 10px; }
  .p2-body { font-size: 12px; line-height: 2.2; }
  .dot-blank { display: inline-block; border-bottom: 1.2px dotted #111; min-width: 140px; }
  .right-block { text-align: right; margin: 28px 18px 10px 0; font-size: 11.5px; line-height: 1.9; }
  .officers { display: flex; justify-content: space-between; margin-top: 66px; font-size: 12px; font-weight: 700; padding: 0 12px; }
</style>
</head>
<body>
  <!-- PAGE 1 -->
  <div class="page">
    <h1 class="title">తెలంగాణ ప్రభుత్వం</h1>
    <p class="subtitle">ఫారం-2 (నియమం)</p>

    <p style="margin:0 0 4px;font-weight:600;">తహశీల్దారు / రెవిన్యూ డివిజన్ అధికారి / ఉప కలెక్టరు / సహాయ కలెక్టరు</p>
    <div class="row" style="margin-bottom:6px;">
      ${dotLine(draft.mandalOrDivision, "120px")}
      <span style="white-space:nowrap;">మండలం / డివిజన్</span>
      ${dotLine(draft.district, "120px")}
      <span style="white-space:nowrap;">జిల్లా</span>
    </div>

    <p style="margin:4px 0 2px;">అయ్యా,</p>
    <p class="indent">నాకు మరియు నా కుమారుడు / కుమార్తెకు షెడ్యూలు కులము మరియు వెనుకబడిన తరగతుల కులధృవీకరణ పత్రము పొందుటకు ఈ క్రింది వివరాలు సమర్పించుకొనుచున్నాను.</p>

    <div class="two-col">
      <div class="row"><span>1. ధరఖాస్తుదారుడి పేరు:</span>${dotLine(draft.applicantName)}</div>
      <div class="row"><span>2. స్త్రీ / పురుషుడా?</span>${dotLine(genderTelugu)}</div>
    </div>
    <div class="two-col">
      <div class="row"><span>3. అ) తండ్రి / భర్త పేరు:</span>${dotLine(draft.fatherOrHusbandName)}</div>
      <div class="row"><span>ఆ) తల్లి పేరు:</span>${dotLine(draft.motherName)}</div>
    </div>
    <div class="row">
      <span>4. చిరునామా: ఇంటి నెం:</span>${dotLine(draft.houseNo, "55px")}
      <span>వీధి / వార్డ్:</span>${dotLine(draft.streetWard, "70px")}
      <span>గ్రామము/పట్టణము:</span>${dotLine(draft.villageTown, "70px")}
    </div>
    <div class="two-col">
      <div class="row"><span>5. పుట్టిన తేది:</span>${dotLine(draft.dateOfBirth)}</div>
      <div class="row"><span>6. ఆధార్ కార్డు నెం:</span>${dotLine(draft.aadhaarMasked)}</div>
    </div>
    <div class="two-col">
      <div class="row"><span>7. మొబైల్ నెం:</span>${dotLine(draft.mobileNo)}</div>
      <div class="row"><span>8. రేషన్ కార్డు నెం:</span>${dotLine(draft.rationCardNo)}</div>
    </div>

    <div class="row" style="margin:6px 0;">
      <span style="white-space:nowrap;">పై ధ్రువపత్రము</span>${dotLine(draft.purpose, "130px")}<span style="white-space:nowrap;">నిమిత్తము కావలెను, కావున ఇప్పించగోరుతున్నాను.</span>
    </div>

    <div class="row" style="align-items:baseline;">
      <span>9. ధరఖాస్తు దారుడికి గతంలో జారీ చేయబడిన కుల ధృవీకరణ పత్రము ఏ అధికారి ద్వారా నైన జారీ చేయబడి ఉన్నట్లయితే సదరు కాపీని జతపరచవలెను: <strong>${esc(prevNote)}</strong></span>
    </div>

    <p style="margin:5px 0 2px;">10. కుల ధృవీకరణ పత్రము ఏ కులమునకు చెందినదో కావలెను ఉప కులము తో సహా పూర్తి వివరములు తెలియజేయవలెను.</p>
    <div class="row" style="padding-left:18px;">${dotLine(draft.requestedCasteSubCaste)}</div>

    <div class="row" style="margin-top:4px;"><span style="white-space:nowrap;">11. అ) తండ్రి యొక్క కులము (ఉప కులము తో సహా):</span>${dotLine(draft.fatherCasteSubCaste)}</div>
    <div class="row" style="padding-left:18px;"><span style="white-space:nowrap;">ఆ) తల్లి యొక్క కులము (ఉప కులము తో సహా):</span>${dotLine(draft.motherCasteSubCaste)}</div>

    <div class="row"><span style="white-space:nowrap;">12. ధరఖాస్తుదారుడు ఏ మతమునకు చెందినవాడు:</span>${dotLine(draft.applicantReligion)}</div>
    <div class="two-col">
      <div class="row"><span style="white-space:nowrap;">13. అ) తండ్రి ఏ మతమునకు చెందినవాడు:</span>${dotLine(draft.fatherReligion)}</div>
      <div class="row"><span style="white-space:nowrap;">ఆ) తల్లి ఏ మతమునకు చెందినవాడు:</span>${dotLine(draft.motherReligion)}</div>
    </div>

    <p style="margin:4px 0 2px;">14. ధరఖాస్తుదారుడు అతడు ఆమె తల్లిదండ్రులకు సహజంగా జన్మించారా? లేక కుమారుడా / కుమార్తె అయ్యి ఉన్నారా?</p>
    <div class="row" style="padding-left:18px;">${dotLine(draft.parentageStatus)}</div>

    <p class="decl-title">డిక్లరేషన్</p>
    <p style="margin:0 0 6px;font-size:10.3px;line-height:1.5;text-align:justify;">
      ధరఖాస్తులో నేను మరియు మా ద్వారా నిక్షిప్తం చేయబడిన సమాచారము అంతయు నిజము మరియు నిర్దారితము. కులము ధృవీకరణ పత్రము కొరకు దరఖాస్తుకు జత చేయబడిన ఋజు పత్రములు అన్నియు యధార్ధమైనవి, అందలి విషయములు అన్నియు యధార్ధములు మరియు వాస్తవములు, పైన చెప్పబడిన వాటిలో ఏవైనా తేలినచో 1993 సంవత్సరము చట్టం 16 లోని నియమము 10 ప్రకారం చట్ట పరమైన శిక్షకు భాధ్యుడు అగుదునని తెలియజేసుకొనుచున్నాను.
    </p>

    <div class="footer-sigs">
      <div class="place-col">
        <div class="row"><span>స్థలం:</span>${dotLine(draft.declarationPlace, "60px")}</div>
        <div class="row"><span>తేది:</span>${dotLine(draft.declarationDate, "60px")}</div>
      </div>

      <div class="sig-col">
        <div class="sig-stage">${sigImg(guardianSigUrl, "Parent / Guardian Signature")}</div>
        <div class="sig-label">తల్లి / తండ్రి భర్త / సంరక్షకుడు సంతకం</div>
      </div>

      <div class="sig-col">
        <div class="sig-stage">${sigImg(applicantSigUrl, "Applicant Signature")}</div>
        <div class="sig-label">ధరఖాస్తు దారుని సంతకం</div>
      </div>
    </div>
  </div>

  <!-- PAGE 2: Official Endorsement Reference (Read-Only) -->
  <div class="page">
    <p style="text-align:right;font-weight:800;text-decoration:underline;margin:0 0 8px;">Caste</p>

    <p class="p2-title" style="margin-top:4px;">గ్రామ రెవెన్యూ అధికారి నివేదిక</p>
    <p class="p2-body">
      శ్రీ/శ్రీమతి/కుమారి/కుమారుడు <span class="dot-blank" style="min-width:190px;"></span> తండ్రి/భర్త <span class="dot-blank" style="min-width:155px;"></span>
      గారు రేషన్ కార్డు/ఆధార్ కార్డు/ఓటరు కార్డు ప్రకారం <span class="dot-blank" style="min-width:140px;"></span> గ్రామమునకు చెందినవారు.
      వీరి దరఖాస్తు పై గ్రామములో విచారణ చేయగా మరియు గతంలో జారీ చేసిన కుల ధృవ పత్రము/ అఫిడవిట్ ప్రకారం శ్రీ/శ్రీమతి/కుమారి/కుమారుడు <span class="dot-blank" style="min-width:150px;"></span> తండ్రి <span class="dot-blank" style="min-width:130px;"></span>
      గారు <span class="dot-blank" style="min-width:130px;"></span> కులం <span class="dot-blank" style="min-width:120px;"></span> గ్రూప్‌కు చెందినవారుగా ధృవీకరించనైనది.
    </p>
    <div class="right-block">
      <div>గ్రామ రెవెన్యూ అధికారి</div>
      <div>గ్రామము ........................</div>
    </div>

    <p class="p2-title">మండల రెవెన్యూ ఇన్స్పెక్టర్ నివేదిక</p>
    <p class="p2-body">
      గ్రామములో విచారణ మరియు దరఖాస్తుదారు సమర్పించిన ధృవపత్రముల ఆధారంగా శ్రీ/శ్రీమతి/కుమారి/కుమారుడు <span class="dot-blank" style="min-width:210px;"></span> తండ్రి / భర్త <span class="dot-blank" style="min-width:170px;"></span>
      గారు <span class="dot-blank" style="min-width:145px;"></span> కులం <span class="dot-blank" style="min-width:145px;"></span> గ్రూప్‌కు చెందినవారుగా ధృవీకరించనైనది.
    </p>
    <div class="right-block">
      <div>మండల రెవెన్యూ ఇన్స్పెక్టర్</div>
      <div>........................ మండలం</div>
    </div>

    <p style="font-size:12px;font-weight:800;margin:28px 0 6px;">సమర్పణ:</p>
    <p class="p2-body">
      గ్రామ రెవెన్యూ అధికారి మరియు మండల రెవెన్యూ ఇన్స్పెక్టర్ గార్ల విచారణ నివేదిక మరియు దరఖాస్తుదారు సమర్పించిన ధృవ పత్రములు పరిశీలించగా సర్టిఫికెట్ పొందే వ్యక్తి <span class="dot-blank" style="min-width:140px;"></span>
      కులం <span class="dot-blank" style="min-width:120px;"></span> గ్రూప్‌నకు చెందినవారుగా తెలియుచున్నది.
      <br/>కావున కుల ధృవ పత్రము జారీకి తమరి పరిశీలనకు, ఆమోదమునకు మరియు ఇట్టి ఫైల్‌ను డి.డిస్ నందు ముగించుటకు తమరి అనుమతికై సమర్పించనైనది.
    </p>

    <div class="officers">
      <span>సెక్షన్ అసిస్టెంట్</span>
      <span>ఉప తహశీల్దార్</span>
      <span>తహశీల్దార్</span>
    </div>
  </div>
</body>
</html>`;
}

export function CasteCertPdfModal({
  open,
  initialDraft,
  user,
  uploadedDocs,
  onClose,
  onSaveDraft,
  onConfirmSubmit,
}: CasteCertPdfModalProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<CasteCertDraft>(initialDraft);
  const [editMode, setEditMode] = useState(false);

  const [appSigMask, setAppSigMask] = useState<ExtractedSignatureMask | null>(null);
  const [appSigUrl, setAppSigUrl] = useState<string | null>(null);

  const [guardianSigMask, setGuardianSigMask] = useState<ExtractedSignatureMask | null>(null);
  const [guardianSigUrl, setGuardianSigUrl] = useState<string | null>(null);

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
    const revokers: Array<() => void> = [];

    const loadSigs = async () => {
      const appDoc = findCasteApplicantSignatureDoc(uploadedDocs);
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

      const guardDoc = findCasteGuardianSignatureDoc(uploadedDocs);
      if (
        guardDoc &&
        (guardDoc.mimeType.startsWith("image/") ||
          /\.(png|jpe?g|webp|gif|bmp)$/i.test(guardDoc.fileName))
      ) {
        const res = await resolveDocSourceUrl(guardDoc);
        revokers.push(res.revoke);
        if (res.url && !cancelled) {
          const mask = await extractSignatureMask(res.url);
          if (!cancelled) setGuardianSigMask(mask);
        } else if (!cancelled) {
          setGuardianSigMask(null);
          setGuardianSigUrl(null);
        }
      } else if (!cancelled) {
        setGuardianSigMask(null);
        setGuardianSigUrl(null);
      }
    };

    void loadSigs();
    return () => {
      cancelled = true;
      for (const r of revokers) r();
    };
  }, [open, uploadedDocs]);

  useEffect(() => {
    const ink = draft.signatureInk ?? "black";
    if (appSigMask) setAppSigUrl(renderSignatureFromMask(appSigMask, ink) || null);
    if (guardianSigMask) {
      setGuardianSigUrl(renderSignatureFromMask(guardianSigMask, ink) || null);
    }
  }, [appSigMask, guardianSigMask, draft.signatureInk]);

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
    () => runCasteCertVerification(draft, user, uploadedDocs),
    [draft, user, uploadedDocs]
  );

  const mismatchCount = verificationItems.filter((i) => i.status === "mismatch").length;
  const warningCount = verificationItems.filter((i) => i.status === "warning").length;

  const setField = <K extends keyof CasteCertDraft>(key: K, value: CasteCertDraft[K]) => {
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
    const html = buildPrintableCasteCertHtml(draft, appSigUrl, guardianSigUrl);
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

  const genderTelugu =
    draft.gender === "Female"
      ? "స్త్రీ (Female)"
      : draft.gender === "Male"
        ? "పురుషుడు (Male)"
        : "";
  const prevNote =
    draft.previousCertIssued === "Yes"
      ? `Yes${draft.previousCertOfficer ? ` — ${draft.previousCertOfficer}` : ""}`
      : "No";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Caste Certificate Form-2 PDF Preview"
      className="ration-print-host fixed inset-0 z-[90] flex flex-col bg-slate-950/75 backdrop-blur-md"
    >
      {/* Top Preview Controls Bar */}
      <div className="shrink-0 border-b border-white/10 bg-slate-900/95 px-4 py-3 text-white shadow-lg no-print sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold sm:text-base">
              Review Caste Certificate (Form-2) PDF Before Dispatch
            </h2>
            <p className="text-[11px] text-slate-300 sm:text-xs">
              Page 1 is editable in Edit mode. Page 2 (VRO / MRI / Tahsildar) is locked read-only for officials.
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
              onClick={() => onConfirmSubmit(draft, appSigUrl, guardianSigUrl)}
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
              Caste Certificate Verification Check (Act 16 of 1993)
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

        {/* Locked 2-Page A4 Telangana Form-2 */}
        <div
          data-no-translate="true"
          className="mx-auto flex flex-col items-center gap-6 overflow-x-auto pb-8"
        >
          {/* PAGE 1: Customer Application */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[16mm] py-[12mm] font-sans text-[11px] leading-normal text-[#111] shadow-2xl">
            <h1 className="text-center text-[20px] font-extrabold">తెలంగాణ ప్రభుత్వం</h1>
            <p className="mt-0.5 mb-2.5 text-center text-[12.5px] font-bold">
              ఫారం-2 (నియమం)
            </p>

            <p className="mb-1 font-semibold">
              తహశీల్దారు / రెవిన్యూ డివిజన్ అధికారి / ఉప కలెక్టరు / సహాయ కలెక్టరు
            </p>
            <div className="mb-1.5 flex items-end gap-1.5">
              <PdfDotInput
                value={draft.mandalOrDivision}
                editable={editMode}
                onChange={(v) => setField("mandalOrDivision", v)}
                className="min-w-[110px] flex-1"
              />
              <span className="whitespace-nowrap">మండలం / డివిజన్</span>
              <PdfDotInput
                value={draft.district}
                editable={editMode}
                onChange={(v) => setField("district", v)}
                className="min-w-[110px] flex-1"
              />
              <span className="whitespace-nowrap">జిల్లా</span>
            </div>

            <p className="mt-1">అయ్యా,</p>
            <p className="my-1 indent-7">
              నాకు మరియు నా కుమారుడు / కుమార్తెకు షెడ్యూలు కులము మరియు వెనుకబడిన తరగతుల
              కులధృవీకరణ పత్రము పొందుటకు ఈ క్రింది వివరాలు సమర్పించుకొనుచున్నాను.
            </p>

            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-3.5">
                <PdfRow
                  label="1. ధరఖాస్తుదారుడి పేరు:"
                  value={draft.applicantName}
                  editable={editMode}
                  onChange={(v) => setField("applicantName", v)}
                />
                <div className="flex items-end gap-1.5">
                  <span className="shrink-0 whitespace-nowrap">2. స్త్రీ / పురుషుడా?</span>
                  {editMode ? (
                    <select
                      value={draft.gender}
                      onChange={(e) =>
                        setField(
                          "gender",
                          e.target.value === "Female" || e.target.value === "Male"
                            ? e.target.value
                            : ""
                        )
                      }
                      className="flex-1 border-b border-dashed border-sky-600 bg-sky-50/75 px-1 text-[10.5px] font-bold"
                    >
                      <option value="">Select</option>
                      <option value="Female">Female (స్త్రీ)</option>
                      <option value="Male">Male (పురుషుడు)</option>
                    </select>
                  ) : (
                    <span className="min-h-[15px] flex-1 border-b border-dotted border-[#111] px-1 text-[10.8px] font-bold">
                      {genderTelugu || "\u00A0"}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <PdfRow
                  label="3. అ) తండ్రి / భర్త పేరు:"
                  value={draft.fatherOrHusbandName}
                  editable={editMode}
                  onChange={(v) => setField("fatherOrHusbandName", v)}
                />
                <PdfRow
                  label="ఆ) తల్లి పేరు:"
                  value={draft.motherName}
                  editable={editMode}
                  onChange={(v) => setField("motherName", v)}
                />
              </div>

              <div className="flex items-end gap-1.5">
                <span className="shrink-0 whitespace-nowrap">4. చిరునామా: ఇంటి నెం:</span>
                <PdfDotInput
                  value={draft.houseNo}
                  editable={editMode}
                  onChange={(v) => setField("houseNo", v)}
                  className="min-w-[55px] flex-1"
                />
                <span className="shrink-0 whitespace-nowrap">వీధి / వార్డ్:</span>
                <PdfDotInput
                  value={draft.streetWard}
                  editable={editMode}
                  onChange={(v) => setField("streetWard", v)}
                  className="min-w-[70px] flex-1"
                />
                <span className="shrink-0 whitespace-nowrap">గ్రామము/పట్టణము:</span>
                <PdfDotInput
                  value={draft.villageTown}
                  editable={editMode}
                  onChange={(v) => setField("villageTown", v)}
                  className="min-w-[70px] flex-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <PdfRow
                  label="5. పుట్టిన తేది:"
                  value={draft.dateOfBirth}
                  editable={editMode}
                  onChange={(v) => setField("dateOfBirth", v)}
                />
                <div className="flex items-end gap-1.5">
                  <span className="shrink-0 whitespace-nowrap">6. ఆధార్ కార్డు నెం:</span>
                  <span className="min-h-[15px] flex-1 border-b border-dotted border-[#111] px-1 font-mono text-[10.8px] font-bold">
                    {draft.aadhaarMasked || "\u00A0"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <PdfRow
                  label="7. మొబైల్ నెం:"
                  value={draft.mobileNo}
                  editable={editMode}
                  onChange={(v) =>
                    setField("mobileNo", v.replace(/\D/g, "").slice(0, 10))
                  }
                />
                <PdfRow
                  label="8. రేషన్ కార్డు నెం:"
                  value={draft.rationCardNo}
                  editable={editMode}
                  onChange={(v) => setField("rationCardNo", v.toUpperCase())}
                />
              </div>

              <div className="flex items-end gap-1.5 pt-0.5">
                <span className="shrink-0 whitespace-nowrap">పై ధ్రువపత్రము</span>
                <PdfDotInput
                  value={draft.purpose}
                  editable={editMode}
                  onChange={(v) => setField("purpose", v)}
                  className="flex-1"
                />
                <span className="shrink-0 whitespace-nowrap">
                  నిమిత్తము కావలెను, కావున ఇప్పించగోరుతున్నాను.
                </span>
              </div>

              <p className="pt-0.5 text-[10.6px]">
                9. ధరఖాస్తు దారుడికి గతంలో జారీ చేయబడిన కుల ధృవీకరణ పత్రము ఏ అధికారి ద్వారా
                నైన జారీ చేయబడి ఉన్నట్లయితే సదరు కాపీని జతపరచవలెను:{" "}
                <strong>{prevNote}</strong>
              </p>

              <p className="pt-0.5">
                10. కుల ధృవీకరణ పత్రము ఏ కులమునకు చెందినదో కావలెను ఉప కులము తో సహా పూర్తి
                వివరములు తెలియజేయవలెను.
              </p>
              <div className="pl-5">
                <PdfDotInput
                  value={draft.requestedCasteSubCaste}
                  editable={editMode}
                  onChange={(v) => setField("requestedCasteSubCaste", v)}
                  className="w-full"
                />
              </div>

              <PdfRow
                label="11. అ) తండ్రి యొక్క కులము (ఉప కులము తో సహా):"
                value={draft.fatherCasteSubCaste}
                editable={editMode}
                onChange={(v) => setField("fatherCasteSubCaste", v)}
              />
              <div className="pl-5">
                <PdfRow
                  label="ఆ) తల్లి యొక్క కులము (ఉప కులము తో సహా):"
                  value={draft.motherCasteSubCaste}
                  editable={editMode}
                  onChange={(v) => setField("motherCasteSubCaste", v)}
                />
              </div>

              <PdfRow
                label="12. ధరఖాస్తుదారుడు ఏ మతమునకు చెందినవాడు:"
                value={draft.applicantReligion}
                editable={editMode}
                onChange={(v) => setField("applicantReligion", v)}
              />

              <div className="grid grid-cols-2 gap-3.5">
                <PdfRow
                  label="13. అ) తండ్రి ఏ మతమునకు చెందినవాడు:"
                  value={draft.fatherReligion}
                  editable={editMode}
                  onChange={(v) => setField("fatherReligion", v)}
                />
                <PdfRow
                  label="ఆ) తల్లి ఏ మతమునకు చెందినవాడు:"
                  value={draft.motherReligion}
                  editable={editMode}
                  onChange={(v) => setField("motherReligion", v)}
                />
              </div>

              <p className="pt-0.5">
                14. ధరఖాస్తుదారుడు అతడు ఆమె తల్లిదండ్రులకు సహజంగా జన్మించారా? లేక కుమారుడా /
                కుమార్తె అయ్యి ఉన్నారా?
              </p>
              <div className="pl-5">
                <PdfDotInput
                  value={draft.parentageStatus}
                  editable={editMode}
                  onChange={(v) => setField("parentageStatus", v)}
                  className="w-full"
                />
              </div>
            </div>

            <p className="mt-2.5 mb-1 text-center text-[12px] font-extrabold">డిక్లరేషన్</p>
            <p className="text-justify text-[10.3px] leading-relaxed">
              ధరఖాస్తులో నేను మరియు మా ద్వారా నిక్షిప్తం చేయబడిన సమాచారము అంతయు నిజము మరియు
              నిర్దారితము. కులము ధృవీకరణ పత్రము కొరకు దరఖాస్తుకు జత చేయబడిన ఋజు పత్రములు
              అన్నియు యధార్ధమైనవి, అందలి విషయములు అన్నియు యధార్ధములు మరియు వాస్తవములు, పైన
              చెప్పబడిన వాటిలో ఏవైనా తేలినచో{" "}
              <strong>1993 సంవత్సరము చట్టం 16 లోని నియమము 10</strong> ప్రకారం చట్ట పరమైన
              శిక్షకు భాధ్యుడు అగుదునని తెలియజేసుకొనుచున్నాను.
            </p>

            {/* Footer: Place/Date + Dual Signatures */}
            <div className="mt-2.5 flex items-end justify-between gap-2.5">
              <div className="w-[170px] space-y-1.5 text-[10.5px]">
                <PdfRow
                  label="స్థలం:"
                  value={draft.declarationPlace}
                  editable={editMode}
                  onChange={(v) => setField("declarationPlace", v)}
                />
                <PdfRow
                  label="తేది:"
                  value={draft.declarationDate}
                  editable={editMode}
                  onChange={(v) => setField("declarationDate", v)}
                />
              </div>

              <div className="text-center" style={{ width: `${SIGNATURE_BOX_WIDTH}px` }}>
                <div
                  className="flex w-full items-end justify-center overflow-hidden"
                  style={{
                    height: `${SIGNATURE_STAGE_HEIGHT}px`,
                    paddingBottom: `${SIGNATURE_BASELINE_GAP}px`,
                  }}
                >
                  {guardianSigUrl ? (
                    <img
                      src={guardianSigUrl}
                      alt="Parent / Guardian Signature"
                      className="block h-auto w-auto border-0 bg-transparent object-contain shadow-none outline-none"
                      style={{
                        maxWidth: `${SIGNATURE_MAX_WIDTH}px`,
                        maxHeight: `${SIGNATURE_MAX_HEIGHT}px`,
                      }}
                    />
                  ) : null}
                </div>
                <div className="border-t border-[#111] pt-1 text-[10px] font-bold">
                  తల్లి / తండ్రి భర్త / సంరక్షకుడు సంతకం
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
                <div className="border-t border-[#111] pt-1 text-[10px] font-bold">
                  ధరఖాస్తు దారుని సంతకం
                </div>
              </div>
            </div>
          </article>

          {/* Read-Only Banner between pages (no-print) */}
          <div className="flex w-[210mm] items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 no-print">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Page 2 — Official Use Only (VRO, MRI, Section Assistant / Deputy Tahsildar
              / Tahsildar). Locked read-only reference.
            </span>
          </div>

          {/* PAGE 2: Locked Official Endorsement Reference */}
          <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[16mm] py-[14mm] font-sans text-[12px] leading-[2.2] text-[#111] shadow-2xl">
            <p className="mb-2 text-right font-extrabold underline underline-offset-2">
              Caste
            </p>

            <h2 className="mt-1 mb-3 text-center text-[13px] font-extrabold">
              గ్రామ రెవెన్యూ అధికారి నివేదిక
            </h2>
            <p>
              శ్రీ/శ్రీమతి/కుమారి/కుమారుడు{" "}
              <span className="inline-block min-w-[185px] border-b border-dotted border-[#111]" />{" "}
              తండ్రి/భర్త{" "}
              <span className="inline-block min-w-[155px] border-b border-dotted border-[#111]" />{" "}
              గారు రేషన్ కార్డు/ఆధార్ కార్డు/ఓటరు కార్డు ప్రకారం{" "}
              <span className="inline-block min-w-[140px] border-b border-dotted border-[#111]" />{" "}
              గ్రామమునకు చెందినవారు. వీరి దరఖాస్తు పై గ్రామములో విచారణ చేయగా మరియు గతంలో
              జారీ చేసిన కుల ధృవ పత్రము/ అఫిడవిట్ ప్రకారం శ్రీ/శ్రీమతి/కుమారి/కుమారుడు{" "}
              <span className="inline-block min-w-[150px] border-b border-dotted border-[#111]" />{" "}
              తండ్రి{" "}
              <span className="inline-block min-w-[130px] border-b border-dotted border-[#111]" />{" "}
              గారు{" "}
              <span className="inline-block min-w-[130px] border-b border-dotted border-[#111]" />{" "}
              కులం{" "}
              <span className="inline-block min-w-[120px] border-b border-dotted border-[#111]" />{" "}
              గ్రూప్‌కు చెందినవారుగా ధృవీకరించనైనది.
            </p>
            <div className="my-7 pr-4 text-right text-[11.5px] leading-relaxed">
              <div>గ్రామ రెవెన్యూ అధికారి</div>
              <div>గ్రామము ........................</div>
            </div>

            <h2 className="mt-6 mb-3 text-center text-[13px] font-extrabold">
              మండల రెవెన్యూ ఇన్స్పెక్టర్ నివేదిక
            </h2>
            <p>
              గ్రామములో విచారణ మరియు దరఖాస్తుదారు సమర్పించిన ధృవపత్రముల ఆధారంగా
              శ్రీ/శ్రీమతి/కుమారి/కుమారుడు{" "}
              <span className="inline-block min-w-[205px] border-b border-dotted border-[#111]" />{" "}
              తండ్రి / భర్త{" "}
              <span className="inline-block min-w-[165px] border-b border-dotted border-[#111]" />{" "}
              గారు{" "}
              <span className="inline-block min-w-[140px] border-b border-dotted border-[#111]" />{" "}
              కులం{" "}
              <span className="inline-block min-w-[140px] border-b border-dotted border-[#111]" />{" "}
              గ్రూప్‌కు చెందినవారుగా ధృవీకరించనైనది.
            </p>
            <div className="my-7 pr-4 text-right text-[11.5px] leading-relaxed">
              <div>మండల రెవెన్యూ ఇన్స్పెక్టర్</div>
              <div>........................ మండలం</div>
            </div>

            <p className="mt-7 mb-1.5 text-[12px] font-extrabold">సమర్పణ:</p>
            <p>
              గ్రామ రెవెన్యూ అధికారి మరియు మండల రెవెన్యూ ఇన్స్పెక్టర్ గార్ల విచారణ నివేదిక
              మరియు దరఖాస్తుదారు సమర్పించిన ధృవ పత్రములు పరిశీలించగా సర్టిఫికెట్ పొందే వ్యక్తి{" "}
              <span className="inline-block min-w-[140px] border-b border-dotted border-[#111]" />{" "}
              కులం{" "}
              <span className="inline-block min-w-[120px] border-b border-dotted border-[#111]" />{" "}
              గ్రూప్‌నకు చెందినవారుగా తెలియుచున్నది.
              <br />
              కావున కుల ధృవ పత్రము జారీకి తమరి పరిశీలనకు, ఆమోదమునకు మరియు ఇట్టి ఫైల్‌ను
              డి.డిస్ నందు ముగించుటకు తమరి అనుమతికై సమర్పించనైనది.
            </p>

            <div className="mt-16 flex justify-between px-3 text-[12px] font-bold">
              <span>సెక్షన్ అసిస్టెంట్</span>
              <span>ఉప తహశీల్దార్</span>
              <span>తహశీల్దార్</span>
            </div>
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}

function PdfDotInput({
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
        className={`min-w-[36px] border-b border-dashed border-sky-600 bg-sky-50/75 px-1 pb-0.5 text-[10.8px] font-bold text-slate-900 focus:outline-none ${className}`}
      />
    );
  }
  return (
    <span
      className={`inline-block min-h-[15px] min-w-[36px] border-b border-dotted border-[#111] px-1 pb-0.5 text-[10.8px] font-bold text-slate-900 ${className}`}
    >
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
      <span className="shrink-0 whitespace-nowrap">{label}</span>
      <PdfDotInput value={value} editable={editable} onChange={onChange} className="flex-1" />
    </div>
  );
}
