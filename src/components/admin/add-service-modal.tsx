"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { ONLINE_CATEGORIES } from "@/lib/services-catalog";
import type { ServiceItem } from "@/lib/types";
import { ModalShell } from "../modals/modal-shell";

interface AddServiceModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (service: Omit<ServiceItem, "id" | "fields" | "filterTags">) => void;
}

const COMMON_REQUIRED_DOCS = [
  "Aadhaar Card",
  "PAN Card",
  "Passport Size Photograph",
  "Scanned Signature",
  "Address Proof",
  "Income Proof",
  "Ration Card",
  "Birth Certificate",
  "Bank Passbook",
];

type CategoryMode = "meeseva" | "online" | "documents" | "custom";

export function AddServiceModal({ open, onClose, onSave }: AddServiceModalProps) {
  const [title, setTitle] = useState("");
  const [categoryMode, setCategoryMode] = useState<CategoryMode>("meeseva");
  const [onlineCategoryId, setOnlineCategoryId] = useState<string>(
    ONLINE_CATEGORIES[0]?.id ?? "aadhaar"
  );
  const [customCategoryName, setCustomCategoryName] = useState("");
  const [price, setPrice] = useState("");
  const [marginPrice, setMarginPrice] = useState("0");
  const [waitingTime, setWaitingTime] = useState("3–5 Working Days");
  const [officialUrl, setOfficialUrl] = useState("https://ts.meeseva.telangana.gov.in/");
  const [description, setDescription] = useState("");
  const [docInput, setDocInput] = useState("");
  const [requiredDocs, setRequiredDocs] = useState<string[]>(["Aadhaar Card"]);
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const resetForm = () => {
    setTitle("");
    setCategoryMode("meeseva");
    setOnlineCategoryId(ONLINE_CATEGORIES[0]?.id ?? "aadhaar");
    setCustomCategoryName("");
    setPrice("");
    setMarginPrice("0");
    setWaitingTime("3–5 Working Days");
    setOfficialUrl("https://ts.meeseva.telangana.gov.in/");
    setDescription("");
    setDocInput("");
    setRequiredDocs(["Aadhaar Card"]);
    setIsActive(true);
    setErrors({});
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const addRequiredDoc = (label: string) => {
    const clean = label.trim();
    if (!clean) return;
    setRequiredDocs((prev) =>
      prev.some((d) => d.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
    );
    setDocInput("");
  };

  const removeRequiredDoc = (label: string) => {
    setRequiredDocs((prev) => prev.filter((d) => d !== label));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      nextErrors.title = "Service Name is required.";
    }

    const parsedPrice = Number(price);
    const parsedMargin = Number(marginPrice || "0");
    if (price.trim() === "" || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      nextErrors.price = "Enter a valid Base Service Price in ₹ (0 or higher).";
    }
    const safeBase = Number.isFinite(parsedPrice) ? Math.max(0, Math.round(parsedPrice)) : 0;
    const safeMargin = Number.isFinite(parsedMargin) ? Math.max(0, Math.round(parsedMargin)) : 0;
    const computedTotal = safeBase + safeMargin;

    if (categoryMode === "custom" && !customCategoryName.trim()) {
      nextErrors.category = "Enter a custom category name.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    let group: "meeseva" | "online" = "online";
    let categoryId = "custom-online";
    let categoryName = "Online Services";

    if (categoryMode === "meeseva") {
      group = "meeseva";
      categoryId = "meeseva";
      categoryName = "MeeSeva Services";
    } else if (categoryMode === "documents") {
      group = "online";
      categoryId = "document-services";
      categoryName = "Documents";
    } else if (categoryMode === "online") {
      group = "online";
      const matched = ONLINE_CATEGORIES.find((c) => c.id === onlineCategoryId);
      categoryId = matched?.id ?? "online-custom";
      categoryName = matched?.name ?? "Online Services";
    } else {
      group = "online";
      categoryName = customCategoryName.trim();
      categoryId =
        categoryName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "custom-category";
    }

    onSave({
      group,
      categoryId,
      categoryName,
      title: cleanTitle,
      description:
        description.trim() || `${cleanTitle} submission and portal processing service.`,
      price: computedTotal,
      servicePrice: safeBase,
      marginPrice: safeMargin,
      totalPrice: computedTotal,
      waitingTime: waitingTime.trim() || "3–5 Working Days",
      officialUrl: officialUrl.trim() || "https://ts.meeseva.telangana.gov.in/",
      iconName: group === "meeseva" ? "FileCheck2" : "Globe",
      requiredDocs: requiredDocs.length > 0 ? requiredDocs : ["Aadhaar Card"],
      isActive,
      ownerInstructions: description.trim() || undefined,
    });

    resetForm();
    onClose();
  };

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      title="Add New Service"
      subtitle="Immediately publishes to All Catalog Services and the Customer Portal (when Active)"
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Service Name */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Service Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setErrors((prev) => ({ ...prev, title: "" }));
            }}
            placeholder="e.g., Agricultural Income Certificate"
            className="portal-input"
          />
          {errors.title && (
            <p className="mt-1 text-[11px] font-semibold text-rose-500">{errors.title}</p>
          )}
        </div>

        {/* Category / Type + Price */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Category / Type <span className="text-rose-500">*</span>
            </label>
            <select
              value={categoryMode}
              onChange={(e) => {
                setCategoryMode(e.target.value as CategoryMode);
                setErrors((prev) => ({ ...prev, category: "" }));
              }}
              className="portal-input"
            >
              <option value="meeseva">MeeSeva Services</option>
              <option value="online">Online Services</option>
              <option value="documents">Documents</option>
              <option value="custom">Custom Category</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Base Service Price (₹) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                setErrors((prev) => ({ ...prev, price: "" }));
              }}
              placeholder="e.g., 40"
              className="portal-input"
            />
            {errors.price && (
              <p className="mt-1 text-[11px] font-semibold text-rose-500">{errors.price}</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Margin / My Work Price (₹)
            </label>
            <input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={marginPrice}
              onChange={(e) => setMarginPrice(e.target.value)}
              placeholder="e.g., 40"
              className="portal-input"
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Total Price (Customer Payable)
              </p>
              <p className="text-[10.5px] text-[var(--text-muted)]">
                Base ₹{Number.isFinite(Number(price)) ? Math.max(0, Math.round(Number(price))) : 0} + Margin ₹
                {Number.isFinite(Number(marginPrice)) ? Math.max(0, Math.round(Number(marginPrice))) : 0}
              </p>
            </div>
            <span className="font-mono text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
              ₹
              {(Number.isFinite(Number(price)) ? Math.max(0, Math.round(Number(price))) : 0) +
                (Number.isFinite(Number(marginPrice)) ? Math.max(0, Math.round(Number(marginPrice))) : 0)}
            </span>
          </div>
        </div>

        {/* Sub-category selector for Online Services OR Custom Category input */}
        {categoryMode === "online" && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Online Service Category
            </label>
            <select
              value={onlineCategoryId}
              onChange={(e) => setOnlineCategoryId(e.target.value)}
              className="portal-input"
            >
              {ONLINE_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {categoryMode === "custom" && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Custom Category Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={customCategoryName}
              onChange={(e) => {
                setCustomCategoryName(e.target.value);
                setErrors((prev) => ({ ...prev, category: "" }));
              }}
              placeholder="e.g., Legal & Affidavit Services"
              className="portal-input"
            />
            {errors.category && (
              <p className="mt-1 text-[11px] font-semibold text-rose-500">{errors.category}</p>
            )}
          </div>
        )}

        {/* ETA + Official URL */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Estimated Processing Time
            </label>
            <input
              type="text"
              value={waitingTime}
              onChange={(e) => setWaitingTime(e.target.value)}
              placeholder="e.g., 3–5 Working Days"
              className="portal-input"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Official Portal URL (optional)
            </label>
            <input
              type="url"
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://..."
              className="portal-input"
            />
          </div>
        </div>

        {/* Short Description / Instructions */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Short Description / Instructions
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief description or special instructions for applicants..."
            className="portal-input resize-none"
          />
        </div>

        {/* Required Documents List */}
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Required Documents ({requiredDocs.length})
          </label>

          <div className="flex gap-2">
            <input
              type="text"
              value={docInput}
              onChange={(e) => setDocInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addRequiredDoc(docInput);
                }
              }}
              placeholder="Add required document..."
              className="portal-input !py-1.5 !text-xs"
            />
            <button
              type="button"
              onClick={() => addRequiredDoc(docInput)}
              className="portal-btn-secondary shrink-0 !min-h-[36px] !px-3 !text-xs font-bold"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          {/* Quick-add document pills */}
          <div className="flex flex-wrap gap-1.5">
            {COMMON_REQUIRED_DOCS.filter(
              (d) => !requiredDocs.some((x) => x.toLowerCase() === d.toLowerCase())
            )
              .slice(0, 6)
              .map((docName) => (
                <button
                  key={docName}
                  type="button"
                  onClick={() => addRequiredDoc(docName)}
                  className="rounded-full border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] transition hover:border-sky-500/50 hover:text-[var(--text-primary)]"
                >
                  + {docName}
                </button>
              ))}
          </div>

          {/* Selected docs list */}
          {requiredDocs.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {requiredDocs.map((docName) => (
                <span
                  key={docName}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300"
                >
                  <span>{docName}</span>
                  <button
                    type="button"
                    onClick={() => removeRequiredDoc(docName)}
                    aria-label={`Remove ${docName}`}
                    className="rounded-full hover:text-rose-500"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Status Toggle (Active / Hidden) */}
        <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
          <div>
            <p className="text-xs font-bold text-[var(--text-primary)]">Service Status</p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {isActive
                ? "Active — visible on the Customer Portal"
                : "Hidden — saved in Admin Catalog only"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            onClick={() => setIsActive((v) => !v)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
              isActive ? "bg-emerald-500" : "bg-slate-400/50"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                isActive ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2">
          <button type="button" onClick={handleClose} className="portal-btn-secondary">
            Cancel
          </button>
          <button type="submit" className="portal-btn-primary">
            <Plus className="h-4 w-4" />
            Save / Add Service
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
