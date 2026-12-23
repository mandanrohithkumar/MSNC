"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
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
  AADHAAR_REDACTED,
  findRoleSignatureDoc,
  findSchemaPhotoDoc,
  interpolateTemplate,
  runSchemaVerification,
  type CertDraftState,
  type CertPdfBlock,
  type CertPdfPageDef,
  type CertSchema,
  type CertTableDef,
} from "@/lib/generic-cert-schema";
import {
  SIGNATURE_INK_HEX,
  extractSignatureMask,
  renderSignatureFromMask,
  type ExtractedSignatureMask,
  type SignatureInkColor,
} from "@/lib/signature-cleanup";
import type { UploadedFileRef, UserAccount } from "@/lib/types";

interface SchemaCertPdfModalProps {
  open: boolean;
  schema: CertSchema;
  initialDraft: CertDraftState;
  user: UserAccount | null;
  uploadedDocs: UploadedFileRef[];
  onClose: () => void;
  onSaveDraft: (draft: CertDraftState) => void;
  onConfirmSubmit: (
    draft: CertDraftState,
    cleanedApplicantSigUrl: string | null,
    cleanedParentSigUrl: string | null
  ) => void;
}

const SIGNATURE_BOX_WIDTH = 196;
const SIGNATURE_MAX_WIDTH = 160;
const SIGNATURE_MAX_HEIGHT = 36;
const SIGNATURE_STAGE_HEIGHT = 42;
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

function findTableDef(schema: CertSchema, tableKey: string): CertTableDef | undefined {
  for (const sec of schema.sections) {
    const found = sec.tables?.find((t) => t.key === tableKey);
    if (found) return found;
  }
  return undefined;
}

function displayValue(key: string, values: Record<string, string>, uppercase?: boolean): string {
  const raw = key.toLowerCase().includes("aadhaar") ? AADHAAR_REDACTED : (values[key] ?? "");
  return uppercase ? raw.toUpperCase() : raw;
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

function buildPrintableHtml(
  schema: CertSchema,
  draft: CertDraftState,
  appSigUrl: string | null,
  parentSigUrl: string | null,
  photoUrl: string | null
): string {
  const renderSigImg = (role: "applicant" | "parent") => {
    const url = role === "parent" ? parentSigUrl : appSigUrl;
    return url
      ? `<img src="${url}" alt="Signature" style="max-width:44mm;max-height:10mm;width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;background:transparent;border:none;outline:none;box-shadow:none;filter:none;" />`
      : `<div style="height:10mm;"></div>`;
  };

  const renderBlock = (blk: CertPdfBlock): string => {
    if (blk.type === "heading") {
      const sz = blk.size === "lg" ? "15px" : blk.size === "sm" ? "10.5px" : "12px";
      return `<div style="text-align:${blk.align ?? "left"};font-size:${sz};font-weight:800;${
        blk.underline ? "text-decoration:underline;" : ""
      }margin:6px 0 4px;">${esc(blk.text)}</div>`;
    }
    if (blk.type === "paragraph") {
      const sz = blk.size === "xs" ? "9.5px" : "10.6px";
      const txt = esc(interpolateTemplate(blk.text, draft.values)).replace(/\n/g, "<br/>");
      return `<p style="margin:4px 0 6px;font-size:${sz};line-height:1.45;${
        blk.indent ? "text-indent:24px;" : ""
      }${blk.bold ? "font-weight:700;" : ""}${blk.italic ? "font-style:italic;" : ""}">${txt}</p>`;
    }
    if (blk.type === "field") {
      const v = displayValue(blk.key, draft.values, blk.uppercase);
      return `<div style="display:flex;align-items:flex-end;gap:6px;margin-bottom:5px;font-size:10.3px;">
        ${blk.label ? `<span style="white-space:nowrap;font-weight:600;">${esc(blk.label)}:</span>` : ""}
        <span style="flex:1;border-bottom:1px solid #111;min-height:14px;padding:0 4px 1px;font-weight:700;">${v ? esc(v) : "&nbsp;"}</span>
      </div>`;
    }
    if (blk.type === "row") {
      const cols = blk.items
        .map((it) => {
          const v = displayValue(it.key, draft.values, it.uppercase);
          return `<div style="flex:1;display:flex;align-items:flex-end;gap:4px;font-size:10px;">
            ${it.label ? `<span style="white-space:nowrap;font-weight:600;">${esc(it.label)}:</span>` : ""}
            <span style="flex:1;border-bottom:1px solid #111;min-height:14px;padding:0 3px 1px;font-weight:700;">${v ? esc(v) : "&nbsp;"}</span>
          </div>`;
        })
        .join("");
      return `<div style="display:flex;gap:12px;margin-bottom:5px;">${cols}</div>`;
    }
    if (blk.type === "checkbox") {
      const checked = draft.values[blk.key] === "true";
      return `<div style="display:flex;align-items:flex-start;gap:6px;margin:5px 0;font-size:9.8px;">
        <span style="display:inline-flex;width:12px;height:12px;border:1.2px solid #111;align-items:center;justify-content:center;font-size:9px;font-weight:800;flex-shrink:0;margin-top:2px;">${checked ? "&#10003;" : ""}</span>
        <span>${esc(blk.label)}</span>
      </div>`;
    }
    if (blk.type === "table") {
      const tbl = findTableDef(schema, blk.tableKey);
      if (!tbl) return "";
      const active =
        !tbl.toggleField ||
        (draft.values[tbl.toggleField] ?? "") === (tbl.toggleValue ?? "Available");
      const rows = draft.tables[tbl.key] ?? [];
      if (!active) {
        return `<div style="margin:4px 0;font-size:9.5px;border:1px solid #cbd5e1;padding:3px 6px;"><strong>${esc(tbl.title)}:</strong> Not Available</div>`;
      }
      const head = tbl.columns
        .map((c) => `<th style="border:1px solid #111;padding:2px 4px;background:#f1f5f9;font-size:8.5px;text-align:left;">${esc(c.label)}</th>`)
        .join("");
      const body = rows
        .map((r, i) => {
          const tds = tbl.columns
            .map((c) => `<td style="border:1px solid #111;padding:2px 4px;font-size:8.8px;min-height:14px;">${esc(r[c.key] ?? "") || "&nbsp;"}</td>`)
            .join("");
          return `<tr><td style="border:1px solid #111;padding:2px 4px;font-size:8.8px;text-align:center;">${i + 1}</td>${tds}</tr>`;
        })
        .join("");
      return `<div style="margin:6px 0;">
        <div style="font-size:9.8px;font-weight:700;margin-bottom:2px;">${esc(tbl.title)}</div>
        <table style="width:100%;border-collapse:collapse;"><thead><tr><th style="border:1px solid #111;padding:2px 4px;background:#f1f5f9;font-size:8.5px;width:22px;">#</th>${head}</tr></thead><tbody>${body}</tbody></table>
      </div>`;
    }
    if (blk.type === "doc-list") {
      const lis = blk.items.map((it) => `<li style="margin-bottom:2px;">${esc(it)}</li>`).join("");
      return `<div style="margin:6px 0;font-size:9.3px;line-height:1.38;">
        ${blk.title ? `<div style="font-weight:800;text-decoration:underline;margin-bottom:2px;">${esc(blk.title)}</div>` : ""}
        <ul style="margin:0;padding-left:16px;">${lis}</ul>
        ${blk.note ? `<div style="margin-top:3px;font-style:italic;">${esc(blk.note)}</div>` : ""}
      </div>`;
    }
    if (blk.type === "readonly-box") {
      const foot = (blk.footerItems ?? [])
        .map((f) => `<div style="text-align:right;font-weight:800;margin-top:26px;">${esc(f)}</div>`)
        .join("");
      return `<div style="margin:10px 0;border:1px dashed #64748b;padding:8px 10px;background:#f8fafc;font-size:10px;">
        ${blk.title ? `<div style="font-weight:800;margin-bottom:4px;">${esc(blk.title)}</div>` : ""}
        <div>${esc(blk.text)}</div>
        ${foot}
      </div>`;
    }
    if (blk.type === "signatures") {
      const leftMeta =
        blk.placeKey || blk.dateKey || blk.showContactKeys
          ? `<div style="font-size:9.8px;min-width:160px;">
              ${blk.placeKey ? `<div><strong>Place:</strong> ${esc(draft.values[blk.placeKey] ?? "")}</div>` : ""}
              ${blk.dateKey ? `<div><strong>Date:</strong> ${esc(draft.values[blk.dateKey] ?? "")}</div>` : ""}
              ${(blk.showContactKeys ?? [])
                .map((c) => `<div><strong>${esc(c.label)}:</strong> ${esc(draft.values[c.key] ?? "")}</div>`)
                .join("")}
            </div>`
          : "";
      const sigCols = blk.slots
        .map(
          (s) => `<div style="width:${SIGNATURE_BOX_WIDTH}px;text-align:center;">
            <div style="display:flex;align-items:flex-end;justify-content:center;height:12mm;padding-bottom:2px;overflow:hidden;">${renderSigImg(s.role)}</div>
            <div style="border-top:1px solid #111;padding-top:3px;font-size:9.8px;font-weight:700;">${esc(s.label).replace(/\n/g, "<br/>")}</div>
          </div>`
        )
        .join("");
      return `<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-top:12px;">${leftMeta}${sigCols}</div>`;
    }
    return "";
  };

  const pagesHtml = schema.pages
    .map((p) => {
      const header =
        p.headerStyle === "meeseva-emblem"
          ? `<div style="width:128px;height:68px;margin:0 auto 4px;">${MEESEVA_EMBLEM_SVG}</div>`
          : "";
      const topRight = p.topRightNote
        ? `<div style="position:absolute;top:10mm;right:14mm;font-size:10.5px;font-weight:700;">${esc(p.topRightNote)}</div>`
        : "";
      const photo = p.showTopRightPhoto
        ? `<div style="position:absolute;top:10mm;right:14mm;width:28mm;height:33mm;border:1.2px solid #111;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#fff;">${
            photoUrl
              ? `<img src="${photoUrl}" alt="Photo" style="width:100%;height:100%;object-fit:cover;"/>`
              : `<span style="font-size:9px;color:#64748b;">Photo</span>`
          }</div>`
        : "";
      return `<div class="page" style="${p.showTopRightPhoto ? "padding-right:14mm;" : ""}">
        ${topRight}
        ${photo}
        ${header}
        <div style="${p.showTopRightPhoto ? "padding-right:32mm;" : ""}">${p.blocks.slice(0, p.showTopRightPhoto ? 3 : 0).map(renderBlock).join("")}</div>
        ${p.blocks.slice(p.showTopRightPhoto ? 3 : 0).map(renderBlock).join("")}
      </div>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(schema.shortTitle)} - MeeSeva</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #111; font-family: Arial, "Nirmala UI", "Noto Sans Telugu", Helvetica, sans-serif; }
  .page {
    width: 210mm;
    min-height: 297mm;
    padding: 10mm 14mm 12mm;
    margin: 0 auto;
    background: #fff;
    position: relative;
    overflow: hidden;
    page-break-after: always;
  }
  .page:last-child { page-break-after: auto; }
</style>
</head>
<body>${pagesHtml}</body>
</html>`;
}

export function SchemaCertPdfModal({
  open,
  schema,
  initialDraft,
  user,
  uploadedDocs,
  onClose,
  onSaveDraft,
  onConfirmSubmit,
}: SchemaCertPdfModalProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<CertDraftState>(initialDraft);
  const [editMode, setEditMode] = useState(false);

  const [appMask, setAppMask] = useState<ExtractedSignatureMask | null>(null);
  const [appSigUrl, setAppSigUrl] = useState<string | null>(null);
  const [parentMask, setParentMask] = useState<ExtractedSignatureMask | null>(null);
  const [parentSigUrl, setParentSigUrl] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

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

    const load = async () => {
      const appDoc = findRoleSignatureDoc(schema, uploadedDocs, "applicant");
      if (
        appDoc &&
        (appDoc.mimeType.startsWith("image/") ||
          /\.(png|jpe?g|webp|gif|bmp)$/i.test(appDoc.fileName))
      ) {
        const r = await resolveDocSourceUrl(appDoc);
        revokers.push(r.revoke);
        if (r.url && !cancelled) {
          const m = await extractSignatureMask(r.url);
          if (!cancelled) setAppMask(m);
        } else if (!cancelled) {
          setAppMask(null);
          setAppSigUrl(null);
        }
      } else if (!cancelled) {
        setAppMask(null);
        setAppSigUrl(null);
      }

      const parentDoc = findRoleSignatureDoc(schema, uploadedDocs, "parent");
      if (
        parentDoc &&
        (parentDoc.mimeType.startsWith("image/") ||
          /\.(png|jpe?g|webp|gif|bmp)$/i.test(parentDoc.fileName))
      ) {
        const r = await resolveDocSourceUrl(parentDoc);
        revokers.push(r.revoke);
        if (r.url && !cancelled) {
          const m = await extractSignatureMask(r.url);
          if (!cancelled) setParentMask(m);
        } else if (!cancelled) {
          setParentMask(null);
          setParentSigUrl(null);
        }
      } else if (!cancelled) {
        setParentMask(null);
        setParentSigUrl(null);
      }

      const photoDoc = findSchemaPhotoDoc(schema, uploadedDocs);
      if (photoDoc) {
        const r = await resolveDocSourceUrl(photoDoc);
        revokers.push(r.revoke);
        if (!cancelled) setPhotoUrl(r.url || null);
      } else if (!cancelled) {
        setPhotoUrl(null);
      }
    };

    void load();
    return () => {
      cancelled = true;
      for (const r of revokers) r();
    };
  }, [open, schema, uploadedDocs]);

  useEffect(() => {
    const ink = draft.signatureInk ?? "black";
    if (appMask) setAppSigUrl(renderSignatureFromMask(appMask, ink) || null);
    if (parentMask) setParentSigUrl(renderSignatureFromMask(parentMask, ink) || null);
  }, [appMask, parentMask, draft.signatureInk]);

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
    () => runSchemaVerification(schema, draft, user, uploadedDocs),
    [schema, draft, user, uploadedDocs]
  );

  const mismatchCount = verificationItems.filter((i) => i.status === "mismatch").length;
  const warningCount = verificationItems.filter((i) => i.status === "warning").length;

  const setValue = (key: string, value: string, uppercase?: boolean) => {
    if (key.toLowerCase().includes("aadhaar")) return; // always redacted
    setDraft((prev) => ({
      ...prev,
      values: { ...prev.values, [key]: uppercase ? value.toUpperCase() : value },
    }));
  };

  const setTableCell = (
    tableKey: string,
    rowIdx: number,
    colKey: string,
    value: string
  ) => {
    setDraft((prev) => {
      const existing = prev.tables[tableKey] ?? [];
      return {
        ...prev,
        tables: {
          ...prev.tables,
          [tableKey]: existing.map((row, idx) =>
            idx === rowIdx ? { ...row, [colKey]: value } : row
          ),
        },
      };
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
    const html = buildPrintableHtml(schema, draft, appSigUrl, parentSigUrl, photoUrl);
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

  const renderBlock = (blk: CertPdfBlock, idx: number, pageReadOnly: boolean) => {
    const allowEdit = editMode && !pageReadOnly;

    if (blk.type === "heading") {
      const szCls =
        blk.size === "lg"
          ? "text-[15px]"
          : blk.size === "sm"
            ? "text-[10.5px]"
            : "text-[12px]";
      const alignCls =
        blk.align === "center"
          ? "text-center"
          : blk.align === "right"
            ? "text-right"
            : "text-left";
      return (
        <p
          key={idx}
          className={`mt-1.5 mb-1 font-extrabold ${szCls} ${alignCls} ${
            blk.underline ? "underline underline-offset-2" : ""
          }`}
        >
          {blk.text}
        </p>
      );
    }

    if (blk.type === "paragraph") {
      return (
        <p
          key={idx}
          className={`my-1 whitespace-pre-line leading-relaxed ${
            blk.size === "xs" ? "text-[9.5px]" : "text-[10.6px]"
          } ${blk.indent ? "indent-6" : ""} ${blk.bold ? "font-bold" : ""} ${
            blk.italic ? "italic" : ""
          }`}
        >
          {interpolateTemplate(blk.text, draft.values)}
        </p>
      );
    }

    if (blk.type === "field") {
      const isAadhaar = blk.key.toLowerCase().includes("aadhaar");
      const v = displayValue(blk.key, draft.values, blk.uppercase);
      return (
        <div key={idx} className="mb-1.5 flex items-end gap-1.5 text-[10.3px]">
          {blk.label && (
            <span className="shrink-0 font-semibold whitespace-nowrap">{blk.label}:</span>
          )}
          {allowEdit && !isAadhaar ? (
            <input
              type="text"
              value={draft.values[blk.key] ?? ""}
              onChange={(e) => setValue(blk.key, e.target.value, blk.uppercase)}
              className="min-w-[40px] flex-1 border-b border-dashed border-sky-600 bg-sky-50/75 px-1 pb-0.5 text-[10.3px] font-bold text-slate-900 focus:outline-none"
            />
          ) : (
            <span className="min-h-[15px] min-w-[40px] flex-1 border-b border-[#111] px-1 pb-0.5 font-bold text-slate-900">
              {v || "\u00A0"}
            </span>
          )}
        </div>
      );
    }

    if (blk.type === "row") {
      return (
        <div key={idx} className="mb-1.5 flex flex-wrap gap-3 text-[10px]">
          {blk.items.map((it) => {
            const isAadhaar = it.key.toLowerCase().includes("aadhaar");
            const v = displayValue(it.key, draft.values, it.uppercase);
            return (
              <div key={it.key} className="flex min-w-[110px] flex-1 items-end gap-1">
                {it.label && (
                  <span className="shrink-0 font-semibold whitespace-nowrap">
                    {it.label}:
                  </span>
                )}
                {allowEdit && !isAadhaar ? (
                  <input
                    type="text"
                    value={draft.values[it.key] ?? ""}
                    onChange={(e) => setValue(it.key, e.target.value, it.uppercase)}
                    className="min-w-[30px] flex-1 border-b border-dashed border-sky-600 bg-sky-50/75 px-1 pb-0.5 text-[10px] font-bold text-slate-900 focus:outline-none"
                  />
                ) : (
                  <span className="min-h-[14px] min-w-[30px] flex-1 border-b border-[#111] px-1 pb-0.5 font-bold text-slate-900">
                    {v || "\u00A0"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (blk.type === "checkbox") {
      const checked = draft.values[blk.key] === "true";
      return (
        <button
          key={idx}
          type="button"
          disabled={!allowEdit}
          onClick={() => setValue(blk.key, checked ? "false" : "true")}
          className="my-1.5 flex items-start gap-2 text-left text-[9.8px] leading-snug"
        >
          <span className="mt-0.5 inline-flex h-[12px] w-[12px] shrink-0 items-center justify-center border border-[#111]">
            {checked && <Check className="h-[9px] w-[9px] stroke-[3]" />}
          </span>
          <span>{blk.label}</span>
        </button>
      );
    }

    if (blk.type === "table") {
      const tbl = findTableDef(schema, blk.tableKey);
      if (!tbl) return null;
      const active =
        !tbl.toggleField ||
        (draft.values[tbl.toggleField] ?? "") === (tbl.toggleValue ?? "Available");
      if (!active) {
        return (
          <div
            key={idx}
            className="my-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[9.5px]"
          >
            <strong>{tbl.title}:</strong> Not Available
          </div>
        );
      }
      const rows = draft.tables[tbl.key] ?? [];
      return (
        <div key={idx} className="my-1.5">
          <p className="mb-0.5 text-[9.8px] font-bold">{tbl.title}</p>
          <table className="w-full border-collapse text-[8.8px]">
            <thead>
              <tr>
                <th className="w-6 border border-[#111] bg-slate-100 px-1 py-0.5">#</th>
                {tbl.columns.map((c) => (
                  <th
                    key={c.key}
                    className="border border-[#111] bg-slate-100 px-1 py-0.5 text-left"
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  <td className="border border-[#111] px-1 py-0.5 text-center">
                    {rIdx + 1}
                  </td>
                  {tbl.columns.map((c) => (
                    <td key={c.key} className="border border-[#111] p-0.5">
                      {allowEdit ? (
                        <input
                          type="text"
                          value={r[c.key] ?? ""}
                          onChange={(e) =>
                            setTableCell(tbl.key, rIdx, c.key, e.target.value)
                          }
                          className="w-full bg-sky-50/75 px-1 text-[8.8px] font-bold focus:outline-none"
                        />
                      ) : (
                        <span className="block min-h-[12px] px-1 font-semibold">
                          {r[c.key] || "\u00A0"}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (blk.type === "doc-list") {
      return (
        <div key={idx} className="my-2 text-[9.3px] leading-snug">
          {blk.title && (
            <p className="mb-0.5 font-extrabold underline underline-offset-2">
              {blk.title}
            </p>
          )}
          <ul className="list-disc space-y-0.5 pl-4">
            {blk.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {blk.note && <p className="mt-1 italic">{blk.note}</p>}
        </div>
      );
    }

    if (blk.type === "readonly-box") {
      return (
        <div
          key={idx}
          className="my-2.5 rounded border border-dashed border-slate-500 bg-slate-50 px-3 py-2 text-[10px]"
        >
          {blk.title && <p className="mb-1 font-extrabold">{blk.title}</p>}
          <p>{blk.text}</p>
          {(blk.footerItems ?? []).map((f) => (
            <p key={f} className="mt-6 text-right font-extrabold">
              {f}
            </p>
          ))}
        </div>
      );
    }

    if (blk.type === "signatures") {
      return (
        <div
          key={idx}
          className="mt-4 flex flex-wrap items-end justify-between gap-3"
        >
          {(blk.placeKey || blk.dateKey || blk.showContactKeys) && (
            <div className="min-w-[160px] space-y-1 text-[9.8px]">
              {blk.placeKey && (
                <p>
                  <strong>Place:</strong>{" "}
                  {allowEdit ? (
                    <input
                      type="text"
                      value={draft.values[blk.placeKey] ?? ""}
                      onChange={(e) => setValue(blk.placeKey!, e.target.value)}
                      className="border-b border-dashed border-sky-600 bg-sky-50/75 px-1 text-[9.8px] font-bold"
                    />
                  ) : (
                    draft.values[blk.placeKey] || "________"
                  )}
                </p>
              )}
              {blk.dateKey && (
                <p>
                  <strong>Date:</strong>{" "}
                  {allowEdit ? (
                    <input
                      type="text"
                      value={draft.values[blk.dateKey] ?? ""}
                      onChange={(e) => setValue(blk.dateKey!, e.target.value)}
                      className="border-b border-dashed border-sky-600 bg-sky-50/75 px-1 text-[9.8px] font-bold"
                    />
                  ) : (
                    draft.values[blk.dateKey] || "________"
                  )}
                </p>
              )}
              {(blk.showContactKeys ?? []).map((c) => (
                <p key={c.key}>
                  <strong>{c.label}:</strong> {draft.values[c.key] || "________"}
                </p>
              ))}
            </div>
          )}

          {blk.slots.map((slot) => {
            const url = slot.role === "parent" ? parentSigUrl : appSigUrl;
            return (
              <div
                key={`${slot.role}-${slot.label}`}
                className="text-center"
                style={{ width: `${SIGNATURE_BOX_WIDTH}px` }}
              >
                <div
                  className="flex w-full items-end justify-center overflow-hidden"
                  style={{
                    height: `${SIGNATURE_STAGE_HEIGHT}px`,
                    paddingBottom: `${SIGNATURE_BASELINE_GAP}px`,
                  }}
                >
                  {url ? (
                    <img
                      src={url}
                      alt={slot.label}
                      className="block h-auto w-auto border-0 bg-transparent object-contain shadow-none outline-none"
                      style={{
                        maxWidth: `${SIGNATURE_MAX_WIDTH}px`,
                        maxHeight: `${SIGNATURE_MAX_HEIGHT}px`,
                      }}
                    />
                  ) : null}
                </div>
                <div className="whitespace-pre-line border-t border-[#111] pt-1 text-[9.8px] font-bold">
                  {slot.label}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    return null;
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${schema.shortTitle} PDF Preview`}
      className="ration-print-host fixed inset-0 z-[90] flex flex-col bg-slate-950/75 backdrop-blur-md"
    >
      {/* Top Toolbar */}
      <div className="shrink-0 border-b border-white/10 bg-slate-900/95 px-4 py-3 text-white shadow-lg no-print sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold sm:text-base">
              Review {schema.shortTitle} PDF Before Dispatch
            </h2>
            <p className="text-[11px] text-slate-300 sm:text-xs">
              Verify entries &amp; Aadhaar redaction ([Aadhaar Redacted]), edit inline if needed, then confirm submission.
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
              onClick={() => onConfirmSubmit(draft, appSigUrl, parentSigUrl)}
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

      {/* Scrollable Preview */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        {/* Verification Strip */}
        <div className="mx-auto mb-5 max-w-[210mm] rounded-2xl border border-white/15 bg-slate-900/90 p-3.5 text-white shadow-xl no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              {schema.shortTitle} Verification Check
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
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, signatureInk: opt.id }))
                      }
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

        {/* Locked A4 Pages */}
        <div
          data-no-translate="true"
          className="mx-auto flex flex-col items-center gap-6 overflow-x-auto pb-8"
        >
          {schema.pages.map((page: CertPdfPageDef) => {
            const pageReadOnly = Boolean(page.readOnlyBanner);
            return (
              <div key={page.pageNumber} className="flex flex-col items-center gap-2">
                {page.readOnlyBanner && (
                  <div className="flex w-[210mm] items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 no-print">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>{page.readOnlyBanner}</span>
                  </div>
                )}

                <article className="ration-a4-page relative w-[210mm] min-h-[297mm] shrink-0 bg-white px-[14mm] pt-[10mm] pb-[12mm] font-sans text-[#111] shadow-2xl">
                  {page.topRightNote && (
                    <span className="absolute top-[10mm] right-[14mm] text-[10.5px] font-bold">
                      {page.topRightNote}
                    </span>
                  )}

                  {page.showTopRightPhoto && (
                    <div className="absolute top-[10mm] right-[14mm] flex h-[33mm] w-[28mm] items-center justify-center overflow-hidden border border-[#111] bg-white">
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt="Photograph"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-[9px] text-slate-500">Photo</span>
                      )}
                    </div>
                  )}

                  {page.headerStyle === "meeseva-emblem" && (
                    <div
                      className="mx-auto mb-1 h-[68px] w-[128px]"
                      dangerouslySetInnerHTML={{ __html: MEESEVA_EMBLEM_SVG }}
                    />
                  )}

                  <div className={page.showTopRightPhoto ? "pr-[32mm]" : ""}>
                    {page.blocks
                      .slice(0, page.showTopRightPhoto ? 3 : 0)
                      .map((b, i) => renderBlock(b, i, pageReadOnly))}
                  </div>

                  <div>
                    {page.blocks
                      .slice(page.showTopRightPhoto ? 3 : 0)
                      .map((b, i) =>
                        renderBlock(
                          b,
                          i + (page.showTopRightPhoto ? 3 : 0),
                          pageReadOnly
                        )
                      )}
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
