import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isSecureRequest } from "@/lib/server/auth-config";
import { upsertCustomerLoginAsync } from "@/lib/server/customer-store";
import {
  GOOGLE_SESSION_COOKIE_NAME,
  GOOGLE_SESSION_TTL_SECONDS,
  GOOGLE_STATE_COOKIE_NAME,
  getGoogleOAuthConfig,
  getRequestOrigin,
  safeEqualStrings,
  signGoogleSessionCookie,
  verifyGoogleStateCookie,
} from "@/lib/server/google-oauth";
import {
  STAFF_SESSION_COOKIE_NAME,
  STAFF_SESSION_TTL_SECONDS,
  isAllowedSuperAdminEmail,
  signStaffSession,
} from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface GoogleTokenResponse {
  id_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenInfoResponse {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  exp?: string;
}

function redirectWithError(origin: string, code: string) {
  const url = new URL("/", origin);
  url.searchParams.set("auth_error", code);
  const res = NextResponse.redirect(url);
  res.cookies.delete(GOOGLE_STATE_COOKIE_NAME);
  return res;
}

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  const reqUrl = new URL(request.url);
  const oauthError = reqUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(origin, oauthError === "access_denied" ? "google_denied" : "google_failed");
  }

  const code = reqUrl.searchParams.get("code")?.trim();
  const state = reqUrl.searchParams.get("state")?.trim();
  if (!code || !state) {
    return redirectWithError(origin, "google_missing_code");
  }

  const config = getGoogleOAuthConfig();
  if (!config.configured) {
    return redirectWithError(origin, "google_not_configured");
  }

  const cookieStore = await cookies();
  const savedStateToken = cookieStore.get(GOOGLE_STATE_COOKIE_NAME)?.value;
  const savedState = verifyGoogleStateCookie(savedStateToken);
  if (!savedState || !safeEqualStrings(savedState.state, state)) {
    return redirectWithError(origin, "google_invalid_state");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: savedState.redirectUri,
        grant_type: "authorization_code",
        code_verifier: savedState.codeVerifier,
      }).toString(),
      cache: "no-store",
    });

    const tokenData = (await tokenRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!tokenRes.ok || !tokenData.id_token) {
      console.error("[Google OAuth] Token exchange failed:", tokenRes.status, tokenData.error);
      return redirectWithError(origin, "google_token_failed");
    }

    const infoUrl = new URL("https://oauth2.googleapis.com/tokeninfo");
    infoUrl.searchParams.set("id_token", tokenData.id_token);
    const infoRes = await fetch(infoUrl.toString(), { cache: "no-store" });
    const info = (await infoRes.json().catch(() => ({}))) as GoogleTokenInfoResponse;

    const emailVerified = info.email_verified === true || info.email_verified === "true";
    const expMs = info.exp ? Number(info.exp) * 1000 : 0;
    if (
      !infoRes.ok ||
      info.aud !== config.clientId ||
      !info.sub ||
      !info.email ||
      !emailVerified ||
      (expMs && Date.now() > expMs)
    ) {
      console.error("[Google OAuth] ID token verification failed");
      return redirectWithError(origin, "google_verify_failed");
    }

    const displayName = info.name?.trim() || info.email.split("@")[0] || "Google User";
    const googleCustomerId = `USR-G-${info.sub.replace(/[^a-zA-Z0-9]/g, "").slice(-10) || Date.now()}`;
    await upsertCustomerLoginAsync({
      id: googleCustomerId,
      name: displayName,
      email: info.email,
      phone: "",
      avatarUrl: info.picture,
      authProvider: "google",
      phoneVerified: false,
      isOnline: true,
    });

    const { token } = signGoogleSessionCookie({
      sub: info.sub,
      email: info.email,
      name: displayName,
      picture: info.picture,
    });

    const successUrl = new URL("/", origin);
    successUrl.searchParams.set("google_auth", "1");
    const response = NextResponse.redirect(successUrl);
    response.cookies.delete(GOOGLE_STATE_COOKIE_NAME);
    response.cookies.set(GOOGLE_SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: GOOGLE_SESSION_TTL_SECONDS,
    });
    if (isAllowedSuperAdminEmail(info.email)) {
      const staffToken = signStaffSession({
        id: "USR-ADM-ROOT",
        email: info.email.toLowerCase(),
        name: displayName,
        role: "admin",
        provider: "google",
      });
      response.cookies.set(STAFF_SESSION_COOKIE_NAME, staffToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(request),
        path: "/",
        maxAge: STAFF_SESSION_TTL_SECONDS,
      });
    } else {
      response.cookies.delete(STAFF_SESSION_COOKIE_NAME);
    }
    return response;
  } catch (err) {
    console.error(
      "[Google OAuth] Unexpected error:",
      err instanceof Error ? err.message : "unknown"
    );
    return redirectWithError(origin, "google_failed");
  }
}
