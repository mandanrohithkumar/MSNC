import { CENTER_SUPPORT } from "@/lib/constants";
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
  isAllowedListError?: boolean;
}

interface GraphErrorBody {
  error?: {
    message?: string;
    code?: number;
    error_subcode?: number;
    type?: string;
    fbtrace_id?: string;
    error_data?: {
      messaging_product?: string;
      details?: string;
    };
  };
}

interface GraphSuccessBody {
  messages?: Array<{ id?: string; message_status?: string }>;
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
          recipient_type: "individual",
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
      const subcode = data.error?.error_subcode;
      const baseMsg =
        data.error?.error_data?.details ??
        data.error?.message ??
        `WhatsApp Graph API returned HTTP ${response.status}`;
      const isAllowedListError = code === 131030;

      // Always log raw Meta error details server-side (never expose secrets)
      console.error("[WhatsApp Cloud API Error]", {
        metaAppId: config.metaAppId,
        appEnv: config.appEnv,
        httpStatus: response.status,
        code,
        subcode,
        message: baseMsg,
        fbtraceId: data.error?.fbtrace_id,
      });

      const isProd = config.appEnv === "production";
      let friendlyMsg: string;

      if (isProd) {
        friendlyMsg = `Unable to deliver WhatsApp OTP right now. Please retry or contact MSN Communications support at ${CENTER_SUPPORT.phone} or ${CENTER_SUPPORT.email}.`;
      } else if (isAllowedListError) {
        friendlyMsg = `Meta WhatsApp API (#131030): +${recipient} is not in the allowed recipient list. Add this number under Meta App ${config.metaAppId} → WhatsApp → API Setup → Recipient phone number list, or switch to a live Business number with an approved Authentication template.`;
      } else {
        friendlyMsg = `Meta WhatsApp API (App ID ${config.metaAppId}): ${baseMsg}`;
      }

      return {
        ok: false,
        status: response.status >= 500 ? 502 : 400,
        error: friendlyMsg,
        metaErrorCode: code,
        isAllowedListError,
      };
    }

    const messageId = data.messages?.[0]?.id?.trim();
    if (!messageId) {
      console.error("[WhatsApp Cloud API Error] Missing message wamid in 2xx response", {
        metaAppId: config.metaAppId,
        appEnv: config.appEnv,
        httpStatus: response.status,
      });
      return {
        ok: false,
        status: 502,
        error:
          config.appEnv === "production"
            ? `Unable to confirm WhatsApp OTP delivery. Please retry or contact MSN Communications support at ${CENTER_SUPPORT.phone} or ${CENTER_SUPPORT.email}.`
            : `Meta WhatsApp API (App ID ${config.metaAppId}) returned 2xx without a message wamid.`,
      };
    }

    return {
      ok: true,
      messageId,
      metaAppId: config.metaAppId,
    };
  } catch (err) {
    console.error("[WhatsApp Cloud API Network Error]", {
      metaAppId: config.metaAppId,
      appEnv: config.appEnv,
      error: err instanceof Error ? err.message : "Network error",
    });
    return {
      ok: false,
      status: 502,
      error:
        config.appEnv === "production"
          ? `Unable to reach WhatsApp service right now. Please retry or contact MSN Communications support at ${CENTER_SUPPORT.phone} or ${CENTER_SUPPORT.email}.`
          : `Failed to reach Meta WhatsApp Business API (App ID ${config.metaAppId}): ${
              err instanceof Error ? err.message : "Network error"
            }`,
    };
  }
}
