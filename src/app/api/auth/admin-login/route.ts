import { NextResponse } from "next/server";
import { ROOT_SUPER_ADMIN_ACCOUNT } from "@/lib/constants";
import { isSecureRequest } from "@/lib/server/auth-config";
import {
  STAFF_SESSION_COOKIE_NAME,
  STAFF_SESSION_TTL_SECONDS,
  checkRateLimit,
  getClientIp,
  isAllowedSuperAdminEmail,
  isSameOriginRequest,
  rateLimitResponse,
  signStaffSession,
  verifyRootSuperAdminPassword,
} from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
  }
  const rl = checkRateLimit(`admin-login:${getClientIp(request)}`, 10, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (!isAllowedSuperAdminEmail(email)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized Super Admin email address." },
      { status: 403 }
    );
  }

  const configured = Boolean((process.env.ROOT_SUPER_ADMIN_PASSWORD ?? "").trim());
  if (!configured) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Password fallback is disabled until ROOT_SUPER_ADMIN_PASSWORD is configured in Vercel. Please sign in with your authorized Google account.",
      },
      { status: 503 }
    );
  }

  if (!verifyRootSuperAdminPassword(password)) {
    return NextResponse.json(
      { ok: false, error: "Invalid Super Admin credentials." },
      { status: 401 }
    );
  }

  const token = signStaffSession({
    id: ROOT_SUPER_ADMIN_ACCOUNT.id,
    email,
    name: ROOT_SUPER_ADMIN_ACCOUNT.name,
    role: "admin",
    provider: "credentials",
  });

  const res = NextResponse.json({
    ok: true,
    user: {
      ...ROOT_SUPER_ADMIN_ACCOUNT,
      email,
    },
  });
  res.cookies.set(STAFF_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: STAFF_SESSION_TTL_SECONDS,
  });
  return res;
}
