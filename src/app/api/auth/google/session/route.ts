import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  GOOGLE_SESSION_COOKIE_NAME,
  getGoogleOAuthConfig,
  verifyGoogleSessionCookie,
} from "@/lib/server/google-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(GOOGLE_SESSION_COOKIE_NAME)?.value;
  const session = verifyGoogleSessionCookie(token);
  const config = getGoogleOAuthConfig();

  if (!session) {
    return NextResponse.json(
      { ok: false, authenticated: false, googleConfigured: config.configured },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: true,
    authenticated: true,
    googleConfigured: config.configured,
    user: {
      sub: session.sub,
      email: session.email,
      name: session.name,
      picture: session.picture,
      verifiedAt: session.verifiedAt,
    },
  });
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(GOOGLE_SESSION_COOKIE_NAME);
  return response;
}
