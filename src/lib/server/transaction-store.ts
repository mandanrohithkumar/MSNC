import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TransactionRecord } from "@/lib/types";

interface TransactionStoreFile {
  version: 1;
  updatedAt: string;
  records: TransactionRecord[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const PRIMARY_PATH = path.join(DATA_DIR, "payment-history.json");
const TMP_PATH = path.join("/tmp", "msn-payment-history.json");
const KV_KEY = "msn:payment_history:v1";
const MAX_RECORDS = 500;

interface GlobalTxnRuntime {
  loaded?: boolean;
  store?: TransactionStoreFile;
}

const g = globalThis as typeof globalThis & { __msnPaymentHistory?: GlobalTxnRuntime };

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

function emptyStore(): TransactionStoreFile {
  return { version: 1, updatedAt: new Date().toISOString(), records: [] };
}

function readDisk(filePath: string): TransactionStoreFile | null {
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<TransactionStoreFile>;
    if (parsed && Array.isArray(parsed.records)) {
      return {
        version: 1,
        updatedAt:
          typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        records: parsed.records.slice(0, MAX_RECORDS),
      };
    }
  } catch {
    // ignore missing/unreadable file
  }
  return null;
}

function getRuntimeStore(): TransactionStoreFile {
  if (!g.__msnPaymentHistory) g.__msnPaymentHistory = {};
  if (!g.__msnPaymentHistory.loaded) {
    g.__msnPaymentHistory.loaded = true;
    g.__msnPaymentHistory.store =
      readDisk(PRIMARY_PATH) ?? readDisk(TMP_PATH) ?? emptyStore();
  }
  if (!g.__msnPaymentHistory.store) {
    g.__msnPaymentHistory.store = emptyStore();
  }
  return g.__msnPaymentHistory.store;
}

function flushDisk(store: TransactionStoreFile): void {
  const payload = JSON.stringify(store, null, 2);
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${PRIMARY_PATH}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, payload, "utf8");
    renameSync(tmp, PRIMARY_PATH);
  } catch {
    try {
      writeFileSync(TMP_PATH, payload, "utf8");
    } catch {
      // keep in-memory store active
    }
  }
}

async function readKv(): Promise<TransactionStoreFile | null> {
  const kv = getKvConfig();
  if (!kv) return null;
  try {
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_KEY)}`, {
      headers: { Authorization: `Bearer ${kv.token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data?.result) return null;
    const parsed = JSON.parse(data.result) as Partial<TransactionStoreFile>;
    if (!parsed || !Array.isArray(parsed.records)) return null;
    return {
      version: 1,
      updatedAt:
        typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      records: parsed.records.slice(0, MAX_RECORDS),
    };
  } catch {
    return null;
  }
}

async function writeKv(store: TransactionStoreFile): Promise<void> {
  const kv = getKvConfig();
  if (!kv) return;
  try {
    await fetch(`${kv.url}/set/${encodeURIComponent(KV_KEY)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kv.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(JSON.stringify(store)),
    });
  } catch {
    // non-fatal
  }
}

// Higher rank wins on duplicate webhook + callback for same orderId/id
function statusRank(status: TransactionRecord["status"]): number {
  if (status === "Success") return 3;
  if (status === "Failed") return 2;
  return 1;
}

function mergeRecords(lists: TransactionRecord[][]): TransactionRecord[] {
  const byKey = new Map<string, TransactionRecord>();
  for (const list of lists) {
    for (const rec of list) {
      if (!rec || (!rec.id && !rec.orderId)) continue;
      const key = (rec.orderId?.trim() || rec.id.trim()).toUpperCase();
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, rec);
        continue;
      }
      const nextRank = statusRank(rec.status);
      const prevRank = statusRank(prev.status);
      if (nextRank > prevRank) {
        byKey.set(key, { ...prev, ...rec });
      } else if (nextRank === prevRank) {
        byKey.set(key, {
          ...prev,
          ...rec,
          id: rec.id || prev.id,
          orderId: rec.orderId || prev.orderId,
          customerEmail: rec.customerEmail || prev.customerEmail,
          customerId: rec.customerId || prev.customerId,
          createdAt: rec.createdAt || prev.createdAt,
        });
      }
    }
  }
  return Array.from(byKey.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, MAX_RECORDS);
}

export async function loadTransactionStoreAsync(): Promise<TransactionStoreFile> {
  const local = getRuntimeStore();
  const remote = await readKv();
  if (!remote) return local;
  const merged: TransactionStoreFile = {
    version: 1,
    updatedAt: new Date().toISOString(),
    records: mergeRecords([remote.records, local.records]),
  };
  g.__msnPaymentHistory!.store = merged;
  flushDisk(merged);
  return merged;
}

export async function upsertTransactionAsync(
  record: TransactionRecord
): Promise<TransactionRecord> {
  const store = await loadTransactionStoreAsync();
  store.records = mergeRecords([[record], store.records]);
  store.updatedAt = new Date().toISOString();
  flushDisk(store);
  await writeKv(store);
  const key = (record.orderId?.trim() || record.id.trim()).toUpperCase();
  return (
    store.records.find((r) => (r.orderId?.trim() || r.id.trim()).toUpperCase() === key) ??
    record
  );
}

export async function deleteTransactionAsync(idOrOrderId: string): Promise<boolean> {
  const store = await loadTransactionStoreAsync();
  const key = idOrOrderId.trim().toUpperCase();
  const before = store.records.length;
  store.records = store.records.filter(
    (r) => r.id.trim().toUpperCase() !== key && (r.orderId?.trim().toUpperCase() ?? "") !== key
  );
  if (store.records.length === before) return false;
  store.updatedAt = new Date().toISOString();
  flushDisk(store);
  await writeKv(store);
  return true;
}
