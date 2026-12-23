"use client";

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { usePortal } from "@/lib/portal-store";

export function ToastContainer() {
  const { toasts, dismissToast } = usePortal();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 bottom-4 z-[90] flex w-[min(92vw,360px)] flex-col gap-2.5 no-print"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const iconMap = {
          success: <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />,
          error: <XCircle className="h-5 w-5 shrink-0 text-rose-400" />,
          warning: <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />,
          info: <Info className="h-5 w-5 shrink-0 text-sky-400" />,
        };
        const borderMap = {
          success: "border-emerald-500/35",
          error: "border-rose-500/35",
          warning: "border-amber-500/35",
          info: "border-sky-500/35",
        };
        return (
          <div
            key={toast.id}
            className={`toast-enter glass-panel-strong flex items-start gap-3 rounded-xl p-3.5 ${borderMap[toast.variant]}`}
          >
            {iconMap[toast.variant]}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded-lg p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
