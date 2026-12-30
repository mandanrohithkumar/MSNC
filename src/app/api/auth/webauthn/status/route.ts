import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rpId = (process.env.WEBAUTHN_RP_ID ?? "").trim() || "www.msncommunications.com";
  const origin =
    (process.env.WEBAUTHN_ORIGIN ?? "").trim() || "https://www.msncommunications.com";

  return NextResponse.json({
    ok: true,
    enabled: Boolean(process.env.WEBAUTHN_RP_ID && process.env.WEBAUTHN_ORIGIN),
    rpId,
    origin,
    note: "Browser WebAuthn / Passkey verification uses otp/google fallback until WEBAUTHN_RP_ID, WEBAUTHN_ORIGIN, and shared KV storage are enabled.",
  });
}
