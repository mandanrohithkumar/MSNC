import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DIGILOCKER_TOKEN_COOKIE_NAME, getDigiLockerConfig } from "@/lib/server/digilocker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getDigiLockerConfig();
  if (!config.configured) {
    return NextResponse.json({
      ok: true,
      configured: false,
      connected: false,
      documents: [],
      message:
        "DigiLocker requires API Setu credentials (DIGILOCKER_CLIENT_ID, DIGILOCKER_CLIENT_SECRET, DIGILOCKER_REDIRECT_URI).",
    });
  }

  const cookieStore = await cookies();
  const accessToken = cookieStore.get(DIGILOCKER_TOKEN_COOKIE_NAME)?.value;
  if (!accessToken) {
    return NextResponse.json({
      ok: true,
      configured: true,
      connected: false,
      documents: [],
    });
  }

  try {
    const res = await fetch(config.issuedDocsUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, configured: true, connected: false, error: `DigiLocker returned HTTP ${res.status}.` },
        { status: 502 }
      );
    }
    const data = (await res.json().catch(() => ({}))) as { items?: unknown[] };
    return NextResponse.json({
      ok: true,
      configured: true,
      connected: true,
      documents: Array.isArray(data.items) ? data.items : [],
    });
  } catch {
    return NextResponse.json(
      { ok: false, configured: true, connected: false, error: "Could not reach DigiLocker API." },
      { status: 502 }
    );
  }
}
