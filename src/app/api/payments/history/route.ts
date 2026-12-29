import { NextResponse } from "next/server";
import {
  deleteTransactionAsync,
  loadTransactionStoreAsync,
  upsertTransactionAsync,
} from "@/lib/server/transaction-store";
import type { PaymentMethod, TransactionRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeStatus(raw?: string): TransactionRecord["status"] {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "success" || v === "paid") return "Success";
  if (v === "failed" || v === "cancelled" || v === "expired") return "Failed";
  return "Pending";
}

function normalizeMethod(raw?: string): PaymentMethod {
  const v = (raw ?? "").trim().toLowerCase();
  if (v.includes("net") || v.includes("bank")) return "Net Banking";
  if (v.includes("card") || v.includes("credit") || v.includes("debit")) {
    return "Debit/Credit Card";
  }
  return "UPI";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = (url.searchParams.get("userId") ?? "").trim();
  const email = (url.searchParams.get("email") ?? "").trim().toLowerCase();
  const phone10 = (url.searchParams.get("phone") ?? "").replace(/\D/g, "").slice(-10);
  const role = (url.searchParams.get("role") ?? "customer").trim().toLowerCase();

  const store = await loadTransactionStoreAsync();

  let records = store.records;
  if (role !== "admin" && role !== "super_admin") {
    records = store.records.filter((r) => {
      const idMatch = Boolean(userId && r.customerId && r.customerId === userId);
      const emailMatch = Boolean(
        email && r.customerEmail && r.customerEmail.toLowerCase() === email
      );
      const phoneMatch = Boolean(
        phone10.length === 10 &&
          (r.customerPhone ?? "").replace(/\D/g, "").slice(-10) === phone10
      );
      return idMatch || emailMatch || phoneMatch;
    });
  }

  return NextResponse.json({
    ok: true,
    records,
    updatedAt: store.updatedAt,
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim() || undefined;
  const id = String(body.id ?? orderId ?? `TXN-${Date.now()}`).trim();
  const applicationId = String(body.applicationId ?? "").trim() || id;
  const serviceTitle = String(body.serviceTitle ?? "Portal Service").trim();
  const customerId = String(body.customerId ?? "").trim();
  const customerName = String(body.customerName ?? "Citizen").trim();
  const customerPhone = String(body.customerPhone ?? "").trim();
  const customerEmail = String(body.customerEmail ?? "").trim() || undefined;
  const amount = Number(body.amount);

  if (!customerId && !customerEmail && !customerPhone) {
    return NextResponse.json(
      { ok: false, error: "Customer identity is required to record payment history." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(amount) || amount < 0) {
    return NextResponse.json({ ok: false, error: "Invalid amount." }, { status: 400 });
  }

  const record: TransactionRecord = {
    id,
    orderId,
    applicationId,
    serviceTitle,
    customerId,
    customerName,
    customerPhone,
    customerEmail,
    amount: Number(amount.toFixed(2)),
    method: normalizeMethod(String(body.method ?? "UPI")),
    detail: String(body.detail ?? "Cashfree Checkout").trim().slice(0, 120),
    status: normalizeStatus(String(body.status ?? "Pending")),
    createdAt:
      typeof body.createdAt === "string" && body.createdAt.trim()
        ? body.createdAt
        : new Date().toISOString(),
  };

  const saved = await upsertTransactionAsync(record);
  return NextResponse.json({ ok: true, record: saved }, { status: 201 });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") ?? url.searchParams.get("orderId") ?? "").trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing id or orderId." }, { status: 400 });
  }
  const deleted = await deleteTransactionAsync(id);
  return NextResponse.json({ ok: true, deleted });
}
