import { NextResponse } from "next/server";
import { BANK_OPTIONS } from "@/lib/constants";
import { getCashfreeConfig } from "@/lib/server/cashfree";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const cf = getCashfreeConfig();
  return NextResponse.json({
    ok: true,
    source: cf.configured ? "cashfree_catalog" : "portal_indian_banks",
    cashfreeConfigured: cf.configured,
    note: "Final Netbanking availability inside Cashfree Hosted Checkout is controlled by Cashfree Dashboard → Payment Methods → Netbanking.",
    banks: BANK_OPTIONS,
  });
}
