import { NextResponse } from "next/server";
import { isSecureRequest } from "@/lib/server/auth-config";
import {
  GOOGLE_STATE_COOKIE_NAME,
  GOOGLE_STATE_TTL_SECONDS,
  generateOAuthState,
  generatePkcePair,
  getGoogleOAuthConfig,
  getGoogleRedirectUri,
  getRequestOrigin,
  signGoogleStateCookie,
} from "@/lib/server/google-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const config = getGoogleOAuthConfig();
  const origin = getRequestOrigin(request);

  if (!config.configured) {
    const fallbackUrl = new URL("/", origin);
    fallbackUrl.searchParams.set("auth_error", "google_not_configured");
    return NextResponse.redirect(fallbackUrl);
  }

  const redirectUri = getGoogleRedirectUri(request, config);
  const state = generateOAuthState();
  const { codeVerifier, codeChallenge } = generatePkcePair();

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", config.clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(
    GOOGLE_STATE_COOKIE_NAME,
    signGoogleStateCookie({ state, codeVerifier, redirectUri }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: GOOGLE_STATE_TTL_SECONDS,
    }
  );
  return response;
}
