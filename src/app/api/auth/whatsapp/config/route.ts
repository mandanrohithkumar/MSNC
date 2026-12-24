import { NextResponse } from "next/server";
import { CENTER_SUPPORT } from "@/lib/constants";
import { getWhatsAppServerConfig } from "@/lib/server/auth-config";
import { getSmsServerConfig } from "@/lib/server/sms-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getWhatsAppServerConfig();
  const smsConfig = getSmsServerConfig();
  return NextResponse.json({
    appEnv: config.appEnv,
    metaAppId: config.metaAppId,
    graphApiVersion: config.graphApiVersion,
    whatsappConfigured: config.whatsappConfigured,
    tokenConfigured: Boolean(config.accessToken),
    phoneNumberIdConfigured: Boolean(config.phoneNumberId),
    templateConfigured: Boolean(config.templateName),
    smsConfigured: smsConfig.smsConfigured,
    smsProvider: smsConfig.provider,
    missingEnvKeys: config.missingWhatsAppKeys,
    supportPhone: CENTER_SUPPORT.phone,
    supportEmail: CENTER_SUPPORT.email,
    deliveryMode: config.whatsappConfigured
      ? "whatsapp"
      : config.allowDevFallback
        ? "sandbox"
        : "unconfigured",
    sendMode: config.sendMode,
    fixedFeeInr: config.fixedFeeInr,
    currency: "INR",
    merchantVpa: config.merchantVpa,
    merchantName: config.merchantName,
    otpExpirySeconds: config.otpExpirySeconds,
    resendCooldownSeconds: config.resendCooldownSeconds,
  });
}
