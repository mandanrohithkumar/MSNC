import { NextResponse } from "next/server";
import { getWhatsAppServerConfig } from "@/lib/server/auth-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getWhatsAppServerConfig();
  return NextResponse.json({
    metaAppId: config.metaAppId,
    graphApiVersion: config.graphApiVersion,
    whatsappConfigured: config.whatsappConfigured,
    tokenConfigured: Boolean(config.accessToken),
    phoneNumberIdConfigured: Boolean(config.phoneNumberId),
    templateConfigured: Boolean(config.templateName),
    missingEnvKeys: config.missingWhatsAppKeys,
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
