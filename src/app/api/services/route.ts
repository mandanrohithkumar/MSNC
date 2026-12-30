import { NextResponse } from "next/server";
import {
  deleteCustomServiceAsync,
  loadCustomServicesAsync,
  upsertCustomServiceAsync,
} from "@/lib/server/service-store";
import type { ServiceItem } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const store = await loadCustomServicesAsync();
  return NextResponse.json({
    ok: true,
    services: store.customServices,
    updatedAt: store.updatedAt,
  });
}

export async function POST(request: Request) {
  let body: Partial<ServiceItem>;
  try {
    body = (await request.json()) as Partial<ServiceItem>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const categoryName = String(body.categoryName ?? "").trim();
  const price = Number(body.price);

  if (!title) {
    return NextResponse.json({ ok: false, error: "Service Name is required." }, { status: 400 });
  }
  if (!categoryName) {
    return NextResponse.json({ ok: false, error: "Category is required." }, { status: 400 });
  }
  if (!Number.isFinite(price) || price < 0) {
    return NextResponse.json({ ok: false, error: "Valid Service Fee is required." }, { status: 400 });
  }

  const group: "meeseva" | "online" = body.group === "meeseva" ? "meeseva" : "online";
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  const id =
    typeof body.id === "string" && body.id.trim()
      ? body.id.trim()
      : `${group === "meeseva" ? "ms" : "ow"}-custom-${slug || "svc"}-${Date.now().toString(36)}`;

  const categoryId =
    typeof body.categoryId === "string" && body.categoryId.trim()
      ? body.categoryId.trim()
      : group === "meeseva"
        ? "meeseva"
        : categoryName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "custom-online";

  const created: ServiceItem = {
    id,
    group,
    categoryId,
    categoryName,
    title,
    description:
      String(body.description ?? "").trim() || `${title} application & portal submission.`,
    price: Math.max(0, Math.round(price)),
    waitingTime: String(body.waitingTime ?? "").trim() || "3–5 Working Days",
    officialUrl:
      String(body.officialUrl ?? "").trim() || "https://ts.meeseva.telangana.gov.in/",
    iconName: String(body.iconName ?? "").trim() || (group === "meeseva" ? "FileCheck2" : "Globe"),
    filterTags: Array.isArray(body.filterTags) ? body.filterTags : [categoryId, group],
    requiredDocs: Array.isArray(body.requiredDocs)
      ? body.requiredDocs.map((d) => String(d).trim()).filter(Boolean)
      : ["Aadhaar Card"],
    fields: Array.isArray(body.fields) ? body.fields : [],
    isActive: body.isActive !== false,
    ownerInstructions:
      typeof body.ownerInstructions === "string" && body.ownerInstructions.trim()
        ? body.ownerInstructions.trim()
        : undefined,
    customBoxes: Array.isArray(body.customBoxes) ? body.customBoxes : undefined,
  };

  const saved = await upsertCustomServiceAsync(created);
  return NextResponse.json({ ok: true, service: saved }, { status: 201 });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") ?? "").trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing service id." }, { status: 400 });
  }
  const deleted = await deleteCustomServiceAsync(id);
  return NextResponse.json({ ok: true, deleted });
}
