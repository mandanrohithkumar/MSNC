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
import { AADHAAR_REDACTED } from "@/lib/generic-cert-schema";
import {
  PAN_TITLE_OPTIONS,
  findPanPhotoDoc,
  findPanSignatureDoc,
  runPan49aVerification,
  type Pan49aDraft,
  type PanIncomeSourceKey,
  type PanTitle,
} from "@/lib/pan-49a-form";
import {
  SIGNATURE_INK_HEX,
  extractSignatureMask,
  renderSignatureFromMask,
  type ExtractedSignatureMask,
  type SignatureInkColor,
} from "@/lib/signature-cleanup";
import type { UploadedFileRef, UserAccount } from "@/lib/types";

interface Pan49aPdfModalProps {
  open: boolean;
  initialDraft: Pan49aDraft;
  user: UserAccount | null;
  uploadedDocs: UploadedFileRef[];
  onClose: () => void;
  onSaveDraft: (draft: Pan49aDraft) => void;
  onConfirmSubmit: (
    draft: Pan49aDraft,
    cleanedCrossSigUrl: string | null,
    cleanedMainSigUrl: string | null,
    cleanedDeclSigUrl: string | null
  ) => void;
}

const NAME_COLS = 25;
const SIG_MAX_W = 160;
const SIG_MAX_H = 36;

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function charGridHtml(value: string, count: number, cellH = "15px", widthStyle = "100%"): string {
  const str = value.toUpperCase();
  const cells = Array.from({ length: count }, (_, i) => {
    const ch = str[i] ?? "";
    return `<div style="border-right:${
      i === count - 1 ? "0" : "1px solid #000"
    };height:${cellH};display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;font-family:Arial,Helvetica,sans-serif;color:#000;overflow:hidden;">${
      ch ? esc(ch) : ""
    }</div>`;
  }).join("");
  return `<div style="display:grid;grid-template-columns:repeat(${count},minmax(0,1fr));border:1px solid #000;background:#fff;width:${widthStyle};">${cells}</div>`;
}

function chkHtml(checked: boolean, label: string, compact = false): string {
  return `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:${
    compact ? "8px" : "12px"
  };font-size:${compact ? "7.8px" : "8.2px"};color:#000;white-space:nowrap;">
    <span style="display:inline-flex;width:12px;height:12px;border:1px solid #000;background:#fff;align-items:center;justify-content:center;font-size:8.5px;font-weight:900;line-height:1;">${
      checked ? "&#10003;" : ""
    }</span><span>${esc(label)}</span></span>`;
}

async function resolveDocUrl(doc: UploadedFileRef): Promise<{ url: string; revoke: () => void }> {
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

/**
 * Official Form No. 49A (new pan card.pdf) A4 HTML renderer shared by
 * View PDF preview export, Download PDF, and Print Form.
 */
export function renderPan49APdf(
  draft: Pan49aDraft,
  assets: {
    leftPhotoUrl: string | null;
    rightPhotoUrl: string | null;
    crossSigUrl: string | null;
    mainSigUrl: string | null;
    declSigUrl: string | null;
  }
): string {
  const { leftPhotoUrl, rightPhotoUrl, crossSigUrl, mainSigUrl, declSigUrl } = assets;
  const sigImg = (url: string | null, maxW = "44mm", maxH = "10mm") =>
    url
      ? `<img src="${url}" alt="Signature" style="max-width:${maxW};max-height:${maxH};width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;background:transparent;border:none;outline:none;box-shadow:none;filter:none;" />`
      : "";
  const photoImg = (url: string | null) =>
    url
      ? `<img src="${url}" alt="Photograph" style="width:100%;height:100%;object-fit:cover;display:block;" />`
      : `<div style="padding:4px;text-align:center;font-size:7.6px;line-height:1.25;color:#111;">Only<br/>‘Individuals’<br/>to affix recent<br/>photograph<br/>(3.5 cm x<br/>2.5 cm)</div>`;

  const row25 = (lbl: string, val: string) =>
    `<div style="display:flex;align-items:center;padding:1.5px 6px;">
      <span style="width:52mm;font-size:8px;flex-shrink:0;color:#000;">${esc(lbl)}</span>
      <div style="flex:1;">${charGridHtml(val, NAME_COLS, "15px")}</div>
    </div>`;

  const band = (num: string, text: string, extra = "") =>
    `<div style="background:#d9d9d9;padding:2px 6px;margin:4px 0 2px;font-size:8px;font-weight:700;color:#000;display:flex;align-items:center;justify-content:space-between;gap:8px;">
      <span>${num ? `<strong style="margin-right:8px;">${esc(num)}</strong>` : ""}${esc(text)}</span>${extra}
    </div>`;

  const tickHint = (subject = "title") => `<span style="display:inline-flex;align-items:center;gap:4px;font-size:7.8px;margin-right:10px;">Please select ${subject}, <span style="display:inline-flex;width:12px;height:12px;border:1px solid #000;background:#fff;align-items:center;justify-content:center;font-size:8.5px;font-weight:900;">&#10003;</span> as applicable</span>`;

  const nameAadhaar = (draft.nameAsPerAadhaar || "").toUpperCase();
  const abbrev = (draft.printName || "").toUpperCase();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Form No. 49A - New PAN Card Application</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #FFFFFF; color: #000000; font-family: Arial, Helvetica, sans-serif; }
  .sheet {
    width: 210mm;
    height: 297mm;
    padding: 6mm 7mm 5mm;
    margin: 0 auto;
    background: #FFFFFF;
    color: #000000;
    page-break-after: always;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .sheet:last-child { page-break-after: auto; }
  .frame { border: 1.4px solid #000; flex: 1; padding: 4px 0 3px; position: relative; }
  .addr-footer { display: grid; grid-template-columns: 1.35fr 0.7fr 1.15fr; gap: 6px; padding: 2px 6px 4px; align-items: end; }
  .inline-box { display: inline-block; border: 1px solid #000; background: #fff; min-height: 14px; padding: 1px 4px; font-size: 8px; font-weight: 700; vertical-align: middle; }
</style>
</head>
<body>
  <!-- PAGE 1 -->
  <div class="sheet">
    <div class="frame">
      <!-- Top Header with Left/Right 3.5x2.5cm Photos & AO Code Table -->
      <div style="display:flex;align-items:flex-start;gap:6px;padding:0 6px 2px;">
        <div style="width:29mm;flex-shrink:0;">
          <div style="width:29mm;height:31mm;border:1px solid #000;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;">
            ${photoImg(leftPhotoUrl)}
            ${crossSigUrl ? `<div style="position:absolute;bottom:0;left:0;right:0;display:flex;justify-content:center;padding-bottom:1px;">${sigImg(crossSigUrl, "24mm", "7mm")}</div>` : ""}
          </div>
          <div style="border:1px solid #000;border-top:0;padding:1.5px 2px;font-size:6.4px;font-weight:700;text-align:center;line-height:1.15;">Sign / Left Thumb impression<br/>across this photo</div>
        </div>

        <div style="flex:1;text-align:center;padding-top:1px;">
          <div style="font-size:12.5px;font-weight:800;">Form No. 49A</div>
          <div style="font-size:9.6px;font-weight:800;margin-top:1px;">Application for Allotment of Permanent Account Number</div>
          <div style="font-size:8.4px;font-weight:700;margin-top:1px;line-height:1.25;">[In the case of Indian Citizens/Indian Companies/Entities incorporated in India/<br/>Unincorporated entities formed in India]</div>
          <div style="font-size:7.6px;font-weight:700;margin-top:1px;">See Rule 114</div>
          <div style="font-size:6.5px;margin-top:1px;">To avoid mistake (s), please follow the accompanying instructions and examples before filling up the form</div>

          <div style="text-align:left;font-size:8px;font-weight:800;margin:6px 0 2px 10px;">Assessing officer (AO code)</div>
          <div style="display:grid;grid-template-columns:3fr 2fr 3fr 2fr;border:1px solid #000;margin:0 4px;">
            <div style="border-right:1px solid #000;">
              <div style="font-size:7.4px;font-weight:700;border-bottom:1px solid #000;padding:1px 0;">Area code</div>
              ${charGridHtml(draft.aoAreaCode, 3, "16px")}
            </div>
            <div style="border-right:1px solid #000;">
              <div style="font-size:7.4px;font-weight:700;border-bottom:1px solid #000;padding:1px 0;">AO type</div>
              ${charGridHtml(draft.aoType, 2, "16px")}
            </div>
            <div style="border-right:1px solid #000;">
              <div style="font-size:7.4px;font-weight:700;border-bottom:1px solid #000;padding:1px 0;">Range code</div>
              ${charGridHtml(draft.aoRangeCode, 3, "16px")}
            </div>
            <div>
              <div style="font-size:7.4px;font-weight:700;border-bottom:1px solid #000;padding:1px 0;">AO No.</div>
              ${charGridHtml(draft.aoNo, 2, "16px")}
            </div>
          </div>
        </div>

        <div style="width:29mm;flex-shrink:0;">
          <div style="width:29mm;height:31mm;border:1px solid #000;display:flex;align-items:center;justify-content:center;overflow:hidden;">
            ${photoImg(rightPhotoUrl)}
          </div>
        </div>
      </div>

      <!-- Sir / Request + Main Signature Box -->
      <div style="display:flex;align-items:flex-end;justify-content:space-between;padding:4px 6px 2px;gap:10px;">
        <div style="font-size:8px;line-height:1.45;color:#000;">
          <div>Sir,</div>
          <div>I/We hereby request that a permanent account number be allotted to me/us.</div>
          <div>I/We give below necessary particulars:</div>
        </div>
        <div style="width:62mm;flex-shrink:0;text-align:center;">
          <div style="border:1px solid #000;height:14mm;display:flex;align-items:flex-end;justify-content:center;padding-bottom:2px;overflow:hidden;">
            ${sigImg(mainSigUrl, "44mm", "10mm")}
          </div>
          <div style="font-size:6.8px;font-weight:700;padding-top:1px;">Signature / Left Thumb Impression</div>
        </div>
      </div>

      <!-- Item 1 -->
      ${band("1", "Full Name (Full expanded name to be mentioned as appearing in proof of identity/date of birth/address documents: initials are not permitted)")}
      <div style="padding:2px 6px 3px;display:flex;align-items:center;flex-wrap:wrap;">
        ${tickHint("title")}${PAN_TITLE_OPTIONS.map((t) => chkHtml(draft.title === t, t)).join("")}
      </div>
      ${row25("Last Name / Surname", draft.lastName)}
      ${row25("First Name", draft.firstName)}
      ${row25("Middle Name", draft.middleName)}

      <!-- Item 2 -->
      ${band("2", "Abbreviations of the above name, as you would like it, to be printed on the PAN card")}
      <div style="padding:2px 6px;">
        ${charGridHtml(abbrev.slice(0, 34), 34, "14px")}
        <div style="margin-top:-1px;">${charGridHtml(abbrev.slice(34, 68), 34, "14px")}</div>
      </div>

      <!-- Item 3 -->
      ${band("3", `Have you ever been known by any other name?`, `<span>${chkHtml(draft.otherNameFlag === "Yes", "Yes")}${chkHtml(draft.otherNameFlag === "No", "No")} (please tick as applicable)</span>`)}
      <div style="padding:1px 6px;font-size:7.6px;">If yes, please give that other name</div>
      <div style="padding:1px 6px 2px;display:flex;align-items:center;flex-wrap:wrap;">
        ${tickHint("title")}${PAN_TITLE_OPTIONS.map((t) => chkHtml(draft.otherNameFlag === "Yes" && draft.otherTitle === t, t)).join("")}
      </div>
      ${row25("Last Name / Surname", draft.otherNameFlag === "Yes" ? draft.otherLastName : "")}
      ${row25("First Name", draft.otherNameFlag === "Yes" ? draft.otherFirstName : "")}
      ${row25("Middle Name", draft.otherNameFlag === "Yes" ? draft.otherMiddleName : "")}

      <!-- Item 4 -->
      ${band("4", "Gender (for Individual applicants only)", `<span>${chkHtml(draft.gender === "Male", "Male")}${chkHtml(draft.gender === "Female", "Female")}${chkHtml(draft.gender === "Transgender", "Transgender")} (please tick as applicable)</span>`)}

      <!-- Item 5 -->
      ${band("5", "Date of Birth/Incorporation/Agreement/Partnership or Trust Deed/ Formation of Body of individuals or Association of Persons")}
      <div style="padding:2px 6px 3px;display:flex;gap:14px;align-items:flex-end;">
        <div><div style="font-size:7.2px;font-weight:700;text-align:center;">Day</div>${charGridHtml(draft.dobDay, 2, "15px", "34px")}</div>
        <div><div style="font-size:7.2px;font-weight:700;text-align:center;">Month</div>${charGridHtml(draft.dobMonth, 2, "15px", "34px")}</div>
        <div><div style="font-size:7.2px;font-weight:700;text-align:center;">Year</div>${charGridHtml(draft.dobYear, 4, "15px", "68px")}</div>
      </div>

      <!-- Item 6 -->
      ${band("6", "Details of Parents (applicable only for individual applicants)")}
      <div style="padding:1.5px 6px;font-size:7.5px;">
        <div>Whether mother is a single parent and you wish to apply for PAN by furnishing the name of your mother only?</div>
        <div style="margin:2px 0;">${chkHtml(draft.singleParentMother === "Yes", "Yes")}${chkHtml(draft.singleParentMother === "No", "No")} (please tick as applicable)</div>
        <div>If yes, please fill in mother's name in the appropriate space provided below.</div>
      </div>
      <div style="padding:2px 6px 1px;font-size:7.6px;font-weight:700;">Father's Name (Mandatory except where mother is a single parent and PAN is applied by furnishing the name of mother only)</div>
      ${row25("Last Name / Surname", draft.fatherLastName)}
      ${row25("First Name", draft.fatherFirstName)}
      ${row25("Middle Name", draft.fatherMiddleName)}
      <div style="padding:2px 6px 1px;font-size:7.6px;font-weight:700;">Mother's Name (optional except where mother is a single parent and PAN is applied by furnishing the name of mother only)</div>
      ${row25("Last Name / Surname", draft.motherLastName)}
      ${row25("First Name", draft.motherFirstName)}
      ${row25("Middle Name", draft.motherMiddleName)}
      <div style="padding:2px 6px;font-size:7.4px;">
        <div style="font-style:italic;">Select the name of either father or mother which you may like to be printed on PAN card (Select one only)</div>
        <div style="margin:2px 0;">${chkHtml(draft.parentOnCard === "Father", "Father's name")}${chkHtml(draft.parentOnCard === "Mother", "Mother's name")} <em>(Please tick as applicable)</em></div>
        <div style="font-size:6.9px;">(In case no option is provided then PAN card will be issued with father's name except where mother is a single parent and you wish to apply for PAN by furnishing name of the mother only).</div>
      </div>

      <!-- Item 7 Residence Address -->
      ${band("7", "Address")}
      <div style="padding:1px 6px;font-size:7.9px;font-weight:700;">Residence Address</div>
      ${row25("Flat / Room / Door / Block No.", draft.resDoorNo)}
      ${row25("Name of Premises / Building / Village", draft.resPremises)}
      ${row25("Road / Street / Lane/Post Office", draft.resRoad)}
      ${row25("Area / Locality / Taluka/ Sub- Division", draft.resArea)}
      ${row25("Town / City / District", draft.resCity)}
      <div class="addr-footer">
        <div>
          <div style="font-size:7.3px;margin-bottom:1px;">State / Union Territory</div>
          <div style="border:1px solid #000;height:16px;padding:1px 4px;font-size:8px;font-weight:700;">${esc(draft.resState)}</div>
        </div>
        <div>
          <div style="font-size:7.3px;margin-bottom:1px;">Pincode / Zip code</div>
          ${charGridHtml(draft.resPinCode, 7, "16px")}
        </div>
        <div>
          <div style="font-size:7.3px;margin-bottom:1px;">Country Name</div>
          <div style="border:1px solid #000;height:16px;padding:1px 4px;font-size:8px;font-weight:700;">${esc(draft.resCountry)}</div>
        </div>
      </div>
    </div>
  </div>

  <!-- PAGE 2 -->
  <div class="sheet">
    <div class="frame">
      <!-- Office Address -->
      <div style="padding:2px 6px 1px;font-size:8px;font-weight:700;">Office Address</div>
      ${row25("Name of office", draft.offName)}
      ${row25("Flat / Room / Door / Block No.", draft.offDoorNo)}
      ${row25("Name of Premises / Building / Village", draft.offPremises)}
      ${row25("Road / Street / Lane/Post Office", draft.offRoad)}
      ${row25("Area / Locality / Taluka/ Sub- Division", draft.offArea)}
      ${row25("Town / City / District", draft.offCity)}
      <div class="addr-footer">
        <div>
          <div style="font-size:7.3px;margin-bottom:1px;">State / Union Territory</div>
          <div style="border:1px solid #000;height:16px;padding:1px 4px;font-size:8px;font-weight:700;">${esc(draft.offState)}</div>
        </div>
        <div>
          <div style="font-size:7.3px;margin-bottom:1px;">Pincode / Zip code</div>
          ${charGridHtml(draft.offPinCode, 7, "16px")}
        </div>
        <div>
          <div style="font-size:7.3px;margin-bottom:1px;">Country Name</div>
          <div style="border:1px solid #000;height:16px;padding:1px 4px;font-size:8px;font-weight:700;">${esc(draft.offCountry)}</div>
        </div>
      </div>

      <!-- Item 8 -->
      ${band("8", "Address for Communication", `<span>${chkHtml(draft.commAddress === "Residence", "Residence")}${chkHtml(draft.commAddress === "Office", "Office")} (Please tick as applicable)</span>`)}

      <!-- Item 9 -->
      ${band("9", "Telephone Number & Email ID details")}
      <div style="padding:2px 6px;display:flex;gap:14px;align-items:flex-end;">
        <div><div style="font-size:7.2px;">Country code</div>${charGridHtml(draft.countryCode, 3, "15px", "48px")}</div>
        <div><div style="font-size:7.2px;">Area/STD Code</div>${charGridHtml(draft.stdCode, 7, "15px", "105px")}</div>
        <div style="flex:1;"><div style="font-size:7.2px;">Telephone / Mobile number</div>${charGridHtml(draft.mobileNo, 13, "15px")}</div>
      </div>
      <div style="padding:2px 6px 3px;display:flex;align-items:center;gap:6px;">
        <span style="width:20mm;font-size:7.8px;flex-shrink:0;">Email ID</span>
        <div style="flex:1;border:1px solid #000;height:16px;padding:1px 5px;font-size:8px;font-weight:700;">${esc(draft.emailId)}</div>
      </div>

      <!-- Item 10 -->
      ${band("10", "Status of applicant")}
      <div style="padding:2px 6px 3px;font-size:7.7px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">
          <span>${tickHint("status")}</span>
          ${chkHtml(draft.applicantStatus === "Government", "Government", true)}
        </div>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:3px;">
          ${chkHtml(draft.applicantStatus === "Individual", "Individual", true)}
          ${chkHtml(draft.applicantStatus === "Hindu undivided family", "Hindu undivided family", true)}
          ${chkHtml(draft.applicantStatus === "Company", "Company", true)}
          ${chkHtml(draft.applicantStatus === "Partnership Firm", "Partnership Firm", true)}
          ${chkHtml(draft.applicantStatus === "Association of Persons", "Association of Persons", true)}
          ${chkHtml(draft.applicantStatus === "Trusts", "Trusts", true)}
          ${chkHtml(draft.applicantStatus === "Body of Individuals", "Body of Individuals", true)}
          ${chkHtml(draft.applicantStatus === "Local Authority", "Local Authority", true)}
          ${chkHtml(draft.applicantStatus === "Artificial Juridical Persons", "Artificial Juridical Persons", true)}
          ${chkHtml(draft.applicantStatus === "Limited Liability Partnership", "Limited Liability Partnership", true)}
        </div>
      </div>

      <!-- Item 11 -->
      ${band("11", "Registration Number (for company, firms, LLPs etc.)")}
      <div style="padding:2px 6px;">${charGridHtml(draft.registrationNo, 25, "15px", "78%")}</div>

      <!-- Item 12 -->
      ${band("12", "In case of a person, who is required to quote Aadhaar number or the Enrolment ID of Aadhaar application form as per section 139 AA")}
      <div style="padding:2px 6px;font-size:7.6px;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px;">
          <span>Please mention your AADHAAR number (if allotted)</span>
          <span class="inline-box" style="min-width:160px;font-family:monospace;text-align:center;">${esc(AADHAAR_REDACTED)}</span>
        </div>
        <div style="margin-bottom:2px;">If AADHAAR number is not allotted, please mention the enrolment ID of Aadhaar application form</div>
        ${charGridHtml(draft.enrolmentId, 28, "14px", "90%")}
        <div style="margin:3px 0 2px;">Name as per AADHAAR letter or card or as per the Enrolment ID of Aadhaar application form</div>
        <div style="margin-left:52mm;">
          ${charGridHtml(nameAadhaar.slice(0, 25), 25, "14px")}
          <div style="margin-top:-1px;">${charGridHtml(nameAadhaar.slice(25, 50), 25, "14px")}</div>
          <div style="margin-top:-1px;">${charGridHtml(nameAadhaar.slice(50, 75), 25, "14px")}</div>
        </div>
      </div>

      <!-- Item 13 -->
      ${band("13", "Source of Income", `<span style="font-style:italic;font-size:7.6px;">Please select, &#10003; as applicable</span>`)}
      <div style="padding:2px 6px 3px;display:grid;grid-template-columns:1.5fr 1fr;gap:4px;">
        <div>
          <div style="margin-bottom:2px;">${chkHtml(draft.incomeSources.includes("salary"), "Salary", true)}</div>
          <div style="margin-bottom:2px;display:flex;align-items:center;gap:6px;">
            ${chkHtml(draft.incomeSources.includes("business"), "Income from Business / Profession", true)}
            <span style="font-size:7.2px;">Business/Profession code</span>
            ${charGridHtml(draft.businessCode, 2, "13px", "30px")}
          </div>
          <div>${chkHtml(draft.incomeSources.includes("houseProperty"), "Income from House property", true)}</div>
        </div>
        <div>
          <div style="margin-bottom:2px;">${chkHtml(draft.incomeSources.includes("capitalGains"), "Capital Gains", true)}</div>
          <div style="margin-bottom:2px;">${chkHtml(draft.incomeSources.includes("otherSources"), "Income from Other sources", true)}</div>
          <div>${chkHtml(draft.incomeSources.includes("noIncome"), "No income", true)}</div>
        </div>
      </div>

      <!-- Item 14 -->
      ${band("14", "Representative Assessee (RA)")}
      <div style="padding:1px 6px;font-size:7.1px;">Full name, address of the Representative Assessee, who is assessable under the Income Tax Act in respect of the person, whose particulars have been given in column 1-13.</div>
      ${band("", "Full Name (Full expanded name : initials are not permitted)")}
      <div style="padding:1px 6px 2px;display:flex;align-items:center;flex-wrap:wrap;">
        ${tickHint("title")}${PAN_TITLE_OPTIONS.map((t) => chkHtml(Boolean(draft.raLastName || draft.raFirstName) && draft.raTitle === t, t)).join("")}
      </div>
      ${row25("Last Name / Surname", draft.raLastName)}
      ${row25("First Name", draft.raFirstName)}
      ${row25("Middle Name", draft.raMiddleName)}
      ${band("", "Address")}
      ${row25("Flat / Room / Door / Block No.", draft.raDoorNo)}
      ${row25("Name of Premises / Building / Village", draft.raPremises)}
      ${row25("Road / Street / Lane/Post Office", draft.raRoad)}
      ${row25("Area / Locality / Taluka/ Sub- Division", draft.raArea)}
      ${row25("Town / City / District", draft.raCity)}
      <div class="addr-footer" style="grid-template-columns:1.4fr 0.7fr 0.9fr;">
        <div>
          <div style="font-size:7.2px;">State / Union Territory</div>
          <div style="border:1px solid #000;height:15px;padding:1px 4px;font-size:7.8px;font-weight:700;">${esc(draft.raState)}</div>
        </div>
        <div>
          <div style="font-size:7.2px;">Pincode</div>
          ${charGridHtml(draft.raPinCode, 7, "15px")}
        </div>
        <div></div>
      </div>

      <!-- Item 15 -->
      ${band("15", "Documents submitted as Proof of Identity (POI), Proof of Address (POA) and Proof of Date of Birth (POB)")}
      <div style="padding:2px 6px;font-size:7.4px;line-height:1.6;">
        I/We have enclosed <span class="inline-box" style="min-width:54mm;">${esc(draft.poiDoc)}</span> as proof of identity,
        <span class="inline-box" style="min-width:52mm;">${esc(draft.poaDoc)}</span> as proof of address and
        <span class="inline-box" style="min-width:54mm;">${esc(draft.pobDoc)}</span> as proof of date of birth.<br/>
        [Please refer to the instructions (as specified in Rule 114 of I.T. Rules, 1962) for list of mandatory certified documents to be submitted as applicable]<br/>
        [Annexure A, Annexure B &amp; Annexure C are to be used wherever applicable]
      </div>

      <!-- Item 16 Declaration -->
      <div style="background:#d9d9d9;padding:2px 6px;margin-top:3px;font-size:7.7px;line-height:1.55;">
        <strong style="margin-right:8px;">16</strong>I/We <span class="inline-box" style="min-width:60mm;">${esc(draft.declName)}</span>, the applicant, in the capacity of
        <span class="inline-box" style="min-width:44mm;">${esc(draft.declCapacity)}</span> do hereby declare that what is stated above is true to the best of my/our information and belief.
      </div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;padding:4px 6px 2px;gap:12px;">
        <div style="font-size:7.8px;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="width:12mm;">Place :</span>
            <span class="inline-box" style="min-width:52mm;">${esc(draft.declPlace)}</span>
          </div>
          <div style="display:flex;align-items:flex-end;gap:6px;">
            <span style="width:12mm;">Date :</span>
            <div>
              <div style="display:grid;grid-template-columns:repeat(8,1fr);width:40mm;text-align:center;font-size:6.8px;font-weight:700;">
                <span>D</span><span>D</span><span>M</span><span>M</span><span>Y</span><span>Y</span><span>Y</span><span>Y</span>
              </div>
              ${charGridHtml(draft.declDate, 8, "15px", "40mm")}
            </div>
          </div>
        </div>
        <div style="width:66mm;text-align:center;">
          <div style="border:1px solid #000;height:14mm;display:flex;align-items:flex-end;justify-content:center;padding-bottom:2px;overflow:hidden;">
            ${sigImg(declSigUrl, "44mm", "10mm")}
          </div>
          <div style="font-size:7.2px;font-weight:700;padding-top:1px;">Signature / Left Thumb Impression of<br/>Applicant (inside the box)</div>
        </div>
      </div>
    </div>

    <!-- Bottom Penalty Note outside outer border frame -->
    <div style="padding-top:3px;font-size:7.3px;font-weight:600;color:#000;">
      Note: As per provisions of Section 272B of the Income Tax Act., 1961, a penalty of ₹ 10,000 can be levied on possession of more than one PAN.
    </div>
  </div>
</body>
</html>`;
}

export function Pan49aPdfModal({
  open,
  initialDraft,
  user,
  uploadedDocs,
  onClose,
  onSaveDraft,
  onConfirmSubmit,
}: Pan49aPdfModalProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<Pan49aDraft>(initialDraft);
  const [editMode, setEditMode] = useState(false);

  const [leftPhotoUrl, setLeftPhotoUrl] = useState<string | null>(null);
  const [rightPhotoUrl, setRightPhotoUrl] = useState<string | null>(null);

  const [crossMask, setCrossMask] = useState<ExtractedSignatureMask | null>(null);
  const [mainMask, setMainMask] = useState<ExtractedSignatureMask | null>(null);
  const [declMask, setDeclMask] = useState<ExtractedSignatureMask | null>(null);

  const [crossSigUrl, setCrossSigUrl] = useState<string | null>(null);
  const [mainSigUrl, setMainSigUrl] = useState<string | null>(null);
  const [declSigUrl, setDeclSigUrl] = useState<string | null>(null);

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

    const loadAssets = async () => {
      const lp = findPanPhotoDoc(uploadedDocs, "left", draft.reusePhotoBothBoxes);
      if (lp) {
        const r = await resolveDocUrl(lp);
        revokers.push(r.revoke);
        if (!cancelled) setLeftPhotoUrl(r.url || null);
      } else if (!cancelled) setLeftPhotoUrl(null);

      const rp = findPanPhotoDoc(uploadedDocs, "right", draft.reusePhotoBothBoxes);
      if (rp) {
        const r = await resolveDocUrl(rp);
        revokers.push(r.revoke);
        if (!cancelled) setRightPhotoUrl(r.url || null);
      } else if (!cancelled) setRightPhotoUrl(null);

      const loadMask = async (slot: "cross" | "main" | "decl") => {
        const doc = findPanSignatureDoc(uploadedDocs, slot, draft.reuseSignatureAllBoxes);
        if (
          !doc ||
          (!doc.mimeType.startsWith("image/") &&
            !/\.(png|jpe?g|webp|gif|bmp)$/i.test(doc.fileName))
        ) {
          return null;
        }
        const r = await resolveDocUrl(doc);
        revokers.push(r.revoke);
        return r.url ? extractSignatureMask(r.url) : null;
      };

      const [cm, mm, dm] = await Promise.all([
        loadMask("cross"),
        loadMask("main"),
        loadMask("decl"),
      ]);
      if (!cancelled) {
        setCrossMask(cm);
        setMainMask(mm);
        setDeclMask(dm);
        if (!cm) setCrossSigUrl(null);
        if (!mm) setMainSigUrl(null);
        if (!dm) setDeclSigUrl(null);
      }
    };

    void loadAssets();
    return () => {
      cancelled = true;
      for (const r of revokers) r();
    };
  }, [open, uploadedDocs, draft.reusePhotoBothBoxes, draft.reuseSignatureAllBoxes]);

  useEffect(() => {
    const ink = draft.signatureInk ?? "black";
    if (crossMask) setCrossSigUrl(renderSignatureFromMask(crossMask, ink) || null);
    if (mainMask) setMainSigUrl(renderSignatureFromMask(mainMask, ink) || null);
    if (declMask) setDeclSigUrl(renderSignatureFromMask(declMask, ink) || null);
  }, [crossMask, mainMask, declMask, draft.signatureInk]);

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
    () => runPan49aVerification(draft, user, uploadedDocs),
    [draft, user, uploadedDocs]
  );

  const mismatchCount = verificationItems.filter((i) => i.status === "mismatch").length;
  const warningCount = verificationItems.filter((i) => i.status === "warning").length;

  const setField = <K extends keyof Pan49aDraft>(key: K, value: Pan49aDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const toggleIncome = (k: PanIncomeSourceKey) => {
    setDraft((prev) => {
      const exists = prev.incomeSources.includes(k);
      let next = exists
        ? prev.incomeSources.filter((s) => s !== k)
        : [...prev.incomeSources, k];
      if (k === "noIncome" && !exists) next = ["noIncome"];
      else if (k !== "noIncome" && !exists) next = next.filter((s) => s !== "noIncome");
      return { ...prev, incomeSources: next };
    });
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
    const html = renderPan49APdf(draft, {
      leftPhotoUrl,
      rightPhotoUrl,
      crossSigUrl,
      mainSigUrl,
      declSigUrl,
    });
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

  const abbrev = (draft.printName || "").toUpperCase();
  const aadhaarName = (draft.nameAsPerAadhaar || "").toUpperCase();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Official Form No. 49A PDF Preview"
      className="ration-print-host fixed inset-0 z-[90] flex flex-col bg-black/95"
    >
      {/* Top Toolbar */}
      <div className="shrink-0 border-b border-white/10 bg-neutral-950 px-4 py-3 text-white shadow-lg no-print sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold sm:text-base">
              Review Official Form No. 49A PDF (Exact Grid Layout)
            </h2>
            <p className="text-[11px] text-slate-300 sm:text-xs">
              Rule 114 · Matches official Form No. 49A 2-page geometry · Aadhaar redacted as {AADHAAR_REDACTED}.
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
              onClick={() => onConfirmSubmit(draft, crossSigUrl, mainSigUrl, declSigUrl)}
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
        <div className="mx-auto mb-5 max-w-[210mm] rounded-2xl border border-white/15 bg-neutral-900 p-3.5 text-white no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Form No. 49A Verification Check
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
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setField("signatureInk", opt.id)}
                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold transition ${
                      draft.signatureInk === opt.id
                        ? "bg-white text-slate-900"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full ring-1 ring-slate-400/50" style={{ backgroundColor: opt.color }} />
                    <span>{opt.label}</span>
                  </button>
                ))}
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

        {/* Locked Official 2-Page A4 Form No. 49A */}
        <div
          data-no-translate="true"
          className="mx-auto flex flex-col items-center gap-6 overflow-x-auto pb-8"
        >
          {/* PAGE 1 */}
          <article className="ration-a4-page relative flex w-[210mm] min-h-[297mm] shrink-0 flex-col bg-white px-[7mm] pt-[6mm] pb-[5mm] font-sans text-black shadow-2xl">
            <div className="flex-1 border-[1.4px] border-black pt-1 pb-1">
              {/* Header Row: Left photo + cross sign | Center title + AO Code | Right photo */}
              <div className="flex items-start gap-1.5 px-1.5 pb-1">
                <div className="w-[29mm] shrink-0">
                  <div className="relative flex h-[31mm] w-[29mm] items-center justify-center overflow-hidden border border-black bg-white">
                    {leftPhotoUrl ? (
                      <img src={leftPhotoUrl} alt="Left Photo" className="h-full w-full object-cover" />
                    ) : (
                      <div className="px-1 text-center text-[7.6px] leading-tight text-black">
                        Only<br />&lsquo;Individuals&rsquo;<br />to affix recent<br />photograph<br />(3.5 cm x<br />2.5 cm)
                      </div>
                    )}
                    {crossSigUrl && (
                      <div className="pointer-events-none absolute right-0 bottom-0 left-0 flex justify-center pb-[1px]">
                        <img
                          src={crossSigUrl}
                          alt="Cross-photo Signature"
                          className="block h-auto w-auto object-contain"
                          style={{ maxWidth: "24mm", maxHeight: "7mm" }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="border border-t-0 border-black px-0.5 py-0.5 text-center text-[6.4px] leading-tight font-bold">
                    Sign / Left Thumb impression<br />across this photo
                  </div>
                </div>

                <div className="flex-1 pt-0.5 text-center">
                  <h1 className="text-[12.5px] font-extrabold">Form No. 49A</h1>
                  <p className="text-[9.6px] font-extrabold">
                    Application for Allotment of Permanent Account Number
                  </p>
                  <p className="text-[8.2px] leading-tight font-bold">
                    [In the case of Indian Citizens/Indian Companies/Entities incorporated in India/
                    <br />
                    Unincorporated entities formed in India]
                  </p>
                  <p className="text-[7.6px] font-bold">See Rule 114</p>
                  <p className="text-[6.5px]">
                    To avoid mistake (s), please follow the accompanying instructions and examples before filling up the form
                  </p>

                  <p className="mt-1.5 mb-0.5 ml-2.5 text-left text-[8px] font-extrabold">
                    Assessing officer (AO code)
                  </p>
                  <div className="mx-1 grid grid-cols-[3fr_2fr_3fr_2fr] border border-black">
                    {(
                      [
                        { label: "Area code", key: "aoAreaCode" as const, cols: 3 },
                        { label: "AO type", key: "aoType" as const, cols: 2 },
                        { label: "Range code", key: "aoRangeCode" as const, cols: 3 },
                        { label: "AO No.", key: "aoNo" as const, cols: 2 },
                      ] as const
                    ).map((ao, i) => (
                      <div
                        key={ao.key}
                        className={i < 3 ? "border-r border-black" : ""}
                      >
                        <div className="border-b border-black py-[1px] text-[7.3px] font-bold">
                          {ao.label}
                        </div>
                        <CharGrid
                          value={draft[ao.key]}
                          cols={ao.cols}
                          editable={editMode}
                          heightClass="h-[16px]"
                          borderlessOuter
                          onChange={(v) => setField(ao.key, v.toUpperCase())}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="w-[29mm] shrink-0">
                  <div className="flex h-[31mm] w-[29mm] items-center justify-center overflow-hidden border border-black bg-white">
                    {rightPhotoUrl ? (
                      <img src={rightPhotoUrl} alt="Right Photo" className="h-full w-full object-cover" />
                    ) : (
                      <div className="px-1 text-center text-[7.6px] leading-tight text-black">
                        Only<br />&lsquo;Individuals&rsquo;<br />to affix recent<br />photograph<br />(3.5 cm x<br />2.5 cm)
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Sir + Right Main Signature Box */}
              <div className="flex items-end justify-between gap-2 px-1.5 pt-1 pb-0.5">
                <div className="text-[8px] leading-[1.45]">
                  <p>Sir,</p>
                  <p>I/We hereby request that a permanent account number be allotted to me/us.</p>
                  <p>I/We give below necessary particulars:</p>
                </div>
                <div className="w-[62mm] shrink-0 text-center">
                  <div className="flex h-[14mm] items-end justify-center overflow-hidden border border-black pb-[2px]">
                    {mainSigUrl && (
                      <img
                        src={mainSigUrl}
                        alt="Main Form Signature"
                        className="block h-auto w-auto object-contain"
                        style={{ maxWidth: `${SIG_MAX_W}px`, maxHeight: `${SIG_MAX_H}px` }}
                      />
                    )}
                  </div>
                  <p className="pt-[1px] text-[6.8px] font-bold">Signature / Left Thumb Impression</p>
                </div>
              </div>

              {/* Item 1 */}
              <GreyBand
                num="1"
                text="Full Name (Full expanded name to be mentioned as appearing in proof of identity/date of birth/address documents: initials are not permitted)"
              />
              <div className="flex flex-wrap items-center gap-3 px-1.5 py-0.5">
                <TickHint />
                {PAN_TITLE_OPTIONS.map((t) => (
                  <BoxCheck
                    key={t}
                    label={t}
                    checked={draft.title === t}
                    editable={editMode}
                    onClick={() => setField("title", t as PanTitle)}
                  />
                ))}
              </div>
              <GridRow label="Last Name / Surname" value={draft.lastName} editable={editMode} onChange={(v) => setField("lastName", v.toUpperCase())} />
              <GridRow label="First Name" value={draft.firstName} editable={editMode} onChange={(v) => setField("firstName", v.toUpperCase())} />
              <GridRow label="Middle Name" value={draft.middleName} editable={editMode} onChange={(v) => setField("middleName", v.toUpperCase())} />

              {/* Item 2 */}
              <GreyBand num="2" text="Abbreviations of the above name, as you would like it, to be printed on the PAN card" />
              <div className="px-1.5 py-0.5">
                <CharGrid
                  value={abbrev.slice(0, 34)}
                  cols={34}
                  editable={editMode}
                  heightClass="h-[14px]"
                  onChange={(v) => setField("printName", (v + abbrev.slice(34)).toUpperCase())}
                />
                <div className="-mt-[1px]">
                  <CharGrid value={abbrev.slice(34, 68)} cols={34} editable={false} heightClass="h-[14px]" />
                </div>
              </div>

              {/* Item 3 */}
              <GreyBand
                num="3"
                text="Have you ever been known by any other name?"
                right={
                  <span className="inline-flex items-center gap-2 font-normal">
                    <BoxCheck label="Yes" checked={draft.otherNameFlag === "Yes"} editable={editMode} onClick={() => setField("otherNameFlag", "Yes")} />
                    <BoxCheck label="No" checked={draft.otherNameFlag === "No"} editable={editMode} onClick={() => setField("otherNameFlag", "No")} />
                    <span className="font-bold">(please tick as applicable)</span>
                  </span>
                }
              />
              <p className="px-1.5 text-[7.5px]">If yes, please give that other name</p>
              <div className="flex flex-wrap items-center gap-3 px-1.5 py-0.5">
                <TickHint />
                {PAN_TITLE_OPTIONS.map((t) => (
                  <BoxCheck
                    key={t}
                    label={t}
                    checked={draft.otherNameFlag === "Yes" && draft.otherTitle === t}
                    editable={editMode}
                    onClick={() => setField("otherTitle", t as PanTitle)}
                  />
                ))}
              </div>
              <GridRow label="Last Name / Surname" value={draft.otherNameFlag === "Yes" ? draft.otherLastName : ""} editable={editMode} onChange={(v) => setField("otherLastName", v.toUpperCase())} />
              <GridRow label="First Name" value={draft.otherNameFlag === "Yes" ? draft.otherFirstName : ""} editable={editMode} onChange={(v) => setField("otherFirstName", v.toUpperCase())} />
              <GridRow label="Middle Name" value={draft.otherNameFlag === "Yes" ? draft.otherMiddleName : ""} editable={editMode} onChange={(v) => setField("otherMiddleName", v.toUpperCase())} />

              {/* Item 4 */}
              <GreyBand
                num="4"
                text="Gender (for Individual applicants only)"
                right={
                  <span className="inline-flex items-center gap-2 font-normal">
                    {(["Male", "Female", "Transgender"] as const).map((g) => (
                      <BoxCheck key={g} label={g} checked={draft.gender === g} editable={editMode} onClick={() => setField("gender", g)} />
                    ))}
                    <span className="font-bold">(please tick as applicable)</span>
                  </span>
                }
              />

              {/* Item 5 */}
              <GreyBand
                num="5"
                text="Date of Birth/Incorporation/Agreement/Partnership or Trust Deed/ Formation of Body of individuals or Association of Persons"
              />
              <div className="flex items-end gap-4 px-1.5 py-0.5">
                <div>
                  <p className="text-center text-[7.2px] font-bold">Day</p>
                  <div className="w-[34px]">
                    <CharGrid value={draft.dobDay} cols={2} editable={editMode} onChange={(v) => setField("dobDay", v.replace(/\D/g, "").slice(0, 2))} />
                  </div>
                </div>
                <div>
                  <p className="text-center text-[7.2px] font-bold">Month</p>
                  <div className="w-[34px]">
                    <CharGrid value={draft.dobMonth} cols={2} editable={editMode} onChange={(v) => setField("dobMonth", v.replace(/\D/g, "").slice(0, 2))} />
                  </div>
                </div>
                <div>
                  <p className="text-center text-[7.2px] font-bold">Year</p>
                  <div className="w-[68px]">
                    <CharGrid value={draft.dobYear} cols={4} editable={editMode} onChange={(v) => setField("dobYear", v.replace(/\D/g, "").slice(0, 4))} />
                  </div>
                </div>
              </div>

              {/* Item 6 */}
              <GreyBand num="6" text="Details of Parents (applicable only for individual applicants)" />
              <div className="px-1.5 py-0.5 text-[7.5px]">
                <p>Whether mother is a single parent and you wish to apply for PAN by furnishing the name of your mother only?</p>
                <div className="my-0.5 flex items-center gap-3">
                  <BoxCheck label="Yes" checked={draft.singleParentMother === "Yes"} editable={editMode} onClick={() => setField("singleParentMother", "Yes")} />
                  <BoxCheck label="No" checked={draft.singleParentMother === "No"} editable={editMode} onClick={() => setField("singleParentMother", "No")} />
                  <span>(please tick as applicable)</span>
                </div>
                <p>If yes, please fill in mother&apos;s name in the appropriate space provided below.</p>
              </div>
              <p className="px-1.5 text-[7.6px] font-bold">
                Father&apos;s Name (Mandatory except where mother is a single parent and PAN is applied by furnishing the name of mother only)
              </p>
              <GridRow label="Last Name / Surname" value={draft.fatherLastName} editable={editMode} onChange={(v) => setField("fatherLastName", v.toUpperCase())} />
              <GridRow label="First Name" value={draft.fatherFirstName} editable={editMode} onChange={(v) => setField("fatherFirstName", v.toUpperCase())} />
              <GridRow label="Middle Name" value={draft.fatherMiddleName} editable={editMode} onChange={(v) => setField("fatherMiddleName", v.toUpperCase())} />
              <p className="px-1.5 pt-0.5 text-[7.6px] font-bold">
                Mother&apos;s Name (optional except where mother is a single parent and PAN is applied by furnishing the name of mother only)
              </p>
              <GridRow label="Last Name / Surname" value={draft.motherLastName} editable={editMode} onChange={(v) => setField("motherLastName", v.toUpperCase())} />
              <GridRow label="First Name" value={draft.motherFirstName} editable={editMode} onChange={(v) => setField("motherFirstName", v.toUpperCase())} />
              <GridRow label="Middle Name" value={draft.motherMiddleName} editable={editMode} onChange={(v) => setField("motherMiddleName", v.toUpperCase())} />
              <div className="px-1.5 py-0.5 text-[7.3px]">
                <p className="italic">Select the name of either father or mother which you may like to be printed on PAN card (Select one only)</p>
                <div className="my-0.5 flex items-center gap-3">
                  <BoxCheck label="Father's name" checked={draft.parentOnCard === "Father"} editable={editMode} onClick={() => setField("parentOnCard", "Father")} />
                  <BoxCheck label="Mother's name" checked={draft.parentOnCard === "Mother"} editable={editMode} onClick={() => setField("parentOnCard", "Mother")} />
                  <em>(Please tick as applicable)</em>
                </div>
                <p className="text-[6.9px]">
                  (In case no option is provided then PAN card will be issued with father&apos;s name except where mother is a single parent and you wish to apply for PAN by furnishing name of the mother only).
                </p>
              </div>

              {/* Item 7 Residence Address */}
              <GreyBand num="7" text="Address" />
              <p className="px-1.5 text-[7.9px] font-bold">Residence Address</p>
              <GridRow label="Flat / Room / Door / Block No." value={draft.resDoorNo} editable={editMode} onChange={(v) => setField("resDoorNo", v.toUpperCase())} />
              <GridRow label="Name of Premises / Building / Village" value={draft.resPremises} editable={editMode} onChange={(v) => setField("resPremises", v.toUpperCase())} />
              <GridRow label="Road / Street / Lane/Post Office" value={draft.resRoad} editable={editMode} onChange={(v) => setField("resRoad", v.toUpperCase())} />
              <GridRow label="Area / Locality / Taluka/ Sub- Division" value={draft.resArea} editable={editMode} onChange={(v) => setField("resArea", v.toUpperCase())} />
              <GridRow label="Town / City / District" value={draft.resCity} editable={editMode} onChange={(v) => setField("resCity", v.toUpperCase())} />
              <div className="grid grid-cols-[1.35fr_0.7fr_1.15fr] items-end gap-1.5 px-1.5 pt-0.5 pb-1">
                <PlainBox label="State / Union Territory" value={draft.resState} editable={editMode} onChange={(v) => setField("resState", v.toUpperCase())} />
                <div>
                  <p className="mb-[1px] text-[7.2px]">Pincode / Zip code</p>
                  <CharGrid value={draft.resPinCode} cols={7} editable={editMode} heightClass="h-[16px]" onChange={(v) => setField("resPinCode", v.replace(/\D/g, "").slice(0, 6))} />
                </div>
                <PlainBox label="Country Name" value={draft.resCountry} editable={editMode} onChange={(v) => setField("resCountry", v.toUpperCase())} />
              </div>
            </div>
          </article>

          {/* PAGE 2 */}
          <article className="ration-a4-page relative flex w-[210mm] min-h-[297mm] shrink-0 flex-col bg-white px-[7mm] pt-[6mm] pb-[5mm] font-sans text-black shadow-2xl">
            <div className="flex-1 border-[1.4px] border-black pt-1 pb-1">
              <p className="px-1.5 text-[8px] font-bold">Office Address</p>
              <GridRow label="Name of office" value={draft.offName} editable={editMode} onChange={(v) => setField("offName", v.toUpperCase())} />
              <GridRow label="Flat / Room / Door / Block No." value={draft.offDoorNo} editable={editMode} onChange={(v) => setField("offDoorNo", v.toUpperCase())} />
              <GridRow label="Name of Premises / Building / Village" value={draft.offPremises} editable={editMode} onChange={(v) => setField("offPremises", v.toUpperCase())} />
              <GridRow label="Road / Street / Lane/Post Office" value={draft.offRoad} editable={editMode} onChange={(v) => setField("offRoad", v.toUpperCase())} />
              <GridRow label="Area / Locality / Taluka/ Sub- Division" value={draft.offArea} editable={editMode} onChange={(v) => setField("offArea", v.toUpperCase())} />
              <GridRow label="Town / City / District" value={draft.offCity} editable={editMode} onChange={(v) => setField("offCity", v.toUpperCase())} />
              <div className="grid grid-cols-[1.35fr_0.7fr_1.15fr] items-end gap-1.5 px-1.5 pt-0.5 pb-1">
                <PlainBox label="State / Union Territory" value={draft.offState} editable={editMode} onChange={(v) => setField("offState", v.toUpperCase())} />
                <div>
                  <p className="mb-[1px] text-[7.2px]">Pincode / Zip code</p>
                  <CharGrid value={draft.offPinCode} cols={7} editable={editMode} heightClass="h-[16px]" onChange={(v) => setField("offPinCode", v.replace(/\D/g, "").slice(0, 6))} />
                </div>
                <PlainBox label="Country Name" value={draft.offCountry} editable={editMode} onChange={(v) => setField("offCountry", v.toUpperCase())} />
              </div>

              {/* Item 8 */}
              <GreyBand
                num="8"
                text="Address for Communication"
                right={
                  <span className="inline-flex items-center gap-3 font-normal">
                    <BoxCheck label="Residence" checked={draft.commAddress === "Residence"} editable={editMode} onClick={() => setField("commAddress", "Residence")} />
                    <BoxCheck label="Office" checked={draft.commAddress === "Office"} editable={editMode} onClick={() => setField("commAddress", "Office")} />
                    <span className="font-bold">(Please tick as applicable)</span>
                  </span>
                }
              />

              {/* Item 9 */}
              <GreyBand num="9" text="Telephone Number & Email ID details" />
              <div className="flex items-end gap-3.5 px-1.5 py-0.5">
                <div className="w-[48px]">
                  <p className="text-[7.2px]">Country code</p>
                  <CharGrid value={draft.countryCode} cols={3} editable={editMode} onChange={(v) => setField("countryCode", v)} />
                </div>
                <div className="w-[105px]">
                  <p className="text-[7.2px]">Area/STD Code</p>
                  <CharGrid value={draft.stdCode} cols={7} editable={editMode} onChange={(v) => setField("stdCode", v)} />
                </div>
                <div className="flex-1">
                  <p className="text-[7.2px]">Telephone / Mobile number</p>
                  <CharGrid value={draft.mobileNo} cols={13} editable={editMode} onChange={(v) => setField("mobileNo", v.replace(/\D/g, "").slice(0, 10))} />
                </div>
              </div>
              <div className="flex items-center gap-2 px-1.5 py-0.5">
                <span className="w-[20mm] shrink-0 text-[7.8px]">Email ID</span>
                <div className="flex-1 border border-black bg-white px-1.5 py-[1px] text-[8px] font-bold">
                  {editMode ? (
                    <input type="text" value={draft.emailId} onChange={(e) => setField("emailId", e.target.value)} className="w-full bg-sky-50 focus:outline-none" />
                  ) : (
                    draft.emailId || "\u00A0"
                  )}
                </div>
              </div>

              {/* Item 10 */}
              <GreyBand num="10" text="Status of applicant" />
              <div className="px-1.5 py-0.5">
                <div className="mb-1 flex items-center justify-between">
                  <TickHint subject="status" />
                  <BoxCheck label="Government" checked={draft.applicantStatus === "Government"} editable={editMode} onClick={() => setField("applicantStatus", "Government")} compact />
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      "Individual",
                      "Hindu undivided family",
                      "Company",
                      "Partnership Firm",
                      "Association of Persons",
                      "Trusts",
                      "Body of Individuals",
                      "Local Authority",
                      "Artificial Juridical Persons",
                      "Limited Liability Partnership",
                    ] as const
                  ).map((st) => (
                    <BoxCheck key={st} label={st} checked={draft.applicantStatus === st} editable={editMode} onClick={() => setField("applicantStatus", st)} compact />
                  ))}
                </div>
              </div>

              {/* Item 11 */}
              <GreyBand num="11" text="Registration Number (for company, firms, LLPs etc.)" />
              <div className="w-[78%] px-1.5 py-0.5">
                <CharGrid value={draft.registrationNo} cols={25} editable={editMode} onChange={(v) => setField("registrationNo", v.toUpperCase())} />
              </div>

              {/* Item 12 */}
              <GreyBand
                num="12"
                text="In case of a person, who is required to quote Aadhaar number or the Enrolment ID of Aadhaar application form as per section 139 AA"
              />
              <div className="space-y-1 px-1.5 py-0.5 text-[7.6px]">
                <div className="flex items-center gap-2">
                  <span>Please mention your AADHAAR number (if allotted)</span>
                  <span className="inline-block min-w-[160px] border border-black bg-white px-2 py-[1px] text-center font-mono text-[8px] font-bold">
                    {AADHAAR_REDACTED}
                  </span>
                </div>
                <p>If AADHAAR number is not allotted, please mention the enrolment ID of Aadhaar application form</p>
                <div className="w-[90%]">
                  <CharGrid value={draft.enrolmentId} cols={28} editable={editMode} heightClass="h-[14px]" onChange={(v) => setField("enrolmentId", v)} />
                </div>
                <p>Name as per AADHAAR letter or card or as per the Enrolment ID of Aadhaar application form</p>
                <div className="ml-[52mm]">
                  <CharGrid value={aadhaarName.slice(0, 25)} cols={25} editable={editMode} heightClass="h-[14px]" onChange={(v) => setField("nameAsPerAadhaar", (v + aadhaarName.slice(25)).toUpperCase())} />
                  <div className="-mt-[1px]"><CharGrid value={aadhaarName.slice(25, 50)} cols={25} editable={false} heightClass="h-[14px]" /></div>
                  <div className="-mt-[1px]"><CharGrid value={aadhaarName.slice(50, 75)} cols={25} editable={false} heightClass="h-[14px]" /></div>
                </div>
              </div>

              {/* Item 13 */}
              <GreyBand
                num="13"
                text="Source of Income"
                right={<span className="text-[7.5px] italic">Please select, ✓ as applicable</span>}
              />
              <div className="grid grid-cols-[1.5fr_1fr] gap-1 px-1.5 py-0.5">
                <div className="space-y-1">
                  <BoxCheck label="Salary" checked={draft.incomeSources.includes("salary")} editable={editMode} onClick={() => toggleIncome("salary")} compact />
                  <div className="flex items-center gap-2">
                    <BoxCheck label="Income from Business / Profession" checked={draft.incomeSources.includes("business")} editable={editMode} onClick={() => toggleIncome("business")} compact />
                    <span className="text-[7px]">Business/Profession code</span>
                    <div className="w-[30px]">
                      <CharGrid value={draft.businessCode} cols={2} editable={editMode} heightClass="h-[13px]" onChange={(v) => setField("businessCode", v.replace(/\D/g, "").slice(0, 2))} />
                    </div>
                  </div>
                  <BoxCheck label="Income from House property" checked={draft.incomeSources.includes("houseProperty")} editable={editMode} onClick={() => toggleIncome("houseProperty")} compact />
                </div>
                <div className="space-y-1">
                  <BoxCheck label="Capital Gains" checked={draft.incomeSources.includes("capitalGains")} editable={editMode} onClick={() => toggleIncome("capitalGains")} compact />
                  <BoxCheck label="Income from Other sources" checked={draft.incomeSources.includes("otherSources")} editable={editMode} onClick={() => toggleIncome("otherSources")} compact />
                  <BoxCheck label="No income" checked={draft.incomeSources.includes("noIncome")} editable={editMode} onClick={() => toggleIncome("noIncome")} compact />
                </div>
              </div>

              {/* Item 14 */}
              <GreyBand num="14" text="Representative Assessee (RA)" />
              <p className="px-1.5 text-[7px]">
                Full name, address of the Representative Assessee, who is assessable under the Income Tax Act in respect of the person, whose particulars have been given in column 1-13.
              </p>
              <GreyBand num="" text="Full Name (Full expanded name : initials are not permitted)" />
              <div className="flex flex-wrap items-center gap-3 px-1.5 py-0.5">
                <TickHint />
                {PAN_TITLE_OPTIONS.map((t) => (
                  <BoxCheck
                    key={t}
                    label={t}
                    checked={Boolean(draft.raLastName || draft.raFirstName) && draft.raTitle === t}
                    editable={editMode}
                    onClick={() => setField("raTitle", t as PanTitle)}
                  />
                ))}
              </div>
              <GridRow label="Last Name / Surname" value={draft.raLastName} editable={editMode} onChange={(v) => setField("raLastName", v.toUpperCase())} />
              <GridRow label="First Name" value={draft.raFirstName} editable={editMode} onChange={(v) => setField("raFirstName", v.toUpperCase())} />
              <GridRow label="Middle Name" value={draft.raMiddleName} editable={editMode} onChange={(v) => setField("raMiddleName", v.toUpperCase())} />
              <GreyBand num="" text="Address" />
              <GridRow label="Flat / Room / Door / Block No." value={draft.raDoorNo} editable={editMode} onChange={(v) => setField("raDoorNo", v.toUpperCase())} />
              <GridRow label="Name of Premises / Building / Village" value={draft.raPremises} editable={editMode} onChange={(v) => setField("raPremises", v.toUpperCase())} />
              <GridRow label="Road / Street / Lane/Post Office" value={draft.raRoad} editable={editMode} onChange={(v) => setField("raRoad", v.toUpperCase())} />
              <GridRow label="Area / Locality / Taluka/ Sub- Division" value={draft.raArea} editable={editMode} onChange={(v) => setField("raArea", v.toUpperCase())} />
              <GridRow label="Town / City / District" value={draft.raCity} editable={editMode} onChange={(v) => setField("raCity", v.toUpperCase())} />
              <div className="grid grid-cols-[1.4fr_0.7fr_0.9fr] items-end gap-1.5 px-1.5 pt-0.5 pb-1">
                <PlainBox label="State / Union Territory" value={draft.raState} editable={editMode} onChange={(v) => setField("raState", v.toUpperCase())} />
                <div>
                  <p className="mb-[1px] text-[7.2px]">Pincode</p>
                  <CharGrid value={draft.raPinCode} cols={7} editable={editMode} heightClass="h-[15px]" onChange={(v) => setField("raPinCode", v.replace(/\D/g, "").slice(0, 6))} />
                </div>
                <div />
              </div>

              {/* Item 15 */}
              <GreyBand num="15" text="Documents submitted as Proof of Identity (POI), Proof of Address (POA) and Proof of Date of Birth (POB)" />
              <p className="px-1.5 py-0.5 text-[7.3px] leading-[1.6]">
                I/We have enclosed{" "}
                <InlineDocBox value={draft.poiDoc} editable={editMode} onChange={(v) => setField("poiDoc", v)} /> as proof of identity,{" "}
                <InlineDocBox value={draft.poaDoc} editable={editMode} onChange={(v) => setField("poaDoc", v)} /> as proof of address and{" "}
                <InlineDocBox value={draft.pobDoc} editable={editMode} onChange={(v) => setField("pobDoc", v)} /> as proof of date of birth.
                <br />
                [Please refer to the instructions (as specified in Rule 114 of I.T. Rules, 1962) for list of mandatory certified documents to be submitted as applicable]
                <br />
                [Annexure A, Annexure B &amp; Annexure C are to be used wherever applicable]
              </p>

              {/* Item 16 Declaration */}
              <div className="mt-1 bg-[#d9d9d9] px-1.5 py-0.5 text-[7.6px] leading-[1.55]">
                <strong className="mr-2">16</strong>I/We{" "}
                <InlineDocBox value={draft.declName} editable={editMode} onChange={(v) => setField("declName", v.toUpperCase())} />, the applicant, in the capacity of{" "}
                <InlineDocBox value={draft.declCapacity} editable={editMode} onChange={(v) => setField("declCapacity", v)} /> do hereby declare that what is stated above is true to the best of my/our information and belief.
              </div>
              <div className="flex items-end justify-between gap-3 px-1.5 pt-1 pb-0.5">
                <div className="space-y-1 text-[7.7px]">
                  <div className="flex items-center gap-1.5">
                    <span className="w-[12mm]">Place :</span>
                    <InlineDocBox value={draft.declPlace} editable={editMode} onChange={(v) => setField("declPlace", v.toUpperCase())} />
                  </div>
                  <div className="flex items-end gap-1.5">
                    <span className="w-[12mm]">Date :</span>
                    <div>
                      <div className="grid w-[40mm] grid-cols-8 text-center text-[6.8px] font-bold">
                        <span>D</span><span>D</span><span>M</span><span>M</span><span>Y</span><span>Y</span><span>Y</span><span>Y</span>
                      </div>
                      <div className="w-[40mm]">
                        <CharGrid value={draft.declDate} cols={8} editable={editMode} heightClass="h-[15px]" onChange={(v) => setField("declDate", v.replace(/\D/g, "").slice(0, 8))} />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="w-[66mm] text-center">
                  <div className="flex h-[14mm] items-end justify-center overflow-hidden border border-black pb-[2px]">
                    {declSigUrl && (
                      <img
                        src={declSigUrl}
                        alt="Declaration Signature"
                        className="block h-auto w-auto object-contain"
                        style={{ maxWidth: `${SIG_MAX_W}px`, maxHeight: `${SIG_MAX_H}px` }}
                      />
                    )}
                  </div>
                  <p className="pt-[1px] text-[7px] leading-tight font-bold">
                    Signature / Left Thumb Impression of
                    <br />
                    Applicant (inside the box)
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Penalty Note outside outer border frame */}
            <p className="pt-1 text-[7.3px] font-semibold text-black">
              Note: As per provisions of Section 272B of the Income Tax Act., 1961, a penalty of ₹ 10,000 can be levied on possession of more than one PAN.
            </p>
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}

function GreyBand({
  num,
  text,
  right,
}: {
  num: string;
  text: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="my-[3px] flex items-center justify-between gap-2 bg-[#d9d9d9] px-1.5 py-[2px] text-[7.9px] font-bold text-black">
      <span>
        {num && <strong className="mr-2">{num}</strong>}
        {text}
      </span>
      {right}
    </div>
  );
}

function TickHint({ subject = "title" }: { subject?: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-[7.6px] text-black">
      Please select {subject},
      <span className="inline-flex h-[12px] w-[12px] items-center justify-center border border-black bg-white">
        <Check className="h-[9px] w-[9px] stroke-[3]" />
      </span>
      as applicable
    </span>
  );
}

function BoxCheck({
  label,
  checked,
  editable,
  onClick,
  compact = false,
}: {
  label: string;
  checked: boolean;
  editable: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={!editable}
      onClick={onClick}
      className={`inline-flex items-center gap-1 text-left text-black ${
        compact ? "text-[7.3px]" : "text-[7.8px]"
      } ${editable ? "cursor-pointer" : "cursor-default"}`}
    >
      <span className="inline-flex h-[12px] w-[12px] shrink-0 items-center justify-center border border-black bg-white">
        {checked && <Check className="h-[9px] w-[9px] stroke-[3]" />}
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

function CharGrid({
  value,
  cols,
  editable,
  heightClass = "h-[15px]",
  borderlessOuter = false,
  onChange,
}: {
  value: string;
  cols: number;
  editable: boolean;
  heightClass?: string;
  borderlessOuter?: boolean;
  onChange?: (next: string) => void;
}) {
  const upper = value.toUpperCase();
  if (editable && onChange) {
    return (
      <input
        type="text"
        maxLength={cols}
        value={upper}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full ${heightClass} ${
          borderlessOuter ? "" : "border border-black"
        } bg-sky-50 px-1 font-mono text-[8.5px] font-bold tracking-[0.18em] text-black uppercase focus:outline-none`}
      />
    );
  }
  return (
    <div
      className={`grid w-full bg-white ${borderlessOuter ? "" : "border border-black"}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: cols }, (_, i) => (
        <span
          key={i}
          className={`flex ${heightClass} items-center justify-center text-[8.6px] font-bold text-black ${
            i < cols - 1 ? "border-r border-black" : ""
          }`}
        >
          {upper[i] ?? ""}
        </span>
      ))}
    </div>
  );
}

function GridRow({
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
    <div className="flex items-center px-1.5 py-[1.5px]">
      <span className="w-[52mm] shrink-0 text-[7.8px] text-black">{label}</span>
      <div className="flex-1">
        <CharGrid value={value} cols={NAME_COLS} editable={editable} onChange={onChange} />
      </div>
    </div>
  );
}

function PlainBox({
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
    <div>
      <p className="mb-[1px] text-[7.2px] text-black">{label}</p>
      <div className="flex h-[16px] items-center border border-black bg-white px-1 text-[8px] font-bold text-black">
        {editable ? (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full bg-sky-50 uppercase focus:outline-none"
          />
        ) : (
          value
        )}
      </div>
    </div>
  );
}

function InlineDocBox({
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
        className="min-w-[140px] border border-dashed border-sky-600 bg-sky-50 px-1.5 py-[1px] text-[7.6px] font-bold text-black focus:outline-none"
      />
    );
  }
  return (
    <span className="inline-block min-h-[14px] min-w-[44mm] border border-black bg-white px-1.5 py-[1px] align-middle text-[7.6px] font-bold text-black">
      {value || "\u00A0"}
    </span>
  );
}
