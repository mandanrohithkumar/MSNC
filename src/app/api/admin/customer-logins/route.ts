import { NextResponse } from "next/server";
import { getWhatsAppServerConfig } from "@/lib/server/auth-config";
import {
  deriveCustomerIsOnline,
  isGoogleCustomerRecord,
  isPhoneOtpProvider,
  isSyntheticOrMockCustomer,
  listCustomerLoginsAsync,
  markCustomerLogoutAsync,
  normalizeCustomerAuthProvider,
  removeCustomerLoginAsync,
  upsertCustomerLoginAsync,
} from "@/lib/server/customer-store";
import type { GenderOption } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getWhatsAppServerConfig();
  const rawRecords = await listCustomerLoginsAsync();
  const records = rawRecords.map((r) => ({
    ...r,
    phone: r.phone ?? "",
    email: r.email ?? "",
    isOnline: deriveCustomerIsOnline(r),
  }));
  const totalRevenueInr = records.reduce((sum, r) => sum + (r.paidAmountInr || 0), 0);
  const googleCount = records.filter(isGoogleCustomerRecord).length;
  const phoneCount = records.length - googleCount;
  const whatsappVerifiedCount = records.filter(
    (r) => Boolean(r.phoneVerified) || isPhoneOtpProvider(r.authProvider)
  ).length;
  const whatsappPaidCount = records.filter(
    (r) =>
      (Boolean(r.phoneVerified) || isPhoneOtpProvider(r.authProvider)) &&
      r.paymentStatus === "Paid"
  ).length;

  return NextResponse.json(
    {
      ok: true,
      metaAppId: config.metaAppId,
      fixedFeeInr: config.fixedFeeInr,
      summary: {
        totalCustomers: records.length,
        onlineCount: records.filter((r) => r.isOnline).length,
        whatsappVerifiedCount,
        whatsappPaidCount,
        googleCount,
        phoneCount,
        paidCount: records.filter((r) => r.paymentStatus === "Paid").length,
        totalRevenueInr,
      },
      records,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const action = String(body.action ?? "login").toLowerCase();
  const id = typeof body.id === "string" ? body.id.trim() : undefined;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : undefined;
  const phone = typeof body.phone === "string" ? body.phone.replace(/\D/g, "").slice(-10) : undefined;
  const name = typeof body.name === "string" ? body.name.trim() : undefined;
  const avatarUrl = typeof body.avatarUrl === "string" ? body.avatarUrl.trim() : undefined;
  const role = String(body.role ?? "customer").toLowerCase();

  // Strictly only genuine customer accounts (never staff or guests)
  if (role !== "customer" || body.isGuest === true) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  if (isSyntheticOrMockCustomer({ id, email, phone, name })) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  if (action === "logout") {
    const updated = await markCustomerLogoutAsync({ id, phone, email });
    return NextResponse.json({ ok: true, updated });
  }

  if (!email && (!phone || phone.length !== 10)) {
    return NextResponse.json(
      { ok: false, error: "Valid email or 10-digit phone is required." },
      { status: 400 }
    );
  }

  const authProvider = normalizeCustomerAuthProvider(
    typeof body.authProvider === "string" ? body.authProvider : undefined,
    Boolean(phone && phone.length === 10)
  );
  const phoneVerifiedResolved = Boolean(
    body.phoneVerified ?? isPhoneOtpProvider(authProvider)
  );

  const rawGender = String(body.gender ?? "Male");
  const gender: GenderOption =
    rawGender === "Female" || rawGender === "Other" ? rawGender : "Male";

  const paymentStatus =
    body.paymentStatus === "Paid" || body.paymentStatus === "paid" ? "Paid" : undefined;

  const config = getWhatsAppServerConfig();
  const record = await upsertCustomerLoginAsync({
    id,
    name,
    email,
    phone,
    gender,
    avatarUrl,
    authProvider,
    metaAppId: config.metaAppId,
    phoneVerified: phoneVerifiedResolved,
    phoneVerifiedAt:
      typeof body.phoneVerifiedAt === "string" ? body.phoneVerifiedAt : undefined,
    paymentStatus,
    amountInr: typeof body.paidAmountInr === "number" ? body.paidAmountInr : undefined,
    isOnline: true,
    incrementLoginCount: body.incrementLoginCount !== false,
  });

  return NextResponse.json({ ok: true, record });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? undefined;
  const phone = url.searchParams.get("phone") ?? undefined;
  const email = url.searchParams.get("email") ?? undefined;

  if (!id && !phone && !email) {
    return NextResponse.json(
      { ok: false, error: "Provide id, phone, or email query parameter." },
      { status: 400 }
    );
  }

  const removed = await removeCustomerLoginAsync({ id, phone, email });
  return NextResponse.json({ ok: true, removed });
}
