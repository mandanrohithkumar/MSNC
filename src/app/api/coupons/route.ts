import { NextResponse } from "next/server";
import {
  deleteCouponAsync,
  loadCouponsAsync,
  upsertCouponAsync,
} from "@/lib/server/coupon-store";
import {
  checkRateLimit,
  getClientIp,
  getStaffSessionFromRequest,
  isSameOriginRequest,
  rateLimitResponse,
  sanitizePlainText,
} from "@/lib/server/security";
import type { CouponDiscountType, CouponRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = getStaffSessionFromRequest(request);
  const store = await loadCouponsAsync();

  // Only Super Admin receives full management metadata; public sees active non-expired summary
  if (session?.role === "admin") {
    return NextResponse.json({
      ok: true,
      coupons: store.coupons,
      updatedAt: store.updatedAt,
    });
  }

  const now = Date.now();
  const activeCoupons = store.coupons
    .filter((c) => c.isActive && (!c.expiresAt || new Date(c.expiresAt).getTime() > now))
    .map((c) => ({
      id: c.id,
      code: c.code,
      description: c.description,
      discountType: c.discountType,
      discountValue: c.discountValue,
      minOrderAmount: c.minOrderAmount,
      maxDiscountAmount: c.maxDiscountAmount,
    }));

  return NextResponse.json({ ok: true, coupons: activeCoupons, updatedAt: store.updatedAt });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
  }
  const rl = checkRateLimit(`coupons-post:${getClientIp(request)}`, 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const code = sanitizePlainText(body.code, 24).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const description = sanitizePlainText(body.description, 120) || "Discount Coupon";
  const discountType: CouponDiscountType = body.discountType === "percent" ? "percent" : "flat";
  const discountValue = Number(body.discountValue);
  const minOrderAmount = Number(body.minOrderAmount ?? 0);
  const maxDiscountAmount =
    body.maxDiscountAmount !== undefined && body.maxDiscountAmount !== ""
      ? Number(body.maxDiscountAmount)
      : undefined;
  const usageLimit =
    body.usageLimit !== undefined && body.usageLimit !== "" ? Number(body.usageLimit) : undefined;
  const expiresAt =
    typeof body.expiresAt === "string" && body.expiresAt.trim()
      ? body.expiresAt.trim()
      : undefined;

  if (!code || code.length < 3) {
    return NextResponse.json(
      { ok: false, error: "Coupon code must be at least 3 alphanumeric characters." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    return NextResponse.json(
      { ok: false, error: "Discount value must be greater than zero." },
      { status: 400 }
    );
  }
  if (discountType === "percent" && discountValue > 95) {
    return NextResponse.json(
      { ok: false, error: "Percentage discount cannot exceed 95%." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) {
    return NextResponse.json(
      { ok: false, error: "Minimum order amount cannot be negative." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const coupon: CouponRecord = {
    id:
      typeof body.id === "string" && body.id.trim()
        ? sanitizePlainText(body.id, 64)
        : `CPN-${Date.now().toString(36).toUpperCase()}`,
    code,
    description,
    discountType,
    discountValue: Number(discountValue.toFixed(2)),
    minOrderAmount: Number(minOrderAmount.toFixed(2)),
    maxDiscountAmount:
      maxDiscountAmount && Number.isFinite(maxDiscountAmount) && maxDiscountAmount > 0
        ? Number(maxDiscountAmount.toFixed(2))
        : undefined,
    isActive: body.isActive !== false,
    expiresAt,
    usageLimit:
      usageLimit && Number.isFinite(usageLimit) && usageLimit > 0
        ? Math.floor(usageLimit)
        : undefined,
    usedCount: Number(body.usedCount ?? 0) || 0,
    createdAt: typeof body.createdAt === "string" && body.createdAt ? body.createdAt : now,
    updatedAt: now,
  };

  const saved = await upsertCouponAsync(coupon);
  return NextResponse.json({ ok: true, coupon: saved }, { status: 201 });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
  }
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") ?? url.searchParams.get("code") ?? "").trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing coupon id or code." }, { status: 400 });
  }
  const deleted = await deleteCouponAsync(id);
  return NextResponse.json({ ok: true, deleted });
}
