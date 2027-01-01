"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  APP_STORAGE_KEY,
  CUSTOMER_HELP_SUPPORT,
  DEMO_ACCOUNTS,
  MAX_AUDIT_LOGS,
  MAX_UPLOAD_BYTES,
  MSN_SESSION_STORAGE_KEY,
  MSN_SYNC_CHANNEL_NAME,
  MSN_TAB_SESSION_KEY,
  MSN_USERS_STORAGE_KEY,
  OTP_EXPIRY_MINUTES,
  ROOT_SUPER_ADMIN_ACCOUNT,
  ROOT_SUPER_ADMIN_EMAIL,
  ROOT_SUPER_ADMIN_PASSWORD,
  createBiometricAvatarDataUrl,
  doesTaskBelongToOwner,
  generateApplicationId,
  generateTransactionId,
  getCanonicalOwnerId,
  isTaskActiveStatus,
  isTaskAvailableStatus,
  isTaskUnassigned,
  makeUsernameFromEmail,
  normalizeOwnerKey,
  normalizeStaffRole,
  resolveOwnerIdentity,
} from "./constants";
import { isAllowedUploadFile } from "./document-kind";
import {
  MAX_INLINE_DATA_URL_BYTES,
  clearAllUploadedFiles,
  deleteUploadedFile,
  fileToDataUrl,
  saveUploadedFile,
} from "./file-storage";
import { TRANSLATIONS, type TranslationPack } from "./i18n";
import { createInitialSeedState } from "./seed-data";
import type {
  ApplicationRecord,
  ApplicationStatus,
  AuditLogEntry,
  CustomerActivityLogEntry,
  CustomerOutboxRecord,
  DocumentTypeDef,
  GenderOption,
  GrievanceCategory,
  GrievanceRecord,
  InboxMessage,
  Language,
  LockerEntry,
  PasswordResetOtpRecord,
  PaymentMethod,
  PortalState,
  RegisteredCustomerCredential,
  SearchHistoryEntry,
  ServerCustomerLoginRecord,
  ServiceCustomBox,
  ServiceItem,
  StaffDirectoryAccount,
  TaskMessage,
  ThemeMode,
  ToastMessage,
  TransactionRecord,
  UploadedFileRef,
  UserAccount,
  UserRole,
} from "./types";

interface SubmitApplicationInput {
  service: ServiceItem;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  formData: Record<string, string>;
  uploadedDocs: UploadedFileRef[];
  notes: string;
}

interface RecordPaymentInput {
  applicationId: string;
  method: PaymentMethod;
  detail: string;
  status?: "Success" | "Pending" | "Failed";
  orderId?: string;
  transactionId?: string;
  paidAt?: string;
  applicationSnapshot?: ApplicationRecord;
}

interface UpdateServiceInput {
  id: string;
  title?: string;
  description?: string;
  price?: number;
  waitingTime?: string;
  officialUrl?: string;
  isActive?: boolean;
  requiredDocs?: string[];
  ownerInstructions?: string;
  customBoxes?: ServiceCustomBox[];
}

interface PortalContextValue {
  state: PortalState;
  hydrated: boolean;
  t: TranslationPack;
  toasts: ToastMessage[];
  unreadInboxCount: number;
  pushToast: (title: string, description?: string, variant?: ToastMessage["variant"]) => void;
  dismissToast: (id: string) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLanguage: (lang: Language) => void;
  signIn: (user: UserAccount, viaLabel?: string) => void;
  completeWhatsAppOtpLogin: (input: {
    customerLogin: ServerCustomerLoginRecord;
    switchEmailConfirmed?: boolean;
    transaction?: {
      id: string;
      orderId: string;
      amountInr: number;
      method: "UPI QR" | "UPI ID" | "Web Payments";
      upiId?: string;
      utrNumber?: string;
      merchantVpa: string;
      paidAt: string;
    };
  }) => void;
  completeGoogleLogin: (input: {
    sub: string;
    name: string;
    email: string;
    picture?: string;
    verifiedAt: string;
  }) => void;
  findCustomerByPhone: (phone: string) => RegisteredCustomerCredential | null;
  syncServerCustomerLogins: (records: ServerCustomerLoginRecord[]) => void;
  registerCustomer: (input: {
    email: string;
    gender: GenderOption;
    phone: string;
    password: string;
  }) => { ok: boolean; error?: string; account?: UserAccount };
  findRegisteredAccount: (identifier: string) => RegisteredCustomerCredential | null;
  generateCustomerResetOtp: (customerId: string) => PasswordResetOtpRecord | null;
  verifyCustomerResetOtp: (
    identifier: string,
    otp: string
  ) => { ok: boolean; error?: string; customer?: RegisteredCustomerCredential };
  resetCustomerPasswordWithOtp: (input: {
    identifier: string;
    otp: string;
    newPassword: string;
  }) => { ok: boolean; error?: string; email?: string };
  removeCustomerAccount: (customerId: string) => void;
  createStaffAccount: (input: {
    role: "owner" | "admin" | "super_admin" | string;
    name: string;
    phone: string;
    email: string;
    password: string;
  }) => { ok: boolean; error?: string; staff?: StaffDirectoryAccount };
  authenticateStaff: (input: {
    role: "owner" | "admin" | string;
    identifier: string;
    password: string;
  }) => { ok: boolean; error?: string; account?: UserAccount };
  removeStaffAccount: (staffId: string) => boolean;
  refreshDirectory: () => void;
  switchRole: (role: UserRole) => void;
  signInAsGuest: () => void;
  isGuest: boolean;
  guestPromptAction: string | null;
  promptGuestSignIn: (actionLabel: string) => void;
  dismissGuestPrompt: () => void;
  signOut: () => void;
  resetDemoData: () => Promise<void>;
  submitApplication: (input: SubmitApplicationInput) => ApplicationRecord;
  recordPayment: (input: RecordPaymentInput) => TransactionRecord | null;
  claimTask: (applicationId: string) => { ok: boolean; reason?: string; canonicalOwnerId?: string; activeCount?: number };
  acceptTaskIntoMyQueue: (applicationId: string) => { ok: boolean; reason?: string; canonicalOwnerId?: string; activeCount?: number };
  updateTaskStatus: (applicationId: string, status: "Accepted" | "In Progress") => boolean;
  requestTaskDocs: (applicationId: string, note?: string) => boolean;
  sendOperatorMessage: (applicationId: string, body: string, templateTag?: string) => boolean;
  sendCustomerReply: (applicationId: string, body: string, subject?: string) => boolean;
  sendCustomerSupportMessage: (body: string, subject?: string) => boolean;
  markTaskMessagesRead: (applicationId: string, viewerRole: "owner" | "customer") => void;
  completeTask: (applicationId: string, completionNote?: string) => boolean;
  overrideApplicationStatus: (applicationId: string, status: ApplicationStatus) => void;
  updateService: (input: UpdateServiceInput) => void;
  createService: (input: Omit<ServiceItem, "id" | "fields" | "filterTags">) => ServiceItem;
  deleteService: (serviceId: string) => Promise<{ ok: boolean; error?: string }>;
  saveLockerDocument: (
    docDef: DocumentTypeDef,
    file: File,
    validationMeta?: {
      verified?: boolean;
      detectedDocumentType?: string;
      validationConfidence?: number;
      passedChecks?: string[];
      existingFileId?: string;
      existingDataUrl?: string;
      silent?: boolean;
    }
  ) => Promise<boolean>;
  removeLockerDocument: (docTypeId: string) => Promise<void>;
  clearLocker: () => Promise<void>;
  markInboxRead: () => void;
  submitGrievance: (input: {
    category: GrievanceCategory;
    subject: string;
    message: string;
  }) => GrievanceRecord;
  resolveGrievance: (grievanceId: string, reply: string) => void;
  clearAuditLogs: () => void;
  addSearchHistory: (query: string) => void;
  deleteSearchHistoryItem: (entryId: string) => void;
  clearSearchHistory: () => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

function makeLog(
  actor: UserAccount | null,
  action: string,
  target: string,
  details: string,
  severity: AuditLogEntry["severity"] = "info"
): AuditLogEntry {
  return {
    id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    actorName: actor?.name ?? "Guest / System",
    actorRole: actor?.role ?? "system",
    action,
    target,
    details,
    severity,
    timestamp: new Date().toISOString(),
  };
}

function appendLog(logs: AuditLogEntry[], entry: AuditLogEntry): AuditLogEntry[] {
  return [entry, ...logs].slice(0, MAX_AUDIT_LOGS);
}

function matchCustomerAccount(
  accounts: RegisteredCustomerCredential[],
  identifier: string
): RegisteredCustomerCredential | null {
  const trimmed = identifier.trim().toLowerCase();
  const digits = identifier.replace(/\D/g, "");
  if (!trimmed && digits.length !== 10) return null;
  return (
    accounts.find(
      (acc) =>
        acc.email.toLowerCase() === trimmed ||
        acc.account.email.toLowerCase() === trimmed ||
        (digits.length === 10 && acc.phone === digits)
    ) ?? null
  );
}

function getFreshestResetOtp(
  inMemoryOtps: Record<string, PasswordResetOtpRecord>,
  customerId: string
): PasswordResetOtpRecord | null {
  const persistedOtps = readPersistedState()?.passwordResetOtps ?? {};
  const mem = inMemoryOtps[customerId];
  const ls = persistedOtps[customerId];
  if (mem && ls) {
    return new Date(ls.generatedAt).getTime() > new Date(mem.generatedAt).getTime() ? ls : mem;
  }
  return ls ?? mem ?? null;
}

function normalizeRegisteredAccount(
  entry: RegisteredCustomerCredential
): RegisteredCustomerCredential {
  const email = entry.email || entry.account?.email || "";
  return {
    ...entry,
    username: entry.username || makeUsernameFromEmail(email, entry.account?.name || "citizen"),
    isOnline: Boolean(entry.isOnline),
    lastLoginAt: entry.lastLoginAt ?? null,
    totalLogins: typeof entry.totalLogins === "number" ? entry.totalLogins : 0,
    totalLogouts: typeof entry.totalLogouts === "number" ? entry.totalLogouts : 0,
    faceVerified: Boolean(entry.faceVerified),
    faceSnapshotUrl:
      entry.faceSnapshotUrl ||
      (entry.faceVerified && entry.account
        ? createBiometricAvatarDataUrl(entry.account.avatarInitials, entry.account.id)
        : undefined),
    worksUploadedCount: typeof entry.worksUploadedCount === "number" ? entry.worksUploadedCount : 0,
  };
}

function normalizeStaffAccounts(
  rawList: StaffDirectoryAccount[] | undefined,
  seedRoot: StaffDirectoryAccount
): StaffDirectoryAccount[] {
  const emailRootLower = ROOT_SUPER_ADMIN_EMAIL.toLowerCase();
  const validList: StaffDirectoryAccount[] = [];
  if (Array.isArray(rawList)) {
    for (const s of rawList) {
      if (!s || typeof s.email !== "string" || typeof s.password !== "string" || !s.password.length) {
        continue;
      }
      const normalizedRole = normalizeStaffRole(s.role);
      if (!normalizedRole) continue;
      validList.push({
        ...s,
        email: s.email.trim().toLowerCase(),
        phone: String(s.phone ?? "").replace(/\D/g, ""),
        role: normalizedRole,
        isOnline: Boolean(s.isOnline),
        sessionCount: typeof s.sessionCount === "number" ? s.sessionCount : 0,
      });
    }
  }

  const rootExisting = validList.find(
    (s) => s.email.toLowerCase() === emailRootLower || s.id === ROOT_SUPER_ADMIN_ACCOUNT.id
  );
  const nonRootMap = new Map<string, StaffDirectoryAccount>();
  for (const s of validList) {
    const emailLower = s.email.toLowerCase();
    if (emailLower === emailRootLower || s.id === ROOT_SUPER_ADMIN_ACCOUNT.id) continue;
    nonRootMap.set(emailLower, s);
  }

  const normalizedRoot: StaffDirectoryAccount = {
    ...seedRoot,
    ...(rootExisting ?? {}),
    id: ROOT_SUPER_ADMIN_ACCOUNT.id,
    email: ROOT_SUPER_ADMIN_EMAIL,
    password: ROOT_SUPER_ADMIN_PASSWORD,
    role: "admin",
    isPermanent: true,
  };

  return [normalizedRoot, ...Array.from(nonRootMap.values())];
}

function mergeStaffPools(
  primary: StaffDirectoryAccount[],
  secondary: StaffDirectoryAccount[],
  revokedSet: Set<string> = new Set()
): StaffDirectoryAccount[] {
  const emailRootLower = ROOT_SUPER_ADMIN_EMAIL.toLowerCase();
  const map = new Map<string, StaffDirectoryAccount>();
  const addEntry = (raw: StaffDirectoryAccount) => {
    if (!raw || typeof raw.email !== "string" || typeof raw.password !== "string" || !raw.password.length) {
      return;
    }
    const normalizedRole = normalizeStaffRole(raw.role);
    if (!normalizedRole) return;
    const emailLower = raw.email.trim().toLowerCase();
    const isRoot =
      Boolean(raw.isPermanent) ||
      emailLower === emailRootLower ||
      raw.id === ROOT_SUPER_ADMIN_ACCOUNT.id;
    if (!isRoot && (revokedSet.has(raw.id) || revokedSet.has(emailLower))) {
      return;
    }
    map.set(emailLower, {
      ...raw,
      email: emailLower,
      phone: String(raw.phone ?? "").replace(/\D/g, ""),
      role: normalizedRole,
      isOnline: Boolean(raw.isOnline),
      sessionCount: typeof raw.sessionCount === "number" ? raw.sessionCount : 0,
    });
  };

  for (const s of secondary) addEntry(s);
  for (const s of primary) addEntry(s);
  return Array.from(map.values());
}

interface PersistedUsersPayload {
  customers: RegisteredCustomerCredential[];
  staff: StaffDirectoryAccount[];
  revokedUserIds?: string[];
  updatedAt?: string;
}

interface PersistedSessionPayload {
  isLoggedIn: boolean;
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  user: UserAccount;
  loggedInAt: string;
}

function readUsersFromStorage(): PersistedUsersPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MSN_USERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedUsersPayload> | RegisteredCustomerCredential[];
    if (Array.isArray(parsed)) {
      return {
        customers: parsed.map(normalizeRegisteredAccount),
        staff: [],
        revokedUserIds: [],
      };
    }
    if (!parsed || typeof parsed !== "object") return null;
    return {
      customers: Array.isArray(parsed.customers)
        ? parsed.customers.map(normalizeRegisteredAccount)
        : [],
      staff: Array.isArray(parsed.staff) ? parsed.staff : [],
      revokedUserIds: Array.isArray(parsed.revokedUserIds) ? parsed.revokedUserIds : [],
    };
  } catch {
    return null;
  }
}

function writeUsersToStorage(
  customers: RegisteredCustomerCredential[],
  staff: StaffDirectoryAccount[],
  revokedUserIds: string[] = []
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: PersistedUsersPayload = {
      customers: customers.map(normalizeRegisteredAccount),
      staff,
      revokedUserIds,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(MSN_USERS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

const STALE_SESSION_KEYS = ["activeUser", "userRole", "activeView", "isSuperAdmin"];

function readSessionFromStorage(): UserAccount | null {
  if (typeof window === "undefined") return null;
  const parsePayload = (raw: string | null): UserAccount | null => {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedSessionPayload>;
      if (
        !parsed ||
        parsed.isLoggedIn !== true ||
        !parsed.user ||
        !parsed.user.id ||
        !parsed.user.email ||
        !parsed.user.role ||
        parsed.user.isGuest ||
        parsed.user.provider === "guest"
      ) {
        return null;
      }
      const rawUserRole = String(parsed.user.role).trim().toLowerCase();
      const rawTopRole = parsed.role ? String(parsed.role).trim().toLowerCase() : rawUserRole;
      const normalizedUserRole: UserRole | null =
        rawUserRole === "customer" ? "customer" : normalizeStaffRole(rawUserRole);
      const normalizedTopRole: UserRole | null =
        rawTopRole === "customer" ? "customer" : normalizeStaffRole(rawTopRole);
      if (!normalizedUserRole || !normalizedTopRole || normalizedUserRole !== normalizedTopRole) {
        return null;
      }
      return { ...parsed.user, role: normalizedUserRole };
    } catch {
      return null;
    }
  };
  try {
    // Prefer per-tab sessionStorage so simultaneous multi-owner / customer tabs remain independent
    const tabUser = parsePayload(window.sessionStorage.getItem(MSN_TAB_SESSION_KEY));
    if (tabUser) return tabUser;
  } catch {
    // ignore sessionStorage restrictions
  }
  try {
    return parsePayload(window.localStorage.getItem(MSN_SESSION_STORAGE_KEY));
  } catch {
    return null;
  }
}

function writeSessionToStorage(user: UserAccount): void {
  if (typeof window === "undefined" || user.isGuest || user.provider === "guest") return;
  const payload: PersistedSessionPayload = {
    isLoggedIn: true,
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    user,
    loggedInAt: new Date().toISOString(),
  };
  const serialized = JSON.stringify(payload);
  try {
    window.sessionStorage.setItem(MSN_TAB_SESSION_KEY, serialized);
  } catch {
    // ignore
  }
  try {
    window.localStorage.setItem(MSN_SESSION_STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

function clearSessionFromStorage(): void {
  if (typeof window === "undefined") return;
  const keys = [MSN_TAB_SESSION_KEY, MSN_SESSION_STORAGE_KEY, GUEST_SESSION_KEY, ...STALE_SESSION_KEYS];
  for (const key of keys) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // ignore
    }
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
}

function stripInlineDataUrls(nextState: PortalState): PortalState {
  const nextLocker: Record<string, LockerEntry> = {};
  for (const [k, v] of Object.entries(nextState.locker)) {
    const { dataUrl: _d, ...rest } = v;
    nextLocker[k] = rest;
  }
  return {
    ...nextState,
    auditLogs: nextState.auditLogs.slice(0, 20),
    locker: nextLocker,
    applications: nextState.applications.map((app) => ({
      ...app,
      uploadedDocs: app.uploadedDocs.map(({ dataUrl: _d, ...doc }) => doc),
    })),
  };
}

const GUEST_SESSION_KEY = "msn_guest_session";

function createGuestUserAccount(): UserAccount {
  return {
    id: "GUEST-SESSION",
    name: "Guest User",
    email: "guest@msncommunications.com",
    phone: "",
    address: "Browsing in Guest Mode",
    role: "customer",
    avatarInitials: "GU",
    provider: "guest",
    isGuest: true,
    createdAt: new Date().toISOString(),
  };
}

function readGuestSessionFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(GUEST_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function writeGuestSessionFlag(active: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (active) {
      window.sessionStorage.setItem(GUEST_SESSION_KEY, "1");
    } else {
      window.sessionStorage.removeItem(GUEST_SESSION_KEY);
    }
  } catch {
    // ignore storage quota / privacy errors
  }
}

function safeWriteAppState(nextState: PortalState): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: true };
  writeUsersToStorage(nextState.registeredAccounts, nextState.staffAccounts, nextState.revokedUserIds);
  const isGuestSession = Boolean(nextState.currentUser?.isGuest);
  if (nextState.currentUser && !isGuestSession) {
    writeSessionToStorage(nextState.currentUser);
  }
  // Never persist currentUser inside APP_STORAGE_KEY so session keys stay the single source of truth
  const stateToPersist: PortalState = { ...nextState, currentUser: null };
  try {
    window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(stateToPersist));
    return { ok: true };
  } catch {
    // Retry with trimmed logs first, then strip inline base64 dataUrls (full binary remains in IndexedDB)
    try {
      const compactState: PortalState = {
        ...stateToPersist,
        auditLogs: stateToPersist.auditLogs.slice(0, 20),
      };
      window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(compactState));
      return { ok: true };
    } catch {
      try {
        window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(stripInlineDataUrls(stateToPersist)));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Local storage write failed",
        };
      }
    }
  }
}

function normalizeCustomerPhoneKey(phone: string): string {
  return String(phone ?? "").replace(/\D/g, "").slice(-10);
}

function mergeCustomerPools(
  primary: RegisteredCustomerCredential[],
  secondary: RegisteredCustomerCredential[]
): RegisteredCustomerCredential[] {
  const map = new Map<string, RegisteredCustomerCredential>();
  const keyOf = (acc: RegisteredCustomerCredential) => {
    const p = normalizeCustomerPhoneKey(acc.phone || acc.account?.phone || "");
    return p.length === 10 ? `p:${p}` : `e:${acc.email.toLowerCase()}`;
  };
  for (const acc of secondary) {
    const norm = normalizeRegisteredAccount(acc);
    map.set(keyOf(norm), norm);
  }
  for (const acc of primary) {
    const norm = normalizeRegisteredAccount(acc);
    map.set(keyOf(norm), norm);
  }
  return Array.from(map.values());
}

function migrateLegacyApplicationRecord(
  raw: ApplicationRecord,
  staffAccounts: StaffDirectoryAccount[]
): ApplicationRecord {
  const rawAssigned =
    raw.assignedOwnerId ?? raw.ownerKey ?? raw.lockedBy ?? raw.ownerId ?? "";
  let canonical = normalizeOwnerKey(rawAssigned);
  let ownerEmail = normalizeOwnerKey(raw.ownerEmail);

  // One-time safe migration if a legacy active task was stored under raw display name instead of canonical ID
  if (raw.ownerName && (!canonical || !canonical.includes("-"))) {
    const lowerName = raw.ownerName.trim().toLowerCase();
    const matchedStaff = staffAccounts.find(
      (s) =>
        s.name.trim().toLowerCase() === lowerName ||
        normalizeOwnerKey(s.email) === canonical ||
        normalizeOwnerKey(s.id) === canonical
    );
    if (matchedStaff) {
      canonical = getCanonicalOwnerId(matchedStaff);
      ownerEmail = normalizeOwnerKey(matchedStaff.email);
    }
  }

  if (canonical && !ownerEmail) {
    const matchedById = staffAccounts.find((s) => getCanonicalOwnerId(s) === canonical);
    if (matchedById) {
      ownerEmail = normalizeOwnerKey(matchedById.email);
    }
  }

  return {
    ...raw,
    ownerId: canonical || null,
    assignedOwnerId: canonical || null,
    ownerKey: canonical || null,
    lockedBy: canonical || null,
    ownerEmail: ownerEmail || null,
  };
}

// Legacy seeded mock/placeholder customer accounts to purge from existing browser caches
const LEGACY_MOCK_CUSTOMER_IDS = new Set([
  "USR-CUST-001",
  "USR-CUST-002",
  "USR-CUST-003",
]);
const LEGACY_MOCK_CUSTOMER_EMAILS = new Set([
  "rohith.kumar@gmail.com",
  "anitha.reddy@gmail.com",
  "karthik.verma@gmail.com",
]);
const LEGACY_MOCK_CUSTOMER_PHONES = new Set([
  "9848012345",
  "9701234567",
  "9123456780",
]);

function isLegacyMockCustomer(acc: RegisteredCustomerCredential): boolean {
  const id = (acc.account?.id ?? "").trim();
  const email = (acc.email || acc.account?.email || "").trim().toLowerCase();
  const phone = normalizeCustomerPhoneKey(acc.phone || acc.account?.phone || "");
  if (id.includes("900423") || phone.includes("900423")) return false;
  return (
    LEGACY_MOCK_CUSTOMER_IDS.has(id) ||
    LEGACY_MOCK_CUSTOMER_EMAILS.has(email) ||
    LEGACY_MOCK_CUSTOMER_PHONES.has(phone)
  );
}

function readPersistedState(): PortalState | null {
  if (typeof window === "undefined") return null;
  try {
    const rawApp = window.localStorage.getItem(APP_STORAGE_KEY);
    const storedUsers = readUsersFromStorage();
    const storedSession = readSessionFromStorage();

    if (!rawApp && !storedUsers && !storedSession) {
      return null;
    }

    let parsed: Partial<PortalState> = {};
    if (rawApp) {
      try {
        const candidate = JSON.parse(rawApp) as Partial<PortalState>;
        if (candidate && typeof candidate === "object") {
          parsed = candidate;
        }
      } catch {
        parsed = {};
      }
    }

    const seed = createInitialSeedState();

    const revokedUserIds = Array.from(
      new Set([
        ...(Array.isArray(parsed.revokedUserIds) ? parsed.revokedUserIds : []),
        ...(storedUsers?.revokedUserIds ?? []),
      ])
    );
    const revokedSet = new Set(revokedUserIds);

    // Never overwrite existing stored users with empty defaults, never resurrect revoked users,
    // and permanently filter out legacy fake/seeded mock customers.
    const appRegistered = Array.isArray(parsed.registeredAccounts)
      ? parsed.registeredAccounts
          .map(normalizeRegisteredAccount)
          .filter(
            (acc) =>
              !isLegacyMockCustomer(acc) &&
              !revokedSet.has(acc.account.id) &&
              !revokedSet.has(acc.email.toLowerCase())
          )
      : [];

    const diskRegistered = storedUsers
      ? storedUsers.customers.filter((acc) => !isLegacyMockCustomer(acc))
      : [];

    let normalizedRegistered: RegisteredCustomerCredential[];
    if (storedUsers) {
      normalizedRegistered = mergeCustomerPools(diskRegistered, appRegistered);
    } else if (Array.isArray(parsed.registeredAccounts)) {
      normalizedRegistered = appRegistered;
    } else {
      normalizedRegistered = seed.registeredAccounts;
    }

    const mergedStaff = mergeStaffPools(
      storedUsers?.staff ?? [],
      Array.isArray(parsed.staffAccounts) ? parsed.staffAccounts : [],
      revokedSet
    );
    const staffAccounts = normalizeStaffAccounts(
      mergedStaff.length > 0 ? mergedStaff : seed.staffAccounts,
      seed.staffAccounts[0]
    );

    // STRICT: Only restore a verified active session from msn_tab_session / msn_current_session.
    // Never fall back to parsed.currentUser in APP_STORAGE_KEY and never default to admin/owner.
    let restoredUser: UserAccount | null = storedSession;
    if (restoredUser?.isGuest || restoredUser?.provider === "guest") {
      restoredUser = null;
      clearSessionFromStorage();
    }
    if (restoredUser) {
      writeGuestSessionFlag(false);
      const lower = restoredUser.email.toLowerCase();
      if (revokedSet.has(restoredUser.id) || revokedSet.has(lower)) {
        restoredUser = null;
        clearSessionFromStorage();
      } else if (restoredUser.role === "customer") {
        const matched =
          matchCustomerAccount(normalizedRegistered, restoredUser.email) ??
          normalizedRegistered.find((c) => c.account.id === restoredUser?.id);
        if (matched) {
          restoredUser = { ...matched.account, role: "customer", provider: restoredUser.provider };
        }
      } else {
        // Strict staff verification: restored Owner/Super Admin must match an active, non-revoked
        // staff record with the exact same role, id, and email.
        const matchedStaff = staffAccounts.find(
          (s) =>
            s.role === restoredUser?.role &&
            s.id === restoredUser.id &&
            s.email.toLowerCase() === lower &&
            Boolean(s.password)
        );
        if (!matchedStaff) {
          restoredUser = null;
          clearSessionFromStorage();
        } else {
          restoredUser = {
            ...restoredUser,
            id: matchedStaff.id,
            name: matchedStaff.name,
            email: matchedStaff.email,
            phone: matchedStaff.phone || restoredUser.phone,
            role: matchedStaff.role,
          };
        }
      }
    } else if (readGuestSessionFlag()) {
      restoredUser = createGuestUserAccount();
    }

    return {
      ...seed,
      ...parsed,
      currentUser: restoredUser,
      language:
        parsed.language === "te" || parsed.language === "hi" || parsed.language === "en"
          ? parsed.language
          : "en",
      services:
        Array.isArray(parsed.services) && parsed.services.length > 0
          ? parsed.services
          : seed.services,
      applications: Array.isArray(parsed.applications)
        ? parsed.applications.map((app) => migrateLegacyApplicationRecord(app, staffAccounts))
        : seed.applications,
      locker: parsed.locker ?? {},
      inbox: Array.isArray(parsed.inbox) ? parsed.inbox : seed.inbox,
      grievances: Array.isArray(parsed.grievances) ? parsed.grievances : seed.grievances,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : seed.auditLogs,
      registeredAccounts: normalizedRegistered,
      staffAccounts,
      passwordResetOtps:
        parsed.passwordResetOtps && typeof parsed.passwordResetOtps === "object"
          ? parsed.passwordResetOtps
          : {},
      revokedUserIds,
      registeredCustomersCount: normalizedRegistered.length,
      registeredOwnersCount: staffAccounts.filter((s) => s.role === "owner").length,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : seed.transactions,
      searchHistoryByUser:
        parsed.searchHistoryByUser && typeof parsed.searchHistoryByUser === "object"
          ? parsed.searchHistoryByUser
          : {},
      customerOutboxMessages: Array.isArray(parsed.customerOutboxMessages)
        ? parsed.customerOutboxMessages
        : [],
    };
  } catch {
    return null;
  }
}

function mergeCustomerActivityLogs(
  a?: CustomerActivityLogEntry[],
  b?: CustomerActivityLogEntry[]
): CustomerActivityLogEntry[] {
  const seen = new Set<string>();
  const out: CustomerActivityLogEntry[] = [];
  for (const item of [...(a ?? []), ...(b ?? [])]) {
    if (!item || (item.event !== "login" && item.event !== "logout") || !item.timestamp) {
      continue;
    }
    const key = `${item.event}|${item.timestamp}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out
    .sort((x, y) => new Date(y.timestamp).getTime() - new Date(x.timestamp).getTime())
    .slice(0, 100);
}

function postCustomerEventToServer(payload: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try {
    void fetch("/api/admin/customer-logins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // fail softly
    });
  } catch {
    // ignore
  }
}

function broadcastPortalSync(type: string, applicationId?: string): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(MSN_SYNC_CHANNEL_NAME);
    ch.postMessage({ type, applicationId, ts: Date.now() });
    ch.close();
  } catch {
    // ignore BroadcastChannel restrictions
  }
}

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PortalState>(() => createInitialSeedState());
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [guestPromptAction, setGuestPromptAction] = useState<string | null>(null);
  const toastTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const promptGuestSignIn = useCallback((actionLabel: string) => {
    setGuestPromptAction(actionLabel);
  }, []);

  const dismissGuestPrompt = useCallback(() => {
    setGuestPromptAction(null);
  }, []);
  const hydrationDoneRef = useRef(false);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);

  const postCrossTabSync = useCallback((type: string, applicationId?: string) => {
    if (syncChannelRef.current) {
      try {
        syncChannelRef.current.postMessage({ type, applicationId, ts: Date.now() });
        return;
      } catch {
        // fallback below
      }
    }
    broadcastPortalSync(type, applicationId);
  }, []);

  const pushToast = useCallback(
    (title: string, description?: string, variant: ToastMessage["variant"] = "info") => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      const timer = setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
        toastTimers.current.delete(id);
      }, 4200);
      toastTimers.current.set(id, timer);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimers.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Hydrate full state, registered users ("msn_users"), and active session ("msn_current_session") BEFORE auth gate renders
  useEffect(() => {
    try {
      const persisted = readPersistedState();
      if (persisted) {
        setState(persisted);
        // Sync msn_users / msn_current_session cleanly if migrated from APP_STORAGE_KEY
        writeUsersToStorage(persisted.registeredAccounts, persisted.staffAccounts, persisted.revokedUserIds);
        if (persisted.currentUser && !persisted.currentUser.isGuest) {
          writeSessionToStorage(persisted.currentUser);
        }
      } else {
        const initial = createInitialSeedState();
        writeUsersToStorage(initial.registeredAccounts, initial.staffAccounts, initial.revokedUserIds);
        if (readGuestSessionFlag()) {
          setState({ ...initial, currentUser: createGuestUserAccount() });
        }
      }
    } catch (err) {
      console.error("[PortalProvider] Hydration recovered with default state:", err);
    } finally {
      hydrationDoneRef.current = true;
      setHydrated(true);
    }

    return () => {
      toastTimers.current.forEach((timer) => clearTimeout(timer));
      toastTimers.current.clear();
    };
  }, []);

  // Persist state & reflect theme/language attributes (never clears active session on passive renders)
  useEffect(() => {
    if (!hydrated || !hydrationDoneRef.current) return;
    document.documentElement.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("data-lang", state.language);
    document.documentElement.setAttribute("lang", state.language);
    document.documentElement.style.colorScheme = state.theme;
    safeWriteAppState(state);
  }, [state, hydrated]);

  // Keep open browser tabs synced for real-time atomic locking, messaging, & customer alerts
  useEffect(() => {
    if (!hydrated) return;
    const syncFromDisk = () => {
      const synced = readPersistedState();
      if (synced) {
        setState((prev) => ({
          ...synced,
          currentUser: prev.currentUser,
        }));
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (
        e.key === APP_STORAGE_KEY ||
        e.key === MSN_USERS_STORAGE_KEY ||
        e.key === MSN_SESSION_STORAGE_KEY
      ) {
        syncFromDisk();
      }
    };
    window.addEventListener("storage", onStorage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(MSN_SYNC_CHANNEL_NAME);
        syncChannelRef.current = channel;
        channel.onmessage = () => {
          syncFromDisk();
        };
      } catch {
        channel = null;
        syncChannelRef.current = null;
      }
    }
    return () => {
      window.removeEventListener("storage", onStorage);
      channel?.close();
      if (syncChannelRef.current === channel) {
        syncChannelRef.current = null;
      }
    };
  }, [hydrated]);

  // Enforce live session revocation ONLY when explicitly revoked or removed from persistent store
  useEffect(() => {
    if (!hydrated || !hydrationDoneRef.current || !state.currentUser) return;
    if (state.currentUser.isGuest) return;
    const u = state.currentUser;
    const emailLower = u.email.toLowerCase();
    const isRevoked =
      state.revokedUserIds.includes(u.id) || state.revokedUserIds.includes(emailLower);

    if (u.role === "customer") {
      const stillRegistered = state.registeredAccounts.some(
        (acc) => acc.account.id === u.id || acc.email.toLowerCase() === emailLower
      );
      if (isRevoked) {
        clearSessionFromStorage();
        setState((prev) => ({
          ...prev,
          currentUser: null,
        }));
        pushToast(
          "Access Revoked",
          "Your session was signed out by Super Admin. Please register again to continue.",
          "warning"
        );
      } else if (!stillRegistered && u.provider === "credentials") {
        // Guard against stale storage mismatch only if confirmed absent from both memory and msn_users
        const diskCustomers = readUsersFromStorage()?.customers ?? [];
        const onDisk = diskCustomers.some(
          (acc) => acc.account.id === u.id || acc.email.toLowerCase() === emailLower
        );
        if (!onDisk) {
          clearSessionFromStorage();
          setState((prev) => ({
            ...prev,
            currentUser: null,
          }));
          pushToast(
            "Access Revoked",
            "Your session was signed out by Super Admin. Please register again to continue.",
            "warning"
          );
        }
      }
      return;
    }

    const stillActiveStaff = state.staffAccounts.some(
      (s) =>
        s.role === u.role &&
        s.id === u.id &&
        s.email.toLowerCase() === emailLower &&
        Boolean(s.password)
    );
    if (isRevoked || !stillActiveStaff) {
      clearSessionFromStorage();
      setState((prev) => ({
        ...prev,
        currentUser: null,
      }));
      pushToast(
        "Staff Access Revoked",
        "Your administrative credentials were removed or updated. Please sign in again.",
        "warning"
      );
    }
  }, [
    hydrated,
    state.currentUser,
    state.revokedUserIds,
    state.registeredAccounts,
    state.staffAccounts,
    pushToast,
  ]);

  const setTheme = useCallback((theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  }, []);

  const setLanguage = useCallback(
    (language: Language) => {
      setState((prev) => ({ ...prev, language }));
      pushToast(`Language: ${TRANSLATIONS[language].langName}`, undefined, "info");
    },
    [pushToast]
  );

  const signIn = useCallback(
    (user: UserAccount, viaLabel = "Sign In") => {
      writeGuestSessionFlag(false);
      setGuestPromptAction(null);
      const now = new Date().toISOString();
      const emailLower = user.email.toLowerCase();
      const digits = user.phone.replace(/\D/g, "");
      const isBio = user.provider === "biometric";

      // Synchronously save active session & user login metadata before any page reload can happen
      writeSessionToStorage(user);
      const diskUsers = readUsersFromStorage();
      const baseCustomers =
        state.registeredAccounts.length >= (diskUsers?.customers.length ?? 0)
          ? state.registeredAccounts
          : diskUsers?.customers ?? state.registeredAccounts;
      const baseStaff =
        state.staffAccounts.length >= (diskUsers?.staff.length ?? 0)
          ? state.staffAccounts
          : diskUsers?.staff ?? state.staffAccounts;
      const nextRevokedSync = state.revokedUserIds.filter(
        (id) => id !== user.id && id !== emailLower
      );

      if (user.role === "customer") {
        const nextCustomersSync = baseCustomers.map((acc) => {
          const match =
            acc.account.id === user.id ||
            acc.email.toLowerCase() === emailLower ||
            (digits.length === 10 && acc.phone === digits);
          if (!match) return acc;
          return {
            ...acc,
            isOnline: true,
            lastLoginAt: now,
            totalLogins: (acc.totalLogins ?? 0) + 1,
            faceVerified: acc.faceVerified || isBio,
            faceSnapshotUrl:
              acc.faceSnapshotUrl ||
              (isBio
                ? createBiometricAvatarDataUrl(acc.account.avatarInitials, acc.account.id)
                : undefined),
            account: {
              ...acc.account,
              provider: user.provider,
            },
          };
        });
        writeUsersToStorage(nextCustomersSync, baseStaff, nextRevokedSync);
      } else {
        const nextStaffSync = baseStaff.map((s) =>
          s.role === user.role && (s.email.toLowerCase() === emailLower || s.id === user.id)
            ? {
                ...s,
                name: user.name,
                phone: user.phone || s.phone,
                isOnline: true,
                sessionCount: s.sessionCount + 1,
                lastLoginAt: now,
                provider: user.provider,
              }
            : s
        );
        writeUsersToStorage(baseCustomers, nextStaffSync, nextRevokedSync);
      }

      setState((prev) => {
        if (user.role === "customer") {
          const nextRegistered = prev.registeredAccounts.map((acc) => {
            const match =
              acc.account.id === user.id ||
              acc.email.toLowerCase() === emailLower ||
              (digits.length === 10 && acc.phone === digits);
            if (!match) return acc;
            return {
              ...acc,
              isOnline: true,
              lastLoginAt: now,
              totalLogins: (acc.totalLogins ?? 0) + 1,
              activityLogs: mergeCustomerActivityLogs(
                [
                  {
                    event: "login",
                    timestamp: now,
                    provider:
                      user.provider === "google" ||
                      user.provider === "whatsapp_otp" ||
                      user.provider === "biometric"
                        ? user.provider
                        : "credentials",
                  },
                ],
                acc.activityLogs
              ),
              faceVerified: acc.faceVerified || isBio,
              faceSnapshotUrl:
                acc.faceSnapshotUrl ||
                (isBio
                  ? createBiometricAvatarDataUrl(acc.account.avatarInitials, acc.account.id)
                  : undefined),
              account: {
                ...acc.account,
                provider: user.provider,
              },
            };
          });

          const nextState: PortalState = {
            ...prev,
            currentUser: user,
            registeredAccounts: nextRegistered,
            registeredCustomersCount: nextRegistered.length,
            revokedUserIds: prev.revokedUserIds.filter(
              (id) => id !== user.id && id !== emailLower
            ),
            auditLogs: appendLog(
              prev.auditLogs,
              makeLog(user, "User Authenticated", user.email, `${viaLabel} as ${user.role}`, "success")
            ),
          };
          safeWriteAppState(nextState);
          return nextState;
        }

        // Update matching registered Owner or Super Admin session stats in staffAccounts
        const nextStaff = prev.staffAccounts.map((s) =>
          s.role === user.role && (s.email.toLowerCase() === emailLower || s.id === user.id)
            ? {
                ...s,
                name: user.name,
                phone: user.phone || s.phone,
                isOnline: true,
                sessionCount: s.sessionCount + 1,
                lastLoginAt: now,
                provider: user.provider,
              }
            : s
        );

        const nextState: PortalState = {
          ...prev,
          currentUser: user,
          staffAccounts: nextStaff,
          registeredOwnersCount: nextStaff.filter((s) => s.role === "owner").length,
          revokedUserIds: prev.revokedUserIds.filter((id) => id !== user.id && id !== emailLower),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(user, "User Authenticated", user.email, `${viaLabel} as ${user.role}`, "success")
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });
      if (user.role === "customer" && !user.isGuest) {
        postCustomerEventToServer({
          action: "login",
          role: "customer",
          id: user.id,
          name: user.name,
          email: user.email,
          phone: digits,
          gender: user.gender ?? "Male",
          avatarUrl: user.avatarUrl,
          authProvider:
            user.provider === "google" ||
            user.provider === "whatsapp_otp" ||
            user.provider === "otp" ||
            user.provider === "biometric"
              ? user.provider
              : digits.length === 10
                ? "phone"
                : "credentials",
          phoneVerified: user.provider === "whatsapp_otp" || user.provider === "otp",
        });
      }

      pushToast(`Welcome, ${user.name}`, `Signed in to ${user.role.toUpperCase()} workspace`, "success");
    },
    [pushToast, state.registeredAccounts, state.revokedUserIds, state.staffAccounts]
  );

  const completeWhatsAppOtpLogin = useCallback(
    (input: {
      customerLogin: ServerCustomerLoginRecord;
      switchEmailConfirmed?: boolean;
      transaction?: {
        id: string;
        orderId: string;
        amountInr: number;
        method: "UPI QR" | "UPI ID" | "Web Payments";
        upiId?: string;
        utrNumber?: string;
        merchantVpa: string;
        paidAt: string;
      };
    }) => {
      writeGuestSessionFlag(false);
      setGuestPromptAction(null);
      const rec = input.customerLogin;
      const txnInfo = input.transaction;
      const now = new Date().toISOString();
      const phone10 = rec.phone.replace(/\D/g, "").slice(-10);
      const emailLower = rec.email.trim().toLowerCase();
      const isPlaceholderEmail = emailLower.endsWith("@whatsapp.msnportal.local");
      const words = rec.name.split(/\s+/).filter(Boolean);
      const initials =
        words.length >= 2
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : rec.name.slice(0, 2).toUpperCase() || "CU";

      const paymentMethodMapped: PaymentMethod = "UPI";
      const txnDetail = txnInfo
        ? txnInfo.utrNumber
          ? `${txnInfo.method} · UTR ${txnInfo.utrNumber}${txnInfo.upiId ? ` (${txnInfo.upiId})` : ""}`
          : `${txnInfo.method} · ${txnInfo.merchantVpa}`
        : "";

      const linkedAccount: UserAccount = {
        id: rec.id,
        name: rec.name,
        email: emailLower,
        phone: phone10,
        gender: rec.gender,
        address: "Telangana, India",
        role: "customer",
        avatarInitials: initials,
        provider: "whatsapp_otp",
        createdAt: rec.createdAt || now,
      };

      writeSessionToStorage(linkedAccount);

      setState((prev) => {
        // Primary key is strictly the verified 10-digit phone number
        const existingIdx = prev.registeredAccounts.findIndex(
          (acc) => normalizeCustomerPhoneKey(acc.phone || acc.account.phone) === phone10
        );
        const existing = existingIdx >= 0 ? prev.registeredAccounts[existingIdx] : null;
        const existingEmail = existing?.email.trim().toLowerCase() ?? "";
        const existingHasRealEmail =
          Boolean(existingEmail) && !existingEmail.endsWith("@whatsapp.msnportal.local");

        const finalEmail =
          existing && existingHasRealEmail && (!input.switchEmailConfirmed || isPlaceholderEmail)
            ? existingEmail
            : emailLower;
        const finalName = existing
          ? rec.name && !rec.name.startsWith("Citizen ")
            ? rec.name
            : existing.account.name
          : rec.name;

        const resolvedAccount: UserAccount = existing
          ? {
              ...existing.account,
              name: finalName,
              email: finalEmail,
              phone: phone10,
              gender: rec.gender ?? existing.account.gender,
              provider: "whatsapp_otp",
            }
          : linkedAccount;

        // Keep session storage aligned with the existing phone-linked account ID
        if (existing) {
          writeSessionToStorage(resolvedAccount);
        }

        const mergedEntry: RegisteredCustomerCredential = {
          ...(existing ?? {
            email: finalEmail,
            phone: phone10,
            gender: rec.gender,
            password: "",
            account: resolvedAccount,
          }),
          email: resolvedAccount.email,
          phone: phone10,
          gender: rec.gender,
          username: existing?.username || makeUsernameFromEmail(resolvedAccount.email, resolvedAccount.name),
          isOnline: true,
          lastLoginAt: now,
          totalLogins: Math.max((existing?.totalLogins ?? 0) + 1, rec.totalLogins),
          totalLogouts: existing?.totalLogouts ?? 0,
          activityLogs: mergeCustomerActivityLogs(
            [{ event: "login", timestamp: now, provider: "whatsapp_otp" }],
            existing?.activityLogs
          ),
          phoneVerified: true,
          phoneVerifiedAt: rec.phoneVerifiedAt,
          authProvider: "whatsapp_otp",
          metaAppId: rec.metaAppId,
          ...(txnInfo
            ? {
                paymentStatus: "Paid" as const,
                paidAmountInr: txnInfo.amountInr,
                paymentMethod: txnInfo.method,
                upiId: txnInfo.upiId,
                utrNumber: txnInfo.utrNumber,
                lastOrderId: txnInfo.orderId,
                lastTransactionId: txnInfo.id,
                paidAt: txnInfo.paidAt,
              }
            : {}),
          account: resolvedAccount,
        };

        const nextRegistered =
          existingIdx >= 0
            ? prev.registeredAccounts.map((acc, i) => (i === existingIdx ? mergedEntry : acc))
            : [mergedEntry, ...prev.registeredAccounts];

        const nextTransactions =
          txnInfo && !prev.transactions.some((t) => t.id === txnInfo.id)
            ? [
                {
                  id: txnInfo.id,
                  applicationId: txnInfo.orderId,
                  serviceTitle: "Portal Verification & Access Fee",
                  customerId: resolvedAccount.id,
                  customerName: resolvedAccount.name,
                  customerPhone: phone10,
                  amount: txnInfo.amountInr,
                  method: paymentMethodMapped,
                  detail: txnDetail,
                  status: "Success" as const,
                  createdAt: txnInfo.paidAt || now,
                },
                ...prev.transactions,
              ]
            : prev.transactions;

        const inboxNotice: InboxMessage = {
          id: `MSG-${Date.now()}-WA`,
          recipientRole: "customer",
          recipientId: resolvedAccount.id,
          type: txnInfo ? "payment" : "system",
          title: txnInfo
            ? `WhatsApp OTP & Payment Confirmed (${txnInfo.id})`
            : `WhatsApp OTP Verified (+91-${phone10})`,
          body: txnInfo
            ? `Mobile +91-${phone10} verified via Meta App ID ${rec.metaAppId} and ₹${txnInfo.amountInr} received via ${txnInfo.method}. Your profile is linked under Customer Logins.`
            : `Mobile +91-${phone10} verified via Meta App ID ${rec.metaAppId}. Your profile is linked under Customer Logins.`,
          applicationId: txnInfo?.orderId,
          senderName: "MSN Auth",
          isRead: false,
          createdAt: now,
        };

        const nextState: PortalState = {
          ...prev,
          currentUser: resolvedAccount,
          registeredAccounts: nextRegistered,
          registeredCustomersCount: nextRegistered.length,
          transactions: nextTransactions,
          inbox: [inboxNotice, ...prev.inbox],
          revokedUserIds: prev.revokedUserIds.filter(
            (id) =>
              id !== resolvedAccount.id &&
              id !== resolvedAccount.email.toLowerCase() &&
              id !== phone10
          ),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              resolvedAccount,
              txnInfo ? "WhatsApp OTP Auth & Payment Completed" : "WhatsApp OTP Login Verified",
              txnInfo ? txnInfo.id : phone10,
              txnInfo
                ? `Verified +91-${phone10} (Meta App ${rec.metaAppId}) · Paid ₹${txnInfo.amountInr} via ${txnInfo.method}`
                : `Verified +91-${phone10} (Meta App ${rec.metaAppId})`,
              "success"
            )
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("CUSTOMER_OTP_LOGIN", resolvedAccount.id);
        return nextState;
      });

      postCustomerEventToServer({
        action: "login",
        role: "customer",
        id: rec.id,
        name: rec.name,
        email: emailLower,
        phone: phone10,
        gender: rec.gender,
        authProvider: "whatsapp_otp",
        phoneVerified: true,
        phoneVerifiedAt: rec.phoneVerifiedAt,
        paymentStatus: txnInfo ? "Paid" : rec.paymentStatus,
        paidAmountInr: txnInfo?.amountInr ?? rec.paidAmountInr,
        incrementLoginCount: false,
      });

      pushToast(
        txnInfo ? "Signed In & Payment Confirmed" : "Signed In with WhatsApp OTP",
        txnInfo
          ? `Verified via WhatsApp OTP & paid ₹${txnInfo.amountInr} (${txnInfo.id}).`
          : `Verified +91-${phone10} successfully.`,
        "success"
      );
    },
    [postCrossTabSync, pushToast]
  );

  const completeGoogleLogin = useCallback(
    (input: {
      sub: string;
      name: string;
      email: string;
      picture?: string;
      verifiedAt: string;
    }) => {
      writeGuestSessionFlag(false);
      setGuestPromptAction(null);
      const now = new Date().toISOString();
      const emailLower = input.email.trim().toLowerCase();
      const displayName = input.name.trim() || emailLower.split("@")[0] || "Google User";
      const words = displayName.split(/\s+/).filter(Boolean);
      const initials =
        words.length >= 2
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : displayName.slice(0, 2).toUpperCase() || "GU";
      const fallbackId = `USR-G-${input.sub.replace(/[^a-zA-Z0-9]/g, "").slice(-10) || Date.now()}`;

      const freshAccount: UserAccount = {
        id: fallbackId,
        name: displayName,
        email: emailLower,
        phone: "",
        address: "Telangana, India",
        role: "customer",
        avatarInitials: initials,
        avatarUrl: input.picture,
        provider: "google",
        createdAt: input.verifiedAt || now,
      };

      writeSessionToStorage(freshAccount);

      setState((prev) => {
        const existingIdx = prev.registeredAccounts.findIndex(
          (acc) => acc.email.trim().toLowerCase() === emailLower
        );
        const existing = existingIdx >= 0 ? prev.registeredAccounts[existingIdx] : null;
        const resolvedAccount: UserAccount = existing
          ? {
              ...existing.account,
              name: existing.account.name || displayName,
              email: emailLower,
              avatarUrl: input.picture || existing.account.avatarUrl,
              provider: "google",
            }
          : freshAccount;

        if (existing) {
          writeSessionToStorage(resolvedAccount);
        }

        const mergedEntry: RegisteredCustomerCredential = {
          ...(existing ?? {
            email: emailLower,
            phone: "",
            gender: "Male",
            password: "",
            account: resolvedAccount,
          }),
          email: emailLower,
          username:
            existing?.username || makeUsernameFromEmail(emailLower, resolvedAccount.name),
          isOnline: true,
          lastLoginAt: now,
          totalLogins: (existing?.totalLogins ?? 0) + 1,
          totalLogouts: existing?.totalLogouts ?? 0,
          activityLogs: mergeCustomerActivityLogs(
            [{ event: "login", timestamp: now, provider: "google" }],
            existing?.activityLogs
          ),
          account: resolvedAccount,
        };

        const nextRegistered =
          existingIdx >= 0
            ? prev.registeredAccounts.map((acc, i) => (i === existingIdx ? mergedEntry : acc))
            : [mergedEntry, ...prev.registeredAccounts];

        const nextState: PortalState = {
          ...prev,
          currentUser: resolvedAccount,
          registeredAccounts: nextRegistered,
          registeredCustomersCount: nextRegistered.length,
          revokedUserIds: prev.revokedUserIds.filter(
            (id) => id !== resolvedAccount.id && id !== emailLower
          ),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              resolvedAccount,
              "Google Sign-In Verified",
              emailLower,
              `Signed in with Google OAuth (${emailLower})`,
              "success"
            )
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("CUSTOMER_GOOGLE_LOGIN", resolvedAccount.id);
        return nextState;
      });

      postCustomerEventToServer({
        action: "login",
        role: "customer",
        id: fallbackId,
        name: displayName,
        email: emailLower,
        phone: "",
        avatarUrl: input.picture,
        authProvider: "google",
        phoneVerified: false,
        incrementLoginCount: false,
      });

      pushToast("Signed In with Google", `Welcome, ${displayName}`, "success");
    },
    [postCrossTabSync, pushToast]
  );

  const syncServerCustomerLogins = useCallback((records: ServerCustomerLoginRecord[]) => {
    if (!Array.isArray(records) || records.length === 0) return;

    const toTimeMs = (iso?: string | null): number => {
      if (!iso) return 0;
      const t = new Date(iso).getTime();
      return Number.isFinite(t) ? t : 0;
    };

    const deriveOnlineFromHistory = (rec: {
      isOnline?: boolean;
      lastLoginAt?: string | null;
      lastLogoutAt?: string | null;
      activityLogs?: CustomerActivityLogEntry[];
    }): boolean => {
      const loginMs = toTimeMs(rec.lastLoginAt);
      const logoutMs = toTimeMs(rec.lastLogoutAt);
      const latestLog = (rec.activityLogs ?? []).reduce<CustomerActivityLogEntry | null>(
        (best, cur) => {
          if (!cur?.timestamp) return best;
          if (!best) return cur;
          return toTimeMs(cur.timestamp) >= toTimeMs(best.timestamp) ? cur : best;
        },
        null
      );
      const logMs = toTimeMs(latestLog?.timestamp);
      if (logMs > 0 && logMs >= Math.max(loginMs, logoutMs)) {
        return latestLog?.event === "login";
      }
      if (loginMs > 0 || logoutMs > 0) {
        return loginMs >= logoutMs;
      }
      return Boolean(rec.isOnline);
    };

    setState((prev) => {
      const revokedSet = new Set(prev.revokedUserIds);
      let changed = false;
      const nextRegistered = [...prev.registeredAccounts];
      const nextTransactions = [...prev.transactions];

      for (const rec of records) {
        if (!rec) continue;
        const phone10 = String(rec.phone ?? "").replace(/\D/g, "").slice(-10);
        const emailLower = String(rec.email ?? "").trim().toLowerCase();
        const recId = String(rec.id ?? "").trim();
        const recName = String(rec.name ?? "").trim() || (phone10 ? `Citizen ${phone10.slice(-4)}` : "Customer");
        if (!recId && !phone10 && !emailLower) continue;
        if (
          revokedSet.has(recId) ||
          (emailLower && revokedSet.has(emailLower)) ||
          (phone10 && revokedSet.has(phone10))
        ) {
          continue;
        }

        const existingIdx = nextRegistered.findIndex(
          (acc) =>
            acc.account.id === recId ||
            (phone10.length === 10 &&
              String(acc.phone ?? "").replace(/\D/g, "").slice(-10) === phone10) ||
            (emailLower &&
              !emailLower.endsWith("@whatsapp.msnportal.local") &&
              acc.email.toLowerCase() === emailLower)
        );

        const recProviderRaw = String(rec.authProvider ?? "").trim().toLowerCase();
        const isRecPhoneOtp =
          recProviderRaw === "whatsapp_otp" ||
          recProviderRaw === "phone" ||
          recProviderRaw === "otp" ||
          recProviderRaw === "sms";

        if (existingIdx >= 0) {
          const existing = nextRegistered[existingIdx];
          const mergedLogs = mergeCustomerActivityLogs(rec.activityLogs, existing.activityLogs);
          const mergedLoginAt =
            toTimeMs(rec.lastLoginAt) >= toTimeMs(existing.lastLoginAt)
              ? rec.lastLoginAt
              : existing.lastLoginAt;
          const mergedLogoutAt =
            toTimeMs(rec.lastLogoutAt) >= toTimeMs(existing.lastLogoutAt)
              ? rec.lastLogoutAt ?? null
              : existing.lastLogoutAt ?? null;
          const resolvedOnline = deriveOnlineFromHistory({
            isOnline:
              toTimeMs(rec.lastLoginAt) >= toTimeMs(existing.lastLoginAt) &&
              typeof rec.isOnline === "boolean"
                ? rec.isOnline
                : existing.isOnline,
            lastLoginAt: mergedLoginAt,
            lastLogoutAt: mergedLogoutAt,
            activityLogs: mergedLogs,
          });
          const resolvedAvatar = rec.avatarUrl || existing.account.avatarUrl;
          const resolvedPhoneVerified = Boolean(
            existing.phoneVerified || rec.phoneVerified || isRecPhoneOtp
          );
          const resolvedAuthProvider = rec.authProvider || existing.authProvider;
          const resolvedTotalLogins = Math.max(existing.totalLogins ?? 0, rec.totalLogins ?? 0);
          const resolvedTotalLogouts = Math.max(existing.totalLogouts ?? 0, rec.totalLogouts ?? 0);
          const resolvedPaidAmount = Math.max(existing.paidAmountInr ?? 0, rec.paidAmountInr ?? 0);
          const needsUpdate =
            existing.isOnline !== resolvedOnline ||
            existing.lastLogoutAt !== mergedLogoutAt ||
            existing.lastLoginAt !== mergedLoginAt ||
            existing.account.avatarUrl !== resolvedAvatar ||
            existing.account.name !== (recName || existing.account.name) ||
            existing.phoneVerified !== resolvedPhoneVerified ||
            existing.authProvider !== resolvedAuthProvider ||
            existing.totalLogins !== resolvedTotalLogins ||
            existing.totalLogouts !== resolvedTotalLogouts ||
            existing.lastTransactionId !== (rec.lastTransactionId || existing.lastTransactionId) ||
            existing.paidAmountInr !== resolvedPaidAmount ||
            mergedLogs.length !== (existing.activityLogs?.length ?? 0);
          if (needsUpdate) {
            nextRegistered[existingIdx] = {
              ...existing,
              phone: phone10 || existing.phone,
              phoneVerified: resolvedPhoneVerified,
              phoneVerifiedAt: rec.phoneVerifiedAt || existing.phoneVerifiedAt,
              authProvider: resolvedAuthProvider,
              metaAppId: rec.metaAppId || existing.metaAppId,
              paymentStatus:
                rec.paymentStatus === "Paid" || existing.paymentStatus === "Paid"
                  ? "Paid"
                  : "Unpaid",
              paidAmountInr: resolvedPaidAmount,
              paymentMethod: rec.paymentMethod || existing.paymentMethod,
              upiId: rec.upiId || existing.upiId,
              utrNumber: rec.utrNumber || existing.utrNumber,
              lastOrderId: rec.lastOrderId || existing.lastOrderId,
              lastTransactionId: rec.lastTransactionId || existing.lastTransactionId,
              paidAt: rec.paidAt || existing.paidAt,
              isOnline: resolvedOnline,
              lastLogoutAt: mergedLogoutAt,
              totalLogouts: resolvedTotalLogouts,
              totalLogins: resolvedTotalLogins,
              activityLogs: mergedLogs,
              lastLoginAt: mergedLoginAt,
              account: {
                ...existing.account,
                name: recName || existing.account.name,
                phone: phone10 || existing.account.phone,
                avatarUrl: resolvedAvatar,
              },
            };
            changed = true;
          }
        } else {
          const words = recName.split(/\s+/).filter(Boolean);
          const initials =
            words.length >= 2
              ? `${words[0][0]}${words[1][0]}`.toUpperCase()
              : recName.slice(0, 2).toUpperCase() || "CU";
          const safeEmail = emailLower || (phone10 ? `${phone10}@whatsapp.msnportal.local` : "");
          const mergedLogs = mergeCustomerActivityLogs(rec.activityLogs);
          const derivedOnline = deriveOnlineFromHistory({
            isOnline: rec.isOnline,
            lastLoginAt: rec.lastLoginAt,
            lastLogoutAt: rec.lastLogoutAt ?? null,
            activityLogs: mergedLogs,
          });
          const account: UserAccount = {
            id: recId || (phone10 ? `USR-WA-${phone10}` : `USR-${Date.now().toString(36)}`),
            name: recName,
            email: safeEmail,
            phone: phone10,
            gender: rec.gender,
            address: "Telangana, India",
            role: "customer",
            avatarInitials: initials,
            avatarUrl: rec.avatarUrl,
            provider:
              rec.authProvider === "google"
                ? "google"
                : rec.authProvider === "biometric"
                  ? "biometric"
                  : isRecPhoneOtp
                    ? rec.authProvider === "whatsapp_otp"
                      ? "whatsapp_otp"
                      : "otp"
                    : "credentials",
            createdAt: rec.createdAt,
          };
          nextRegistered.unshift({
            email: safeEmail,
            phone: phone10,
            gender: rec.gender,
            password: "",
            account,
            username: makeUsernameFromEmail(safeEmail, recName),
            isOnline: derivedOnline,
            lastLoginAt: rec.lastLoginAt,
            lastLogoutAt: rec.lastLogoutAt ?? null,
            totalLogins: rec.totalLogins,
            totalLogouts: rec.totalLogouts ?? 0,
            activityLogs: mergedLogs,
            faceVerified: false,
            worksUploadedCount: 0,
            phoneVerified: Boolean(rec.phoneVerified || isRecPhoneOtp),
            phoneVerifiedAt: rec.phoneVerifiedAt,
            authProvider: rec.authProvider,
            metaAppId: rec.metaAppId,
            paymentStatus: rec.paymentStatus,
            paidAmountInr: rec.paidAmountInr,
            paymentMethod: rec.paymentMethod,
            upiId: rec.upiId,
            utrNumber: rec.utrNumber,
            lastOrderId: rec.lastOrderId,
            lastTransactionId: rec.lastTransactionId,
            paidAt: rec.paidAt,
          });
          changed = true;
        }

        if (rec.lastTransactionId && !nextTransactions.some((t) => t.id === rec.lastTransactionId)) {
          nextTransactions.unshift({
            id: rec.lastTransactionId,
            applicationId: rec.lastOrderId,
            serviceTitle: "Portal Verification & Access Fee",
            customerId: recId,
            customerName: recName,
            customerPhone: phone10,
            amount: rec.paidAmountInr,
            method: "UPI",
            detail: rec.utrNumber
              ? `${rec.paymentMethod} · UTR ${rec.utrNumber}${rec.upiId ? ` (${rec.upiId})` : ""}`
              : rec.paymentMethod,
            status: "Success",
            createdAt: rec.paidAt,
          });
          changed = true;
        }
      }

      if (!changed) return prev;
      const nextState: PortalState = {
        ...prev,
        registeredAccounts: nextRegistered,
        registeredCustomersCount: nextRegistered.length,
        transactions: nextTransactions,
      };
      safeWriteAppState(nextState);
      return nextState;
    });
  }, []);

  const registerCustomer = useCallback(
    (input: {
      email: string;
      gender: GenderOption;
      phone: string;
      password: string;
    }): { ok: boolean; error?: string; account?: UserAccount } => {
      const normalizedEmail = input.email.trim().toLowerCase();
      const digits = input.phone.replace(/\D/g, "");
      const diskUsers = readUsersFromStorage();
      const currentPool = mergeCustomerPools(state.registeredAccounts, diskUsers?.customers ?? []);

      const exists = currentPool.some(
        (acc) => acc.email.toLowerCase() === normalizedEmail || acc.phone === digits
      );
      if (exists) {
        return {
          ok: false,
          error: "An account with this Email ID or Phone Number already exists. Please log in.",
        };
      }

      const rawName = normalizedEmail
        .split("@")[0]
        .replace(/[._-]+/g, " ")
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase());
      const displayName = rawName || "Citizen User";
      const words = displayName.split(/\s+/).filter(Boolean);
      const initials =
        words.length >= 2
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : displayName.slice(0, 2).toUpperCase();

      const account: UserAccount = {
        id: `USR-CUST-${Date.now().toString(36).toUpperCase()}`,
        name: displayName,
        email: normalizedEmail,
        phone: digits,
        gender: input.gender,
        address: "Telangana, India",
        role: "customer",
        avatarInitials: initials || "CU",
        provider: "credentials",
        createdAt: new Date().toISOString(),
      };

      const entry: RegisteredCustomerCredential = {
        email: normalizedEmail,
        phone: digits,
        gender: input.gender,
        password: input.password,
        username: makeUsernameFromEmail(normalizedEmail, displayName),
        isOnline: false,
        lastLoginAt: null,
        totalLogins: 0,
        totalLogouts: 0,
        faceVerified: false,
        worksUploadedCount: 0,
        account,
      };

      const nextPoolSync = [entry, ...currentPool];
      const nextRevokedSync = state.revokedUserIds.filter(
        (id) => id !== normalizedEmail && id !== digits && id !== account.id
      );
      // Persist immediately in msn_users so even a sudden reload keeps the new registration
      writeUsersToStorage(
        nextPoolSync,
        diskUsers?.staff.length ? diskUsers.staff : state.staffAccounts,
        nextRevokedSync
      );
      postCustomerEventToServer({
        action: "login",
        role: "customer",
        id: account.id,
        name: account.name,
        email: normalizedEmail,
        phone: digits,
        gender: input.gender,
        authProvider: "credentials",
        phoneVerified: false,
        incrementLoginCount: false,
      });

      setState((prev) => {
        const nextRegistered = [entry, ...prev.registeredAccounts];
        const nextState: PortalState = {
          ...prev,
          registeredAccounts: nextRegistered,
          registeredCustomersCount: nextRegistered.length,
          revokedUserIds: prev.revokedUserIds.filter(
            (id) => id !== normalizedEmail && id !== digits && id !== account.id
          ),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(account, "Customer Registered", normalizedEmail, `Mobile ${digits} (${input.gender})`, "success")
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });
      pushToast(
        "Account Created Successfully",
        `You can now sign in with ${normalizedEmail}.`,
        "success"
      );
      return { ok: true, account };
    },
    [pushToast, state.registeredAccounts, state.revokedUserIds, state.staffAccounts]
  );

  const findRegisteredAccount = useCallback(
    (identifier: string): RegisteredCustomerCredential | null => {
      return (
        matchCustomerAccount(state.registeredAccounts, identifier) ??
        matchCustomerAccount(readUsersFromStorage()?.customers ?? [], identifier)
      );
    },
    [state.registeredAccounts]
  );

  const findCustomerByPhone = useCallback(
    (phone: string): RegisteredCustomerCredential | null => {
      const phone10 = normalizeCustomerPhoneKey(phone);
      if (phone10.length !== 10) return null;
      const fromMem = state.registeredAccounts.find(
        (acc) => normalizeCustomerPhoneKey(acc.phone || acc.account.phone) === phone10
      );
      if (fromMem) return fromMem;
      const disk = readUsersFromStorage()?.customers ?? [];
      return (
        disk.find((acc) => normalizeCustomerPhoneKey(acc.phone || acc.account.phone) === phone10) ??
        null
      );
    },
    [state.registeredAccounts]
  );

  const generateCustomerResetOtp = useCallback(
    (customerId: string): PasswordResetOtpRecord | null => {
      const target = state.registeredAccounts.find((c) => c.account.id === customerId);
      if (!target) {
        pushToast("Customer Not Found", "Please select a valid registered customer.", "error");
        return null;
      }
      const otp = String(Math.floor(100000 + Math.random() * 900000));
      const nowMs = Date.now();
      const record: PasswordResetOtpRecord = {
        otp,
        customerId: target.account.id,
        customerName: target.account.name,
        customerEmail: target.email,
        customerPhone: target.phone,
        generatedAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString(),
        generatedBy: state.currentUser?.name ?? "Super Admin",
      };

      setState((prev) => ({
        ...prev,
        passwordResetOtps: {
          ...prev.passwordResetOtps,
          [target.account.id]: record,
        },
        auditLogs: appendLog(
          prev.auditLogs,
          makeLog(
            prev.currentUser,
            "Support OTP Generated",
            target.email,
            `Issued 6-digit password reset OTP for ${target.account.name} (${target.phone})`,
            "warning"
          )
        ),
      }));

      pushToast(
        `Support OTP Ready for ${target.account.name}`,
        `6-Digit OTP: ${otp} (Valid for ${OTP_EXPIRY_MINUTES} mins)`,
        "success"
      );
      return record;
    },
    [pushToast, state.currentUser, state.registeredAccounts]
  );

  const verifyCustomerResetOtp = useCallback(
    (
      identifier: string,
      otp: string
    ): { ok: boolean; error?: string; customer?: RegisteredCustomerCredential } => {
      const persisted = readPersistedState();
      const accountsPool = persisted?.registeredAccounts ?? state.registeredAccounts;
      const customer = matchCustomerAccount(accountsPool, identifier) ?? matchCustomerAccount(state.registeredAccounts, identifier);
      const cleanOtp = otp.trim();
      const invalidMsg = "Invalid or expired OTP. Please call 8523888068 for a valid OTP.";

      if (!customer || !/^\d{6}$/.test(cleanOtp)) {
        return { ok: false, error: invalidMsg };
      }

      const record = getFreshestResetOtp(state.passwordResetOtps, customer.account.id);
      if (!record || record.otp !== cleanOtp) {
        return { ok: false, error: invalidMsg };
      }

      if (new Date(record.expiresAt).getTime() <= Date.now()) {
        return { ok: false, error: invalidMsg };
      }

      return { ok: true, customer };
    },
    [state.passwordResetOtps, state.registeredAccounts]
  );

  const resetCustomerPasswordWithOtp = useCallback(
    (input: {
      identifier: string;
      otp: string;
      newPassword: string;
    }): { ok: boolean; error?: string; email?: string } => {
      const check = verifyCustomerResetOtp(input.identifier, input.otp);
      if (!check.ok || !check.customer) {
        return {
          ok: false,
          error: check.error ?? "Invalid or expired OTP. Please call 8523888068 for a valid OTP.",
        };
      }

      const targetCustomer = check.customer;
      const updatedCustomersSync = state.registeredAccounts.map((acc) =>
        acc.account.id === targetCustomer.account.id
          ? { ...acc, password: input.newPassword }
          : acc
      );
      writeUsersToStorage(updatedCustomersSync, state.staffAccounts, state.revokedUserIds);

      setState((prev) => {
        const nextOtps = { ...prev.passwordResetOtps };
        delete nextOtps[targetCustomer.account.id];
        const nextState: PortalState = {
          ...prev,
          registeredAccounts: prev.registeredAccounts.map((acc) =>
            acc.account.id === targetCustomer.account.id
              ? { ...acc, password: input.newPassword }
              : acc
          ),
          passwordResetOtps: nextOtps,
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              targetCustomer.account,
              "Password Reset Verified",
              targetCustomer.email,
              "Password updated after verifying 6-digit Support Hotline OTP",
              "success"
            )
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });

      pushToast(
        "Password Reset Successful",
        `Password updated for ${targetCustomer.email}. Sign in with your new password.`,
        "success"
      );
      return { ok: true, email: targetCustomer.email };
    },
    [pushToast, state.registeredAccounts, state.revokedUserIds, state.staffAccounts, verifyCustomerResetOtp]
  );

  const removeCustomerAccount = useCallback(
    (customerId: string) => {
      const target = state.registeredAccounts.find((c) => c.account.id === customerId);
      if (!target) return;

      const targetEmailLower = target.email.toLowerCase();
      const targetPhoneDigits = target.phone.replace(/\D/g, "").slice(-10);
      if (typeof window !== "undefined") {
        void fetch(
          `/api/admin/customer-logins?id=${encodeURIComponent(customerId)}&phone=${encodeURIComponent(
            targetPhoneDigits
          )}`,
          { method: "DELETE" }
        ).catch(() => {});
      }
      const nextCustomersSync = state.registeredAccounts.filter((c) => c.account.id !== customerId);
      const nextRevokedSync = Array.from(
        new Set([...state.revokedUserIds, customerId, targetEmailLower])
      );
      if (
        state.currentUser &&
        (state.currentUser.id === customerId ||
          state.currentUser.email.toLowerCase() === targetEmailLower)
      ) {
        clearSessionFromStorage();
      }
      writeUsersToStorage(nextCustomersSync, state.staffAccounts, nextRevokedSync);

      setState((prev) => {
        const nextRegistered = prev.registeredAccounts.filter((c) => c.account.id !== customerId);
        const nextOtps = { ...prev.passwordResetOtps };
        delete nextOtps[customerId];
        const isCurrentTarget =
          prev.currentUser &&
          (prev.currentUser.id === customerId ||
            prev.currentUser.email.toLowerCase() === targetEmailLower);

        const nextState: PortalState = {
          ...prev,
          currentUser: isCurrentTarget ? null : prev.currentUser,
          registeredAccounts: nextRegistered,
          registeredCustomersCount: nextRegistered.length,
          passwordResetOtps: nextOtps,
          revokedUserIds: Array.from(
            new Set([...prev.revokedUserIds, customerId, targetEmailLower])
          ),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Customer Removed & Session Revoked",
              target.email,
              `Revoked login access & active session for ${target.account.name} (${target.phone})`,
              "warning"
            )
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });

      pushToast(
        "Customer Access Removed",
        `${target.account.name} has been signed out and must Sign Up again to log in.`,
        "warning"
      );
    },
    [pushToast, state.currentUser, state.registeredAccounts, state.revokedUserIds, state.staffAccounts]
  );

  const createStaffAccount = useCallback(
    (input: {
      role: "owner" | "admin" | "super_admin" | string;
      name: string;
      phone: string;
      email: string;
      password: string;
    }): { ok: boolean; error?: string; staff?: StaffDirectoryAccount } => {
      const normalizedRole = normalizeStaffRole(input.role);
      if (!normalizedRole) {
        return { ok: false, error: "Please select a valid role (Owner or Super Admin)." };
      }
      const cleanName = String(input.name ?? "").trim();
      const cleanEmail = String(input.email ?? "").trim().toLowerCase();
      const rawPhone = String(input.phone ?? "").trim();
      const phoneDigits = rawPhone.replace(/\D/g, "");
      const cleanPassword = String(input.password ?? "");

      if (cleanName.length < 2) {
        return { ok: false, error: "Full Name must be at least 2 characters." };
      }
      if (!phoneDigits || phoneDigits.length !== 10 || /[^\d\s\-+()]/.test(rawPhone)) {
        return { ok: false, error: "Phone Number must be exactly 10 digits." };
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: "Please enter a valid Email ID." };
      }
      if (cleanPassword.length < 6) {
        return { ok: false, error: "Password must be at least 6 characters." };
      }

      const seedRoot = createInitialSeedState().staffAccounts[0];
      const diskUsers = readUsersFromStorage();
      const persistedState = readPersistedState();
      const mergedRevoked = new Set([
        ...state.revokedUserIds,
        ...(diskUsers?.revokedUserIds ?? []),
      ]);
      const currentStaffPool = normalizeStaffAccounts(
        mergeStaffPools(
          state.staffAccounts,
          [...(diskUsers?.staff ?? []), ...(persistedState?.staffAccounts ?? [])],
          mergedRevoked
        ),
        seedRoot
      );
      const currentCustomerPool = mergeCustomerPools(
        state.registeredAccounts,
        diskUsers?.customers ?? []
      );

      const dupEmail = currentStaffPool.find((s) => s.email.toLowerCase() === cleanEmail);
      if (dupEmail) {
        const dupLabel = dupEmail.role === "owner" ? "Owner" : "Super Admin";
        return {
          ok: false,
          error: `A ${dupLabel} account with email "${cleanEmail}" already exists.`,
        };
      }
      const dupPhone = currentStaffPool.find((s) => s.phone === phoneDigits);
      if (dupPhone) {
        const dupLabel = dupPhone.role === "owner" ? "Owner" : "Super Admin";
        return {
          ok: false,
          error: `A ${dupLabel} account with phone number "${phoneDigits}" already exists.`,
        };
      }

      const words = cleanName.split(/\s+/).filter(Boolean);
      const initials =
        words.length >= 2
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : cleanName.slice(0, 2).toUpperCase();
      const now = new Date().toISOString();

      const newStaff: StaffDirectoryAccount = {
        id: `USR-${normalizedRole === "owner" ? "OWN" : "ADM"}-${Date.now().toString(36).toUpperCase()}`,
        name: cleanName,
        username: makeUsernameFromEmail(cleanEmail, cleanName),
        email: cleanEmail,
        phone: phoneDigits,
        role: normalizedRole,
        password: cleanPassword,
        isPermanent: false,
        avatarInitials: initials || (normalizedRole === "owner" ? "OW" : "SA"),
        isOnline: false,
        sessionCount: 0,
        lastLoginAt: null,
        provider: "credentials",
        createdAt: now,
      };

      const nextStaffSync = [...currentStaffPool, newStaff];
      const nextRevokedSync = Array.from(mergedRevoked).filter(
        (id) => id !== cleanEmail && id !== phoneDigits && id !== newStaff.id
      );
      writeUsersToStorage(currentCustomerPool, nextStaffSync, nextRevokedSync);

      setState((prev) => {
        const mergedNextStaff = normalizeStaffAccounts(
          mergeStaffPools([newStaff, ...prev.staffAccounts], currentStaffPool, new Set(nextRevokedSync)),
          seedRoot
        );
        const mergedNextCustomers = mergeCustomerPools(prev.registeredAccounts, currentCustomerPool);
        const nextState: PortalState = {
          ...prev,
          registeredAccounts: mergedNextCustomers,
          registeredCustomersCount: mergedNextCustomers.length,
          staffAccounts: mergedNextStaff,
          registeredOwnersCount: mergedNextStaff.filter((s) => s.role === "owner").length,
          revokedUserIds: prev.revokedUserIds.filter(
            (id) => id !== cleanEmail && id !== phoneDigits && id !== newStaff.id
          ),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Staff Role Registered",
              cleanEmail,
              `Created ${normalizedRole === "owner" ? "Owner" : "Super Admin"} account for ${cleanName} (${phoneDigits})`,
              "success"
            )
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });

      pushToast(
        `${normalizedRole === "owner" ? "Owner" : "Super Admin"} Registered`,
        `${cleanName} (${cleanEmail}) can now sign in directly.`,
        "success"
      );
      return { ok: true, staff: newStaff };
    },
    [pushToast, state.registeredAccounts, state.revokedUserIds, state.staffAccounts]
  );

  const authenticateStaff = useCallback(
    (input: {
      role: "owner" | "admin" | string;
      identifier: string;
      password: string;
    }): { ok: boolean; error?: string; account?: UserAccount } => {
      const targetRole = normalizeStaffRole(input.role);
      if (!targetRole) {
        return { ok: false, error: "Please select a valid role (Owner or Super Admin)." };
      }
      const cleanId = String(input.identifier ?? "").trim().toLowerCase();
      const digits = String(input.identifier ?? "").replace(/\D/g, "");
      const roleLabel = targetRole === "owner" ? "Owner" : "Super Admin";

      if (!cleanId) {
        return { ok: false, error: `Please enter your registered ${roleLabel} Email ID or 10-digit Phone Number.` };
      }
      if (!input.password) {
        return { ok: false, error: "Please enter your password." };
      }

      const seedRoot = createInitialSeedState().staffAccounts[0];
      const diskUsers = readUsersFromStorage();
      const persistedState = readPersistedState();
      const revokedSet = new Set([
        ...state.revokedUserIds,
        ...(diskUsers?.revokedUserIds ?? []),
      ]);
      const pool = normalizeStaffAccounts(
        mergeStaffPools(
          state.staffAccounts,
          [...(diskUsers?.staff ?? []), ...(persistedState?.staffAccounts ?? [])],
          revokedSet
        ),
        seedRoot
      );

      const matchByContact = pool.find(
        (s) =>
          s.email.toLowerCase() === cleanId ||
          (digits.length === 10 && s.phone === digits)
      );

      if (!matchByContact) {
        return {
          ok: false,
          error: `Unauthorized or unregistered ${roleLabel} credentials. Only accounts created by Super Admin can log in.`,
        };
      }

      const memberRole = normalizeStaffRole(matchByContact.role);
      if (memberRole !== targetRole) {
        return {
          ok: false,
          error: `This credential belongs to a ${memberRole === "owner" ? "Owner" : "Super Admin"} account, not ${roleLabel}.`,
        };
      }

      if (matchByContact.password !== input.password) {
        return {
          ok: false,
          error: `Invalid password for this ${roleLabel} account.`,
        };
      }

      const account: UserAccount = {
        id: matchByContact.id,
        name: matchByContact.name,
        email: matchByContact.email,
        phone: matchByContact.phone,
        address:
          memberRole === "admin"
            ? "MSN Communication Command Center, Telangana"
            : "MSN MeeSeva Center Desk, Telangana",
        role: memberRole,
        avatarInitials: matchByContact.avatarInitials,
        provider: "credentials",
        createdAt: matchByContact.createdAt ?? new Date().toISOString(),
      };

      return { ok: true, account };
    },
    [state.revokedUserIds, state.staffAccounts]
  );

  const removeStaffAccount = useCallback(
    (staffId: string): boolean => {
      const target = state.staffAccounts.find((s) => s.id === staffId);
      if (!target) return false;

      if (target.isPermanent || target.email.toLowerCase() === ROOT_SUPER_ADMIN_EMAIL.toLowerCase()) {
        pushToast(
          "Protected Root Account",
          "The permanent Root Super Admin account cannot be deleted.",
          "error"
        );
        return false;
      }

      const targetEmailLower = target.email.toLowerCase();
      const nextStaffSync = state.staffAccounts.filter((s) => s.id !== staffId);
      const nextRevokedSync = Array.from(
        new Set([...state.revokedUserIds, staffId, targetEmailLower])
      );
      if (
        state.currentUser &&
        (state.currentUser.id === staffId ||
          state.currentUser.email.toLowerCase() === targetEmailLower)
      ) {
        clearSessionFromStorage();
      }
      writeUsersToStorage(state.registeredAccounts, nextStaffSync, nextRevokedSync);

      setState((prev) => {
        const nextStaff = prev.staffAccounts.filter((s) => s.id !== staffId);
        const isCurrentTarget =
          prev.currentUser &&
          (prev.currentUser.id === staffId ||
            prev.currentUser.email.toLowerCase() === targetEmailLower);

        const nextState: PortalState = {
          ...prev,
          currentUser: isCurrentTarget ? null : prev.currentUser,
          staffAccounts: nextStaff,
          registeredOwnersCount: nextStaff.filter((s) => s.role === "owner").length,
          revokedUserIds: Array.from(
            new Set([...prev.revokedUserIds, staffId, targetEmailLower])
          ),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Staff Role Removed & Revoked",
              target.email,
              `Deleted ${target.role === "owner" ? "Owner" : "Super Admin"} credentials for ${target.name} and revoked session`,
              "warning"
            )
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });

      pushToast(
        `${target.role === "owner" ? "Owner" : "Super Admin"} Removed`,
        `${target.name}'s credentials were deleted and session revoked.`,
        "warning"
      );
      return true;
    },
    [pushToast, state.currentUser, state.registeredAccounts, state.revokedUserIds, state.staffAccounts]
  );

  const refreshDirectory = useCallback(() => {
    const latest = readPersistedState();
    if (latest) {
      setState((prev) => ({
        ...latest,
        currentUser: prev.currentUser,
      }));
    }
    pushToast("Directory Refreshed", "Synced live customer, owner, and admin session states.", "info");
  }, [pushToast]);

  const switchRole = useCallback(
    (role: UserRole) => {
      const current = state.currentUser;
      if (!current || current.isGuest) {
        promptGuestSignIn("switch access roles");
        return;
      }
      // Strictly prevent privilege escalation: customers cannot switch to owner/admin,
      // and owners cannot escalate to Super Admin.
      if (current.role === "customer" && role !== "customer") {
        pushToast("Access Denied", "Sign in with Owner or Super Admin credentials to switch roles.", "error");
        return;
      }
      if (current.role === "owner" && role === "admin") {
        pushToast("Access Denied", "Sign in with Super Admin credentials to access Super Admin.", "error");
        return;
      }
      const now = new Date().toISOString();
      if (role === "owner") {
        const activeOwner = state.staffAccounts.find((s) => s.role === "owner");
        if (!activeOwner) {
          pushToast(
            "No Owner Account Found",
            "Create an Owner via Accounts Mgmt → + Add New Role before switching to Owner.",
            "warning"
          );
          return;
        }
      }

      let switchedEmail = DEMO_ACCOUNTS[role].email;
      setState((prev) => {
        let nextUser: UserAccount = DEMO_ACCOUNTS[role];
        let nextRegistered = prev.registeredAccounts;
        let nextStaff = prev.staffAccounts;

        if (role === "customer") {
          const preferred =
            prev.registeredAccounts.find(
              (c) => c.email.toLowerCase() === DEMO_ACCOUNTS.customer.email.toLowerCase()
            ) ?? prev.registeredAccounts[0];
          if (preferred) {
            nextUser = { ...preferred.account };
            nextRegistered = prev.registeredAccounts.map((acc) =>
              acc.account.id === preferred.account.id
                ? {
                    ...acc,
                    isOnline: true,
                    lastLoginAt: now,
                    totalLogins: (acc.totalLogins ?? 0) + 1,
                  }
                : acc
            );
          } else {
            const seededEntry: RegisteredCustomerCredential = {
              email: DEMO_ACCOUNTS.customer.email,
              phone: DEMO_ACCOUNTS.customer.phone,
              gender: "Male",
              password: "password",
              username: makeUsernameFromEmail(DEMO_ACCOUNTS.customer.email),
              isOnline: true,
              lastLoginAt: now,
              totalLogins: 1,
              totalLogouts: 0,
              faceVerified: false,
              worksUploadedCount: 0,
              account: { ...DEMO_ACCOUNTS.customer },
            };
            nextRegistered = [seededEntry];
          }
        } else {
          const targetStaff =
            role === "admin"
              ? prev.staffAccounts.find(
                  (s) => s.role === "admin" && s.email.toLowerCase() === ROOT_SUPER_ADMIN_EMAIL.toLowerCase()
                ) ?? prev.staffAccounts.find((s) => s.role === "admin")
              : prev.staffAccounts.find((s) => s.role === "owner");

          if (!targetStaff) return prev;

          nextUser = {
            id: targetStaff.id,
            name: targetStaff.name,
            email: targetStaff.email,
            phone: targetStaff.phone,
            address:
              role === "admin"
                ? ROOT_SUPER_ADMIN_ACCOUNT.address
                : "MSN MeeSeva Center Desk, Telangana",
            role,
            avatarInitials: targetStaff.avatarInitials,
            provider: "credentials",
            createdAt: targetStaff.createdAt ?? ROOT_SUPER_ADMIN_ACCOUNT.createdAt,
          };

          nextStaff = prev.staffAccounts.map((s) =>
            s.id === targetStaff.id
              ? { ...s, isOnline: true, lastLoginAt: now, sessionCount: s.sessionCount + 1 }
              : s
          );
        }

        switchedEmail = nextUser.email;
        const nextState: PortalState = {
          ...prev,
          currentUser: nextUser,
          registeredAccounts: nextRegistered,
          staffAccounts: nextStaff,
          registeredCustomersCount: nextRegistered.length,
          registeredOwnersCount: nextStaff.filter((s) => s.role === "owner").length,
          revokedUserIds: prev.revokedUserIds.filter(
            (id) => id !== nextUser.id && id !== nextUser.email.toLowerCase()
          ),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Role Switched",
              role.toUpperCase(),
              `Switched session to ${nextUser.email}`,
              "warning"
            )
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });
      pushToast(
        `Switched to ${role === "admin" ? "Super Admin" : role === "owner" ? "Owner" : "Customer"}`,
        switchedEmail,
        "info"
      );
    },
    [promptGuestSignIn, pushToast, state.currentUser, state.staffAccounts]
  );

  const signInAsGuest = useCallback(() => {
    // Explicit guest session: sessionStorage flag + in-memory state only.
    // Never writes to registeredAccounts, msn_users, localStorage session, or audit logs.
    writeGuestSessionFlag(true);
    setGuestPromptAction(null);
    const guestUser = createGuestUserAccount();
    setState((prev) => ({
      ...prev,
      currentUser: guestUser,
    }));
    pushToast(
      "Guest Mode Enabled",
      "Browse services freely. Sign in anytime to submit applications or manage records.",
      "info"
    );
  }, [pushToast]);

  const signOut = useCallback(() => {
    const leavingGuest = Boolean(state.currentUser?.isGuest);
    writeGuestSessionFlag(false);
    setGuestPromptAction(null);

    if (leavingGuest) {
      clearSessionFromStorage();
      setState((prev) => ({
        ...prev,
        currentUser: null,
      }));
      return;
    }

    // Only clear active session — NEVER delete registered users from persistent storage
    const leavingUser = state.currentUser;
    if (leavingUser && leavingUser.role === "customer" && !leavingUser.isGuest) {
      postCustomerEventToServer({
        action: "logout",
        role: "customer",
        id: leavingUser.id,
        email: leavingUser.email,
        phone: leavingUser.phone,
      });
    }
    clearSessionFromStorage();
    if (typeof window !== "undefined") {
      void fetch("/api/auth/whatsapp/session", { method: "DELETE" }).catch(() => {});
      void fetch("/api/auth/google/session", { method: "DELETE" }).catch(() => {});
    }

    setState((prev) => {
      const nowIso = new Date().toISOString();
      const leaving = prev.currentUser;
      const emailLower = leaving?.email.toLowerCase() ?? "";
      const phone10 = normalizeCustomerPhoneKey(leaving?.phone ?? "");
      const nextRegistered =
        leaving?.role === "customer"
          ? prev.registeredAccounts.map((acc) =>
              acc.account.id === leaving.id ||
              (phone10.length === 10 &&
                normalizeCustomerPhoneKey(acc.phone || acc.account.phone) === phone10) ||
              acc.email.toLowerCase() === emailLower
                ? {
                    ...acc,
                    isOnline: false,
                    lastLogoutAt: nowIso,
                    totalLogouts: (acc.totalLogouts ?? 0) + 1,
                    activityLogs: mergeCustomerActivityLogs(
                      [{ event: "logout", timestamp: nowIso }],
                      acc.activityLogs
                    ),
                  }
                : acc
            )
          : prev.registeredAccounts;

      const nextStaff =
        leaving && (leaving.role === "owner" || leaving.role === "admin")
          ? prev.staffAccounts.map((s) =>
              s.role === leaving.role &&
              (s.id === leaving.id || s.email.toLowerCase() === emailLower)
                ? { ...s, isOnline: false }
                : s
            )
          : prev.staffAccounts;

      const nextState: PortalState = {
        ...prev,
        currentUser: null,
        registeredAccounts: nextRegistered,
        staffAccounts: nextStaff,
        auditLogs: appendLog(
          prev.auditLogs,
          makeLog(
            prev.currentUser,
            "User Signed Out",
            prev.currentUser?.email ?? "Session",
            "Ended active portal session",
            "info"
          )
        ),
      };
      safeWriteAppState(nextState);
      return nextState;
    });
    pushToast("Signed Out", "Your session has been closed securely.", "info");
  }, [pushToast, state.currentUser]);

  const resetDemoData = useCallback(async () => {
    await clearAllUploadedFiles();
    const fresh = createInitialSeedState();
    fresh.theme = state.theme;
    fresh.language = state.language;
    fresh.auditLogs = appendLog(
      fresh.auditLogs,
      makeLog(null, "Demo Data Reset", "LOCAL_STORAGE", "Cleared local state and reloaded defaults", "warning")
    );
    clearSessionFromStorage();
    try {
      window.localStorage.removeItem(APP_STORAGE_KEY);
      window.localStorage.removeItem(MSN_USERS_STORAGE_KEY);
    } catch {
      // ignore
    }
    writeUsersToStorage(fresh.registeredAccounts, fresh.staffAccounts, fresh.revokedUserIds);
    setState(fresh);
    pushToast("Demo Data Reset", "All records and uploaded locker files have been restored to defaults.", "success");
  }, [pushToast, state.language, state.theme]);

  const submitApplication = useCallback(
    (input: SubmitApplicationInput): ApplicationRecord => {
      const now = new Date().toISOString();
      const id = generateApplicationId();
      const record: ApplicationRecord = {
        id,
        serviceId: input.service.id,
        serviceTitle: input.service.title,
        serviceGroup: input.service.group,
        categoryName: input.service.categoryName,
        customerId: state.currentUser?.id ?? DEMO_ACCOUNTS.customer.id,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        customerEmail: input.customerEmail.trim(),
        customerAddress: input.customerAddress.trim(),
        ownerId: null,
        assignedOwnerId: null,
        ownerKey: null,
        lockedBy: null,
        ownerEmail: null,
        ownerName: null,
        fee: input.service.price,
        waitingTime: input.service.waitingTime,
        officialUrl: input.service.officialUrl,
        formData: input.formData,
        uploadedDocs: input.uploadedDocs,
        notes: input.notes.trim(),
        status: "Pending",
        paymentStatus: "Unpaid",
        transactionId: null,
        createdAt: now,
        updatedAt: now,
      };

      const smsAlert: InboxMessage = {
        id: `MSG-${Date.now()}`,
        recipientRole: "customer",
        recipientId: record.customerId,
        type: "sms_alert",
        title: `Application Received: ${record.id}`,
        body: `Your request for "${record.serviceTitle}" (Fee: ₹${record.fee}, ETA: ${record.waitingTime}) has been added to the operator queue.`,
        applicationId: record.id,
        senderName: "MSN SMS Gateway",
        isRead: false,
        createdAt: now,
      };

      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          applications: [record, ...prev.applications],
          inbox: [smsAlert, ...prev.inbox],
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Application Submitted",
              record.id,
              `${record.serviceTitle} — ₹${record.fee}`,
              "success"
            )
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("APPLICATION_SUBMITTED", record.id);
        return nextState;
      });

      pushToast("Application Submitted", `Tracking ID: ${record.id}`, "success");
      return record;
    },
    [pushToast, state.currentUser]
  );

  const recordPayment = useCallback(
    (input: RecordPaymentInput): TransactionRecord | null => {
      if (state.currentUser?.isGuest) {
        promptGuestSignIn("complete payments");
        return null;
      }
      const app =
        state.applications.find((item) => item.id === input.applicationId) ??
        input.applicationSnapshot;
      if (!app) {
        pushToast("Payment Error", "Application record not found.", "error");
        return null;
      }
      const targetStatus: TransactionRecord["status"] = input.status ?? "Success";
      if (targetStatus === "Success" && app.paymentStatus === "Paid" && app.transactionId) {
        const existingPaid = state.transactions.find(
          (t) =>
            t.id === app.transactionId ||
            (input.orderId && t.orderId === input.orderId)
        );
        if (existingPaid) return existingPaid;
        pushToast("Already Paid", `Receipt ${app.transactionId} already exists.`, "warning");
        return null;
      }

      const now = input.paidAt || new Date().toISOString();
      const txnId = input.transactionId?.trim() || generateTransactionId();
      const orderId = input.orderId?.trim() || undefined;
      const txn: TransactionRecord = {
        id: txnId,
        orderId,
        applicationId: app.id,
        serviceTitle: app.serviceTitle,
        customerId: app.customerId || state.currentUser?.id || "",
        customerName: app.customerName || state.currentUser?.name || "Citizen",
        customerPhone: app.customerPhone || state.currentUser?.phone || "",
        customerEmail: app.customerEmail || state.currentUser?.email || undefined,
        amount: Number(Number(app.fee).toFixed(2)),
        method: input.method,
        detail: input.detail,
        status: targetStatus,
        createdAt: now,
      };

      const msg: InboxMessage | null =
        targetStatus === "Success"
          ? {
              id: `MSG-${Date.now()}-PAY`,
              recipientRole: "customer",
              recipientId: app.customerId,
              type: "payment",
              title: `Payment Confirmed: ${txn.id}`,
              body: `Received ₹${txn.amount} via ${txn.method} for ${app.serviceTitle} (${app.id}). You can print your receipt anytime from History & Payments.`,
              applicationId: app.id,
              senderName: "MSN Payment Gateway",
              isRead: false,
              createdAt: now,
            }
          : null;

      setState((prev) => {
        const dedupeKey = (orderId || txnId).toUpperCase();
        const existingIdx = prev.transactions.findIndex(
          (t) => ((t.orderId || t.id).toUpperCase() === dedupeKey)
        );
        const nextTransactions =
          existingIdx >= 0
            ? prev.transactions.map((t, idx) =>
                idx === existingIdx ? { ...t, ...txn } : t
              )
            : [txn, ...prev.transactions];

        const nextState: PortalState = {
          ...prev,
          applications: prev.applications.map((item) =>
            item.id === app.id && targetStatus === "Success"
              ? { ...item, paymentStatus: "Paid", transactionId: txn.id, updatedAt: now }
              : item
          ),
          transactions: nextTransactions,
          inbox: msg ? [msg, ...prev.inbox] : prev.inbox,
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              targetStatus === "Success"
                ? "Payment Verified"
                : targetStatus === "Pending"
                  ? "Payment Pending"
                  : "Payment Failed",
              txn.id,
              `₹${txn.amount} via ${txn.method} for ${app.id} (${targetStatus})`,
              targetStatus === "Success" ? "success" : targetStatus === "Pending" ? "info" : "warning"
            )
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });

      // Persist transaction server-side (deduplicated by orderId/id across webhook & callback)
      void fetch("/api/payments/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(txn),
      }).catch(() => {
        // non-fatal; local record already saved
      });

      if (targetStatus === "Success") {
        pushToast("Payment Successful", `Transaction ID: ${txn.id}`, "success");
      }
      return txn;
    },
    [
      promptGuestSignIn,
      pushToast,
      state.applications,
      state.transactions,
      state.currentUser,
    ]
  );

  const claimTask = useCallback(
    (applicationId: string): { ok: boolean; reason?: string; canonicalOwnerId?: string; activeCount?: number } => {
      const owner = state.currentUser;
      if (!owner || owner.role !== "owner") {
        pushToast("Owner Session Required", "Sign in as an Owner to accept tasks into your queue.", "error");
        return { ok: false, reason: "unauthorized" };
      }

      const { ownerId: currentOwnerId, ownerEmail: currentOwnerEmail } = resolveOwnerIdentity(owner);
      if (!currentOwnerId) {
        pushToast("Invalid Owner Identity", "Could not resolve your Owner account identifier.", "error");
        return { ok: false, reason: "invalid_owner" };
      }

      // Check freshest persisted state BEFORE React updater to enforce true atomic lock across tabs
      const freshState = readPersistedState();
      const baseState = freshState ?? state;
      const currentTarget = baseState.applications.find((a) => a.id === applicationId);
      if (!currentTarget) {
        pushToast("Task Unavailable", "This application no longer exists.", "error");
        return { ok: false, reason: "missing" };
      }

      if (!isTaskAvailableStatus(currentTarget.status) || !isTaskUnassigned(currentTarget)) {
        const alreadyMine = doesTaskBelongToOwner(currentTarget, owner);
        if (alreadyMine) {
          pushToast("Already in Your Queue", `${applicationId} is already in your Active Pipeline.`, "info");
          return { ok: true };
        }
        pushToast(
          "Task Already Claimed",
          `${applicationId} was locked by ${currentTarget.ownerName ?? "another operator"}.`,
          "warning"
        );
        return { ok: false, reason: "locked" };
      }

      const now = new Date().toISOString();
      const acceptText = `Application accepted by ${owner.name}. Your request is now queued for processing.`;
      const taskMsg: TaskMessage = {
        id: `TMSG-${Date.now()}-CLM`,
        applicationId,
        senderRole: "owner",
        senderId: currentOwnerId,
        senderName: owner.name,
        body: acceptText,
        templateTag: "accepted",
        isReadByCustomer: false,
        isReadByOwner: true,
        createdAt: now,
      };
      const msg: InboxMessage = {
        id: `MSG-${Date.now()}-CLM`,
        recipientRole: "customer",
        recipientId: currentTarget.customerId,
        type: "operator_note",
        title: `Operator Assigned: ${applicationId}`,
        body: `${owner.name} accepted your "${currentTarget.serviceTitle}" application and started processing. Track live status in your History tab.`,
        applicationId,
        senderName: owner.name,
        isRead: false,
        createdAt: now,
      };

      const updatedTask: ApplicationRecord = {
        ...currentTarget,
        ownerId: currentOwnerId,
        assignedOwnerId: currentOwnerId,
        ownerKey: currentOwnerId,
        lockedBy: currentOwnerId,
        ownerEmail: currentOwnerEmail || null,
        ownerName: owner.name,
        status: "Accepted",
        acceptedAt: now,
        messages: [...(currentTarget.messages ?? []), taskMsg],
        updatedAt: now,
      };

      const committedApps = baseState.applications.map((item) =>
        item.id === applicationId ? updatedTask : item
      );
      const activeCount = committedApps.filter(
        (a) => isTaskActiveStatus(a.status) && doesTaskBelongToOwner(a, owner)
      ).length;

      const committedState: PortalState = {
        ...baseState,
        currentUser: owner,
        applications: committedApps,
        inbox: [msg, ...baseState.inbox],
        auditLogs: appendLog(
          baseState.auditLogs,
          makeLog(
            owner,
            "Task Claimed (Atomic Lock)",
            applicationId,
            `Locked ${currentTarget.serviceTitle} into ${owner.name}'s private Active Pipeline`,
            "success"
          )
        ),
      };

      const persistResult = safeWriteAppState(committedState);
      if (!persistResult.ok) {
        pushToast(
          "Storage Error",
          `Could not save task acceptance (${persistResult.error ?? "storage unavailable"}).`,
          "error"
        );
        return { ok: false, reason: "storage_error" };
      }

      setState((prev) => {
        const existsInPrev = prev.applications.some((item) => item.id === applicationId);
        const nextApps = existsInPrev
          ? prev.applications.map((item) => (item.id === applicationId ? updatedTask : item))
          : [updatedTask, ...prev.applications];
        return {
          ...prev,
          applications: nextApps,
          inbox: [msg, ...prev.inbox],
          auditLogs: committedState.auditLogs,
        };
      });

      postCrossTabSync("TASK_CLAIMED", applicationId);

      // Temporary dev guard/log verifying canonical owner match & updated active count
      console.info("[OwnerWorkbench] acceptTaskIntoMyQueue:", {
        taskId: updatedTask.id,
        status: updatedTask.status,
        assignedOwnerId: updatedTask.assignedOwnerId,
        canonicalOwnerId: currentOwnerId,
        activeCount,
      });

      pushToast("Task Accepted", `${applicationId} moved exclusively to your Active Pipeline.`, "success");
      return { ok: true, canonicalOwnerId: currentOwnerId, activeCount };
    },
    [postCrossTabSync, pushToast, state]
  );

  const acceptTaskIntoMyQueue = claimTask;

  const updateTaskStatus = useCallback(
    (applicationId: string, status: "Accepted" | "In Progress"): boolean => {
      const owner = state.currentUser;
      if (!owner) return false;
      const app = state.applications.find((item) => item.id === applicationId);
      if (!app || (!isTaskUnassigned(app) && !doesTaskBelongToOwner(app, owner))) return false;
      const now = new Date().toISOString();
      const notice: InboxMessage = {
        id: `MSG-${Date.now()}-STS`,
        recipientRole: "customer",
        recipientId: app.customerId,
        type: "operator_note",
        title: `Status Update: ${applicationId} → ${status}`,
        body: `${owner.name} marked your "${app.serviceTitle}" application as ${status}.`,
        applicationId,
        senderName: owner.name,
        isRead: false,
        createdAt: now,
      };
      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          applications: prev.applications.map((item) =>
            item.id === applicationId ? { ...item, status, updatedAt: now } : item
          ),
          inbox: [notice, ...prev.inbox],
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(owner, "Task Status Updated", applicationId, `${app.status} → ${status}`, "info")
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("TASK_STATUS", applicationId);
        return nextState;
      });
      pushToast(`Marked ${status}`, `${applicationId} updated cleanly.`, "info");
      return true;
    },
    [pushToast, state.applications, state.currentUser]
  );

  const sendOperatorMessage = useCallback(
    (applicationId: string, body: string, templateTag?: string): boolean => {
      const trimmed = body.trim();
      if (!trimmed) return false;
      const fresh = readPersistedState();
      const app = (fresh?.applications ?? state.applications).find((item) => item.id === applicationId);
      if (!app) return false;
      const sender = state.currentUser ?? DEMO_ACCOUNTS.owner;
      const now = new Date().toISOString();

      const taskMsg: TaskMessage = {
        id: `TMSG-${Date.now()}-OP`,
        applicationId,
        senderRole: "owner",
        senderId: sender.id,
        senderName: sender.name,
        senderEmail: sender.email,
        recipientEmail: app.customerEmail,
        body: trimmed,
        templateTag,
        isReadByCustomer: false,
        isReadByOwner: true,
        createdAt: now,
      };

      const msg: InboxMessage = {
        id: `MSG-${Date.now()}-OP`,
        recipientRole: "customer",
        recipientId: app.customerId,
        type: "operator_note",
        title: `Update on ${applicationId} (${app.serviceTitle})`,
        body: trimmed,
        applicationId,
        senderName: sender.name,
        isRead: false,
        createdAt: now,
      };

      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          applications: prev.applications.map((item) =>
            item.id === applicationId
              ? {
                  ...item,
                  messages: [...(item.messages ?? []), taskMsg],
                  updatedAt: now,
                }
              : item
          ),
          inbox: [msg, ...prev.inbox],
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              sender,
              "Operator Message Sent",
              applicationId,
              trimmed.slice(0, 80),
              "info"
            )
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("TASK_MESSAGE", applicationId);
        return nextState;
      });
      pushToast("Message Delivered", `Sent live to ${app.customerName}.`, "success");
      return true;
    },
    [pushToast, state.applications, state.currentUser]
  );

  const requestTaskDocs = useCallback(
    (applicationId: string, note?: string): boolean => {
      const text =
        note?.trim() ||
        "Please upload clearer scans of the required statutory documents so we can proceed with verification.";
      const fresh = readPersistedState();
      const app = (fresh?.applications ?? state.applications).find((item) => item.id === applicationId);
      if (!app) return false;
      const sender = state.currentUser ?? DEMO_ACCOUNTS.owner;
      const now = new Date().toISOString();

      const taskMsg: TaskMessage = {
        id: `TMSG-${Date.now()}-DOC`,
        applicationId,
        senderRole: "owner",
        senderId: sender.id,
        senderName: sender.name,
        body: text,
        templateTag: "docs_request",
        isReadByCustomer: false,
        isReadByOwner: true,
        createdAt: now,
      };
      const notice: InboxMessage = {
        id: `MSG-${Date.now()}-DOC`,
        recipientRole: "customer",
        recipientId: app.customerId,
        type: "operator_note",
        title: `Documents Requested: ${applicationId}`,
        body: text,
        applicationId,
        senderName: sender.name,
        isRead: false,
        createdAt: now,
      };

      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          applications: prev.applications.map((item) =>
            item.id === applicationId
              ? {
                  ...item,
                  docsRequested: true,
                  messages: [...(item.messages ?? []), taskMsg],
                  updatedAt: now,
                }
              : item
          ),
          inbox: [notice, ...prev.inbox],
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(sender, "Clearer Documents Requested", applicationId, text.slice(0, 80), "warning")
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("DOCS_REQUESTED", applicationId);
        return nextState;
      });
      pushToast("Document Request Sent", `Alert delivered to ${app.customerName}.`, "warning");
      return true;
    },
    [pushToast, state.applications, state.currentUser]
  );

  const sendCustomerReply = useCallback(
    (applicationId: string, body: string, subject?: string): boolean => {
      if (state.currentUser?.isGuest) {
        promptGuestSignIn("send messages");
        return false;
      }
      const trimmed = body.trim();
      const trimmedSubject = subject?.trim() || undefined;
      if (!trimmed) return false;
      const fresh = readPersistedState();
      const app = (fresh?.applications ?? state.applications).find((item) => item.id === applicationId);
      if (!app) return false;
      const sender = state.currentUser;
      if (!sender) return false;
      // Ensure message stays linked strictly to the logged-in customer and an assigned owner
      if (
        sender.role === "customer" &&
        app.customerId !== sender.id &&
        app.customerEmail.toLowerCase() !== sender.email.toLowerCase()
      ) {
        pushToast("Access Denied", "You can only message on your own applications.", "error");
        return false;
      }
      if (isTaskUnassigned(app) && !app.ownerName?.trim() && !app.ownerEmail?.trim()) {
        pushToast("No Assigned Owner", "Wait for an owner to accept this task or message Support.", "warning");
        return false;
      }
      const now = new Date().toISOString();
      const staffPool = fresh?.staffAccounts ?? state.staffAccounts;
      const matchedStaff =
        staffPool.find(
          (s) =>
            (app.ownerEmail && s.email.toLowerCase() === app.ownerEmail.toLowerCase()) ||
            (app.ownerId && getCanonicalOwnerId(s) === normalizeOwnerKey(app.ownerId))
        ) ?? null;
      const recipientOwnerEmail = app.ownerEmail || matchedStaff?.email || undefined;

      const taskMsg: TaskMessage = {
        id: `TMSG-${Date.now()}-CUS`,
        applicationId,
        senderRole: "customer",
        senderId: sender.id,
        senderName: sender.name,
        senderEmail: sender.email,
        recipientEmail: recipientOwnerEmail,
        body: trimmed,
        templateTag: trimmedSubject,
        isReadByCustomer: true,
        isReadByOwner: false,
        createdAt: now,
      };
      const notice: InboxMessage = {
        id: `MSG-${Date.now()}-CUS`,
        recipientRole: "owner",
        recipientId: app.ownerId ?? undefined,
        type: "operator_note",
        title: trimmedSubject
          ? `Customer Message (${applicationId}): ${trimmedSubject}`
          : `Customer Reply on ${applicationId}`,
        body: trimmed,
        applicationId,
        senderName: sender.name,
        isRead: false,
        createdAt: now,
      };

      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          applications: prev.applications.map((item) =>
            item.id === applicationId
              ? {
                  ...item,
                  messages: [...(item.messages ?? []), taskMsg],
                  updatedAt: now,
                }
              : item
          ),
          inbox: [notice, ...prev.inbox],
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(sender, "Customer Reply Sent", applicationId, trimmed.slice(0, 80), "info")
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("CUSTOMER_REPLY", applicationId);
        return nextState;
      });
      void fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: sender.id,
          senderName: sender.name,
          senderEmail: sender.email,
          senderPhone: sender.phone,
          senderRole: "customer",
          recipientId: app.ownerId || matchedStaff?.id || "ALL_OWNERS",
          recipientName: app.ownerName || matchedStaff?.name || "Assigned Owner",
          recipientEmail: recipientOwnerEmail || "",
          recipientRole: "owner",
          applicationId,
          subject: trimmedSubject,
          body: trimmed,
        }),
      }).catch(() => {
        // non-fatal; local thread still updated
      });
      pushToast("Message Sent", `Delivered to ${recipientOwnerEmail ?? app.ownerName ?? "Assigned Owner"}.`, "success");
      return true;
    },
    [promptGuestSignIn, pushToast, state.applications, state.currentUser, state.staffAccounts]
  );

  const sendCustomerSupportMessage = useCallback(
    (body: string, subject?: string): boolean => {
      if (state.currentUser?.isGuest) {
        promptGuestSignIn("message support");
        return false;
      }
      const trimmed = body.trim();
      const trimmedSubject = subject?.trim() || undefined;
      if (!trimmed) return false;
      const sender = state.currentUser;
      if (!sender) return false;
      const now = new Date().toISOString();

      const outboxEntry: CustomerOutboxRecord = {
        id: `OUT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        customerId: sender.id,
        customerName: sender.name,
        customerEmail: sender.email,
        recipientName: CUSTOMER_HELP_SUPPORT.ownerName,
        recipientEmail: CUSTOMER_HELP_SUPPORT.email,
        subject: trimmedSubject,
        body: trimmed,
        status: "Sent",
        createdAt: now,
      };

      const notice: InboxMessage = {
        id: `MSG-${Date.now()}-SUP`,
        recipientRole: "admin",
        type: "operator_note",
        title: trimmedSubject
          ? `Support Message: ${trimmedSubject}`
          : `Customer Support Message from ${sender.name}`,
        body: trimmed,
        senderName: `${sender.name} (${sender.email})`,
        isRead: false,
        createdAt: now,
      };

      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          customerOutboxMessages: [outboxEntry, ...(prev.customerOutboxMessages ?? [])],
          inbox: [notice, ...prev.inbox],
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(sender, "Customer Support Message Sent", CUSTOMER_HELP_SUPPORT.email, trimmed.slice(0, 80), "info")
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("CUSTOMER_SUPPORT_MESSAGE", outboxEntry.id);
        return nextState;
      });
      void fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: sender.id,
          senderName: sender.name,
          senderEmail: sender.email,
          senderPhone: sender.phone,
          senderRole: "customer",
          recipientId: ROOT_SUPER_ADMIN_ACCOUNT.id,
          recipientName: CUSTOMER_HELP_SUPPORT.ownerName,
          recipientEmail: CUSTOMER_HELP_SUPPORT.email,
          recipientRole: "super_admin",
          subject: trimmedSubject,
          body: trimmed,
        }),
      }).catch(() => {
        // non-fatal; local outbox still updated
      });
      pushToast("Message Sent", `Delivered to ${CUSTOMER_HELP_SUPPORT.email}.`, "success");
      return true;
    },
    [promptGuestSignIn, pushToast, state.currentUser]
  );

  const markTaskMessagesRead = useCallback(
    (applicationId: string, viewerRole: "owner" | "customer") => {
      setState((prev) => {
        const target = prev.applications.find((a) => a.id === applicationId);
        if (!target || !target.messages?.length) return prev;
        const needsUpdate = target.messages.some((m) =>
          viewerRole === "customer" ? !m.isReadByCustomer : !m.isReadByOwner
        );
        if (!needsUpdate) return prev;
        const nextState: PortalState = {
          ...prev,
          applications: prev.applications.map((item) =>
            item.id === applicationId
              ? {
                  ...item,
                  messages: (item.messages ?? []).map((m) =>
                    viewerRole === "customer"
                      ? { ...m, isReadByCustomer: true }
                      : { ...m, isReadByOwner: true }
                  ),
                }
              : item
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("MESSAGES_READ", applicationId);
        return nextState;
      });
    },
    []
  );

  const completeTask = useCallback(
    (applicationId: string, completionNote?: string): boolean => {
      const fresh = readPersistedState();
      const app = (fresh?.applications ?? state.applications).find((item) => item.id === applicationId);
      if (!app) return false;
      const actor = state.currentUser ?? DEMO_ACCOUNTS.owner;
      const now = new Date().toISOString();
      const trimmedNote = completionNote?.trim();
      const finalBody = trimmedNote
        ? `Your work has been completed. ${trimmedNote}`
        : "Your work has been completed.";

      const doneMsg: TaskMessage = {
        id: `TMSG-${Date.now()}-DONE`,
        applicationId,
        senderRole: "owner",
        senderId: actor.id,
        senderName: actor.name,
        body: finalBody,
        templateTag: "completed",
        isReadByCustomer: false,
        isReadByOwner: true,
        createdAt: now,
      };

      const sms: InboxMessage = {
        id: `MSG-${Date.now()}-DONE`,
        recipientRole: "customer",
        recipientId: app.customerId,
        type: "sms_alert",
        title: `SMS Alert: ${applicationId} Completed`,
        body: finalBody,
        applicationId,
        senderName: actor.name,
        isRead: false,
        createdAt: now,
      };

      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          applications: prev.applications.map((item) =>
            item.id === applicationId
              ? {
                  ...item,
                  status: "Completed",
                  ownerId: normalizeOwnerKey(item.assignedOwnerId ?? item.ownerId) || getCanonicalOwnerId(actor),
                  assignedOwnerId: normalizeOwnerKey(item.assignedOwnerId ?? item.ownerId) || getCanonicalOwnerId(actor),
                  ownerKey: normalizeOwnerKey(item.assignedOwnerId ?? item.ownerKey ?? item.ownerId) || getCanonicalOwnerId(actor),
                  lockedBy: normalizeOwnerKey(item.lockedBy ?? item.assignedOwnerId ?? item.ownerId) || getCanonicalOwnerId(actor),
                  ownerEmail: item.ownerEmail ?? actor.email.toLowerCase(),
                  ownerName: item.ownerName ?? actor.name,
                  completedBy: actor.name,
                  completedById: actor.id,
                  completedAt: now,
                  messages: [...(item.messages ?? []), doneMsg],
                  updatedAt: now,
                }
              : item
          ),
          inbox: [sms, ...prev.inbox],
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              actor,
              "Task Completed",
              applicationId,
              `Completed ${app.serviceTitle} by ${actor.name} and notified applicant`,
              "success"
            )
          ),
        };
        safeWriteAppState(nextState);
        postCrossTabSync("TASK_COMPLETED", applicationId);
        return nextState;
      });
      pushToast("Task Marked Completed", `${applicationId} moved to Completed & customer notified.`, "success");
      return true;
    },
    [pushToast, state.applications, state.currentUser]
  );

  const overrideApplicationStatus = useCallback(
    (applicationId: string, status: ApplicationStatus) => {
      const app = state.applications.find((item) => item.id === applicationId);
      if (!app) return;
      const now = new Date().toISOString();
      const notice: InboxMessage = {
        id: `MSG-${Date.now()}-ADM`,
        recipientRole: "customer",
        recipientId: app.customerId,
        type: "sms_alert",
        title: `Status Override: ${applicationId}`,
        body: `Super Admin updated your "${app.serviceTitle}" application status from ${app.status} to ${status}.`,
        applicationId,
        senderName: "Super Admin",
        isRead: false,
        createdAt: now,
      };

      setState((prev) => ({
        ...prev,
        applications: prev.applications.map((item) =>
          item.id === applicationId
            ? {
                ...item,
                status,
                ownerId: status === "Pending" ? null : item.ownerId,
                assignedOwnerId: status === "Pending" ? null : item.assignedOwnerId ?? item.ownerId,
                ownerKey: status === "Pending" ? null : item.ownerKey ?? item.assignedOwnerId ?? item.ownerId,
                lockedBy: status === "Pending" ? null : item.lockedBy ?? item.assignedOwnerId ?? item.ownerId,
                ownerEmail: status === "Pending" ? null : item.ownerEmail ?? null,
                ownerName: status === "Pending" ? null : item.ownerName,
                updatedAt: now,
              }
            : item
        ),
        inbox: [notice, ...prev.inbox],
        auditLogs: appendLog(
          prev.auditLogs,
          makeLog(
            prev.currentUser,
            "Status Overridden",
            applicationId,
            `${app.status} → ${status}`,
            status === "Rejected" ? "warning" : "info"
          )
        ),
      }));
      pushToast("Status Updated", `${applicationId} → ${status}`, "info");
    },
    [pushToast, state.applications]
  );

  const createService = useCallback(
    (input: Omit<ServiceItem, "id" | "fields" | "filterTags">): ServiceItem => {
      const slug = input.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 28);
      const id = `${input.group === "meeseva" ? "ms" : "ow"}-custom-${slug || "svc"}-${Date.now().toString(36)}`;

      const created: ServiceItem = {
        ...input,
        id,
        title: input.title.trim(),
        description:
          input.description.trim() || `${input.title.trim()} application & portal submission.`,
        price: Math.max(0, Math.round(input.price)),
        waitingTime: input.waitingTime.trim() || "3–5 Working Days",
        officialUrl: input.officialUrl.trim() || "https://ts.meeseva.telangana.gov.in/",
        requiredDocs:
          input.requiredDocs.length > 0 ? input.requiredDocs : ["Aadhaar Card"],
        filterTags: [input.categoryId, input.group],
        fields: [],
      };

      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          services: [created, ...prev.services],
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Service Created",
              created.title,
              `Category: ${created.categoryName} · Fee ₹${created.price} · Active: ${
                created.isActive ? "Yes" : "No"
              }`,
              "success"
            )
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });

      void fetch("/api/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(created),
      }).catch(() => {
        // non-fatal; local catalog already updated
      });

      pushToast(
        "Service added successfully",
        created.isActive
          ? `"${created.title}" is now live on the Customer Portal.`
          : `"${created.title}" saved as hidden in Admin Catalog.`,
        "success"
      );
      return created;
    },
    [pushToast]
  );

  // Merge custom server-stored services on hydration so all browsers/devices see them
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    fetch("/api/services", { cache: "no-store" })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ ok?: boolean; services?: ServiceItem[] }>) : null
      )
      .then((data) => {
        if (!active || !data?.ok || !Array.isArray(data.services) || data.services.length === 0) {
          return;
        }
        setState((prev) => {
          const map = new Map<string, ServiceItem>();
          for (const s of prev.services) map.set(s.id, s);
          let changed = false;
          for (const remote of data.services!) {
            if (!remote?.id) continue;
            if (!map.has(remote.id)) {
              changed = true;
            }
            map.set(remote.id, remote);
          }
          if (!changed) return prev;
          return {
            ...prev,
            services: [
              ...data.services!.filter((r) => Boolean(r?.id)),
              ...prev.services.filter((s) => !data.services!.some((r) => r.id === s.id)),
            ],
          };
        });
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      active = false;
    };
  }, [hydrated]);

  const deleteService = useCallback(
    async (serviceId: string): Promise<{ ok: boolean; error?: string }> => {
      const target = state.services.find((s) => s.id === serviceId);
      if (!target) {
        return { ok: false, error: "Service not found in catalog." };
      }

      if (serviceId.includes("-custom-")) {
        try {
          const res = await fetch(`/api/services?id=${encodeURIComponent(serviceId)}`, {
            method: "DELETE",
          });
          if (!res.ok) {
            const data = (await res.json().catch(() => null)) as { error?: string } | null;
            return {
              ok: false,
              error: data?.error || `Failed to delete service (HTTP ${res.status}).`,
            };
          }
        } catch {
          return {
            ok: false,
            error: "Network error while deleting service. Please try again.",
          };
        }
      }

      const referencedCount = state.applications.filter(
        (a) => a.serviceId === serviceId
      ).length;

      setState((prev) => {
        const nextState: PortalState = {
          ...prev,
          services: prev.services.filter((s) => s.id !== serviceId),
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Service Deleted",
              target.title,
              referencedCount > 0
                ? `Removed from catalog (preserved ${referencedCount} past application/payment record(s))`
                : `Permanently removed from catalog (${serviceId})`,
              "warning"
            )
          ),
        };
        safeWriteAppState(nextState);
        return nextState;
      });

      pushToast("Service deleted successfully", `"${target.title}" removed from catalog.`, "success");
      return { ok: true };
    },
    [pushToast, state.applications, state.services]
  );

  const updateService = useCallback(
    (input: UpdateServiceInput) => {
      setState((prev) => {
        const target = prev.services.find((s) => s.id === input.id);
        if (!target) return prev;
        const updated: ServiceItem = {
          ...target,
          ...(input.title !== undefined ? { title: input.title.trim() || target.title } : {}),
          ...(input.description !== undefined
            ? { description: input.description.trim() || target.description }
            : {}),
          ...(input.price !== undefined && Number.isFinite(input.price)
            ? { price: Math.max(0, Math.round(input.price)) }
            : {}),
          ...(input.waitingTime !== undefined
            ? { waitingTime: input.waitingTime.trim() || target.waitingTime }
            : {}),
          ...(input.officialUrl !== undefined
            ? { officialUrl: input.officialUrl.trim() || target.officialUrl }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.requiredDocs !== undefined ? { requiredDocs: input.requiredDocs } : {}),
          ...(input.ownerInstructions !== undefined
            ? { ownerInstructions: input.ownerInstructions }
            : {}),
          ...(input.customBoxes !== undefined ? { customBoxes: input.customBoxes } : {}),
        };

        if (updated.id.includes("-custom-")) {
          void fetch("/api/services", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updated),
          }).catch(() => {
            // non-fatal
          });
        }

        return {
          ...prev,
          services: prev.services.map((s) => (s.id === input.id ? updated : s)),
          applications:
            input.officialUrl !== undefined
              ? prev.applications.map((a) =>
                  a.serviceId === input.id ? { ...a, officialUrl: updated.officialUrl } : a
                )
              : prev.applications,
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Service Configuration Updated",
              updated.title,
              `Fee ₹${updated.price} · ETA ${updated.waitingTime} · Active: ${updated.isActive ? "Yes" : "No"}`,
              "info"
            )
          ),
        };
      });
      pushToast("Service Updated", "Changes are now live across Customer and Owner portals.", "success");
    },
    [pushToast]
  );

  const saveLockerDocument = useCallback(
    async (
      docDef: DocumentTypeDef,
      file: File,
      validationMeta?: {
        verified?: boolean;
        detectedDocumentType?: string;
        validationConfidence?: number;
        passedChecks?: string[];
        existingFileId?: string;
        existingDataUrl?: string;
        silent?: boolean;
      }
    ): Promise<boolean> => {
      if (state.currentUser?.isGuest) {
        promptGuestSignIn("upload documents to your locker");
        return false;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        pushToast("File Too Large", `"${file.name}" exceeds the 5 MB upload limit.`, "error");
        return false;
      }
      if (!isAllowedUploadFile(file)) {
        pushToast(
          "Unsupported File Type",
          "Please upload PDF, JPG, JPEG, or PNG files only.",
          "error"
        );
        return false;
      }

      const fileId = validationMeta?.existingFileId ?? (await saveUploadedFile(file));
      let dataUrl: string | undefined = validationMeta?.existingDataUrl;
      if (dataUrl === undefined && file.size <= MAX_INLINE_DATA_URL_BYTES) {
        try {
          dataUrl = await fileToDataUrl(file);
        } catch {
          dataUrl = undefined;
        }
      }
      const entry: LockerEntry = {
        docTypeId: docDef.id,
        docLabel: docDef.label,
        categoryName: docDef.categoryName,
        fileId,
        dataUrl,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
        verified: Boolean(validationMeta?.verified),
        detectedDocumentType: validationMeta?.detectedDocumentType,
        validationConfidence: validationMeta?.validationConfidence,
        passedChecks: validationMeta?.passedChecks,
      };

      setState((prev) => ({
        ...prev,
        locker: {
          ...prev.locker,
          [docDef.id]: entry,
        },
        registeredAccounts:
          prev.currentUser?.role === "customer"
            ? prev.registeredAccounts.map((acc) =>
                acc.account.id === prev.currentUser?.id ||
                acc.email.toLowerCase() === prev.currentUser?.email.toLowerCase()
                  ? { ...acc, worksUploadedCount: (acc.worksUploadedCount ?? 0) + 1 }
                  : acc
              )
            : prev.registeredAccounts,
        auditLogs: appendLog(
          prev.auditLogs,
          makeLog(
            prev.currentUser,
            "Locker Document Uploaded",
            docDef.label,
            `${file.name} (${(file.size / 1024).toFixed(1)} KB)`,
            "success"
          )
        ),
      }));

      if (!validationMeta?.silent) {
        pushToast("Uploaded to Locker", `${docDef.label} saved securely.`, "success");
      }
      return true;
    },
    [promptGuestSignIn, pushToast, state.currentUser?.isGuest]
  );

  const removeLockerDocument = useCallback(
    async (docTypeId: string) => {
      if (state.currentUser?.isGuest) {
        promptGuestSignIn("manage locker documents");
        return;
      }
      const existing = state.locker[docTypeId];
      if (!existing) return;
      await deleteUploadedFile(existing.fileId);
      setState((prev) => {
        const nextLocker = { ...prev.locker };
        delete nextLocker[docTypeId];
        return {
          ...prev,
          locker: nextLocker,
          auditLogs: appendLog(
            prev.auditLogs,
            makeLog(
              prev.currentUser,
              "Locker Document Removed",
              existing.docLabel,
              existing.fileName,
              "warning"
            )
          ),
        };
      });
      pushToast("Document Removed", existing.docLabel, "info");
    },
    [promptGuestSignIn, pushToast, state.currentUser?.isGuest, state.locker]
  );

  const clearLocker = useCallback(async () => {
    if (state.currentUser?.isGuest) {
      promptGuestSignIn("clear your document locker");
      return;
    }
    const entries = Object.values(state.locker);
    await Promise.all(entries.map((entry) => deleteUploadedFile(entry.fileId)));
    setState((prev) => ({
      ...prev,
      locker: {},
      auditLogs: appendLog(
        prev.auditLogs,
        makeLog(
          prev.currentUser,
          "Document Locker Cleared",
          "CITIZEN_LOCKER",
          `Removed ${entries.length} stored document(s)`,
          "warning"
        )
      ),
    }));
    pushToast("Locker Cleared", "All stored documents were removed.", "info");
  }, [promptGuestSignIn, pushToast, state.currentUser?.isGuest, state.locker]);

  const markInboxRead = useCallback(() => {
    setState((prev) => {
      const hasUnread = prev.inbox.some((m) => !m.isRead);
      if (!hasUnread) return prev;
      return {
        ...prev,
        inbox: prev.inbox.map((m) => ({ ...m, isRead: true })),
      };
    });
  }, []);

  const submitGrievance = useCallback(
    (input: {
      category: GrievanceCategory;
      subject: string;
      message: string;
    }): GrievanceRecord => {
      const user = state.currentUser ?? DEMO_ACCOUNTS.customer;
      const now = new Date().toISOString();
      const record: GrievanceRecord = {
        id: `GRV-2026-${Math.floor(100 + Math.random() * 900)}`,
        customerId: user.id,
        customerName: user.name,
        customerEmail: user.email,
        customerPhone: user.phone,
        category: input.category,
        subject: input.subject.trim(),
        message: input.message.trim(),
        status: "Open",
        createdAt: now,
      };
      setState((prev) => ({
        ...prev,
        grievances: [record, ...prev.grievances],
        auditLogs: appendLog(
          prev.auditLogs,
          makeLog(
            user,
            "Grievance Submitted",
            record.id,
            `${record.category}: ${record.subject}`,
            "warning"
          )
        ),
      }));
      pushToast("Grievance Submitted", `Ticket ID: ${record.id} forwarded to Super Admin.`, "success");
      return record;
    },
    [pushToast, state.currentUser]
  );

  const resolveGrievance = useCallback(
    (grievanceId: string, reply: string) => {
      const target = state.grievances.find((g) => g.id === grievanceId);
      if (!target) return;
      const now = new Date().toISOString();
      const msg: InboxMessage = {
        id: `MSG-${Date.now()}-GRV`,
        recipientRole: "customer",
        recipientId: target.customerId,
        type: "grievance_reply",
        title: `Grievance Resolved: ${target.id}`,
        body: `Regarding "${target.subject}": ${reply.trim()}`,
        senderName: "Super Admin",
        isRead: false,
        createdAt: now,
      };

      setState((prev) => ({
        ...prev,
        grievances: prev.grievances.map((g) =>
          g.id === grievanceId
            ? { ...g, status: "Resolved", adminReply: reply.trim(), repliedAt: now }
            : g
        ),
        inbox: [msg, ...prev.inbox],
        auditLogs: appendLog(
          prev.auditLogs,
          makeLog(
            prev.currentUser,
            "Grievance Resolved",
            grievanceId,
            `Replied to ${target.customerName}`,
            "success"
          )
        ),
      }));
      pushToast("Grievance Resolved", `Response delivered to ${target.customerName}'s inbox.`, "success");
    },
    [pushToast, state.grievances]
  );

  const clearAuditLogs = useCallback(() => {
    setState((prev) => ({
      ...prev,
      auditLogs: [],
    }));
    pushToast("Audit Logs Cleared", "Security activity feed was cleared.", "info");
  }, [pushToast]);

  const addSearchHistory = useCallback((rawQuery: string) => {
    const query = rawQuery.trim();
    if (query.length < 2) return;
    setState((prev) => {
      if (prev.currentUser?.isGuest) return prev;
      const userKey = prev.currentUser?.id || prev.currentUser?.email.toLowerCase();
      if (!userKey) return prev;
      const existing = prev.searchHistoryByUser?.[userKey] ?? [];
      const lower = query.toLowerCase();
      // Skip unnecessary write if already at top of list
      if (existing[0] && existing[0].query.toLowerCase() === lower) {
        return prev;
      }
      const nextEntry: SearchHistoryEntry = {
        id: `SRCH-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        query,
        createdAt: new Date().toISOString(),
      };
      const filtered = existing.filter((e) => e.query.toLowerCase() !== lower);
      const nextState: PortalState = {
        ...prev,
        searchHistoryByUser: {
          ...(prev.searchHistoryByUser ?? {}),
          [userKey]: [nextEntry, ...filtered].slice(0, 30),
        },
      };
      safeWriteAppState(nextState);
      return nextState;
    });
  }, []);

  const deleteSearchHistoryItem = useCallback((entryId: string) => {
    setState((prev) => {
      const userKey = prev.currentUser?.id || prev.currentUser?.email.toLowerCase();
      if (!userKey) return prev;
      const existing = prev.searchHistoryByUser?.[userKey] ?? [];
      const nextList = existing.filter((e) => e.id !== entryId);
      if (nextList.length === existing.length) return prev;
      const nextState: PortalState = {
        ...prev,
        searchHistoryByUser: {
          ...(prev.searchHistoryByUser ?? {}),
          [userKey]: nextList,
        },
      };
      safeWriteAppState(nextState);
      return nextState;
    });
  }, []);

  const clearSearchHistory = useCallback(() => {
    setState((prev) => {
      const userKey = prev.currentUser?.id || prev.currentUser?.email.toLowerCase();
      if (!userKey) return prev;
      const existing = prev.searchHistoryByUser?.[userKey] ?? [];
      if (existing.length === 0) return prev;
      const nextState: PortalState = {
        ...prev,
        searchHistoryByUser: {
          ...(prev.searchHistoryByUser ?? {}),
          [userKey]: [],
        },
      };
      safeWriteAppState(nextState);
      return nextState;
    });
    pushToast("Search History Cleared", "All saved search entries were deleted.", "info");
  }, [pushToast]);

  const unreadInboxCount = useMemo(
    () => state.inbox.filter((m) => !m.isRead).length,
    [state.inbox]
  );

  const t = TRANSLATIONS[state.language];

  // Keep public safe staff directory (Owners & Super Admins) synced to /api/messages for customer Outbox picker
  useEffect(() => {
    if (!hydrated || !state.currentUser) return;
    if (state.currentUser.role !== "admin" && state.currentUser.role !== "owner") return;
    const staffPayload = state.staffAccounts.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      role: normalizeStaffRole(s.role) === "admin" ? "super_admin" : "owner",
      avatarInitials: s.avatarInitials,
      isOnline: Boolean(s.isOnline),
    }));
    void fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync_staff", staff: staffPayload }),
    }).catch(() => {
      // non-fatal
    });
  }, [hydrated, state.currentUser?.role, state.staffAccounts]);

  const value = useMemo<PortalContextValue>(
    () => ({
      state,
      hydrated,
      t,
      toasts,
      unreadInboxCount,
      pushToast,
      dismissToast,
      setTheme,
      toggleTheme,
      setLanguage,
      signIn,
      completeWhatsAppOtpLogin,
      completeGoogleLogin,
      findCustomerByPhone,
      syncServerCustomerLogins,
      registerCustomer,
      findRegisteredAccount,
      generateCustomerResetOtp,
      verifyCustomerResetOtp,
      resetCustomerPasswordWithOtp,
      removeCustomerAccount,
      createStaffAccount,
      authenticateStaff,
      removeStaffAccount,
      refreshDirectory,
      switchRole,
      signInAsGuest,
      isGuest: Boolean(state.currentUser?.isGuest),
      guestPromptAction,
      promptGuestSignIn,
      dismissGuestPrompt,
      signOut,
      resetDemoData,
      submitApplication,
      recordPayment,
      claimTask,
      acceptTaskIntoMyQueue,
      updateTaskStatus,
      requestTaskDocs,
      sendOperatorMessage,
      sendCustomerReply,
      sendCustomerSupportMessage,
      markTaskMessagesRead,
      completeTask,
      overrideApplicationStatus,
      updateService,
      createService,
      deleteService,
      saveLockerDocument,
      removeLockerDocument,
      clearLocker,
      markInboxRead,
      submitGrievance,
      resolveGrievance,
      clearAuditLogs,
      addSearchHistory,
      deleteSearchHistoryItem,
      clearSearchHistory,
    }),
    [
      state,
      hydrated,
      t,
      toasts,
      unreadInboxCount,
      pushToast,
      dismissToast,
      setTheme,
      toggleTheme,
      setLanguage,
      signIn,
      completeWhatsAppOtpLogin,
      completeGoogleLogin,
      findCustomerByPhone,
      syncServerCustomerLogins,
      registerCustomer,
      findRegisteredAccount,
      generateCustomerResetOtp,
      verifyCustomerResetOtp,
      resetCustomerPasswordWithOtp,
      removeCustomerAccount,
      createStaffAccount,
      authenticateStaff,
      removeStaffAccount,
      refreshDirectory,
      switchRole,
      signInAsGuest,
      guestPromptAction,
      promptGuestSignIn,
      dismissGuestPrompt,
      signOut,
      resetDemoData,
      submitApplication,
      recordPayment,
      claimTask,
      acceptTaskIntoMyQueue,
      updateTaskStatus,
      requestTaskDocs,
      sendOperatorMessage,
      sendCustomerReply,
      sendCustomerSupportMessage,
      markTaskMessagesRead,
      completeTask,
      overrideApplicationStatus,
      updateService,
      createService,
      deleteService,
      saveLockerDocument,
      removeLockerDocument,
      clearLocker,
      markInboxRead,
      submitGrievance,
      resolveGrievance,
      clearAuditLogs,
      addSearchHistory,
      deleteSearchHistoryItem,
      clearSearchHistory,
    ]
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal must be used inside <PortalProvider>");
  return ctx;
}
