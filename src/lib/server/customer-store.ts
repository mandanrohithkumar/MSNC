import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type {
  CustomerActivityLogEntry,
  CustomerAuthProvider,
  GenderOption,
  ServerCustomerLoginRecord,
} from "@/lib/types";

export function normalizeCustomerAuthProvider(
  raw?: string | null,
  hasPhone = false
): CustomerAuthProvider {
  const clean = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (clean === "google" || clean === "google_oauth") return "google";
  if (clean === "whatsapp_otp" || clean === "whatsapp") return "whatsapp_otp";
  if (clean === "phone_otp" || clean === "phone" || clean === "mobile") return "phone";
  if (clean === "sms" || clean === "sms_otp") return "sms";
  if (clean === "otp") return "otp";
  if (clean === "biometric" || clean === "face" || clean === "webauthn") return "biometric";
  if (clean === "credentials" || clean === "email" || clean === "mail" || clean === "password") {
    return "credentials";
  }
  return hasPhone ? "phone" : "credentials";
}

export function isPhoneOtpProvider(provider?: string | null): boolean {
  const clean = String(provider ?? "").trim().toLowerCase();
  return (
    clean === "whatsapp_otp" ||
    clean === "whatsapp" ||
    clean === "phone" ||
    clean === "phone_otp" ||
    clean === "otp" ||
    clean === "sms" ||
    clean === "sms_otp"
  );
}

export function isGoogleCustomerRecord(rec: {
  id?: string;
  authProvider?: string | null;
}): boolean {
  const clean = String(rec.authProvider ?? "").trim().toLowerCase();
  if (clean === "google" || clean === "google_oauth") return true;
  return String(rec.id ?? "").startsWith("USR-G-");
}

function toMs(iso?: string | null): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function deriveCustomerIsOnline(rec: {
  isOnline?: boolean;
  lastLoginAt?: string | null;
  lastLogoutAt?: string | null;
  activityLogs?: CustomerActivityLogEntry[];
}): boolean {
  const loginMs = toMs(rec.lastLoginAt);
  const logoutMs = toMs(rec.lastLogoutAt);
  const latestLog = (rec.activityLogs ?? []).reduce<CustomerActivityLogEntry | null>(
    (best, cur) => {
      if (!cur?.timestamp) return best;
      if (!best) return cur;
      return toMs(cur.timestamp) >= toMs(best.timestamp) ? cur : best;
    },
    null
  );
  const logMs = toMs(latestLog?.timestamp);

  if (logMs > 0 && logMs >= Math.max(loginMs, logoutMs)) {
    return latestLog?.event === "login";
  }
  if (loginMs > 0 || logoutMs > 0) {
    return loginMs >= logoutMs;
  }
  return Boolean(rec.isOnline);
}

const MAX_ACTIVITY_LOGS = 100;

function mergeActivityLogs(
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
    .slice(0, MAX_ACTIVITY_LOGS);
}

const DATA_DIR = path.join(process.cwd(), ".data");
const PRIMARY_STORE_PATH = path.join(DATA_DIR, "customer-logins.json");
const TMP_STORE_PATH = path.join("/tmp", "msn-customer-logins.json");
const KV_KEY = "msn:customer_logins:v1";

interface CustomerStoreFile {
  version: 1;
  updatedAt: string;
  records: ServerCustomerLoginRecord[];
}

const LEGACY_MOCK_IDS = new Set([
  "USR-101",
  "USR-102",
  "USR-103",
  "USR-MOCK-1",
  "USR-MOCK-2",
  "GUEST-SESSION",
  "GUEST-TEMP-CUSTOMER",
]);

const LEGACY_MOCK_EMAILS = new Set([
  "guest@msncommunications.com",
  "rohit.kumar@example.com",
  "rohit.reddy@example.com",
  "karthik.verma@example.com",
  "customer@msnportal.in",
]);

const LEGACY_MOCK_PHONES = new Set(["9876543210", "9000000001", "9000000002"]);

export function isSyntheticOrMockCustomer(rec: {
  id?: string;
  email?: string;
  phone?: string;
  name?: string;
}): boolean {
  const id = (rec.id ?? "").trim();
  const email = (rec.email ?? "").trim().toLowerCase();
  const phone = (rec.phone ?? "").replace(/\D/g, "").slice(-10);
  // Explicitly preserve genuine customer 900423
  if (id.includes("900423") || phone.includes("900423")) return false;
  if (LEGACY_MOCK_IDS.has(id) || LEGACY_MOCK_EMAILS.has(email)) return true;
  if (phone && LEGACY_MOCK_PHONES.has(phone)) return true;
  if (id.startsWith("GUEST-")) return true;
  return false;
}

interface GlobalCustomerStore {
  loaded?: boolean;
  store?: CustomerStoreFile;
}

const g = globalThis as typeof globalThis & { __msnCustomerLogins?: GlobalCustomerStore };

function getKvConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim() ||
    "";
  if (!url || !token) return null;
  return { url, token };
}

function normalizePhone10(raw?: string): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits.length >= 10 ? digits.slice(-10) : "";
}

function readDiskPath(filePath: string): CustomerStoreFile | null {
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<CustomerStoreFile>;
    if (parsed && Array.isArray(parsed.records)) {
      return {
        version: 1,
        updatedAt:
          typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        records: parsed.records.filter((r) => !isSyntheticOrMockCustomer(r)),
      };
    }
  } catch {
    // Missing or unreadable file
  }
  return null;
}

function mergeRecords(
  primary: ServerCustomerLoginRecord[],
  secondary: ServerCustomerLoginRecord[]
): ServerCustomerLoginRecord[] {
  const map = new Map<string, ServerCustomerLoginRecord>();
  const keyOf = (r: ServerCustomerLoginRecord) => {
    const p = normalizePhone10(r.phone);
    if (p.length === 10) return `p:${p}`;
    const e = (r.email ?? "").trim().toLowerCase();
    if (e) return `e:${e}`;
    return `id:${r.id}`;
  };
  for (const r of [...secondary, ...primary]) {
    if (!r || isSyntheticOrMockCustomer(r)) continue;
    const key = keyOf(r);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...r, phone: normalizePhone10(r.phone), email: (r.email ?? "").trim().toLowerCase() });
      continue;
    }
    const rTime = Math.max(
      r.lastLoginAt ? new Date(r.lastLoginAt).getTime() : 0,
      r.lastLogoutAt ? new Date(r.lastLogoutAt).getTime() : 0
    );
    const eTime = Math.max(
      existing.lastLoginAt ? new Date(existing.lastLoginAt).getTime() : 0,
      existing.lastLogoutAt ? new Date(existing.lastLogoutAt).getTime() : 0
    );
    const newer = rTime >= eTime ? r : existing;
    const older = rTime >= eTime ? existing : r;
    const mergedPhone = normalizePhone10(newer.phone) || normalizePhone10(older.phone);
    const mergedLogs = mergeActivityLogs(newer.activityLogs, older.activityLogs);
    const mergedLoginAt =
      toMs(newer.lastLoginAt) >= toMs(older.lastLoginAt) ? newer.lastLoginAt : older.lastLoginAt;
    const mergedLogoutAt =
      toMs(newer.lastLogoutAt) >= toMs(older.lastLogoutAt)
        ? newer.lastLogoutAt ?? null
        : older.lastLogoutAt ?? null;
    const mergedProvider = normalizeCustomerAuthProvider(
      newer.authProvider || older.authProvider,
      mergedPhone.length === 10
    );
    const mergedRecord: ServerCustomerLoginRecord = {
      ...older,
      ...newer,
      phone: mergedPhone,
      email:
        newer.email && !newer.email.endsWith("@whatsapp.msnportal.local")
          ? newer.email.trim().toLowerCase()
          : (older.email || newer.email || "").trim().toLowerCase(),
      avatarUrl: newer.avatarUrl || older.avatarUrl,
      authProvider: mergedProvider,
      phoneVerified: Boolean(
        newer.phoneVerified || older.phoneVerified || isPhoneOtpProvider(mergedProvider)
      ),
      totalLogins: Math.max(newer.totalLogins ?? 0, older.totalLogins ?? 0),
      totalLogouts: Math.max(newer.totalLogouts ?? 0, older.totalLogouts ?? 0),
      paymentStatus:
        newer.paymentStatus === "Paid" || older.paymentStatus === "Paid" ? "Paid" : "Unpaid",
      paidAmountInr: Math.max(newer.paidAmountInr ?? 0, older.paidAmountInr ?? 0),
      lastLoginAt: mergedLoginAt,
      lastLogoutAt: mergedLogoutAt,
      activityLogs: mergedLogs,
    };
    mergedRecord.isOnline = deriveCustomerIsOnline(mergedRecord);
    map.set(key, mergedRecord);
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.lastLoginAt || b.createdAt).getTime() - new Date(a.lastLoginAt || a.createdAt).getTime()
  );
}

function readStoreSync(): CustomerStoreFile {
  if (!g.__msnCustomerLogins) g.__msnCustomerLogins = {};
  const fromPrimary = readDiskPath(PRIMARY_STORE_PATH);
  const fromTmp = readDiskPath(TMP_STORE_PATH);
  const inMemory = g.__msnCustomerLogins.store;

  const merged = mergeRecords(
    inMemory?.records ?? [],
    mergeRecords(fromTmp?.records ?? [], fromPrimary?.records ?? [])
  );

  const store: CustomerStoreFile = {
    version: 1,
    updatedAt: inMemory?.updatedAt ?? fromTmp?.updatedAt ?? fromPrimary?.updatedAt ?? new Date().toISOString(),
    records: merged,
  };
  g.__msnCustomerLogins.store = store;
  g.__msnCustomerLogins.loaded = true;
  return store;
}

function writeStoreSync(store: CustomerStoreFile): void {
  if (!g.__msnCustomerLogins) g.__msnCustomerLogins = {};
  const cleanStore: CustomerStoreFile = {
    version: 1,
    updatedAt: store.updatedAt,
    records: store.records.filter((r) => !isSyntheticOrMockCustomer(r)),
  };
  g.__msnCustomerLogins.store = cleanStore;
  g.__msnCustomerLogins.loaded = true;

  const serialized = JSON.stringify(cleanStore, null, 2);

  // Local dev path
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${PRIMARY_STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmpPath, serialized, "utf8");
    renameSync(tmpPath, PRIMARY_STORE_PATH);
  } catch {
    // Expected on Vercel read-only deployment bundle; fall through to /tmp
  }

  // Serverless warm-instance /tmp path
  try {
    const tmpPath = `${TMP_STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmpPath, serialized, "utf8");
    renameSync(tmpPath, TMP_STORE_PATH);
  } catch {
    // Memory cache on globalThis still retains the live state
  }
}

async function readStoreFromKv(): Promise<CustomerStoreFile | null> {
  const kv = getKvConfig();
  if (!kv) return null;
  try {
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_KEY)}`, {
      headers: { Authorization: `Bearer ${kv.token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data.result) return null;
    const parsed = JSON.parse(data.result) as Partial<CustomerStoreFile>;
    if (parsed && Array.isArray(parsed.records)) {
      return {
        version: 1,
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
        records: parsed.records.filter((r) => !isSyntheticOrMockCustomer(r)),
      };
    }
  } catch {
    // fall back to memory/disk
  }
  return null;
}

async function writeStoreToKv(store: CustomerStoreFile): Promise<void> {
  const kv = getKvConfig();
  if (!kv) return;
  try {
    await fetch(`${kv.url}/set/${encodeURIComponent(KV_KEY)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kv.token}`,
        "Content-Type": "text/plain",
      },
      body: JSON.stringify(store),
      cache: "no-store",
    });
  } catch {
    // fail softly — globalThis & /tmp still updated
  }
}

export function listCustomerLogins(): ServerCustomerLoginRecord[] {
  return readStoreSync().records;
}

export async function listCustomerLoginsAsync(): Promise<ServerCustomerLoginRecord[]> {
  const local = readStoreSync();
  const kvStore = await readStoreFromKv();
  if (!kvStore) return local.records;
  const merged = mergeRecords(kvStore.records, local.records);
  if (merged.length !== local.records.length) {
    writeStoreSync({ version: 1, updatedAt: new Date().toISOString(), records: merged });
  }
  return merged;
}

export function getCustomerLoginByPhone(phone10: string): ServerCustomerLoginRecord | null {
  const clean = normalizePhone10(phone10);
  if (!clean) return null;
  return readStoreSync().records.find((r) => normalizePhone10(r.phone) === clean) ?? null;
}

export interface UpsertCustomerLoginInput {
  id?: string;
  phone?: string;
  name?: string;
  email?: string;
  gender?: GenderOption;
  avatarUrl?: string;
  authProvider?: CustomerAuthProvider | string;
  metaAppId?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string;
  paymentStatus?: "Paid" | "Unpaid";
  orderId?: string;
  transactionId?: string;
  amountInr?: number;
  paymentMethod?: "UPI QR" | "UPI ID" | "Web Payments";
  upiId?: string;
  utrNumber?: string;
  paidAt?: string;
  isOnline?: boolean;
  incrementLoginCount?: boolean;
}

function applyUpsert(
  store: CustomerStoreFile,
  input: UpsertCustomerLoginInput
): { record: ServerCustomerLoginRecord; nextStore: CustomerStoreFile } {
  const now = new Date().toISOString();
  const cleanPhone = normalizePhone10(input.phone);
  const cleanEmailInput = (input.email ?? "").trim().toLowerCase();
  const cleanIdInput = (input.id ?? "").trim();

  const existingIdx = store.records.findIndex((r) => {
    if (cleanIdInput && r.id === cleanIdInput) return true;
    if (cleanPhone.length === 10 && normalizePhone10(r.phone) === cleanPhone) return true;
    if (
      cleanEmailInput &&
      !cleanEmailInput.endsWith("@whatsapp.msnportal.local") &&
      (r.email ?? "").trim().toLowerCase() === cleanEmailInput
    ) {
      return true;
    }
    return false;
  });

  const existing = existingIdx >= 0 ? store.records[existingIdx] : null;
  const resolvedPhone = cleanPhone || normalizePhone10(existing?.phone);
  const fallbackEmail = resolvedPhone ? `${resolvedPhone}@whatsapp.msnportal.local` : "";
  const resolvedEmail =
    cleanEmailInput && !cleanEmailInput.endsWith("@whatsapp.msnportal.local")
      ? cleanEmailInput
      : existing?.email || cleanEmailInput || fallbackEmail;

  const resolvedName =
    input.name?.trim() ||
    existing?.name ||
    (resolvedEmail && !resolvedEmail.endsWith("@whatsapp.msnportal.local")
      ? resolvedEmail
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : resolvedPhone
        ? `Citizen ${resolvedPhone.slice(-4)}`
        : "Customer");

  const resolvedId =
    existing?.id ||
    cleanIdInput ||
    (resolvedPhone
      ? `USR-WA-${resolvedPhone}`
      : `USR-${Date.now().toString(36).toUpperCase()}`);

  const paidNow = input.paymentStatus === "Paid" || Boolean(input.transactionId);
  const shouldIncrement = input.incrementLoginCount !== false;
  const resolvedProvider = normalizeCustomerAuthProvider(
    input.authProvider ?? existing?.authProvider,
    resolvedPhone.length === 10
  );
  const priorLogs = existing?.activityLogs ?? [];
  const nextActivityLogs =
    shouldIncrement || priorLogs.length === 0
      ? mergeActivityLogs(
          [{ event: "login", timestamp: now, provider: resolvedProvider }],
          priorLogs
        )
      : priorLogs;

  const isPhoneOtp = isPhoneOtpProvider(resolvedProvider);

  const record: ServerCustomerLoginRecord = {
    id: resolvedId,
    name: resolvedName,
    email: resolvedEmail,
    phone: resolvedPhone,
    gender: input.gender ?? existing?.gender ?? "Male",
    avatarUrl: input.avatarUrl?.trim() || existing?.avatarUrl,
    authProvider: resolvedProvider,
    metaAppId: input.metaAppId ?? existing?.metaAppId ?? process.env.META_APP_ID ?? "4688906214719786",
    phoneVerified: Boolean(input.phoneVerified ?? existing?.phoneVerified ?? isPhoneOtp),
    phoneVerifiedAt:
      input.phoneVerifiedAt ?? existing?.phoneVerifiedAt ?? (input.phoneVerified || isPhoneOtp ? now : ""),
    paymentStatus: paidNow || existing?.paymentStatus === "Paid" ? "Paid" : "Unpaid",
    paidAmountInr: input.amountInr ?? existing?.paidAmountInr ?? 0,
    paymentMethod: input.paymentMethod ?? existing?.paymentMethod ?? "UPI QR",
    upiId: input.upiId?.trim() || existing?.upiId,
    utrNumber: input.utrNumber?.trim() || existing?.utrNumber,
    lastOrderId: input.orderId ?? existing?.lastOrderId ?? "",
    lastTransactionId: input.transactionId ?? existing?.lastTransactionId ?? "",
    paidAt: input.paidAt ?? existing?.paidAt ?? "",
    isOnline: input.isOnline !== undefined ? input.isOnline : true,
    totalLogins: shouldIncrement
      ? (existing?.totalLogins ?? 0) + 1
      : Math.max(1, existing?.totalLogins ?? 1),
    totalLogouts: existing?.totalLogouts ?? 0,
    createdAt: existing?.createdAt ?? now,
    lastLoginAt: now,
    lastLogoutAt: existing?.lastLogoutAt ?? null,
    activityLogs: nextActivityLogs,
  };
  if (input.isOnline === undefined) {
    record.isOnline = deriveCustomerIsOnline(record);
  }

  if (isSyntheticOrMockCustomer(record)) {
    return { record, nextStore: store };
  }

  const nextRecords =
    existingIdx >= 0
      ? store.records.map((r, i) => (i === existingIdx ? record : r))
      : [record, ...store.records];

  return {
    record,
    nextStore: {
      version: 1,
      updatedAt: now,
      records: nextRecords,
    },
  };
}

export function upsertCustomerLogin(input: UpsertCustomerLoginInput): ServerCustomerLoginRecord {
  const store = readStoreSync();
  const { record, nextStore } = applyUpsert(store, input);
  writeStoreSync(nextStore);
  return record;
}

export async function upsertCustomerLoginAsync(
  input: UpsertCustomerLoginInput
): Promise<ServerCustomerLoginRecord> {
  const local = readStoreSync();
  const kvStore = await readStoreFromKv();
  const baseRecords = kvStore ? mergeRecords(kvStore.records, local.records) : local.records;
  const { record, nextStore } = applyUpsert(
    { version: 1, updatedAt: new Date().toISOString(), records: baseRecords },
    input
  );
  writeStoreSync(nextStore);
  await writeStoreToKv(nextStore);
  return record;
}

export async function markCustomerLogoutAsync(filter: {
  id?: string;
  phone?: string;
  email?: string;
}): Promise<boolean> {
  const local = readStoreSync();
  const kvStore = await readStoreFromKv();
  const baseRecords = kvStore ? mergeRecords(kvStore.records, local.records) : local.records;
  const cleanId = filter.id?.trim();
  const cleanPhone = normalizePhone10(filter.phone);
  const cleanEmail = filter.email?.trim().toLowerCase();
  const now = new Date().toISOString();

  let changed = false;
  const nextRecords = baseRecords.map((r) => {
    const match =
      (cleanId && r.id === cleanId) ||
      (cleanPhone.length === 10 && normalizePhone10(r.phone) === cleanPhone) ||
      (cleanEmail && (r.email ?? "").trim().toLowerCase() === cleanEmail);
    if (!match) return r;
    changed = true;
    return {
      ...r,
      isOnline: false,
      lastLogoutAt: now,
      totalLogouts: (r.totalLogouts ?? 0) + 1,
      activityLogs: mergeActivityLogs([{ event: "logout", timestamp: now }], r.activityLogs),
    };
  });

  if (!changed) return false;
  const nextStore: CustomerStoreFile = { version: 1, updatedAt: now, records: nextRecords };
  writeStoreSync(nextStore);
  await writeStoreToKv(nextStore);
  return true;
}

export function removeCustomerLogin(filter: {
  id?: string;
  phone?: string;
  email?: string;
}): boolean {
  const store = readStoreSync();
  const cleanId = filter.id?.trim();
  const cleanPhone = normalizePhone10(filter.phone);
  const cleanEmail = filter.email?.trim().toLowerCase();
  if (!cleanId && !cleanPhone && !cleanEmail) return false;

  const nextRecords = store.records.filter((r) => {
    if (cleanId && r.id === cleanId) return false;
    if (cleanPhone.length === 10 && normalizePhone10(r.phone) === cleanPhone) return false;
    if (cleanEmail && (r.email ?? "").trim().toLowerCase() === cleanEmail) return false;
    return true;
  });

  if (nextRecords.length === store.records.length) return false;
  writeStoreSync({ version: 1, updatedAt: new Date().toISOString(), records: nextRecords });
  return true;
}

export async function removeCustomerLoginAsync(filter: {
  id?: string;
  phone?: string;
  email?: string;
}): Promise<boolean> {
  const local = readStoreSync();
  const kvStore = await readStoreFromKv();
  const baseRecords = kvStore ? mergeRecords(kvStore.records, local.records) : local.records;
  const cleanId = filter.id?.trim();
  const cleanPhone = normalizePhone10(filter.phone);
  const cleanEmail = filter.email?.trim().toLowerCase();
  if (!cleanId && !cleanPhone && !cleanEmail) return false;

  const nextRecords = baseRecords.filter((r) => {
    if (cleanId && r.id === cleanId) return false;
    if (cleanPhone.length === 10 && normalizePhone10(r.phone) === cleanPhone) return false;
    if (cleanEmail && (r.email ?? "").trim().toLowerCase() === cleanEmail) return false;
    return true;
  });

  if (nextRecords.length === baseRecords.length) return false;
  const nextStore: CustomerStoreFile = {
    version: 1,
    updatedAt: new Date().toISOString(),
    records: nextRecords,
  };
  writeStoreSync(nextStore);
  await writeStoreToKv(nextStore);
  return true;
}
