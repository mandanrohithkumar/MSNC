"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { usePortal } from "@/lib/portal-store";
import type { ServiceItem } from "@/lib/types";

interface MeesevaServicesProps {
  services: ServiceItem[];
  onApply: (service: ServiceItem) => void;
  onBack?: () => void;
  showHeader?: boolean;
}

const MEESEVA_OFFICE_NOTES: Record<string, string> = {
  "ms-police-verification": "Visit Police Station",
  "ms-ration-card": "Visit MRO Office",
  "ms-ration-correction": "Visit MRO Office",
  "ms-death-cert": "Visit MRO Office",
  "ms-birth-cert": "Visit Municipal Office",
  "ms-missing-doc": "Visit Police Station",
  "ms-income-cert": "Visit MRO Office",
  "ms-caste-cert": "Visit MRO Office",
  "ms-ncl-cert": "Visit MRO Office",
  "ms-ews-cert": "Visit MRO Office",
  "ms-obc-cert": "Visit MRO Office",
  "ms-agri-income": "Visit MRO Office",
  "ms-na-birth": "Visit Municipal / MRO Office",
  "ms-na-death": "Visit Municipal / MRO Office",
  "ms-ubc": "GHMC Ward Office / MeeSeva",
  "ms-gap-cert": "Visit Tahsildar / Notary Office",
  "ms-nativity-cert": "Visit MRO / Tahsildar Office",
};

export const MEESEVA_ICON_BG: Record<string, string> = {
  "ms-police-verification": "rgba(59, 130, 246, 0.12)",
  "ms-ration-card": "rgba(139, 92, 246, 0.12)",
  "ms-ration-correction": "rgba(249, 115, 22, 0.12)",
  "ms-death-cert": "rgba(167, 139, 250, 0.14)",
  "ms-birth-cert": "rgba(251, 191, 36, 0.14)",
  "ms-missing-doc": "rgba(234, 179, 8, 0.14)",
  "ms-income-cert": "rgba(34, 197, 94, 0.13)",
  "ms-caste-cert": "rgba(59, 130, 246, 0.12)",
  "ms-ncl-cert": "rgba(180, 130, 80, 0.14)",
  "ms-ews-cert": "rgba(234, 179, 8, 0.14)",
  "ms-obc-cert": "rgba(180, 130, 80, 0.14)",
  "ms-agri-income": "rgba(34, 197, 94, 0.13)",
  "ms-na-birth": "rgba(251, 191, 36, 0.14)",
  "ms-na-death": "rgba(167, 139, 250, 0.14)",
  "ms-ubc": "rgba(100, 116, 139, 0.13)",
  "ms-gap-cert": "rgba(109, 40, 217, 0.12)",
  "ms-nativity-cert": "rgba(180, 130, 80, 0.14)",
};

export function MeesevaVectorIcon({ id }: { id: string }) {
  switch (id) {
    // Blue police shield badge (Police Verification)
    case "ms-police-verification":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M14 3.5L5.5 7v6.6c0 5.3 3.6 9.8 8.5 11 4.9-1.2 8.5-5.7 8.5-11V7L14 3.5z"
            fill="#2563EB"
          />
          <path
            d="M14 6.2L8 8.7v4.9c0 3.9 2.5 7.4 6 8.4 3.5-1 6-4.5 6-8.4V8.7L14 6.2z"
            fill="#60A5FA"
            fillOpacity="0.4"
          />
          <path
            d="M14 9.5l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4L14 9.5z"
            fill="#FDE047"
          />
        </svg>
      );
    // Distinct Community / Caste Certificate Icon
    case "ms-caste-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="20" height="20" rx="4" fill="#3B82F6" fillOpacity="0.18" stroke="#3B82F6" strokeWidth="1.4" />
          <circle cx="11" cy="11.5" r="2.6" fill="#2563EB" />
          <path d="M6.8 19.2c.4-2.6 2.2-4 4.2-4s3.8 1.4 4.2 4" fill="#3B82F6" />
          <circle cx="18.2" cy="12" r="2" fill="#60A5FA" />
          <path d="M15.8 18.8c.3-1.8 1.4-2.9 2.7-2.9 1.3 0 2.3 1.1 2.7 2.9" fill="#60A5FA" />
        </svg>
      );
    // Purple-gray ballot / card box
    case "ms-ration-card":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <rect x="4" y="10.5" width="20" height="13" rx="2.5" fill="#7C7FA3" />
          <path d="M4 13h20v10a2.5 2.5 0 01-2.5 2.5h-15A2.5 2.5 0 014 23V13z" fill="#63668B" />
          <rect x="9" y="12.5" width="10" height="2" rx="1" fill="#312E81" />
          <rect x="10.2" y="4" width="7.6" height="9.2" rx="1.2" fill="#EDE9FE" stroke="#7C7FA3" strokeWidth="1.2" />
          <path d="M12.2 7.5h3.6M12.2 9.8h2.6" stroke="#7C3AED" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    // Orange pencil
    case "ms-ration-correction":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M18.9 4.9a2.1 2.1 0 013 0l1.2 1.2a2.1 2.1 0 010 3L10.3 21.9l-5 1.3 1.3-5L18.9 4.9z"
            fill="#F97316"
          />
          <path d="M17.2 6.6l4.2 4.2" stroke="#FED7AA" strokeWidth="2" />
          <path d="M6.6 18.2l3.7 3.7-5 1.3 1.3-5z" fill="#FDE68A" />
          <path d="M5.3 23.2l1.8-.5-1.3-1.3-.5 1.8z" fill="#7C2D12" />
        </svg>
      );
    // Soft purple-gray dove (Death Certificate)
    case "ms-death-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M21.8 9.2c-1.5-2.1-4.5-2-6.1-.1l-1.4 1.6c-2.5-.6-5.2-2.2-7-4.5-.8 3.1.2 6.4 2.4 8.7-1.4.4-3.1.2-4.6-.5 1 2.8 3.4 4.9 6.5 5.4l-.8 3.2 4.2-2.4c3.4.2 6.7-2.2 7.3-5.8.2-1.2.1-2.3-.2-3.4l2.1-1.3-2.4-.9z"
            fill="#9B90B8"
          />
          <path
            d="M14.3 10.7c-1.8-.5-3.9-1.8-5.4-3.4 1.6 1.2 3.8 1.5 5.6 1.1l1.2-1.1c.9 1.1.3 2.8-1.4 3.4z"
            fill="#C4B5FD"
            fillOpacity="0.65"
          />
          <circle cx="19.3" cy="9.9" r="0.9" fill="#FFFFFF" />
        </svg>
      );
    // Distinct Non-Availability Death Record Search Icon
    case "ms-na-death":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <rect x="4.5" y="4" width="14" height="19" rx="2.2" fill="#A78BFA" fillOpacity="0.22" stroke="#8B5CF6" strokeWidth="1.4" />
          <path d="M8 9h7M8 12.5h5M8 16h3.5" stroke="#7C3AED" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="19" cy="18.5" r="4.2" fill="#FFFFFF" stroke="#6D28D9" strokeWidth="1.6" />
          <path d="M22 21.5l2.5 2.5" stroke="#6D28D9" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M17.5 18.5h3" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    // Yellow/peach baby face (Birth Certificate)
    case "ms-birth-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <circle cx="5.8" cy="14.5" r="2.2" fill="#FDBA74" />
          <circle cx="22.2" cy="14.5" r="2.2" fill="#FDBA74" />
          <circle cx="14" cy="14.5" r="8.2" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1" />
          <path d="M12.6 6.4c.5 1.8 2.4 2.4 3.5 1.2" stroke="#D97706" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="11.1" cy="13.8" r="1.2" fill="#78350F" />
          <circle cx="16.9" cy="13.8" r="1.2" fill="#78350F" />
          <circle cx="9.2" cy="16.2" r="1.4" fill="#FCA5A5" fillOpacity="0.55" />
          <circle cx="18.8" cy="16.2" r="1.4" fill="#FCA5A5" fillOpacity="0.55" />
          <path d="M11.6 17.6c1.1 1.4 3.7 1.4 4.8 0" stroke="#B45309" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    // Distinct Non-Availability Birth Record Search Icon
    case "ms-na-birth":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <rect x="4.5" y="4" width="14" height="19" rx="2.2" fill="#FBBF24" fillOpacity="0.22" stroke="#D97706" strokeWidth="1.4" />
          <path d="M8 9h7M8 12.5h5M8 16h3.5" stroke="#B45309" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="19" cy="18.5" r="4.2" fill="#FEF9C3" stroke="#CA8A04" strokeWidth="1.6" />
          <path d="M22 21.5l2.5 2.5" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M19 16.9v2M19 20.5h.01" stroke="#CA8A04" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    // Yellow/gold folder
    case "ms-missing-doc":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M3.5 8.2a2.2 2.2 0 012.2-2.2h5l2 2.3h9.6a2.2 2.2 0 012.2 2.2v11.3a2.2 2.2 0 01-2.2 2.2H5.7a2.2 2.2 0 01-2.2-2.2V8.2z"
            fill="#EAB308"
          />
          <rect x="3.5" y="10.2" width="21" height="13.8" rx="2.2" fill="#FACC15" />
          <path d="M8.5 15.2h11M8.5 18.6h7" stroke="#A16207" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    // Green banknote / dollar bill
    case "ms-income-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <rect x="3" y="7.2" width="22" height="13.6" rx="2.4" fill="#22C55E" />
          <rect x="5" y="9.2" width="18" height="9.6" rx="1.2" fill="#4ADE80" fillOpacity="0.45" stroke="#15803D" strokeWidth="0.9" />
          <circle cx="14" cy="14" r="3.2" fill="#16A34A" />
          <text x="14" y="16.2" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="700">₹</text>
          <circle cx="7.4" cy="14" r="1" fill="#DCFCE7" />
          <circle cx="20.6" cy="14" r="1" fill="#DCFCE7" />
        </svg>
      );
    // Tan/brown scroll document (NCL Certificate)
    case "ms-ncl-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M8.5 5h12.2a2.3 2.3 0 012.3 2.3v13a2.7 2.7 0 01-2.7 2.7H7.7a2.7 2.7 0 01-2.7-2.7V8.5A3.5 3.5 0 018.5 5z"
            fill="#D6B185"
          />
          <rect x="7.5" y="4.5" width="13.5" height="3.2" rx="1.6" fill="#A17247" />
          <rect x="5" y="20.3" width="15" height="3.2" rx="1.6" fill="#A17247" />
          <path d="M9.6 11h8.8M9.6 14h8.8M9.6 17h5.8" stroke="#6B4226" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    // Distinct Nativity / Residence Map Pin Home Icon
    case "ms-nativity-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M14 3.5c-4.4 0-8 3.4-8 7.6 0 5.4 8 13.4 8 13.4s8-8 8-13.4c0-4.2-3.6-7.6-8-7.6z"
            fill="#0D9488"
          />
          <path
            d="M14 7.6l-4.2 3.3V15h2.6v-2.8h3.2V15h2.6v-4.1L14 7.6z"
            fill="#CCFBF1"
          />
        </svg>
      );
    // Yellow star
    case "ms-ews-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M14 3.6l3 6.2 6.8 1-4.9 4.8 1.2 6.8L14 19.1 7.9 22.4l1.2-6.8-4.9-4.8 6.8-1L14 3.6z"
            fill="#FACC15"
            stroke="#CA8A04"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M14 6.5l1.9 3.9 4.2.6-3 3 .7 4.2-3.8-2"
            fill="#FEF08A"
            fillOpacity="0.65"
          />
        </svg>
      );
    // Tan clipboard with checklist
    case "ms-obc-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <rect x="5.5" y="5.5" width="17" height="19" rx="2.6" fill="#C49A6C" />
          <rect x="7.5" y="8" width="13" height="14.5" rx="1.4" fill="#FEF9EF" />
          <rect x="10.2" y="3.5" width="7.6" height="4" rx="1.3" fill="#8C6239" />
          <path d="M9.8 12l1.2 1.2 2.2-2.2M14.6 12h4M9.8 16l1.2 1.2 2.2-2.2M14.6 16h4M9.8 19.6h8.8" stroke="#6B4226" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    // Green wheat / crop stalk
    case "ms-agri-income":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path d="M14 24V7.5" stroke="#15803D" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M14 19.5c-3.5 0-5.8-2-6.2-5.2 3.3.3 5.5 2 6.2 5.2z" fill="#22C55E" />
          <path d="M14 19.5c3.5 0 5.8-2 6.2-5.2-3.3.3-5.5 2-6.2 5.2z" fill="#16A34A" />
          <path d="M14 14.5c-3 0-4.9-1.7-5.2-4.4 2.8.3 4.6 1.7 5.2 4.4z" fill="#4ADE80" />
          <path d="M14 14.5c3 0 4.9-1.7 5.2-4.4-2.8.3-4.6 1.7-5.2 4.4z" fill="#22C55E" />
          <ellipse cx="14" cy="6.2" rx="2.1" ry="3.1" fill="#16A34A" />
        </svg>
      );
    // Gray classical building / pillar
    case "ms-ubc":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path d="M14 4L4 9.5h20L14 4z" fill="#64748B" />
          <rect x="5" y="10" width="18" height="2" rx="0.8" fill="#94A3B8" />
          <rect x="6.5" y="12.5" width="3" height="8" rx="0.6" fill="#64748B" />
          <rect x="12.5" y="12.5" width="3" height="8" rx="0.6" fill="#64748B" />
          <rect x="18.5" y="12.5" width="3" height="8" rx="0.6" fill="#64748B" />
          <rect x="4" y="21" width="20" height="2.8" rx="1" fill="#475569" />
        </svg>
      );
    // Dark purple graduation cap
    case "ms-gap-cert":
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <path d="M14 5.5L3 11l11 5.5L25 11 14 5.5z" fill="#5B21B6" />
          <path d="M7.5 13.5V18c0 2 3 3.5 6.5 3.5s6.5-1.5 6.5-3.5v-4.5L14 16.8l-6.5-3.3z" fill="#6D28D9" />
          <path d="M23.5 11.8v6.2" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="23.5" cy="19" r="1.5" fill="#F59E0B" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
          <rect x="5" y="4" width="18" height="20" rx="3" fill="#0EA5E9" />
          <path d="M9.5 10h9M9.5 14h9M9.5 18h6" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

export function MeesevaServices({
  services,
  onApply,
  onBack,
  showHeader = true,
}: MeesevaServicesProps) {
  const { t } = usePortal();

  if (services.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center text-sm text-[var(--text-muted)]">
        {t.noResults}
      </div>
    );
  }

  return (
    <section className="space-y-9 pt-3 animate-fade-up sm:space-y-11 sm:pt-5">
      {/* Header Section: Back pill on top-left aligned vertically with centered title */}
      {showHeader && (
        <div className="relative flex flex-col items-start gap-5 py-1 sm:items-center sm:py-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="back-pill-btn group sm:absolute sm:top-3 sm:left-0"
            >
              <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
              online works
            </button>
          )}

          <div className="mx-auto w-full max-w-2xl text-center">
            <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-[var(--text-primary)] sm:text-[38px]">
              MeeSeva Official Services
            </h2>
            <p className="mx-auto mt-3.5 max-w-xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-[15px]">
              Direct access to revenue certificates, land records, civil supplies and utility
              services with official dept processing.
            </p>
          </div>
        </div>
      )}

      {/* Responsive 3-column Grid: 17 cards = 5 rows of 3 + 2 cards on row 6 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {services.map((service) => {
          const officeNote =
            MEESEVA_OFFICE_NOTES[service.id] ?? service.description ?? "Visit MRO Office";
          const iconBg = MEESEVA_ICON_BG[service.id] ?? "rgba(100, 116, 139, 0.12)";

          return (
            <button
              key={service.id}
              type="button"
              onClick={() => onApply(service)}
              title={service.title}
              className="category-card group flex w-full items-center gap-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {/* Left: Frosted rounded thumbnail container with crisp border for dark/light clarity */}
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border shadow-xs backdrop-blur-xs transition-transform duration-150 group-hover:scale-[1.03] sm:h-[52px] sm:w-[52px]"
                style={{
                  background: iconBg,
                  borderColor: "rgba(148, 163, 184, 0.25)",
                }}
              >
                <MeesevaVectorIcon id={service.id} />
              </div>

              {/* Middle: Bold service title + muted office subtitle */}
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[15px] font-bold leading-snug text-[var(--text-primary)] sm:text-base">
                  {service.title}
                </h3>
                <p
                  className="mt-1 truncate text-[13px]"
                  style={{ color: "var(--category-count-text)" }}
                >
                  {officeNote}
                </p>
              </div>

              {/* Right: Soft light-green pill price badge + small gray right arrow */}
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="service-price-pill">₹{service.price}</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-1 sm:h-[18px] sm:w-[18px]"
                  style={{ color: "var(--category-arrow)" }}
                  aria-hidden="true"
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
