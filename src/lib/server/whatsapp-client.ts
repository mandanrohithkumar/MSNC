import { toE164Digits, type WhatsAppServerConfig } from "./auth-config";

export interface SendWhatsAppOtpResult {
  ok: true;
  messageId: string;
  metaAppId: string;
  metaStatus: number;
  recipient: string;
}

export interface SendWhatsAppOtpError {
  ok: false;
  status: number;
  metaStatus?: number;
  error: string;
  metaErrorCode?: number;
  recipient: string;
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
  // Strictly normalize the user-entered phone number: strip spaces, dashes, "+", etc.
  const stripped = String(phone10).replace(/\D/g, "");
  const recipient =
    stripped.length === 10 ? toE164Digits(stripped, config.defaultCountryCode || "91") : stripped;
  const formattedRecipient = `+${recipient}`;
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
      let friendlyMsg: string;
      if (code === 131030) {
        friendlyMsg = `Meta Error #131030 (HTTP ${response.status}) for ${formattedRecipient}: Verify ${formattedRecipient} inside Meta App ${config.metaAppId} → WhatsApp → Step 1. Try it out → Manage phone number list.`;
      } else if (code === 190 || response.status === 401) {
        friendlyMsg =
          "WhatsApp access token expired — click Generate token in Meta Developer Portal and update WHATSAPP_ACCESS_TOKEN in Vercel.";
      } else {
        friendlyMsg = `Meta WhatsApp API (App ID ${config.metaAppId}, HTTP ${response.status}${
          code !== undefined ? `, Code #${code}` : ""
        }): ${baseMsg}`;
      }
      return {
        ok: false,
        status: response.status >= 500 ? 502 : response.status,
        metaStatus: response.status,
        error: friendlyMsg,
        metaErrorCode: code,
        recipient: formattedRecipient,
      };
    }

    const messageId = data.messages?.[0]?.id?.trim();
    if (!messageId) {
      return {
        ok: false,
        status: 502,
        metaStatus: response.status,
        error: `Meta WhatsApp API (HTTP ${response.status}) did not return a valid messages[0].id for ${formattedRecipient}.`,
        recipient: formattedRecipient,
      };
    }

    console.info(
      `[WhatsApp Cloud API Accepted] mode=${config.sendMode} to=${formattedRecipient} httpStatus=${response.status} messageId=${messageId}`
    );

    return {
      ok: true,
      messageId,
      metaAppId: config.metaAppId,
      metaStatus: response.status,
      recipient: formattedRecipient,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: `Failed to reach Meta WhatsApp Business API (App ID ${config.metaAppId}) for ${formattedRecipient}: ${
        err instanceof Error ? err.message : "Network error"
      }`,
      recipient: formattedRecipient,
    };
  }
}
