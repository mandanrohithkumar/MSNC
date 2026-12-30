import { NextResponse } from "next/server";
import { evaluateCouponDiscountAsync } from "@/lib/server/coupon-store";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
  sanitizePlainText,
} from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rl = checkRateLimit(`coupon-val:${getClientIp(request)}`, 25, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const code = sanitizePlainText(body.code, 24).toUpperCase();
  const orderAmount = Number(body.orderAmount);

  const result = await evaluateCouponDiscountAsync(code, orderAmount);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    code: result.coupon.code,
    description: result.coupon.description,
    discountType: result.coupon.discountType,
    discountValue: result.coupon.discountValue,
    discountAmount: result.discountAmount,
    originalAmount: Number(orderAmount.toFixed(2)),
    finalAmount: result.finalAmount,
  });
}
