import { createHash, randomBytes } from "node:crypto";

export interface DigiLockerConfig {
  configured: boolean;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  authorizeUrl: string;
  tokenUrl: string;
  issuedDocsUrl: string;
}

export const DIGILOCKER_STATE_COOKIE_NAME = "msn_digilocker_state";
export const DIGILOCKER_TOKEN_COOKIE_NAME = "msn_digilocker_token";

export function getDigiLockerConfig(): DigiLockerConfig {
  const clientId = (process.env.DIGILOCKER_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.DIGILOCKER_CLIENT_SECRET ?? "").trim();
  const redirectUri = (process.env.DIGILOCKER_REDIRECT_URI ?? "").trim();

  return {
    configured: Boolean(clientId && clientSecret && redirectUri),
    clientId,
    clientSecret,
    redirectUri,
    authorizeUrl:
      (process.env.DIGILOCKER_AUTHORIZE_URL ?? "").trim() ||
      "https://digilocker.meripehchaan.gov.in/public/oauth2/1/authorize",
    tokenUrl:
      (process.env.DIGILOCKER_TOKEN_URL ?? "").trim() ||
      "https://digilocker.meripehchaan.gov.in/public/oauth2/2/token",
    issuedDocsUrl:
      (process.env.DIGILOCKER_ISSUED_DOCS_URL ?? "").trim() ||
      "https://digilocker.meripehchaan.gov.in/public/oauth2/2/files/issued",
  };
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string; state: string } {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  const state = randomBytes(16).toString("hex");
  return { codeVerifier, codeChallenge, state };
}

export function buildDigiLockerAuthorizeUrl(input: {
  config: DigiLockerConfig;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL(input.config.authorizeUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.config.clientId);
  url.searchParams.set("redirect_uri", input.config.redirectUri);
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}
