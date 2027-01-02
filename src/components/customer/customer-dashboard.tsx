"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, FolderLock, Globe, History } from "lucide-react";
import { usePortal } from "@/lib/portal-store";
import type {
  ApplicationRecord,
  CustomerTab,
  ServiceItem,
  TransactionRecord,
} from "@/lib/types";
import { DocumentLocker } from "./document-locker";
import { HistoryPayments } from "./history-payments";
import { MeesevaServices } from "./meeseva-services";
import { OnlineWorks } from "./online-works";

interface CustomerDashboardProps {
  activeTab: CustomerTab;
  onSelectTab: (tab: CustomerTab) => void;
  searchQuery: string;
  onApplyService: (service: ServiceItem) => void;
  onPayApplication: (app: ApplicationRecord) => void;
  onViewReceipt: (txn: TransactionRecord) => void;
}

const SWIPE_TABS: CustomerTab[] = ["meeseva", "online", "locker"];

export function CustomerDashboard({
  activeTab,
  onSelectTab,
  searchQuery,
  onApplyService,
  onPayApplication,
  onViewReceipt,
}: CustomerDashboardProps) {
  const { state, t } = usePortal();
  const [viewingOnlineCategory, setViewingOnlineCategory] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<number | null>(null);
  const lastMountedMobileRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (activeTab !== "online") {
      setViewingOnlineCategory(false);
    }
  }, [activeTab]);

  // Tap on top dynamic bar → smoothly slide 3-panel track to matching panel
  useEffect(() => {
    if (!isMobileViewport || activeTab === "history") {
      lastMountedMobileRef.current = false;
      return;
    }
    const el = trackRef.current;
    if (!el) return;
    const targetIdx = SWIPE_TABS.indexOf(activeTab);
    if (targetIdx < 0) return;

    const targetLeft = targetIdx * el.clientWidth;
    if (!lastMountedMobileRef.current) {
      lastMountedMobileRef.current = true;
      el.scrollTo({ left: targetLeft, behavior: "auto" });
      return;
    }

    if (Math.abs(el.scrollLeft - targetLeft) < 8) return;

    programmaticTargetRef.current = targetIdx;
    if (programmaticTimerRef.current !== null) {
      window.clearTimeout(programmaticTimerRef.current);
    }
    programmaticTimerRef.current = window.setTimeout(() => {
      programmaticTargetRef.current = null;
    }, 600);

    el.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [activeTab, isMobileViewport]);

  // Swipe left/right → sync active tab highlight in top dynamic bar
  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const idx = Math.min(
        SWIPE_TABS.length - 1,
        Math.max(0, Math.round(el.scrollLeft / el.clientWidth))
      );
      if (programmaticTargetRef.current !== null) {
        if (Math.abs(el.scrollLeft - programmaticTargetRef.current * el.clientWidth) < 8) {
          programmaticTargetRef.current = null;
          if (programmaticTimerRef.current !== null) {
            window.clearTimeout(programmaticTimerRef.current);
            programmaticTimerRef.current = null;
          }
        }
        return;
      }
      const nextTab = SWIPE_TABS[idx];
      if (nextTab && nextTab !== activeTab) {
        onSelectTab(nextTab);
        if (window.scrollY > 40) {
          window.scrollTo({ top: 0, behavior: "auto" });
        }
      }
    });
  };

  // Reset scroll to top when switching between MeeSeva, Online Services, and Documents on mobile
  useEffect(() => {
    if (!isMobileViewport || activeTab === "history") return;
    if (window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [activeTab, isMobileViewport]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (programmaticTimerRef.current !== null) window.clearTimeout(programmaticTimerRef.current);
    };
  }, []);

  const activeServices = useMemo(
    () => state.services.filter((s) => s.isActive),
    [state.services]
  );

  const filterService = (s: ServiceItem) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.categoryName.toLowerCase().includes(q)
    );
  };

  const meesevaFiltered = useMemo(
    () => activeServices.filter((s) => s.group === "meeseva" && filterService(s)),
    [activeServices, searchQuery]
  );

  const onlineFiltered = useMemo(
    () => activeServices.filter((s) => s.group === "online" && filterService(s)),
    [activeServices, searchQuery]
  );

  const showHeroBanner = activeTab === "history";
  const isFilteringCatalog = searchQuery.trim().length > 0;

  return (
    <div className={showHeroBanner ? "space-y-6 animate-fade-up" : "space-y-4 animate-fade-up"}>
      {/* Citizen Hero (shown only on History tab — hidden on MeeSeva Services, Online Works & Documents) */}
      {showHeroBanner && (
        <section className="hero-surface rounded-3xl p-5 sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {t.heroBadge}
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                {t.heroTitleCustomer}
              </h1>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                {t.heroSubtitleCustomer}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:w-auto lg:min-w-[360px]">
              <MiniStat
                icon={<Building2 className="h-4 w-4 text-emerald-400" />}
                value={String(activeServices.filter((s) => s.group === "meeseva").length)}
                label="MeeSeva"
                onClick={() => onSelectTab("meeseva")}
              />
              <MiniStat
                icon={<Globe className="h-4 w-4 text-sky-400" />}
                value={String(activeServices.filter((s) => s.group === "online").length)}
                label="Online"
                onClick={() => onSelectTab("online")}
              />
              <MiniStat
                icon={<FolderLock className="h-4 w-4 text-indigo-400" />}
                value={`${Object.keys(state.locker).length}/45`}
                label="Locker"
                onClick={() => onSelectTab("locker")}
              />
              <MiniStat
                icon={<History className="h-4 w-4 text-amber-400" />}
                value={String(state.applications.length)}
                label="Apps"
                onClick={() => onSelectTab("history")}
              />
            </div>
          </div>
        </section>
      )}

      {/* Active Tab Content: 3-Panel Swipeable Track on Mobile (<= 768px) / Conditional on Desktop */}
      {isMobileViewport && activeTab !== "history" ? (
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          className="mobile-home-swipe-track"
          aria-label="Swipe between MeeSeva, Online Works, and Documents"
        >
          {/* Slide 1: MeeSeva Services */}
          <div
            data-active={activeTab === "meeseva" ? "true" : "false"}
            className="mobile-home-swipe-slide space-y-6"
          >
            {!viewingOnlineCategory && (
              <MeesevaServices
                services={meesevaFiltered}
                onApply={onApplyService}
                onBack={() => onSelectTab("online")}
              />
            )}
            {isFilteringCatalog && onlineFiltered.length > 0 && (
              <OnlineWorks
                services={onlineFiltered}
                searchQuery={searchQuery}
                activeFilter="all"
                onApply={onApplyService}
                onCategoryActiveChange={setViewingOnlineCategory}
              />
            )}
          </div>

          {/* Slide 2: Online Services */}
          <div
            data-active={activeTab === "online" ? "true" : "false"}
            className="mobile-home-swipe-slide space-y-6"
          >
            <OnlineWorks
              services={onlineFiltered}
              searchQuery={searchQuery}
              activeFilter="all"
              onApply={onApplyService}
              onCategoryActiveChange={setViewingOnlineCategory}
            />
            {!viewingOnlineCategory && isFilteringCatalog && meesevaFiltered.length > 0 && (
              <MeesevaServices
                services={meesevaFiltered}
                onApply={onApplyService}
                showHeader={false}
              />
            )}
          </div>

          {/* Slide 3: Documents */}
          <div
            data-active={activeTab === "locker" ? "true" : "false"}
            className="mobile-home-swipe-slide"
          >
            <DocumentLocker searchQuery={searchQuery} />
          </div>
        </div>
      ) : (
        <>
          {activeTab === "meeseva" && (
            <div className="space-y-8">
              {!viewingOnlineCategory && (
                <MeesevaServices
                  services={meesevaFiltered}
                  onApply={onApplyService}
                  onBack={() => onSelectTab("online")}
                />
              )}
              {/* When searching from the navbar, also show matching Online Works categories below */}
              {isFilteringCatalog && onlineFiltered.length > 0 && (
                <OnlineWorks
                  services={onlineFiltered}
                  searchQuery={searchQuery}
                  activeFilter="all"
                  onApply={onApplyService}
                  onCategoryActiveChange={setViewingOnlineCategory}
                />
              )}
            </div>
          )}

          {activeTab === "online" && (
            <div className="space-y-8">
              <OnlineWorks
                services={onlineFiltered}
                searchQuery={searchQuery}
                activeFilter="all"
                onApply={onApplyService}
                onCategoryActiveChange={setViewingOnlineCategory}
              />
              {!viewingOnlineCategory && isFilteringCatalog && meesevaFiltered.length > 0 && (
                <MeesevaServices
                  services={meesevaFiltered}
                  onApply={onApplyService}
                  showHeader={false}
                />
              )}
            </div>
          )}

          {activeTab === "locker" && <DocumentLocker searchQuery={searchQuery} />}
        </>
      )}

      {activeTab === "history" && (
        <HistoryPayments
          searchQuery={searchQuery}
          onPayApplication={onPayApplication}
          onViewReceipt={onViewReceipt}
        />
      )}
    </div>
  );
}

function MiniStat({
  icon,
  value,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-3 text-center transition hover:border-sky-500/45"
    >
      {icon}
      <span className="mt-1.5 text-base font-extrabold text-[var(--text-primary)]">{value}</span>
      <span className="text-[11px] text-[var(--text-muted)]">{label}</span>
    </button>
  );
}
