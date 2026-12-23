import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { GenderOption, ServerCustomerLoginRecord } from "@/lib/types";

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "customer-logins.json");

interface CustomerStoreFile {
  version: 1;
  updatedAt: string;
  records: ServerCustomerLoginRecord[];
}

function readStoreFile(): CustomerStoreFile {
  try {
    const raw = readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<CustomerStoreFile>;
    if (parsed && Array.isArray(parsed.records)) {
      return {
        version: 1,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        records: parsed.records,
      };
    }
  } catch {
    // Missing or unreadable file starts cleanly as empty
  }
  return { version: 1, updatedAt: new Date().toISOString(), records: [] };
}

function writeStoreFile(store: CustomerStoreFile): void {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf8");
    renameSync(tmpPath, STORE_PATH);
  } catch {
    // Vercel serverless filesystem is read-only/ephemeral; client portal-store still persists the linked login
  }
}

export function listCustomerLogins(): ServerCustomerLoginRecord[] {
  const store = readStoreFile();
  return [...store.records].sort(
    (a, b) => new Date(b.lastLoginAt).getTime() - new Date(a.lastLoginAt).getTime()
  );
}

export function getCustomerLoginByPhone(phone10: string): ServerCustomerLoginRecord | null {
  const store = readStoreFile();
  return store.records.find((r) => r.phone === phone10) ?? null;
}

export interface UpsertCustomerLoginInput {
  phone: string;
  name?: string;
  email?: string;
  gender?: GenderOption;
  metaAppId: string;
  phoneVerifiedAt: string;
  orderId: string;
  transactionId: string;
  amountInr: number;
  paymentMethod: "UPI QR" | "UPI ID" | "Web Payments";
  upiId?: string;
  utrNumber?: string;
  paidAt: string;
}

export function upsertCustomerLogin(input: UpsertCustomerLoginInput): ServerCustomerLoginRecord {
  const store = readStoreFile();
  const now = new Date().toISOString();
  const cleanPhone = input.phone.replace(/\D/g, "").slice(-10);
  const existingIdx = store.records.findIndex((r) => r.phone === cleanPhone);
  const existing = existingIdx >= 0 ? store.records[existingIdx] : null;

  const fallbackEmail = `${cleanPhone}@whatsapp.msnportal.local`;
  const cleanEmail = (input.email?.trim().toLowerCase() || existing?.email || fallbackEmail).toLowerCase();
  const cleanName =
    input.name?.trim() ||
    existing?.name ||
    (cleanEmail.endsWith("@whatsapp.msnportal.local")
      ? `Citizen ${cleanPhone.slice(-4)}`
      : cleanEmail
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase()));

  const record: ServerCustomerLoginRecord = {
    id: existing?.id ?? `USR-WA-${cleanPhone}`,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    gender: input.gender ?? existing?.gender ?? "Male",
    authProvider: "whatsapp_otp",
    metaAppId: input.metaAppId,
    phoneVerified: true,
    phoneVerifiedAt: input.phoneVerifiedAt,
    paymentStatus: "Paid",
    paidAmountInr: input.amountInr,
    paymentMethod: input.paymentMethod,
    upiId: input.upiId?.trim() || existing?.upiId,
    utrNumber: input.utrNumber?.trim() || undefined,
    lastOrderId: input.orderId,
    lastTransactionId: input.transactionId,
    paidAt: input.paidAt,
    totalLogins: (existing?.totalLogins ?? 0) + 1,
    createdAt: existing?.createdAt ?? now,
    lastLoginAt: now,
  };

  const nextRecords =
    existingIdx >= 0
      ? store.records.map((r, i) => (i === existingIdx ? record : r))
      : [record, ...store.records];

  writeStoreFile({
    version: 1,
    updatedAt: now,
    records: nextRecords,
  });

  return record;
}

export function removeCustomerLogin(filter: { id?: string; phone?: string }): boolean {
  const store = readStoreFile();
  const cleanId = filter.id?.trim();
  const cleanPhone = filter.phone?.replace(/\D/g, "").slice(-10);
  if (!cleanId && !cleanPhone) return false;

  const nextRecords = store.records.filter((r) => {
    if (cleanId && r.id === cleanId) return false;
    if (cleanPhone && r.phone === cleanPhone) return false;
    return true;
  });

  if (nextRecords.length === store.records.length) return false;

  writeStoreFile({
    version: 1,
    updatedAt: new Date().toISOString(),
    records: nextRecords,
  });
  return true;
}
