import { NextResponse } from "next/server";
import {
  addDirectMessageAsync,
  deleteDirectMessageAsync,
  loadMessageStoreAsync,
  markDirectMessagesReadAsync,
  syncStaffDirectoryAsync,
  type DirectMessageRole,
  type PublicStaffRecipient,
} from "@/lib/server/message-store";
import {
  checkRateLimit,
  getClientIp,
  isSameOriginRequest,
  rateLimitResponse,
  sanitizePlainText,
} from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeRole(raw?: string | null): DirectMessageRole {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "admin" || v === "super_admin" || v === "superadmin") return "super_admin";
  if (v === "owner") return "owner";
  return "customer";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const viewerRole = normalizeRole(url.searchParams.get("viewerRole"));
  const viewerId = (url.searchParams.get("viewerId") ?? "").trim();
  const viewerEmail = (url.searchParams.get("viewerEmail") ?? "").trim().toLowerCase();

  const store = await loadMessageStoreAsync();
  const owners = store.staffDirectory.filter((s) => s.role === "owner");
  const superAdmins = store.staffDirectory.filter((s) => s.role === "super_admin");

  let messages = store.messages;
  if (viewerRole === "customer") {
    messages = store.messages.filter((m) => {
      const sentByMe =
        (viewerId && m.senderId === viewerId) ||
        (viewerEmail && m.senderEmail.toLowerCase() === viewerEmail);
      const sentToMe =
        m.recipientRole === "customer" &&
        ((viewerId && m.recipientId === viewerId) ||
          (viewerEmail && m.recipientEmail.toLowerCase() === viewerEmail));
      return Boolean(sentByMe || sentToMe);
    });
  } else if (viewerRole === "owner") {
    messages = store.messages.filter((m) => {
      const sentToMe =
        m.recipientRole === "owner" &&
        ((viewerId && m.recipientId === viewerId) ||
          (viewerEmail && m.recipientEmail.toLowerCase() === viewerEmail) ||
          m.recipientId === "ALL_OWNERS" ||
          (!viewerId && !viewerEmail));
      const sentByMe =
        (viewerId && m.senderId === viewerId) ||
        (viewerEmail && m.senderEmail.toLowerCase() === viewerEmail);
      return Boolean(sentToMe || sentByMe);
    });
  }
  // Super Admin receives ALL messages (addressed to Super Admin + oversight visibility of Owner threads)

  const unreadCount = messages.filter((m) => {
    if (m.status === "Read") return false;
    if (viewerRole === "super_admin") {
      return m.recipientRole === "super_admin";
    }
    if (viewerRole === "owner") {
      return (
        m.recipientRole === "owner" &&
        ((viewerId && m.recipientId === viewerId) ||
          (viewerEmail && m.recipientEmail.toLowerCase() === viewerEmail) ||
          m.recipientId === "ALL_OWNERS")
      );
    }
    return (
      m.recipientRole === "customer" &&
      ((viewerId && m.recipientId === viewerId) ||
        (viewerEmail && m.recipientEmail.toLowerCase() === viewerEmail))
    );
  }).length;

  return NextResponse.json({
    ok: true,
    messages,
    unreadCount,
    staff: {
      owners,
      superAdmins,
    },
    updatedAt: store.updatedAt,
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
  }
  const rl = checkRateLimit(`messages-post:${getClientIp(request)}`, 40, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  // Sync public staff directory (safe metadata only — never passwords)
  if (body.action === "sync_staff" && Array.isArray(body.staff)) {
    const cleanStaff: PublicStaffRecipient[] = [];
    for (const raw of body.staff) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const id = String(item.id ?? "").trim();
      const name = String(item.name ?? "").trim();
      const email = String(item.email ?? "").trim();
      const role = normalizeRole(String(item.role ?? "owner"));
      if (!id || !name || !email) continue;
      cleanStaff.push({
        id,
        name,
        email,
        role: role === "super_admin" ? "super_admin" : "owner",
        avatarInitials: String(item.avatarInitials ?? "").trim().slice(0, 3),
        isOnline: Boolean(item.isOnline),
      });
    }
    const staffDirectory = await syncStaffDirectoryAsync(cleanStaff);
    return NextResponse.json({
      ok: true,
      staff: {
        owners: staffDirectory.filter((s) => s.role === "owner"),
        superAdmins: staffDirectory.filter((s) => s.role === "super_admin"),
      },
    });
  }

  const senderId = String(body.senderId ?? "").trim();
  const senderName = String(body.senderName ?? "").trim();
  const senderEmail = String(body.senderEmail ?? "").trim();
  const senderPhone = String(body.senderPhone ?? "").trim() || undefined;
  const senderRole = normalizeRole(String(body.senderRole ?? "customer"));

  const recipientId = String(body.recipientId ?? "").trim();
  const recipientName = String(body.recipientName ?? "").trim();
  const recipientEmail = String(body.recipientEmail ?? "").trim();
  const recipientRole = normalizeRole(String(body.recipientRole ?? "super_admin"));

  const applicationId = sanitizePlainText(body.applicationId, 64) || undefined;
  const subject = sanitizePlainText(body.subject, 140) || undefined;
  const messageBody = sanitizePlainText(body.body, 4000);

  if (!senderId || !senderName) {
    return NextResponse.json({ ok: false, error: "Sender details are required." }, { status: 400 });
  }
  if (!recipientId || !recipientName) {
    return NextResponse.json({ ok: false, error: "Please select a recipient." }, { status: 400 });
  }
  if (!messageBody) {
    return NextResponse.json({ ok: false, error: "Message text cannot be empty." }, { status: 400 });
  }

  const saved = await addDirectMessageAsync({
    senderId,
    senderName,
    senderEmail,
    senderPhone,
    senderRole,
    recipientId,
    recipientName,
    recipientEmail,
    recipientRole,
    applicationId,
    subject,
    body: messageBody,
  });

  return NextResponse.json({ ok: true, message: saved }, { status: 201 });
}

export async function PATCH(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const ids = Array.isArray(body.ids)
    ? body.ids.map((id) => String(id).trim()).filter(Boolean)
    : undefined;
  const viewerRole = normalizeRole(String(body.viewerRole ?? "customer"));
  const viewerId = String(body.viewerId ?? "").trim() || undefined;
  const viewerEmail = String(body.viewerEmail ?? "").trim() || undefined;

  const updatedCount = await markDirectMessagesReadAsync({
    ids,
    viewerRole,
    viewerId,
    viewerEmail,
  });

  return NextResponse.json({ ok: true, updatedCount });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") ?? "").trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing message id." }, { status: 400 });
  }
  const deleted = await deleteDirectMessageAsync(id);
  return NextResponse.json({ ok: true, deleted });
}
