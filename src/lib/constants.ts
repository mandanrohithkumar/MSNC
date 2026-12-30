import type { ApplicationStatus, GrievanceCategory, UserAccount, UserRole } from "./types";

export const APP_STORAGE_KEY = "msn_meeseva_portal_state_v2";
export const MSN_USERS_STORAGE_KEY = "msn_users";
export const MSN_SESSION_STORAGE_KEY = "msn_current_session";
export const MSN_TAB_SESSION_KEY = "msn_tab_session";
export const MSN_SYNC_CHANNEL_NAME = "msn_owner_workbench_sync";
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_AUDIT_LOGS = 100;
export const SUPPORT_HOTLINE = "8523888068";
export const OTP_EXPIRY_MINUTES = 15;
export const META_APP_ID = "4688906214719786";
export const DEFAULT_PORTAL_ACCESS_FEE_INR = 49;
export const ROOT_SUPER_ADMIN_EMAIL = "mandan.rohithkumar23@gmail.com";
export const SUPER_ADMIN_ALLOWED_EMAILS = [ROOT_SUPER_ADMIN_EMAIL];

export const ROOT_SUPER_ADMIN_ACCOUNT: UserAccount = {
  id: "USR-ADM-ROOT",
  name: "MANDAN ROHITH KUMAR",
  email: ROOT_SUPER_ADMIN_EMAIL,
  phone: "8523888068",
  address: "MSN Communication Root Command Center, Hyderabad, Telangana",
  role: "admin",
  avatarInitials: "MR",
  provider: "credentials",
  createdAt: "2025-06-15T08:00:00.000Z",
};

export const CENTER_SUPPORT = {
  brandName: "MSN Communication & MeeSeva Portal",
  shortName: "MSN Portal",
  operatorName: "MANDAN ROHITH KUMAR",
  phone: "8125898068",
  whatsapp: "8125898068",
  email: "msncommunication23@gmail.com",
  upiId: "msncommunication@upi",
  hours: "Mon – Sat: 9:00 AM – 8:00 PM | Sun: 10:00 AM – 2:00 PM",
  address: "MSN Communication & Digital Seva Center, Telangana, India",
};

export const CUSTOMER_HELP_SUPPORT = {
  ownerName: "MANDAN ROHITH KUMAR",
  phone: "8523888068",
  email: "msncommunications@gmail.com",
} as const;

export const DEMO_ACCOUNTS: Record<UserRole, UserAccount> = {
  customer: {
    id: "USR-CUST-001",
    name: "Rohith Kumar",
    email: "rohith.kumar@gmail.com",
    phone: "9848012345",
    address: "H.No. 4-2-118, Madhapur, Hyderabad, Telangana - 500081",
    role: "customer",
    avatarInitials: "RK",
    provider: "demo",
    createdAt: "2026-01-12T09:30:00.000Z",
  },
  owner: {
    id: "USR-OWN-001",
    name: "MANDAN ROHITH KUMAR",
    email: "owner@msnportal.in",
    phone: "8125898068",
    address: "MSN MeeSeva Center #TG-HYD-104, Kukatpally, Telangana",
    role: "owner",
    avatarInitials: "MR",
    provider: "demo",
    createdAt: "2025-08-01T08:00:00.000Z",
  },
  admin: ROOT_SUPER_ADMIN_ACCOUNT,
};

export const GOOGLE_PRESET_ACCOUNTS: UserAccount[] = [
  { ...DEMO_ACCOUNTS.customer, provider: "google" },
  { ...DEMO_ACCOUNTS.owner, provider: "google" },
  { ...DEMO_ACCOUNTS.admin, provider: "google" },
];

export const QUICK_FILTER_PILLS = [
  { id: "all", label: "All" },
  { id: "aadhaar", label: "Aadhaar" },
  { id: "revenue", label: "Revenue" },
  { id: "rta", label: "RTA Services" },
  { id: "pensions", label: "Pensions" },
] as const;

export const GRIEVANCE_CATEGORIES: GrievanceCategory[] = [
  "Service Delay",
  "Document Verification Issue",
  "Payment Query",
  "Operator Behavior",
  "General Feedback",
];

export const BANK_OPTIONS = [
  "State Bank of India (SBI)",
  "HDFC Bank",
  "ICICI Bank",
  "Axis Bank",
  "Kotak Mahindra Bank",
  "Bank of Baroda",
  "Punjab National Bank (PNB)",
  "Canara Bank",
  "Union Bank of India",
  "IndusInd Bank",
  "IDFC FIRST Bank",
  "Yes Bank",
  "Federal Bank",
  "Bank of India",
  "Indian Bank",
  "Central Bank of India",
  "Indian Overseas Bank",
  "UCO Bank",
  "Bank of Maharashtra",
  "Punjab & Sind Bank",
  "RBL Bank",
  "Bandhan Bank",
  "South Indian Bank",
  "Karur Vysya Bank",
  "City Union Bank",
  "Tamilnad Mercantile Bank",
  "CSB Bank",
  "DCB Bank",
  "Jammu & Kashmir Bank",
  "Karnataka Bank",
  "Dhanlaxmi Bank",
  "Nainital Bank",
  "AU Small Finance Bank",
  "Equitas Small Finance Bank",
  "Ujjivan Small Finance Bank",
  "Telangana Grameena Bank",
  "Andhra Pradesh Grameena Vikas Bank",
  "IDBI Bank",
  "HSBC Bank",
  "Standard Chartered Bank",
];

export const APPLICATION_STATUS_OPTIONS: ApplicationStatus[] = [
  "Pending",
  "Accepted",
  "In Progress",
  "Completed",
  "Rejected",
];

export const ROLE_META: Record<
  UserRole,
  { label: string; badgeClass: string; subtitle: string }
> = {
  customer: {
    label: "Customer",
    badgeClass: "badge-sky",
    subtitle: "Citizen Self-Service Portal",
  },
  owner: {
    label: "Owner",
    badgeClass: "badge-emerald",
    subtitle: "MeeSeva Operator Desk",
  },
  admin: {
    label: "Super Admin",
    badgeClass: "badge-amber",
    subtitle: "Command Center",
  },
};

export function generateApplicationId(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `MSN-2026-${num}`;
}

export function generateTransactionId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `TXN-${code}`;
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function normalizeStaffRole(role: unknown): "owner" | "admin" | null {
  const clean = String(role ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (clean === "owner") return "owner";
  if (clean === "admin" || clean === "super_admin" || clean === "superadmin") return "admin";
  return null;
}

export function normalizeOwnerEmail(email?: string | null): string {
  return String(email ?? "").trim().toLowerCase();
}

export function normalizeOwnerKey(value?: string | null): string {
  return String(value ?? "").trim().toLowerCase();
}

export function getCanonicalOwnerId(
  session: { id?: string | null; email?: string | null } | null | undefined
): string {
  if (!session) return "";
  const rawId = normalizeOwnerKey(session.id);
  const rawEmail = normalizeOwnerEmail(session.email);
  return rawId || rawEmail;
}

export function getOperatorDisplayLabel(
  session: { name?: string | null; email?: string | null } | null | undefined
): string {
  const cleanName = String(session?.name ?? "").trim();
  if (cleanName) return cleanName;
  const cleanEmail = String(session?.email ?? "").trim();
  if (cleanEmail) return cleanEmail;
  return CENTER_SUPPORT.operatorName;
}

export function resolveOwnerIdentity(
  owner: { id?: string | null; email?: string | null } | null | undefined
): { ownerId: string; ownerEmail: string } {
  const ownerEmail = normalizeOwnerEmail(owner?.email);
  const ownerId = getCanonicalOwnerId(owner);
  return {
    ownerId,
    ownerEmail,
  };
}

export function isTaskUnassigned(app: {
  ownerId?: string | null;
  assignedOwnerId?: string | null;
  ownerKey?: string | null;
  lockedBy?: string | null;
  ownerEmail?: string | null;
}): boolean {
  const assignedId = normalizeOwnerKey(
    app.assignedOwnerId ?? app.ownerKey ?? app.lockedBy ?? app.ownerId
  );
  const assignedEmail = normalizeOwnerEmail(app.ownerEmail);
  return !assignedId && !assignedEmail;
}

export function isTaskAvailableStatus(status?: string | null): boolean {
  const s = String(status ?? "").trim().toLowerCase();
  return s === "pending" || s === "available" || s === "";
}

export function isTaskActiveStatus(status?: string | null): boolean {
  const s = String(status ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return s === "accepted" || s === "active" || s === "in_progress";
}

export function isTaskCompletedStatus(status?: string | null): boolean {
  return String(status ?? "").trim().toLowerCase() === "completed";
}

export function doesTaskBelongToOwner(
  app: {
    ownerId?: string | null;
    assignedOwnerId?: string | null;
    ownerKey?: string | null;
    lockedBy?: string | null;
    ownerEmail?: string | null;
  },
  owner: { id?: string | null; email?: string | null } | null | undefined
): boolean {
  if (!owner) return false;
  const canonicalOwner = getCanonicalOwnerId(owner);
  const ownerEmail = normalizeOwnerEmail(owner.email);
  const taskOwnerId = normalizeOwnerKey(
    app.assignedOwnerId ?? app.ownerKey ?? app.lockedBy ?? app.ownerId
  );
  const taskOwnerEmail = normalizeOwnerEmail(app.ownerEmail);
  if (taskOwnerId && canonicalOwner && taskOwnerId === canonicalOwner) return true;
  if (taskOwnerEmail && ownerEmail && taskOwnerEmail === ownerEmail) return true;
  return false;
}

export function isValidMobile(val: string): boolean {
  const digits = val.replace(/\D/g, "");
  return /^[6-9]\d{9}$/.test(digits);
}

export function makeUsernameFromEmail(email: string, fallback = "user"): string {
  const prefix = email.split("@")[0]?.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "") ?? "";
  return `@${prefix || fallback.toLowerCase().replace(/[^a-z0-9]/g, "") || "user"}`;
}

export function createBiometricAvatarDataUrl(initials: string, seed = "MSN"): string {
  const palettes = [
    ["#0f766e", "#10b981", "#ccfbf1"],
    ["#1d4ed8", "#38bdf8", "#dbeafe"],
    ["#7c3aed", "#a78bfa", "#ede9fe"],
    ["#b45309", "#f59e0b", "#fef3c7"],
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const [dark, accent, soft] = palettes[hash % palettes.length];
  const safeInitials = (initials || "CU").slice(0, 2).toUpperCase().replace(/[^A-Z0-9]/g, "") || "CU";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${dark}"/><stop offset="100%" stop-color="${accent}"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#g)"/><circle cx="32" cy="24" r="10" fill="${soft}" fill-opacity="0.92"/><path d="M16 52c1.8-9 8-14 16-14s14.2 5 16 14" fill="${soft}" fill-opacity="0.88"/><path d="M8 16v-5c0-1.7 1.3-3 3-3h5M56 16v-5c0-1.7-1.3-3-3-3h-5M8 48v5c0 1.7 1.3 3 3 3h5M56 48v5c0 1.7-1.3 3-3 3h-5" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round"/><rect x="35" y="42" width="23" height="14" rx="7" fill="#064e3b" fill-opacity="0.85"/><text x="46.5" y="52" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="700" fill="#a7f3d0">${safeInitials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
