export interface SmsConfig {
  smsConfigured: boolean;
  provider: "fast2sms" | "twilio" | null;
  fast2smsApiKey: string;
  twilioAccountSid: string;
  twilioAuthToken: string;
  twilioFromNumber: string;
}

export interface SendSmsOtpResult {
  ok: true;
  provider: "fast2sms" | "twilio";
  messageId: string;
}

export interface SendSmsOtpError {
  ok: false;
  unconfigured?: boolean;
  status: number;
  error: string;
}

export function getSmsServerConfig(): SmsConfig {
  const fast2smsApiKey = (process.env.FAST2SMS_API_KEY ?? "").trim();
  const twilioAccountSid = (process.env.TWILIO_ACCOUNT_SID ?? "").trim();
  const twilioAuthToken = (process.env.TWILIO_AUTH_TOKEN ?? "").trim();
  const twilioFromNumber = (process.env.TWILIO_PHONE_NUMBER ?? "").trim();

  if (fast2smsApiKey) {
    return {
      smsConfigured: true,
      provider: "fast2sms",
      fast2smsApiKey,
      twilioAccountSid,
      twilioAuthToken,
      twilioFromNumber,
    };
  }

  if (twilioAccountSid && twilioAuthToken && twilioFromNumber) {
    return {
      smsConfigured: true,
      provider: "twilio",
      fast2smsApiKey,
      twilioAccountSid,
      twilioAuthToken,
      twilioFromNumber,
    };
  }

  return {
    smsConfigured: false,
    provider: null,
    fast2smsApiKey,
    twilioAccountSid,
    twilioAuthToken,
    twilioFromNumber,
  };
}

export async function sendSmsOtp(params: {
  phone10: string;
  otp: string;
  expiryMinutes?: number;
  countryCode?: string;
}): Promise<SendSmsOtpResult | SendSmsOtpError> {
  const cfg = getSmsServerConfig();
  if (!cfg.smsConfigured || !cfg.provider) {
    return {
      ok: false,
      unconfigured: true,
      status: 503,
      error:
        "SMS OTP fallback is not configured yet. Add FAST2SMS_API_KEY (or Twilio credentials) in Vercel/local env vars to send normal SMS OTPs.",
    };
  }

  const expiryMins = params.expiryMinutes ?? 5;
  const cc = (params.countryCode ?? "91").replace(/\D/g, "") || "91";

  if (cfg.provider === "fast2sms") {
    try {
      const response = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: cfg.fast2smsApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: "otp",
          variables_values: params.otp,
          numbers: params.phone10,
        }),
        cache: "no-store",
      });

      const data = (await response.json().catch(() => ({}))) as {
        return?: boolean;
        request_id?: string;
        message?: string | string[];
      };

      if (!response.ok || data.return === false) {
        const rawMsg = Array.isArray(data.message)
          ? data.message.join(", ")
          : data.message ?? `HTTP ${response.status}`;
        return {
          ok: false,
          status: response.status >= 500 ? 502 : 400,
          error: `SMS OTP (Fast2SMS): ${rawMsg}`,
        };
      }

      return {
        ok: true,
        provider: "fast2sms",
        messageId: data.request_id ?? "fast2sms",
      };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        error: `Failed to reach Fast2SMS: ${err instanceof Error ? err.message : "Network error"}`,
      };
    }
  }

  // Twilio SMS provider
  try {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      cfg.twilioAccountSid
    )}/Messages.json`;
    const auth = Buffer.from(`${cfg.twilioAccountSid}:${cfg.twilioAuthToken}`).toString("base64");
    const form = new URLSearchParams({
      To: `+${cc}${params.phone10}`,
      From: cfg.twilioFromNumber,
      Body: `MSN Communication OTP: ${params.otp}. Valid for ${expiryMins} minutes. Do not share this code.`,
    });

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      cache: "no-store",
    });

    const data = (await response.json().catch(() => ({}))) as {
      sid?: string;
      message?: string;
    };

    if (!response.ok || !data.sid) {
      return {
        ok: false,
        status: response.status >= 500 ? 502 : 400,
        error: `SMS OTP (Twilio): ${data.message ?? `HTTP ${response.status}`}`,
      };
    }

    return {
      ok: true,
      provider: "twilio",
      messageId: data.sid,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: `Failed to reach Twilio SMS: ${err instanceof Error ? err.message : "Network error"}`,
    };
  }
}
