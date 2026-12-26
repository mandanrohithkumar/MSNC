"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { GRIEVANCE_CATEGORIES } from "@/lib/constants";
import { usePortal } from "@/lib/portal-store";
import type { GrievanceCategory } from "@/lib/types";
import { ModalShell } from "./modal-shell";

export function GrievanceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { submitGrievance, isGuest, promptGuestSignIn } = usePortal();
  const [category, setCategory] = useState<GrievanceCategory>("Service Delay");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onClose();
      promptGuestSignIn("submit a complaint or grievance");
      return;
    }
    if (!subject.trim() || !message.trim()) {
      setError("Please enter both a subject and complaint details.");
      return;
    }
    submitGrievance({ category, subject, message });
    setSubject("");
    setMessage("");
    setError("");
    onClose();
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Complaint & Grievance Box"
      subtitle="Submit feedback or issues directly to the Super Admin Command Center"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Complaint Category
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as GrievanceCategory)}
            className="portal-input"
          >
            {GRIEVANCE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Subject / Application ID (Optional)
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Delay in Income Certificate MSN-2026-XXXXXX"
            className="portal-input"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Detailed Message
          </label>
          <textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Explain your concern clearly so the Super Admin can resolve and reply to your inbox..."
            className="portal-input resize-none"
          />
        </div>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="portal-btn-secondary">
            Cancel
          </button>
          <button type="submit" className="portal-btn-primary">
            <Send className="h-4 w-4" />
            Submit Grievance
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
