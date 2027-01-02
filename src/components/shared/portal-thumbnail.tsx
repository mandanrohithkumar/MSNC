"use client";

import { useState } from "react";
import {
  Activity,
  Award,
  Baby,
  BadgeCheck,
  Banknote,
  BookOpen,
  BookOpenCheck,
  Briefcase,
  Building,
  Building2,
  Bus,
  Calculator,
  CalendarClock,
  Camera,
  Car,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Coins,
  CreditCard,
  Droplets,
  FileBadge,
  FileCheck2,
  FileKey2,
  FilePenLine,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  Flame,
  FolderArchive,
  FolderCheck,
  Gauge,
  Globe,
  GraduationCap,
  HardHat,
  Heart,
  HeartHandshake,
  HeartPulse,
  Home,
  IdCard,
  KeyRound,
  Landmark,
  Layers,
  Leaf,
  Library,
  Lightbulb,
  Link2,
  Lock,
  Map,
  MapPin,
  PenTool,
  PhoneCall,
  Plane,
  Receipt,
  RefreshCw,
  Scale,
  School,
  ScrollText,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBasket,
  Siren,
  Smartphone,
  Sparkles,
  Sprout,
  Stethoscope,
  Store,
  Ticket,
  Tractor,
  UserCheck,
  Users,
  Vote,
  Wallet,
  Wheat,
  Wrench,
  Zap,
  type LucideProps,
} from "lucide-react";

export interface ThumbnailSpec {
  icon: React.ComponentType<LucideProps>;
  /** Soft translucent tint background safe on both light and dark glass surfaces */
  bg: string;
  /** Subtle border matching the tint so transparent icons pop cleanly in dark mode */
  border: string;
  /** Primary icon color class */
  color: string;
  /** Optional ultra-compact 2–4 char badge pinned to bottom-right for instant scan recognition */
  badge?: string;
  /** Optional local WebP/SVG asset URL under /assets/services or /assets/documents */
  src?: string;
}

const TONE = {
  blue: {
    bg: "rgba(59, 130, 246, 0.14)",
    border: "rgba(59, 130, 246, 0.28)",
    color: "text-blue-500 dark:text-blue-400",
  },
  sky: {
    bg: "rgba(14, 165, 233, 0.14)",
    border: "rgba(14, 165, 233, 0.28)",
    color: "text-sky-500 dark:text-sky-400",
  },
  indigo: {
    bg: "rgba(99, 102, 241, 0.14)",
    border: "rgba(99, 102, 241, 0.28)",
    color: "text-indigo-500 dark:text-indigo-400",
  },
  violet: {
    bg: "rgba(139, 92, 246, 0.14)",
    border: "rgba(139, 92, 246, 0.28)",
    color: "text-violet-500 dark:text-violet-400",
  },
  purple: {
    bg: "rgba(168, 85, 247, 0.14)",
    border: "rgba(168, 85, 247, 0.28)",
    color: "text-purple-500 dark:text-purple-400",
  },
  emerald: {
    bg: "rgba(16, 185, 129, 0.14)",
    border: "rgba(16, 185, 129, 0.28)",
    color: "text-emerald-500 dark:text-emerald-400",
  },
  green: {
    bg: "rgba(34, 197, 94, 0.14)",
    border: "rgba(34, 197, 94, 0.28)",
    color: "text-green-600 dark:text-green-400",
  },
  teal: {
    bg: "rgba(20, 184, 166, 0.14)",
    border: "rgba(20, 184, 166, 0.28)",
    color: "text-teal-500 dark:text-teal-400",
  },
  cyan: {
    bg: "rgba(6, 182, 212, 0.14)",
    border: "rgba(6, 182, 212, 0.28)",
    color: "text-cyan-500 dark:text-cyan-400",
  },
  amber: {
    bg: "rgba(245, 158, 11, 0.15)",
    border: "rgba(245, 158, 11, 0.3)",
    color: "text-amber-500 dark:text-amber-400",
  },
  orange: {
    bg: "rgba(249, 115, 22, 0.14)",
    border: "rgba(249, 115, 22, 0.28)",
    color: "text-orange-500 dark:text-orange-400",
  },
  rose: {
    bg: "rgba(244, 63, 94, 0.14)",
    border: "rgba(244, 63, 94, 0.28)",
    color: "text-rose-500 dark:text-rose-400",
  },
  red: {
    bg: "rgba(239, 68, 68, 0.14)",
    border: "rgba(239, 68, 68, 0.28)",
    color: "text-red-500 dark:text-red-400",
  },
  pink: {
    bg: "rgba(236, 72, 153, 0.14)",
    border: "rgba(236, 72, 153, 0.28)",
    color: "text-pink-500 dark:text-pink-400",
  },
  slate: {
    bg: "rgba(100, 116, 139, 0.15)",
    border: "rgba(100, 116, 139, 0.3)",
    color: "text-slate-600 dark:text-slate-300",
  },
} as const;

function spec(
  icon: React.ComponentType<LucideProps>,
  tone: keyof typeof TONE,
  badge?: string
): ThumbnailSpec {
  return { icon, ...TONE[tone], badge };
}

// ─────────────────── ALL 45 CITIZEN DOCUMENT LOCKER ITEMS ───────────────────
const DOCUMENT_THUMBNAILS: Record<string, ThumbnailSpec> = {
  // Identity & Personal Documents (9)
  "identity:aadhaar-card": spec(Fingerprint, "orange", "UID"),
  "identity:pan-card": spec(CreditCard, "sky", "PAN"),
  "identity:driving-licence": spec(Car, "blue", "DL"),
  "identity:passport-document": spec(Plane, "indigo", "PSP"),
  "identity:voter-id-card": spec(Vote, "teal", "EPIC"),
  "identity:health-id-card": spec(HeartPulse, "rose", "ABHA"),
  "identity:passport-size-photograph": spec(Camera, "violet", "PIC"),
  "identity:scanned-signature": spec(PenTool, "slate", "SIG"),
  "identity:college-identity-card": spec(IdCard, "purple", "ID"),

  // Vehicles & Travel (4)
  "vehicles:vehicle-rc": spec(FileBadge, "sky", "RC"),
  "vehicles:vehicle-insurance": spec(ShieldCheck, "emerald", "INS"),
  "vehicles:puc-certificate": spec(Leaf, "green", "PUC"),
  "vehicles:previous-utility-bill": spec(Receipt, "amber", "BILL"),

  // Academic & Education (11)
  "academic:class-10-marksheet": spec(BookOpenCheck, "indigo", "10"),
  "academic:class-12-marksheet": spec(BookOpen, "violet", "12"),
  "academic:school-bonafide-certificate": spec(School, "blue", "BON"),
  "academic:university-degree-certificate": spec(GraduationCap, "purple", "DEG"),
  "academic:diploma-certificate": spec(Award, "amber", "DIP"),
  "academic:graduation-marksheet": spec(FileSpreadsheet, "cyan", "UG"),
  "academic:skill-development-certificate": spec(Sparkles, "teal", "SKL"),
  "academic:abc-card": spec(Library, "sky", "ABC"),
  "academic:admit-card": spec(Ticket, "orange", "ADM"),
  "academic:transfer-certificate": spec(ScrollText, "rose", "TC"),
  "academic:exam-hall-tickets": spec(ClipboardCheck, "emerald", "HT"),

  // Family, Civil & Status (6)
  "family:ration-card": spec(ShoppingBasket, "violet", "FSC"),
  "family:birth-certificate": spec(Baby, "amber", "DOB"),
  "family:death-certificate": spec(Heart, "slate", "CIV"),
  "family:marriage-certificate": spec(HeartHandshake, "pink", "MRG"),
  "family:character-certificate": spec(UserCheck, "blue", "CHR"),
  "family:domicile-certificate": spec(Home, "teal", "DOM"),

  // Employment & Professional (6)
  "employment:appointment-letter": spec(Briefcase, "indigo", "JOB"),
  "employment:salary-slip": spec(Banknote, "emerald", "PAY"),
  "employment:service-certificate": spec(BadgeCheck, "sky", "EXP"),
  "employment:trade-licence-certificate": spec(Store, "amber", "TRD"),
  "employment:incorporation-deed": spec(Building2, "slate", "INC"),
  "employment:intellectual-property-certificate": spec(Lightbulb, "violet", "IP"),

  // Financial & Property (9)
  "financial:income-certificate": spec(Coins, "green", "INC"),
  "financial:caste-certificate": spec(Users, "blue", "CST"),
  "financial:life-insurance-policy": spec(Shield, "teal", "LIC"),
  "financial:medical-test-report": spec(Stethoscope, "rose", "MED"),
  "financial:property-tax-receipt": spec(Receipt, "orange", "TAX"),
  "financial:land-ownership-papers": spec(MapPin, "emerald", "LND"),
  "financial:gstin-registration": spec(FileCheck2, "indigo", "GST"),
  "financial:bank-passbook": spec(Landmark, "cyan", "BNK"),
  "financial:electricity-utility-bill": spec(Zap, "amber", "PWR"),
};

// ─────────────────── ALL 6 DOCUMENT LOCKER CATEGORIES ───────────────────
const DOC_CATEGORY_THUMBNAILS: Record<string, ThumbnailSpec> = {
  identity: spec(IdCard, "blue", "9"),
  vehicles: spec(Car, "sky", "4"),
  academic: spec(GraduationCap, "violet", "11"),
  family: spec(Users, "emerald", "6"),
  employment: spec(Briefcase, "amber", "6"),
  financial: spec(Landmark, "rose", "9"),
};

// ─────────────────── ALL 22 ONLINE SERVICE CATEGORIES ───────────────────
const ONLINE_CATEGORY_THUMBNAILS: Record<string, ThumbnailSpec> = {
  aadhaar: spec(Fingerprint, "orange"),
  passport: spec(Plane, "blue"),
  "police-echallan": spec(Siren, "indigo"),
  "rta-online": spec(Car, "sky"),
  "voter-eci": spec(Vote, "teal"),
  "exams-admissions": spec(GraduationCap, "violet"),
  "ts-govt-schemes": spec(Sparkles, "amber"),
  "pm-kisan": spec(Sprout, "emerald"),
  "ts-employee": spec(Briefcase, "cyan"),
  "ts-registration": spec(FilePenLine, "rose"),
  "student-services": spec(BookOpen, "purple"),
  "lpg-gas": spec(Flame, "red"),
  "pan-services": spec(CreditCard, "sky"),
  "electricity-bills": spec(Zap, "amber"),
  "municipal-corp": spec(Building, "blue"),
  "civil-supplies-online": spec(ShoppingBasket, "emerald"),
  "aasara-online": spec(HeartHandshake, "pink"),
  "labour-dept-online": spec(HardHat, "orange"),
  "legal-metrology": spec(Scale, "indigo"),
  "fire-noc": spec(ShieldAlert, "red"),
  "employment-exchange": spec(Building2, "cyan"),
  "agriculture-welfare": spec(Wheat, "green"),
};

// ─────────────────── ALL 79 ONLINE SUB-SERVICES ───────────────────
const ONLINE_SERVICE_THUMBNAILS: Record<string, ThumbnailSpec> = {
  // 1. Aadhaar (8)
  "ow-aadhaar-eaadhaar-download": spec(FileKey2, "orange", "PDF"),
  "ow-aadhaar-pvc-card": spec(CreditCard, "amber", "PVC"),
  "ow-aadhaar-address-update": spec(Home, "sky", "ADDR"),
  "ow-aadhaar-document-update": spec(FolderCheck, "teal", "KYC"),
  "ow-aadhaar-lock-unlock": spec(Lock, "rose", "BIO"),
  "ow-aadhaar-check-status": spec(FileSearch, "indigo", "STS"),
  "ow-aadhaar-verify-link": spec(Link2, "emerald", "DBT"),
  "ow-aadhaar-appointment": spec(CalendarClock, "violet", "SLOT"),

  // 2. Passport (2)
  "ow-passport-fresh-passport": spec(Plane, "blue", "NEW"),
  "ow-passport-passport-renewal": spec(RefreshCw, "indigo", "REN"),

  // 3. Police e-Challan/Citizen (3)
  "ow-police-echallan-challan-lookup-pay": spec(Siren, "red", "PAY"),
  "ow-police-echallan-fir-copy": spec(FileText, "indigo", "FIR"),
  "ow-police-echallan-lost-doc-report": spec(Smartphone, "amber", "CEIR"),

  // 4. RTA (4)
  "ow-rta-online-dl-renewal": spec(IdCard, "sky", "DL"),
  "ow-rta-online-duplicate-rc": spec(FileBadge, "blue", "RC"),
  "ow-rta-online-hypothecation": spec(CheckCircle2, "emerald", "HPT"),
  "ow-rta-online-interstate-noc": spec(Map, "violet", "NOC"),

  // 5. Voter / ECI (4)
  "ow-voter-eci-new-voter-form6": spec(Vote, "teal", "F-6"),
  "ow-voter-eci-voter-correction-form8": spec(FilePenLine, "amber", "F-8"),
  "ow-voter-eci-e-epic-download": spec(IdCard, "sky", "EPIC"),
  "ow-voter-eci-polling-booth-search": spec(MapPin, "indigo", "MAP"),

  // 6. Exams & Admissions (8)
  "ow-exams-admissions-tg-iti": spec(Wrench, "orange", "ITI"),
  "ow-exams-admissions-cpget": spec(GraduationCap, "violet", "PG"),
  "ow-exams-admissions-dost": spec(School, "blue", "DOST"),
  "ow-exams-admissions-ssc-results": spec(BookOpenCheck, "emerald", "SSC"),
  "ow-exams-admissions-inter-results": spec(FileSpreadsheet, "teal", "12TH"),
  "ow-exams-admissions-rgukt": spec(Award, "purple", "IIIT"),
  "ow-exams-admissions-eamcet": spec(Calculator, "indigo", "EAP"),
  "ow-exams-admissions-icet": spec(Briefcase, "sky", "ICET"),

  // 7. TS Govt Schemes (3)
  "ow-ts-govt-schemes-gruha-jyothi": spec(Zap, "amber", "200U"),
  "ow-ts-govt-schemes-mahalakshmi": spec(Flame, "rose", "GAS"),
  "ow-ts-govt-schemes-praja-palana": spec(ClipboardCheck, "emerald", "6G"),

  // 8. PM-Kisan (3)
  "ow-pm-kisan-pmkisan-ekyc": spec(Fingerprint, "emerald", "KYC"),
  "ow-pm-kisan-pmkisan-new-reg": spec(Sprout, "green", "NEW"),
  "ow-pm-kisan-pmkisan-status": spec(Wallet, "teal", "DBT"),

  // 9. TS Govt Employee (3)
  "ow-ts-employee-ifmis-payslip": spec(Banknote, "cyan", "PAY"),
  "ow-ts-employee-tsgli-status": spec(ShieldCheck, "blue", "GLI"),
  "ow-ts-employee-gpf-statement": spec(Coins, "indigo", "GPF"),

  // 10. Telangana Registration Dept (4)
  "ow-ts-registration-ec-online": spec(FileSearch, "rose", "EC"),
  "ow-ts-registration-market-value": spec(Calculator, "amber", "VAL"),
  "ow-ts-registration-deed-slot": spec(CalendarClock, "indigo", "SRO"),
  "ow-ts-registration-society-firm-reg": spec(Building2, "teal", "FIRM"),

  // 11. Student Services (4)
  "ow-student-services-epass-scholarship": spec(Award, "purple", "ePAS"),
  "ow-student-services-tgsrtc-buspass": spec(Bus, "emerald", "BUS"),
  "ow-student-services-abc-id": spec(Library, "sky", "ABC"),
  "ow-student-services-digilocker-setup": spec(FolderArchive, "blue", "DIGI"),

  // 12. LPG Gas Bookings (3)
  "ow-lpg-gas-bharat-gas": spec(Flame, "amber", "BPCL"),
  "ow-lpg-gas-hp-gas": spec(Flame, "blue", "HP"),
  "ow-lpg-gas-indane-gas": spec(Flame, "red", "IOC"),

  // 13. PAN Services (3)
  "ow-pan-services-new-pan-49a": spec(CreditCard, "sky", "49A"),
  "ow-pan-services-pan-correction": spec(FilePenLine, "orange", "EDIT"),
  "ow-pan-services-pan-aadhaar-link": spec(Link2, "emerald", "LINK"),

  // 14. Electricity Bills (2)
  "ow-electricity-bills-npdcl": spec(Zap, "amber", "NPDC"),
  "ow-electricity-bills-tsspdcl": spec(Zap, "orange", "SPDC"),

  // 15. Municipal Corp (4)
  "ow-municipal-corp-property-tax": spec(Receipt, "blue", "PTIN"),
  "ow-municipal-corp-hmwssb-water": spec(Droplets, "cyan", "H2O"),
  "ow-municipal-corp-tgbpass": spec(Building, "indigo", "BPAS"),
  "ow-municipal-corp-self-assessment": spec(ClipboardList, "teal", "TAX"),

  // 16. Civil Supplies & Ration (3)
  "ow-civil-supplies-online-fsc-search": spec(Search, "emerald", "FSC"),
  "ow-civil-supplies-online-ration-ekyc": spec(Users, "teal", "KYC"),
  "ow-civil-supplies-online-dealer-change": spec(Store, "amber", "FPS"),

  // 17. Social Security Aasara (3)
  "ow-aasara-online-aasara-status": spec(HeartHandshake, "pink", "PEN"),
  "ow-aasara-online-life-certificate": spec(Activity, "rose", "JVN"),
  "ow-aasara-online-pension-grievance": spec(PhoneCall, "amber", "HELP"),

  // 18. Labour Dept (3)
  "ow-labour-dept-online-eshram-card": spec(HardHat, "orange", "UAN"),
  "ow-labour-dept-online-shops-est-renewal": spec(Store, "amber", "S&E"),
  "ow-labour-dept-online-bocw-renewal": spec(ShieldCheck, "sky", "BOCW"),

  // 19. Legal Metrology (3)
  "ow-legal-metrology-weight-verification": spec(Scale, "indigo", "WGT"),
  "ow-legal-metrology-packer-reg": spec(Layers, "violet", "R-27"),
  "ow-legal-metrology-dealer-license": spec(BadgeCheck, "blue", "LIC"),

  // 20. Fire Services NOC (2)
  "ow-fire-noc-provisional-noc": spec(ShieldAlert, "red", "NOC"),
  "ow-fire-noc-noc-renewal": spec(RefreshCw, "orange", "REN"),

  // 21. Employment Exchange (3)
  "ow-employment-exchange-new-registration": spec(UserCheck, "cyan", "REG"),
  "ow-employment-exchange-exchange-renewal": spec(RefreshCw, "teal", "REN"),
  "ow-employment-exchange-ncs-portal": spec(Globe, "blue", "NCS"),

  // 22. Agriculture & Farmers Welfare (4)
  "ow-agriculture-welfare-rythu-bharosa": spec(Wheat, "green", "RB"),
  "ow-agriculture-welfare-soil-health-card": spec(Leaf, "emerald", "SOIL"),
  "ow-agriculture-welfare-crop-insurance": spec(UmbrellaFallback, "teal", "PMFB"),
  "ow-agriculture-welfare-kisan-credit-info": spec(Tractor, "amber", "SUB"),
};

function UmbrellaFallback(props: LucideProps) {
  return <ShieldCheck {...props} />;
}

const DEFAULT_THUMBNAIL: ThumbnailSpec = spec(FileText, "slate");

export function getDocumentThumbnailSpec(docTypeId: string): ThumbnailSpec {
  return DOCUMENT_THUMBNAILS[docTypeId] ?? DEFAULT_THUMBNAIL;
}

export function getDocumentCategoryThumbnailSpec(catId: string): ThumbnailSpec {
  return DOC_CATEGORY_THUMBNAILS[catId] ?? DEFAULT_THUMBNAIL;
}

export function getOnlineCategoryThumbnailSpec(catId: string): ThumbnailSpec {
  return ONLINE_CATEGORY_THUMBNAILS[catId] ?? spec(Globe, "sky");
}

export function getOnlineServiceThumbnailSpec(serviceId: string, categoryId: string): ThumbnailSpec {
  return (
    ONLINE_SERVICE_THUMBNAILS[serviceId] ??
    ONLINE_CATEGORY_THUMBNAILS[categoryId] ??
    spec(Globe, "sky")
  );
}

export function PortalThumbnail({
  asset,
  alt = "",
  size = "md",
  showBadge = true,
}: {
  asset: ThumbnailSpec;
  alt?: string;
  size?: "sm" | "md" | "lg";
  showBadge?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const Icon = asset.icon;

  const boxSize =
    size === "sm"
      ? "h-11 w-11 rounded-[12px]"
      : size === "lg"
        ? "h-13 w-13 sm:h-14 sm:w-14 rounded-[15px]"
        : "h-12 w-12 sm:h-[52px] sm:w-[52px] rounded-[14px]";

  const iconSize = size === "sm" ? "h-5 w-5" : size === "lg" ? "h-6 w-6 sm:h-7 sm:w-7" : "h-5 w-5 sm:h-6 sm:w-6";

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center border shadow-xs backdrop-blur-xs transition-transform duration-150 group-hover:scale-[1.03] ${boxSize}`}
      style={{
        background: asset.bg,
        borderColor: asset.border,
      }}
      aria-hidden={!alt}
    >
      {asset.src && !imgError ? (
        <img
          src={asset.src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className="h-full w-full rounded-[inherit] object-cover"
        />
      ) : (
        <Icon className={`${iconSize} ${asset.color}`} strokeWidth={1.9} />
      )}

      {showBadge && asset.badge && (
        <span
          className="pointer-events-none absolute -right-1 -bottom-1 rounded-md border px-1 py-px font-mono text-[8.5px] font-extrabold leading-none tracking-tight shadow-xs"
          style={{
            background: "var(--bg-surface-strong)",
            borderColor: asset.border,
            color: "var(--text-primary)",
          }}
        >
          {asset.badge}
        </span>
      )}
    </div>
  );
}

export { KeyRound };
