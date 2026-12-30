import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CouponRecord } from "@/lib/types";

interface CouponStoreFile {
  version: 1;
  updatedAt: string;
  coupons: CouponRecord[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const PRIMARY_PATH = path.join(DATA_DIR, "coupons.json");
const TMP_PATH = path.join("/tmp", "msn-coupons.json");
const KV_KEY = "msn:coupons:v1";

const g = globalThis as typeof globalThis & {
  __msnCoupons?: { loaded?: boolean; store?: CouponStoreFile };
};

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

function defaultStore(): CouponStoreFile {
  return { version: 1, updatedAt: new Date().toISOString(), coupons: [] };
}

function readDisk(filePath: string): CouponStoreFile | null {
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<CouponStoreFile>;
    if (parsed && Array.isArray(parsed.coupons)) {
      return {
        version: 1,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        coupons: parsed.coupons,
      };
    }
  } catch {
    // ignore missing file
  }
  return null;
}

function getRuntimeStore(): CouponStoreFile {
  if (!g.__msnCoupons) g.__msnCoupons = {};
  if (!g.__msnCoupons.loaded) {
    g.__msnCoupons.loaded = true;
    g.__msnCoupons.store = readDisk(PRIMARY_PATH) ?? readDisk(TMP_PATH) ?? defaultStore();
  }
  return g.__msnCoupons.store ?? defaultStore();
}

function flushDisk(store: CouponStoreFile): void {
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
      // memory fallback
    }
  }
}

async function readKv(): Promise<CouponStoreFile | null> {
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
    const parsed = JSON.parse(data.result) as Partial<CouponStoreFile>;
    if (!parsed || !Array.isArray(parsed.coupons)) return null;
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      coupons: parsed.coupons,
    };
  } catch {
    return null;
  }
}

async function writeKv(store: CouponStoreFile): Promise<void> {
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

export async function loadCouponsAsync(): Promise<CouponStoreFile> {
  const local = getRuntimeStore();
  const remote = await readKv();
  if (!remote) return local;
  const byCode = new Map<string, CouponRecord>();
  for (const c of [...remote.coupons, ...local.coupons]) {
    if (!c?.code) continue;
    const key = c.code.trim().toUpperCase();
    const prev = byCode.get(key);
    if (!prev || new Date(c.updatedAt).getTime() >= new Date(prev.updatedAt).getTime()) {
      byCode.set(key, c);
    }
  }
  const merged: CouponStoreFile = {
    version: 1,
    updatedAt: new Date().toISOString(),
    coupons: Array.from(byCode.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    ),
  };
  g.__msnCoupons!.store = merged;
  flushDisk(merged);
  return merged;
}

export async function upsertCouponAsync(coupon: CouponRecord): Promise<CouponRecord> {
  const store = await loadCouponsAsync();
  const normalizedCode = coupon.code.trim().toUpperCase();
  const next: CouponRecord = {
    ...coupon,
    code: normalizedCode,
    updatedAt: new Date().toISOString(),
  };
  store.coupons = [
    next,
    ...store.coupons.filter((c) => c.id !== next.id && c.code.toUpperCase() !== normalizedCode),
  ];
  store.updatedAt = next.updatedAt;
  g.__msnCoupons!.store = store;
  flushDisk(store);
  await writeKv(store);
  return next;
}

export async function deleteCouponAsync(idOrCode: string): Promise<boolean> {
  const store = await loadCouponsAsync();
  const key = idOrCode.trim().toUpperCase();
  const before = store.coupons.length;
  store.coupons = store.coupons.filter(
    (c) => c.id !== idOrCode && c.code.toUpperCase() !== key
  );
  if (store.coupons.length === before) return false;
  store.updatedAt = new Date().toISOString();
  g.__msnCoupons!.store = store;
  flushDisk(store);
  await writeKv(store);
  return true;
}

export async function evaluateCouponDiscountAsync(
  codeRaw: string,
  orderAmount: number
): Promise<
  | {
      ok: true;
      coupon: CouponRecord;
      discountAmount: number;
      finalAmount: number;
    }
  | { ok: false; error: string }
> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { ok: false, error: "Please enter a coupon code." };
  if (!Number.isFinite(orderAmount) || orderAmount <= 0) {
    return { ok: false, error: "Invalid order amount." };
  }

  const store = await loadCouponsAsync();
  const coupon = store.coupons.find((c) => c.code.toUpperCase() === code);
  if (!coupon) {
    return { ok: false, error: `Coupon "${code}" was not found.` };
  }
  if (!coupon.isActive) {
    return { ok: false, error: `Coupon "${code}" is currently inactive.` };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: `Coupon "${code}" has expired.` };
  }
  if (coupon.usageLimit && coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, error: `Coupon "${code}" has reached its usage limit.` };
  }
  if (orderAmount < coupon.minOrderAmount) {
    return {
      ok: false,
      error: `Minimum bill of ₹${coupon.minOrderAmount.toFixed(0)} required for "${code}".`,
    };
  }

  let discountAmount =
    coupon.discountType === "percent"
      ? (orderAmount * coupon.discountValue) / 100
      : coupon.discountValue;

  if (coupon.maxDiscountAmount && coupon.maxDiscountAmount > 0) {
    discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
  }
  // Keep minimum payable ₹1.00 for gateway order validity
  discountAmount = Math.max(0, Math.min(discountAmount, Math.max(0, orderAmount - 1)));
  discountAmount = Number(discountAmount.toFixed(2));
  const finalAmount = Number(Math.max(1, orderAmount - discountAmount).toFixed(2));

  return { ok: true, coupon, discountAmount, finalAmount };
}

export async function incrementCouponUsageAsync(codeRaw: string): Promise<void> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return;
  const store = await loadCouponsAsync();
  const target = store.coupons.find((c) => c.code.toUpperCase() === code);
  if (!target) return;
  target.usedCount = (target.usedCount || 0) + 1;
  target.updatedAt = new Date().toISOString();
  store.updatedAt = target.updatedAt;
  g.__msnCoupons!.store = store;
  flushDisk(store);
  await writeKv(store);
}
