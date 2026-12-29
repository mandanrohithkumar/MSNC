"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DynamicIcon } from "@/lib/icon-map";
import { usePortal } from "@/lib/portal-store";
import { ONLINE_CATEGORIES, type OnlineCategoryMeta } from "@/lib/services-catalog";
import type { ServiceItem } from "@/lib/types";

interface OnlineWorksProps {
  services: ServiceItem[];
  searchQuery: string;
  activeFilter: string;
  onApply: (service: ServiceItem) => void;
  onCategoryActiveChange?: (active: boolean) => void;
}

// Crisp flat icon colors per category (balanced on both #F3F4F6 light & dark slate icon boxes)
const CATEGORY_ICON_COLORS: Record<string, string> = {
  aadhaar: "text-orange-500",
  passport: "text-blue-500",
  "police-echallan": "text-indigo-500",
  "rta-online": "text-sky-500",
  "voter-eci": "text-teal-500",
  "exams-admissions": "text-violet-500",
  "ts-govt-schemes": "text-amber-500",
  "pm-kisan": "text-emerald-500",
  "ts-employee": "text-cyan-500",
  "ts-registration": "text-rose-500",
  "student-services": "text-purple-500",
  "lpg-gas": "text-red-500",
  "pan-services": "text-sky-500",
  "electricity-bills": "text-amber-500",
  "municipal-corp": "text-blue-500",
  "civil-supplies-online": "text-emerald-500",
  "aasara-online": "text-pink-500",
  "labour-dept-online": "text-orange-500",
  "legal-metrology": "text-indigo-500",
  "fire-noc": "text-red-500",
  "employment-exchange": "text-cyan-500",
  "agriculture-welfare": "text-green-500",
};

export function OnlineWorks({
  services,
  searchQuery,
  activeFilter,
  onApply,
  onCategoryActiveChange,
}: OnlineWorksProps) {
  const { t } = usePortal();
  const [selectedCat, setSelectedCat] = useState<OnlineCategoryMeta | null>(null);

  useEffect(() => {
    onCategoryActiveChange?.(Boolean(selectedCat));
    return () => {
      onCategoryActiveChange?.(false);
    };
  }, [selectedCat, onCategoryActiveChange]);

  const grouped = useMemo(() => {
    const map = new Map<string, ServiceItem[]>();
    for (const s of services) {
      const list = map.get(s.categoryId) ?? [];
      list.push(s);
      map.set(s.categoryId, list);
    }
    const knownIds = new Set(ONLINE_CATEGORIES.map((c) => c.id));
    const knownGroups = ONLINE_CATEGORIES.map((cat) => ({
      cat,
      items: map.get(cat.id) ?? [],
    })).filter((g) => g.items.length > 0);

    // Automatically include custom categories created via Super Admin "+ Add Service"
    const customGroups: Array<{ cat: OnlineCategoryMeta; items: ServiceItem[] }> = [];
    for (const [catId, items] of map.entries()) {
      if (knownIds.has(catId) || items.length === 0) continue;
      customGroups.push({
        cat: {
          id: catId,
          name: items[0].categoryName || "Custom Services",
          description: `${items[0].categoryName || "Custom"} online portal services`,
          iconName: items[0].iconName || "Globe",
          officialUrl: items[0].officialUrl || "https://ts.meeseva.telangana.gov.in/",
          filterTags: items[0].filterTags ?? [catId, "online"],
        },
        items,
      });
    }

    return [...knownGroups, ...customGroups];
  }, [services]);

  const activeCategoryItems = useMemo(() => {
    if (!selectedCat) return [];
    const found = grouped.find((g) => g.cat.id === selectedCat.id);
    return found?.items ?? [];
  }, [grouped, selectedCat]);

  const isFiltered = searchQuery.trim().length > 0 || activeFilter !== "all";

  if (grouped.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center text-sm text-[var(--text-muted)]">
        {t.noResults}
      </div>
    );
  }

  // Dedicated In-Page Category Detail View
  if (selectedCat && activeCategoryItems.length > 0) {
    const iconColor = CATEGORY_ICON_COLORS[selectedCat.id] ?? "text-sky-500";
    return (
      <section className="space-y-8 animate-fade-up">
        {/* Header Section: Back pill vertically aligned with centered heading */}
        <div className="relative flex flex-col items-start gap-4 sm:items-center">
          <button
            type="button"
            onClick={() => setSelectedCat(null)}
            className="back-pill-btn group sm:absolute sm:top-1.5 sm:left-0"
          >
            <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
            Back to Categories
          </button>

          <div className="mx-auto w-full max-w-2xl text-center">
            <div className="inline-flex items-center justify-center gap-3.5">
              <span className="category-icon-box inline-flex shrink-0 items-center justify-center">
                <DynamicIcon name={selectedCat.iconName} className={`h-6 w-6 ${iconColor}`} />
              </span>
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-[var(--text-primary)] sm:text-[38px]">
                {selectedCat.name}
              </h2>
            </div>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-[15px]">
              {selectedCat.description}
            </p>
          </div>
        </div>

        {/* Responsive 3-column Substantial Service Card Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {activeCategoryItems.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => onApply(svc)}
              className="category-card group flex w-full items-center gap-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {/* Left: 48x48 rounded-[14px] icon badge */}
              <div className="category-icon-box flex shrink-0 items-center justify-center">
                <DynamicIcon name={svc.iconName} className={`h-6 w-6 ${iconColor}`} />
              </div>

              {/* Middle: Bold readable title + up to 2-line muted description */}
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-1 text-[15px] font-bold leading-snug text-[var(--text-primary)] sm:text-base">
                  {svc.title}
                </h3>
                <p
                  className="mt-1 line-clamp-2 text-[13px] leading-snug"
                  style={{ color: "var(--category-count-text)" }}
                >
                  {svc.description}
                </p>
              </div>

              {/* Right: Crisp light-green price pill + muted right arrow */}
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="service-price-pill">₹{svc.price}</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-1 sm:h-[18px] sm:w-[18px]"
                  style={{ color: "var(--category-arrow)" }}
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-7 animate-fade-up">
      <div className="text-center">
        <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-[var(--text-primary)] sm:text-[38px]">
          {t.onlineHeading}
        </h2>
        <p className="mx-auto mt-2.5 max-w-xl text-sm text-[var(--text-muted)] sm:text-[15px]">
          {isFiltered
            ? `Showing ${grouped.length} matching categories (${services.length} services)`
            : "Select a category to view available services and apply online"}
        </p>
      </div>

      {/* Responsive 3-column Category Card Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {grouped.map(({ cat, items }) => {
          const iconColor = CATEGORY_ICON_COLORS[cat.id] ?? "text-sky-500";
          const countLabel = items.length === 1 ? "1 Service" : `${items.length} Services`;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCat(cat);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="category-card group flex w-full items-center gap-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {/* Left: 48x48 rounded-[14px] icon box */}
              <div className="category-icon-box flex shrink-0 items-center justify-center">
                <DynamicIcon name={cat.iconName} className={`h-6 w-6 ${iconColor}`} />
              </div>

              {/* Middle: Bold readable title + count-only subtitle */}
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-1 text-[15px] font-bold leading-snug text-[var(--text-primary)] sm:text-base">
                  {cat.name}
                </h3>
                <p
                  className="mt-1 text-[13px]"
                  style={{ color: "var(--category-count-text)" }}
                >
                  {countLabel}
                </p>
              </div>

              {/* Right: Minimal right arrow shifting subtly on hover */}
              <ArrowRight
                className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-1 sm:h-[18px] sm:w-[18px]"
                style={{ color: "var(--category-arrow)" }}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
