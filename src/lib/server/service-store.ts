import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ServiceItem } from "@/lib/types";

interface ServiceStoreFile {
  version: 1;
  updatedAt: string;
  customServices: ServiceItem[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const PRIMARY_PATH = path.join(DATA_DIR, "custom-services.json");
const TMP_PATH = path.join("/tmp", "msn-custom-services.json");
const KV_KEY = "msn:custom_services:v1";

interface GlobalServiceRuntime {
  loaded?: boolean;
  store?: ServiceStoreFile;
}

const g = globalThis as typeof globalThis & { __msnCustomServices?: GlobalServiceRuntime };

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

function emptyStore(): ServiceStoreFile {
  return { version: 1, updatedAt: new Date().toISOString(), customServices: [] };
}

function readDisk(filePath: string): ServiceStoreFile | null {
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<ServiceStoreFile>;
    if (parsed && Array.isArray(parsed.customServices)) {
      return {
        version: 1,
        updatedAt:
          typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        customServices: parsed.customServices,
      };
    }
  } catch {
    // ignore missing file
  }
  return null;
}

function getRuntimeStore(): ServiceStoreFile {
  if (!g.__msnCustomServices) g.__msnCustomServices = {};
  if (!g.__msnCustomServices.loaded) {
    g.__msnCustomServices.loaded = true;
    g.__msnCustomServices.store =
      readDisk(PRIMARY_PATH) ?? readDisk(TMP_PATH) ?? emptyStore();
  }
  if (!g.__msnCustomServices.store) {
    g.__msnCustomServices.store = emptyStore();
  }
  return g.__msnCustomServices.store;
}

function flushDisk(store: ServiceStoreFile): void {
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

async function readKv(): Promise<ServiceStoreFile | null> {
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
    const parsed = JSON.parse(data.result) as Partial<ServiceStoreFile>;
    if (!parsed || !Array.isArray(parsed.customServices)) return null;
    return {
      version: 1,
      updatedAt:
        typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      customServices: parsed.customServices,
    };
  } catch {
    return null;
  }
}

async function writeKv(store: ServiceStoreFile): Promise<void> {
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

export async function loadCustomServicesAsync(): Promise<ServiceStoreFile> {
  const local = getRuntimeStore();
  const remote = await readKv();
  if (!remote) return local;
  const map = new Map<string, ServiceItem>();
  for (const s of [...remote.customServices, ...local.customServices]) {
    if (s?.id) map.set(s.id, s);
  }
  const merged: ServiceStoreFile = {
    version: 1,
    updatedAt: new Date().toISOString(),
    customServices: Array.from(map.values()),
  };
  g.__msnCustomServices!.store = merged;
  flushDisk(merged);
  return merged;
}

export async function upsertCustomServiceAsync(service: ServiceItem): Promise<ServiceItem> {
  const store = await loadCustomServicesAsync();
  store.customServices = [
    service,
    ...store.customServices.filter((s) => s.id !== service.id),
  ];
  store.updatedAt = new Date().toISOString();
  flushDisk(store);
  await writeKv(store);
  return service;
}

export async function deleteCustomServiceAsync(id: string): Promise<boolean> {
  const store = await loadCustomServicesAsync();
  const before = store.customServices.length;
  store.customServices = store.customServices.filter((s) => s.id !== id);
  if (store.customServices.length === before) return false;
  store.updatedAt = new Date().toISOString();
  flushDisk(store);
  await writeKv(store);
  return true;
}
