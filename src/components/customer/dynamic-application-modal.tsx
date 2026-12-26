"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  FolderLock,
  History,
  IndianRupee,
  Upload,
} from "lucide-react";
import { MAX_UPLOAD_BYTES, formatFileSize } from "@/lib/constants";
import { saveUploadedFile } from "@/lib/file-storage";
import { usePortal } from "@/lib/portal-store";
import type { ApplicationRecord, ServiceItem, UploadedFileRef } from "@/lib/types";
import { ModalShell } from "../modals/modal-shell";

interface DynamicApplicationModalProps {
  service: ServiceItem | null;
  onClose: () => void;
  onPayNow: (app: ApplicationRecord) => void;
  onViewHistory: () => void;
}

export function DynamicApplicationModal({
  service,
  onClose,
  onPayNow,
  onViewHistory,
}: DynamicApplicationModalProps) {
  const { state, submitApplication, pushToast, isGuest, promptGuestSignIn } = usePortal();
  const user = state.currentUser;

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [uploadedDocs, setUploadedDocs] = useState<Record<string, UploadedFileRef>>({});
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<ApplicationRecord | null>(null);

  const lockerEntries = useMemo(() => Object.values(state.locker), [state.locker]);

  useEffect(() => {
    if (!service) {
      setSubmitted(null);
      return;
    }
    setCustomerName(user?.name ?? "");
    setCustomerPhone(user?.phone ?? "");
    setCustomerEmail(user?.email ?? "");
    setCustomerAddress(user?.address ?? "");
    const defaults: Record<string, string> = {};
    for (const f of service.fields) {
      defaults[f.name] = f.options?.[0] ?? "";
    }
    setFormData(defaults);
    setUploadedDocs({});
    setNotes("");
    setError("");
    setSubmitted(null);
  }, [service, user]);

  if (!service) return null;

  const handleFileUpload = async (docLabel: string, file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      pushToast("File Too Large", `"${file.name}" exceeds the 5 MB limit.`, "error");
      return;
    }
    const id = await saveUploadedFile(file);
    setUploadedDocs((prev) => ({
      ...prev,
      [docLabel]: {
        id,
        docLabel,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
      },
    }));
    pushToast("Document Attached", `${docLabel}: ${file.name}`, "success");
  };

  const handleAttachFromLocker = (docLabel: string, lockerDocId: string) => {
    const entry = state.locker[lockerDocId];
    if (!entry) return;
    setUploadedDocs((prev) => ({
      ...prev,
      [docLabel]: {
        id: entry.fileId,
        docLabel,
        fileName: entry.fileName,
        mimeType: entry.mimeType,
        sizeBytes: entry.sizeBytes,
        lockerDocId: entry.docTypeId,
        uploadedAt: entry.uploadedAt,
      },
    }));
    pushToast("Linked from Locker", `${entry.docLabel} attached to ${docLabel}`, "info");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!customerName.trim() || !customerPhone.trim() || !customerEmail.trim()) {
      setError("Please fill applicant name, phone, and email.");
      return;
    }
    for (const f of service.fields) {
      if (f.required && !(formData[f.name] ?? "").trim()) {
        setError(`Please complete the required field: "${f.label}".`);
        return;
      }
    }
    if (isGuest) {
      promptGuestSignIn("submit an application");
      return;
    }
    const record = submitApplication({
      service,
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      formData,
      uploadedDocs: Object.values(uploadedDocs),
      notes,
    });
    setSubmitted(record);
  };

  if (submitted) {
    return (
      <ModalShell
        open={Boolean(service)}
        onClose={onClose}
        title="Application Submitted Successfully"
        subtitle="SMS confirmation logged to your Inbox"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-5 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Unique Tracking ID
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold tracking-wide text-emerald-400">
              {submitted.id}
            </p>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Your application for <strong>{submitted.serviceTitle}</strong> has been queued for an
              authorized MeeSeva operator.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-left text-xs">
            <div>
              <span className="text-[var(--text-muted)]">Service Fee</span>
              <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                ₹{submitted.fee}
              </p>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Expected Waiting Time</span>
              <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                {submitted.waitingTime}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => onPayNow(submitted)}
              className="portal-btn-primary flex-1 !py-2.5"
            >
              <CreditCard className="h-4 w-4" />
              Pay Now (Gateway)
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewHistory();
              }}
              className="portal-btn-secondary flex-1 !py-2.5"
            >
              <History className="h-4 w-4" />
              View History
            </button>
          </div>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell
      open={Boolean(service)}
      onClose={onClose}
      title={service.title}
      subtitle={`${service.categoryName} · ${service.description}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs">
        <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
          <IndianRupee className="h-3.5 w-3.5" />
          Service Fee: ₹{service.price}
        </span>
        <span className="text-[var(--text-muted)]">|</span>
        <span className="inline-flex items-center gap-1 font-semibold text-sky-400">
          <Clock className="h-3.5 w-3.5" />
          Expected Waiting Time: {service.waitingTime}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Applicant Details */}
        <section>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Applicant Details (Pre-filled)
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Full Name *
              </label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="portal-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Mobile Number *
              </label>
              <input
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="portal-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Email Address *
              </label>
              <input
                required
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="portal-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Address
              </label>
              <input
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                className="portal-input"
              />
            </div>
          </div>
        </section>

        {/* Service-specific Dynamic Fields */}
        <section>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Service-Specific Information
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {service.fields.map((field) => (
              <div
                key={field.name}
                className={field.type === "textarea" ? "sm:col-span-2" : ""}
              >
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {field.label} {field.required && <span className="text-rose-400">*</span>}
                </label>
                {field.type === "select" ? (
                  <select
                    value={formData[field.name] ?? ""}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className="portal-input"
                  >
                    {(field.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea
                    rows={3}
                    value={formData[field.name] ?? ""}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className="portal-input resize-none"
                  />
                ) : (
                  <input
                    type={field.type}
                    value={formData[field.name] ?? ""}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className="portal-input"
                  />
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Mandatory Documents */}
        <section>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Supporting Documents (Max 5 MB each · Optional in Demo)
          </h4>
          <div className="required-docs-swipe">
            {service.requiredDocs.map((docLabel) => {
              const attached = uploadedDocs[docLabel];
              return (
                <div
                  key={docLabel}
                  className="required-doc-card flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{docLabel}</p>
                    {attached ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-400">
                        <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {attached.fileName} ({formatFileSize(attached.sizeBytes)})
                        </span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-[var(--text-muted)]">PDF, JPG, or PNG</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {lockerEntries.length > 0 && (
                      <div className="relative flex items-center">
                        <FolderLock className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-sky-400" />
                        <select
                          aria-label={`Attach ${docLabel} from locker`}
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) handleAttachFromLocker(docLabel, e.target.value);
                          }}
                          className="portal-input !w-auto !py-1.5 !pl-8 !pr-6 !text-[11px]"
                        >
                          <option value="">From Locker...</option>
                          {lockerEntries.map((item) => (
                            <option key={item.docTypeId} value={item.docTypeId}>
                              {item.docLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <label className="portal-btn-secondary cursor-pointer !px-3 !py-1.5 !text-xs">
                      <Upload className="h-3.5 w-3.5" />
                      {attached ? "Replace" : "Upload"}
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleFileUpload(docLabel, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Operator Notes */}
        <section>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Optional Notes for Operator
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any urgency, preferred slot time, or special instruction..."
            className="portal-input resize-none"
          />
        </section>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            {error}
          </p>
        )}

        <div className="service-action-row border-t border-[var(--border-subtle)]">
          <button type="button" onClick={onClose} className="portal-btn-secondary shrink-0">
            Cancel
          </button>
          <button type="submit" className="portal-btn-primary shrink-0">
            Submit Application (₹{service.price})
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
