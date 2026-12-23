"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, LogOut } from "lucide-react";
import type { CustomerTab } from "@/lib/types";

interface GuardHistoryState {
  __msnGuard: "boundary" | "app";
  tab?: CustomerTab;
  serviceId?: string | null;
}

interface CustomerExitGuardProps {
  enabled: boolean;
  customerTab: CustomerTab;
  applyServiceId: string | null;
  onNavigateFromHistory: (tab: CustomerTab, serviceId: string | null) => void;
}

function readGuardState(): GuardHistoryState | null {
  if (typeof window === "undefined") return null;
  const s = window.history.state;
  if (s && typeof s === "object" && (s.__msnGuard === "boundary" || s.__msnGuard === "app")) {
    return s as GuardHistoryState;
  }
  return null;
}

/**
 * Prompts users ONLY when exiting the entire website (tab close, refresh,
 * external URL navigation via beforeunload, or browser Back past the site's
 * root entry via popstate). Internal tab/service navigation never prompts.
 */
export function CustomerExitGuard({
  enabled,
  customerTab,
  applyServiceId,
  onNavigateFromHistory,
}: CustomerExitGuardProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const allowExitRef = useRef(false);
  const isApplyingPopStateRef = useRef(false);
  const initializedRef = useRef(false);
  const latestNavRef = useRef<{ tab: CustomerTab; serviceId: string | null }>({
    tab: customerTab,
    serviceId: applyServiceId,
  });
  const onNavigateRef = useRef(onNavigateFromHistory);

  latestNavRef.current = { tab: customerTab, serviceId: applyServiceId };
  onNavigateRef.current = onNavigateFromHistory;

  useEffect(() => {
    setMounted(true);
  }, []);

  // 1) Attach a single window beforeunload listener while Customer View is active
  useEffect(() => {
    if (!enabled) return;
    allowExitRef.current = false;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowExitRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [enabled]);

  // 2) Initialize boundary + root app history entries once (Strict Mode safe) & handle popstate
  useEffect(() => {
    if (!enabled) {
      initializedRef.current = false;
      setConfirmOpen(false);
      return;
    }

    const existing = readGuardState();
    const current = latestNavRef.current;

    if (!existing) {
      const url = window.location.href;
      window.history.replaceState({ __msnGuard: "boundary" } satisfies GuardHistoryState, "", url);
      window.history.pushState(
        {
          __msnGuard: "app",
          tab: current.tab,
          serviceId: current.serviceId,
        } satisfies GuardHistoryState,
        "",
        url
      );
    } else if (existing.__msnGuard === "boundary") {
      window.history.pushState(
        {
          __msnGuard: "app",
          tab: current.tab,
          serviceId: current.serviceId,
        } satisfies GuardHistoryState,
        "",
        window.location.href
      );
    }
    initializedRef.current = true;

    const handlePopState = (event: PopStateEvent) => {
      if (allowExitRef.current) return;
      const nextState = event.state as GuardHistoryState | null;

      // Pressing Back hit the sentinel boundary — would exit the website
      if (!nextState || nextState.__msnGuard === "boundary") {
        // Re-push current portal entry so the user stays on the site while confirming
        const cur = latestNavRef.current;
        window.history.pushState(
          {
            __msnGuard: "app",
            tab: cur.tab,
            serviceId: cur.serviceId,
          } satisfies GuardHistoryState,
          "",
          window.location.href
        );
        setConfirmOpen(true);
        return;
      }

      // Internal navigation back between tabs or services — allow freely with zero prompt
      if (nextState.__msnGuard === "app") {
        setConfirmOpen(false);
        const nextTab = nextState.tab ?? "meeseva";
        const nextServiceId = nextState.serviceId ?? null;
        const cur = latestNavRef.current;
        if (nextTab !== cur.tab || nextServiceId !== cur.serviceId) {
          isApplyingPopStateRef.current = true;
          onNavigateRef.current(nextTab, nextServiceId);
        }
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [enabled]);

  // 3) Record internal Customer View tab / service transitions in browser history
  useEffect(() => {
    if (!enabled || !initializedRef.current) return;

    if (isApplyingPopStateRef.current) {
      isApplyingPopStateRef.current = false;
      return;
    }

    const currentHistory = readGuardState();
    if (
      currentHistory?.__msnGuard === "app" &&
      currentHistory.tab === customerTab &&
      (currentHistory.serviceId ?? null) === (applyServiceId ?? null)
    ) {
      return;
    }

    window.history.pushState(
      {
        __msnGuard: "app",
        tab: customerTab,
        serviceId: applyServiceId,
      } satisfies GuardHistoryState,
      "",
      window.location.href
    );
  }, [enabled, customerTab, applyServiceId]);

  const handleStay = useCallback(() => {
    setConfirmOpen(false);
  }, []);

  const handleLeaveWebsite = useCallback(() => {
    allowExitRef.current = true;
    setConfirmOpen(false);
    // Step past both the re-pushed "app" entry and the "boundary" sentinel
    window.history.go(-2);
  }, []);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleStay();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [confirmOpen, handleStay]);

  if (!enabled || !mounted || !confirmOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="msn-exit-guard-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-md animate-fade-up no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleStay();
      }}
    >
      <div className="glass-panel-strong w-full max-w-sm rounded-3xl border border-white/20 p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-500">
          <AlertTriangle className="h-6 w-6" />
        </div>

        <h2
          id="msn-exit-guard-title"
          className="mt-4 text-base font-bold text-[var(--text-primary)] sm:text-lg"
        >
          Are you sure you want to leave the website?
        </h2>

        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          Your active session stays saved if you reload or return later.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleStay}
            autoFocus
            className="portal-btn-primary !rounded-xl !py-2.5 !text-xs sm:!text-sm"
          >
            Stay
          </button>
          <button
            type="button"
            onClick={handleLeaveWebsite}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2.5 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/20 sm:text-sm"
          >
            <LogOut className="h-4 w-4" />
            <span>Leave Website</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
