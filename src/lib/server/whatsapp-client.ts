import { toE164Digits, type WhatsAppServerConfig } from "./auth-config";

export interface SendWhatsAppOtpResult {
  ok: true;
  messageId: string;
  metaAppId: string;
}

export interface SendWhatsAppOtpError {
  ok: false;
  status: number;
  error: string;
  metaErrorCode?: number;
}

interface GraphErrorBody {
  error?: {
    message?: string;
    code?: number;
    error_subcode?: number;
    type?: string;
  };
}

interface GraphSuccessBody {
  messages?: Array<{ id?: string }>;
}

export async function sendWhatsAppOtpViaMeta(params: {
  config: WhatsAppServerConfig;
  phone10: string;
  otp: string;
}): Promise<SendWhatsAppOtpResult | SendWhatsAppOtpError> {
  const { config, phone10, otp } = params;
  const recipient = toE164Digits(phone10, config.defaultCountryCode);
  const endpoint = `https://graph.facebook.com/${config.graphApiVersion}/${encodeURIComponent(
    config.phoneNumberId
  )}/messages`;

  const bodyPayload =
    config.sendMode === "text"
      ? {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          type: "text",
          text: {
            preview_url: false,
            body: `MSN Communication Portal: Your verification OTP is ${otp}. Valid for ${Math.floor(
              config.otpExpirySeconds / 60
            )} minutes. Do not share this code with anyone.`,
          },
        }
      : {
          messaging_product: "whatsapp",
          to: recipient,
          type: "template",
          template: {
            name: config.templateName,
            language: { code: config.templateLang },
            components: [
              {
                type: "body",
                parameters: [{ type: "text", text: otp }],
              },
              ...(config.templateCopyCodeButton
                ? [
                    {
                      type: "button",
                      sub_type: "url",
                      index: "0",
                      parameters: [{ type: "text", text: otp }],
                    },
                  ]
                : []),
            ],
          },
        };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload),
      cache: "no-store",
    });

    const data = (await response.json().catch(() => ({}))) as GraphSuccessBody & GraphErrorBody;

    if (!response.ok) {
      const code = data.error?.code;
      const baseMsg = data.error?.message ?? `WhatsApp Graph API returned HTTP ${response.status}`;
      const friendlyMsg =
        code === 131030
          ? `${baseMsg}. In Meta Development/Test mode, add +${recipient} under WhatsApp → Step 1. Try it out → Recipient → Manage phone number list (App ID ${config.metaAppId}). To message any WhatsApp number, complete Step 2. Production setup with a real Business number & approved Authentication template.`
          : `Meta WhatsApp API (App ID ${config.metaAppId}): ${baseMsg}`;
      return {
        ok: false,
        status: response.status >= 500 ? 502 : 400,
        error: friendlyMsg,
        metaErrorCode: code,
      };
    }

    const messageId = data.messages?.[0]?.id ?? "unknown";
    return {
      ok: true,
      messageId,
      metaAppId: config.metaAppId,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: `Failed to reach Meta WhatsApp Business API (App ID ${config.metaAppId}): ${
        err instanceof Error ? err.message : "Network error"
      }`,
    };
  }
}
