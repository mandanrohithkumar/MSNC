import { NextResponse } from "next/server";
import { getWhatsAppServerConfig } from "@/lib/server/auth-config";
import { listCustomerLogins, removeCustomerLogin } from "@/lib/server/customer-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getWhatsAppServerConfig();
  const records = listCustomerLogins();
  const totalRevenueInr = records.reduce((sum, r) => sum + (r.paidAmountInr || 0), 0);

  return NextResponse.json({
    ok: true,
    metaAppId: config.metaAppId,
    fixedFeeInr: config.fixedFeeInr,
    summary: {
      totalCustomers: records.length,
      whatsappVerifiedCount: records.filter((r) => r.phoneVerified).length,
      paidCount: records.filter((r) => r.paymentStatus === "Paid").length,
      totalRevenueInr,
    },
    records,
  });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? undefined;
  const phone = url.searchParams.get("phone") ?? undefined;

  if (!id && !phone) {
    return NextResponse.json(
      { ok: false, error: "Provide id or phone query parameter." },
      { status: 400 }
    );
  }

  const removed = removeCustomerLogin({ id, phone });
  return NextResponse.json({ ok: true, removed });
}
