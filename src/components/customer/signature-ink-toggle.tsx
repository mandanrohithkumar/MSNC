"use client";

import { SIGNATURE_INK_HEX, type SignatureInkColor } from "@/lib/signature-cleanup";

interface SignatureInkToggleProps {
  label?: string;
  value: SignatureInkColor;
  onChange: (next: SignatureInkColor) => void;
  compact?: boolean;
}

export function SignatureInkToggle({
  label = "Signature Ink:",
  value,
  onChange,
  compact = false,
}: SignatureInkToggleProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 ${
        compact ? "" : "border-t border-[var(--border-subtle)] pt-2"
      }`}
    >
      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
        {label}
      </span>
      <div className="inline-flex items-center gap-1">
        {(
          [
            { id: "black", text: "Black Ink", color: SIGNATURE_INK_HEX.black },
            { id: "blue", text: "Blue Ink", color: SIGNATURE_INK_HEX.blue },
          ] as Array<{ id: SignatureInkColor; text: string; color: string }>
        ).map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                active
                  ? opt.id === "blue"
                    ? "border-[#0f3d91] bg-blue-500/15 text-[#1d4ed8] dark:text-blue-300"
                    : "border-slate-500 bg-slate-500/20 text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: opt.color }}
              />
              <span>{opt.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
