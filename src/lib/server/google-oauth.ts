import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const GOOGLE_STATE_COOKIE_NAME = "msn_google_oauth_state";
export const GOOGLE_SESSION_COOKIE_NAME = "msn_google_auth";
const GOOGLE_STATE_TTL_SECONDS = 600; // 10 minutes
const GOOGLE_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUriOverride: string;
  configured: boolean;
  missingKeys: string[];
}

export interface GoogleOAuthStatePayload {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  exp: number;
}

export interface GoogleSessionPayload {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  verifiedAt: string;
  exp: number;
}

interface GlobalGoogleRuntime {
  secret?: string;
}

const g = globalThis as typeof globalThis & { __msnGoogleAuthRuntime?: GlobalGoogleRuntime };

function getSigningSecret(): string {
  if (!g.__msnGoogleAuthRuntime) g.__msnGoogleAuthRuntime = {};
  const rt = g.__msnGoogleAuthRuntime;
  if (!rt.secret) {
    const envSecret = process.env.OTP_SESSION_SECRET?.trim();
    if (envSecret && envSecret.length >= 16) {
      rt.secret = envSecret;
    } else if (process.env.GOOGLE_CLIENT_SECRET?.trim()) {
      rt.secret = createHash("sha256")
        .update(`msn-google-auth:${process.env.GOOGLE_CLIENT_SECRET.trim()}`)
        .digest("hex");
    } else {
      if (process.env.NODE_ENV === "production") {
        throw new Error(
          "OTP_SESSION_SECRET (min 16 chars) or GOOGLE_CLIENT_SECRET must be set in production."
        );
      }
      rt.secret = randomBytes(32).toString("hex");
    }
  }
  return rt.secret;
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const clientId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  const redirectUriOverride = (process.env.GOOGLE_REDIRECT_URI ?? "").trim();

  const missingKeys: string[] = [];
  if (!clientId) missingKeys.push("GOOGLE_CLIENT_ID");
  if (!clientSecret) missingKeys.push("GOOGLE_CLIENT_SECRET");

  return {
    clientId,
    clientSecret,
    redirectUriOverride,
    configured: missingKeys.length === 0,
    missingKeys,
  };
}

export function getRequestOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedHost) {
    const proto = forwardedProto === "http" ? "http" : "https";
    return `${proto}://${forwardedHost}`;
  }
  const url = new URL(request.url);
  return url.origin;
}

export function getGoogleRedirectUri(request: Request, config: GoogleOAuthConfig): string {
  if (config.redirectUriOverride) return config.redirectUriOverride;
  return `${getRequestOrigin(request)}/api/auth/google/callback`;
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function generateOAuthState(): string {
  return randomBytes(24).toString("base64url");
}

function signPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyPayload<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expectedSig = createHmac("sha256", getSigningSecret()).update(encoded).digest();
    const actualSig = Buffer.from(sig, "base64url");
    if (expectedSig.length !== actualSig.length) return null;
    if (!timingSafeEqual(expectedSig, actualSig)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function signGoogleStateCookie(input: {
  state: string;
  codeVerifier: string;
  redirectUri: string;
}): string {
  const payload: GoogleOAuthStatePayload = {
    state: input.state,
    codeVerifier: input.codeVerifier,
    redirectUri: input.redirectUri,
    exp: Date.now() + GOOGLE_STATE_TTL_SECONDS * 1000,
  };
  return signPayload(payload);
}

export function verifyGoogleStateCookie(token: string | undefined): GoogleOAuthStatePayload | null {
  return verifyPayload<GoogleOAuthStatePayload>(token);
}

export function signGoogleSessionCookie(input: {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}): { token: string; payload: GoogleSessionPayload } {
  const payload: GoogleSessionPayload = {
    sub: input.sub,
    email: input.email.trim().toLowerCase(),
    name: input.name.trim(),
    picture: input.picture,
    verifiedAt: new Date().toISOString(),
    exp: Date.now() + GOOGLE_SESSION_TTL_SECONDS * 1000,
  };
  return { token: signPayload(payload), payload };
}

export function verifyGoogleSessionCookie(token: string | undefined): GoogleSessionPayload | null {
  return verifyPayload<GoogleSessionPayload>(token);
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export { GOOGLE_STATE_TTL_SECONDS, GOOGLE_SESSION_TTL_SECONDS };
