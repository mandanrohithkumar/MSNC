import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  DIGILOCKER_STATE_COOKIE_NAME,
  DIGILOCKER_TOKEN_COOKIE_NAME,
  getDigiLockerConfig,
} from "@/lib/server/digilocker";
import { isSecureRequest } from "@/lib/server/auth-config";
import { safeEqual } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const origin = reqUrl.origin;
  const code = reqUrl.searchParams.get("code")?.trim();
  const state = reqUrl.searchParams.get("state")?.trim();
  const config = getDigiLockerConfig();

  if (!config.configured) {
    return NextResponse.redirect(`${origin}/?digilocker_error=not_configured`);
  }
  if (!code || !state) {
    return NextResponse.redirect(`${origin}/?digilocker_error=missing_code`);
  }

  const cookieStore = await cookies();
  const rawState = cookieStore.get(DIGILOCKER_STATE_COOKIE_NAME)?.value;
  if (!rawState) {
    return NextResponse.redirect(`${origin}/?digilocker_error=missing_state`);
  }

  let saved: { state?: string; codeVerifier?: string };
  try {
    saved = JSON.parse(rawState) as { state?: string; codeVerifier?: string };
  } catch {
    return NextResponse.redirect(`${origin}/?digilocker_error=invalid_state`);
  }

  if (!saved.state || !saved.codeVerifier || !safeEqual(saved.state, state)) {
    return NextResponse.redirect(`${origin}/?digilocker_error=state_mismatch`);
  }

  try {
    const tokenRes = await fetch(config.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        code_verifier: saved.codeVerifier,
      }).toString(),
      cache: "no-store",
    });

    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
    };

    if (!tokenRes.ok || !tokenData.access_token) {
      return NextResponse.redirect(`${origin}/?digilocker_error=token_exchange_failed`);
    }

    const res = NextResponse.redirect(`${origin}/?digilocker=connected`);
    res.cookies.delete(DIGILOCKER_STATE_COOKIE_NAME);
    res.cookies.set(DIGILOCKER_TOKEN_COOKIE_NAME, tokenData.access_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: Math.min(tokenData.expires_in ?? 1800, 3600),
    });
    return res;
  } catch {
    return NextResponse.redirect(`${origin}/?digilocker_error=network_error`);
  }
}
