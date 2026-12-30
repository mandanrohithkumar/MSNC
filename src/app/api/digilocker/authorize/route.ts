import { NextResponse } from "next/server";
import {
  DIGILOCKER_STATE_COOKIE_NAME,
  buildDigiLockerAuthorizeUrl,
  generatePkcePair,
  getDigiLockerConfig,
} from "@/lib/server/digilocker";
import { isSecureRequest } from "@/lib/server/auth-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const config = getDigiLockerConfig();
  if (!config.configured) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        error:
          "DigiLocker integration is awaiting API Setu / MeriPehchaan credentials (DIGILOCKER_CLIENT_ID, DIGILOCKER_CLIENT_SECRET, DIGILOCKER_REDIRECT_URI).",
      },
      { status: 503 }
    );
  }

  const { codeVerifier, codeChallenge, state } = generatePkcePair();
  const authorizeUrl = buildDigiLockerAuthorizeUrl({ config, state, codeChallenge });
  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(
    DIGILOCKER_STATE_COOKIE_NAME,
    JSON.stringify({ state, codeVerifier }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 60 * 10,
    }
  );
  return response;
}
