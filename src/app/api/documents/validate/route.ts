import { NextResponse } from "next/server";
import {
  ALLOWED_DOC_EXTENSIONS,
  ALLOWED_DOC_MIME_TYPES,
  MAX_DOCUMENT_BYTES,
  MIN_APPROVAL_CONFIDENCE,
  detectRealMimeFromMagicBytes,
  formatRejectionMessage,
  getFileExtensionLower,
  getValidationRule,
  type DocumentValidationResult,
} from "@/lib/document-validation-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    message?: string;
    code?: number;
  };
}

function rejectedResponse(
  expectedDocumentType: string,
  detectedDocumentType: string,
  failedChecks: string[],
  status = 422,
  customReason?: string
) {
  const result: DocumentValidationResult = {
    expectedDocumentType,
    detectedDocumentType,
    isExactMatch: false,
    passedChecks: [],
    failedChecks,
    confidence: 0,
    decision: "REJECTED",
    rejectionReason: formatRejectionMessage(
      expectedDocumentType,
      customReason ?? failedChecks[0]
    ),
  };
  return NextResponse.json(result, { status });
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return rejectedResponse(
      "Document",
      "Unknown",
      ["Invalid multipart/form-data upload request."],
      400
    );
  }

  const docTypeId = String(formData.get("docTypeId") ?? "").trim();
  const fileEntry = formData.get("file");

  const rule = getValidationRule(docTypeId);
  if (!rule) {
    return rejectedResponse(
      String(formData.get("expectedDocumentType") ?? "Document"),
      "Unknown",
      ["Unknown or unsupported document upload slot."],
      400
    );
  }

  if (!fileEntry || !(fileEntry instanceof File)) {
    return rejectedResponse(
      rule.expectedDocumentType,
      "Missing File",
      ["No file was attached for validation."],
      400
    );
  }

  const file = fileEntry;
  const ext = getFileExtensionLower(file.name);
  if (!ALLOWED_DOC_EXTENSIONS.has(ext)) {
    return rejectedResponse(
      rule.expectedDocumentType,
      `Unsupported format (.${ext || "unknown"})`,
      ["Only PDF, JPG, JPEG, and PNG files are allowed."],
      400
    );
  }

  if (file.size <= 0) {
    return rejectedResponse(
      rule.expectedDocumentType,
      "Empty File",
      ["The uploaded file is empty (0 bytes)."],
      400
    );
  }

  if (file.size > MAX_DOCUMENT_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return rejectedResponse(
      rule.expectedDocumentType,
      "Oversized File",
      [`File size (${sizeMb} MB) exceeds the strict 5 MB limit.`],
      413
    );
  }

  const declaredMime = (file.type || "").toLowerCase();
  if (declaredMime && !ALLOWED_DOC_MIME_TYPES.has(declaredMime) && declaredMime !== "image/jpg") {
    return rejectedResponse(
      rule.expectedDocumentType,
      declaredMime,
      ["Unsupported MIME type. Only PDF, JPG, JPEG, and PNG are allowed."],
      400
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const realMime = detectRealMimeFromMagicBytes(bytes);

  if (!realMime) {
    return rejectedResponse(
      rule.expectedDocumentType,
      "Corrupted or Spoofed File",
      ["File signature (magic bytes) does not match a valid PDF, JPG, or PNG file."],
      400
    );
  }

  // Ensure file extension matches real magic-byte format (prevents renamed files)
  const expectedExtOk =
    (realMime === "application/pdf" && ext === "pdf") ||
    (realMime === "image/jpeg" && (ext === "jpg" || ext === "jpeg")) ||
    (realMime === "image/png" && ext === "png");
  if (!expectedExtOk) {
    return rejectedResponse(
      rule.expectedDocumentType,
      `Mismatched file type (${realMime} with .${ext})`,
      [`File extension .${ext} does not match its actual content type (${realMime}).`],
      400
    );
  }

  const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) {
    return rejectedResponse(
      rule.expectedDocumentType,
      "Verification Service Unavailable",
      ["GEMINI_API_KEY is not configured on the server for real-time OCR & Vision AI validation."],
      503,
      "Document AI validator is not configured yet. Add GEMINI_API_KEY in .env.local and Vercel, then retry."
    );
  }

  const model = (process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite").trim() || "gemini-3.5-flash-lite";
  const base64Data = Buffer.from(bytes).toString("base64");

  const isPassportPhoto = rule.docTypeId === "identity:passport-size-photograph";
  const minConfidence = isPassportPhoto ? 0.78 : MIN_APPROVAL_CONFIDENCE;

  const systemPrompt = isPassportPhoto
    ? [
        "You are an Indian Government & MeeSeva Passport Size Photograph Verification AI.",
        "Inspect the uploaded image carefully and fairly for official Indian passport / MeeSeva / PAN photo submission.",
        "IMPORTANT ACCEPTANCE RULES (DO NOT FALSELY REJECT):",
        "1. Plain uniform backgrounds are ALL VALID — including WHITE, OFF-WHITE, LIGHT GREY, and standard LIGHT BLUE / BLUE backgrounds commonly used in Indian passport/MeeSeva/PAN photos.",
        "2. Clear, well-lit direct MOBILE CAMERA captures, live front-camera selfies, AND clean photos taken of a printed passport photograph are ALL VALID. Do NOT reject them as 'Screen Photograph' or 'not a direct digital file' unless there are clearly visible phone/laptop bezels, browser bars, app UI borders, or heavy distorted moiré lines covering the face.",
        "3. Approve (isExactMatch=true, decision='APPROVED', failedChecks=[]) whenever a single clear human face is centered, facing forward, reasonably well-lit, and not covered by sunglasses/masks or heavy blur/glare.",
        "4. Only REJECT if: (a) unrelated to a face/portrait (e.g., ID card, signature, document, random object), (b) multiple people / group photo, (c) sunglasses or mask obstructing the face, (d) extremely blurry, dark, or unreadable, or (e) clearly a distorted photo of a device screen showing visible UI chrome/borders.",
        "5. If rejecting, provide a short, actionable rejectionReason explaining exactly what to fix (e.g., 'Please retake in brighter lighting with your face centered' or 'Please remove sunglasses and avoid visible screen borders').",
      ].join("\n")
    : [
        "You are a strict Indian Government & KYC Document Verification AI executing a ZERO CROSS-UPLOAD policy.",
        "Inspect the uploaded document (image or PDF) visually and via OCR carefully.",
        "Rules:",
        "1. First identify EXACTLY what the uploaded file truly is (detectedDocumentType).",
        "2. Check image/document quality: reject unreadable, heavily blurred, heavily cropped, corrupted, dark, glare-obscured, screenshot-of-nothing, or blank files.",
        "3. Compare strictly against the expectedDocumentType and EVERY mandatoryCheck listed below.",
        "4. If the uploaded file is ANY different document type (even a related one, e.g., Aadhaar in PAN slot, Class X in Class XII slot, selfie in Signature slot, Birth in Death slot, Vehicle Insurance in Life Insurance slot), set isExactMatch=false and decision='REJECTED'.",
        "5. Only set decision='APPROVED' when isExactMatch=true, failedChecks is empty ([]), 100% of mandatory checks pass, and confidence >= 0.85.",
        "6. Be concise, objective, and specific inside passedChecks, failedChecks, and rejectionReason.",
        "7. Do NOT approve based on guessing or partial hints. When in doubt, REJECT.",
      ].join("\n");

  const userPrompt = JSON.stringify(
    {
      expectedDocumentType: rule.expectedDocumentType,
      category: rule.categoryName,
      fileName: file.name,
      mimeType: realMime,
      mandatoryChecks: rule.mandatoryChecks,
      strictRejectHints: rule.rejectHints,
    },
    null,
    2
  );

  const responseSchema = {
    type: "OBJECT",
    properties: {
      expectedDocumentType: { type: "STRING" },
      detectedDocumentType: { type: "STRING" },
      isExactMatch: { type: "BOOLEAN" },
      passedChecks: { type: "ARRAY", items: { type: "STRING" } },
      failedChecks: { type: "ARRAY", items: { type: "STRING" } },
      confidence: { type: "NUMBER" },
      decision: { type: "STRING", enum: ["APPROVED", "REJECTED"] },
      rejectionReason: { type: "STRING", nullable: true },
    },
    required: [
      "expectedDocumentType",
      "detectedDocumentType",
      "isExactMatch",
      "passedChecks",
      "failedChecks",
      "confidence",
      "decision",
      "rejectionReason",
    ],
  };

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    const aiRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [
              { text: userPrompt },
              {
                inline_data: {
                  mime_type: realMime,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema,
        },
      }),
      cache: "no-store",
    });

    const aiPayload = (await aiRes.json().catch(() => ({}))) as GeminiGenerateResponse;

    if (!aiRes.ok) {
      const msg = aiPayload.error?.message ?? `Gemini API returned HTTP ${aiRes.status}`;
      console.error("[Document Validate] Gemini error:", aiRes.status, msg);
      return rejectedResponse(
        rule.expectedDocumentType,
        "Verification Error",
        [`AI validation error (HTTP ${aiRes.status}): ${msg}`],
        502,
        "Unable to verify this document right now. Please try again shortly."
      );
    }

    const rawText = aiPayload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!rawText) {
      return rejectedResponse(
        rule.expectedDocumentType,
        "Unreadable Response",
        ["AI validator returned an empty response."],
        502
      );
    }

    let parsed: Partial<DocumentValidationResult>;
    try {
      parsed = JSON.parse(rawText) as Partial<DocumentValidationResult>;
    } catch {
      return rejectedResponse(
        rule.expectedDocumentType,
        "Unparseable Response",
        ["AI validator returned invalid JSON."],
        502
      );
    }

    const detectedDocumentType = String(parsed.detectedDocumentType ?? "Unknown Document").trim();
    const isExactMatch = Boolean(parsed.isExactMatch);
    const passedChecks = Array.isArray(parsed.passedChecks)
      ? parsed.passedChecks.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const failedChecks = Array.isArray(parsed.failedChecks)
      ? parsed.failedChecks.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const confidenceRaw = Number(parsed.confidence);
    const confidence = Number.isFinite(confidenceRaw)
      ? Math.max(0, Math.min(1, confidenceRaw))
      : 0;

    // Server-side fail-closed enforcement: require exact match, zero failed checks, and threshold confidence
    const approved =
      parsed.decision === "APPROVED" &&
      isExactMatch &&
      failedChecks.length === 0 &&
      passedChecks.length > 0 &&
      confidence >= minConfidence;

    if (!approved && failedChecks.length === 0) {
      if (!isExactMatch) {
        failedChecks.push(
          `Detected "${detectedDocumentType}" instead of "${rule.expectedDocumentType}".`
        );
      } else if (confidence < minConfidence) {
        failedChecks.push(
          `Confidence score (${Math.round(confidence * 100)}%) is below the required ${Math.round(
            minConfidence * 100
          )}% threshold.`
        );
      } else {
        failedChecks.push("One or more mandatory verification checks did not pass.");
      }
    }

    const result: DocumentValidationResult = {
      expectedDocumentType: rule.expectedDocumentType,
      detectedDocumentType,
      isExactMatch: approved ? true : isExactMatch,
      passedChecks,
      failedChecks: approved ? [] : failedChecks,
      confidence: Number(confidence.toFixed(2)),
      decision: approved ? "APPROVED" : "REJECTED",
      rejectionReason: approved
        ? null
        : formatRejectionMessage(
            rule.expectedDocumentType,
            parsed.rejectionReason || failedChecks[0]
          ),
    };

    return NextResponse.json(result, { status: approved ? 200 : 422 });
  } catch (err) {
    console.error(
      "[Document Validate] Unexpected error:",
      err instanceof Error ? err.message : "unknown"
    );
    return rejectedResponse(
      rule.expectedDocumentType,
      "Network Error",
      ["Failed to reach the Vision AI validation service."],
      502
    );
  }
}
