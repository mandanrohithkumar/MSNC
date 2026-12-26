import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Meta WhatsApp Cloud API Webhook verification endpoint.
 * Set Callback URL in Meta Dashboard -> WhatsApp -> Step 2. Production setup:
 *   https://<your-vercel-domain>/api/webhooks/whatsapp
 * Set WHATSAPP_WEBHOOK_VERIFY_TOKEN to the exact same Verify Token you enter in Meta.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  const expectedToken = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "").trim();
  if (!expectedToken) {
    return NextResponse.json(
      { ok: false, error: "WHATSAPP_WEBHOOK_VERIFY_TOKEN is not configured on the server." },
      { status: 503 }
    );
  }

  if (mode === "subscribe" && token === expectedToken && challenge) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json({ ok: false, error: "Webhook verification failed." }, { status: 403 });
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      object?: string;
      entry?: Array<{
        id?: string;
        changes?: Array<{
          field?: string;
          value?: {
            statuses?: Array<{
              id?: string;
              status?: string;
              recipient_id?: string;
              errors?: Array<{ code?: number; title?: string; message?: string; error_data?: { details?: string } }>;
            }>;
            messages?: Array<{ id?: string; from?: string; type?: string }>;
          };
        }>;
      }>;
    };

    if (payload.object === "whatsapp_business_account" && Array.isArray(payload.entry)) {
      for (const entry of payload.entry) {
        for (const change of entry.changes ?? []) {
          const statuses = change.value?.statuses ?? [];
          for (const s of statuses) {
            const errDetails = s.errors?.length
              ? ` errors=${JSON.stringify(
                  s.errors.map((e) => ({
                    code: e.code,
                    title: e.title,
                    message: e.message,
                    details: e.error_data?.details,
                  }))
                )}`
              : "";
            const line = `[WhatsApp Webhook] status=${s.status ?? "unknown"} id=${s.id ?? ""} to=${s.recipient_id ?? ""}${errDetails}`;
            if (s.status === "failed" || s.errors?.length) {
              console.error(line);
            } else {
              console.info(line);
            }
          }
          const messages = change.value?.messages ?? [];
          for (const m of messages) {
            console.info(
              `[WhatsApp Webhook] incoming type=${m.type ?? "unknown"} from=${m.from ?? ""} id=${m.id ?? ""}`
            );
          }
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid webhook JSON." }, { status: 400 });
  }
}
