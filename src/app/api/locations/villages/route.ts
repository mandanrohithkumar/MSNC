import { NextResponse } from "next/server";
import { getVillagesForMandal, type VillageEntry } from "@/lib/telangana-data";
import { sanitizePlainText } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const g = globalThis as typeof globalThis & {
  __msnVillageCache?: Map<string, { at: number; villages: VillageEntry[] }>;
};

const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

export async function GET(request: Request) {
  const url = new URL(request.url);
  const district = sanitizePlainText(url.searchParams.get("district"), 80);
  const mandal = sanitizePlainText(url.searchParams.get("mandal"), 80);
  const pin = (url.searchParams.get("pin") ?? "").replace(/\D/g, "").slice(0, 6);

  if (!mandal && pin.length !== 6) {
    return NextResponse.json({ ok: true, villages: [] });
  }

  const local = district && mandal ? getVillagesForMandal(district, mandal) : [];
  const cacheKey = `${district}|${mandal}|${pin}`.toLowerCase();
  if (!g.__msnVillageCache) g.__msnVillageCache = new Map();
  const cached = g.__msnVillageCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return NextResponse.json({ ok: true, villages: cached.villages, source: "cache" });
  }

  const mergedMap = new Map<string, VillageEntry>();
  for (const v of local) {
    mergedMap.set(v.name.toLowerCase(), v);
  }

  // Enrich sparse mandals from India Post public API (non-blocking fallback)
  try {
    const endpoint =
      pin.length === 6
        ? `https://api.postalpincode.in/pincode/${pin}`
        : `https://api.postalpincode.in/postoffice/${encodeURIComponent(mandal)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);

    if (res.ok) {
      const payload = (await res.json()) as Array<{
        Status?: string;
        PostOffice?: Array<{
          Name?: string;
          Block?: string;
          District?: string;
          State?: string;
          Pincode?: string;
        }>;
      }>;
      const offices = payload?.[0]?.PostOffice ?? [];
      const mandalLower = mandal.toLowerCase();
      const districtLower = district.toLowerCase();

      for (const office of offices) {
        if (!office?.Name || !office?.Pincode) continue;
        if (office.State && !office.State.toLowerCase().includes("telangana")) continue;
        const block = (office.Block ?? "").toLowerCase();
        const dist = (office.District ?? "").toLowerCase();
        if (
          pin.length !== 6 &&
          districtLower &&
          dist &&
          !dist.includes(districtLower.split(" ")[0]) &&
          !block.includes(mandalLower.split(" ")[0])
        ) {
          continue;
        }
        const entry: VillageEntry = {
          name: office.Name.trim(),
          mandal: mandal || office.Block?.trim() || office.District?.trim() || "",
          pin: office.Pincode.trim(),
        };
        if (!mergedMap.has(entry.name.toLowerCase())) {
          mergedMap.set(entry.name.toLowerCase(), entry);
        }
      }
    }
  } catch {
    // keep local Telangana dataset fallback
  }

  const villages = Array.from(mergedMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  g.__msnVillageCache.set(cacheKey, { at: Date.now(), villages });

  return NextResponse.json({
    ok: true,
    villages,
    source: villages.length > local.length ? "local+indiapost" : "local",
  });
}
