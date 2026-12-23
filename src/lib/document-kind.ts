export type DocumentKind = "image" | "pdf" | "other";

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "bmp", "svg", "avif"]);
const DOC_EXTENSIONS = new Set(["doc", "docx", "csv", "txt", "xls", "xlsx", "ppt", "pptx", "rtf", "odt"]);
const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  ...IMAGE_EXTENSIONS,
  "pdf",
  ...DOC_EXTENSIONS,
]);

export const UPLOAD_ACCEPT_ATTR =
  ".pdf,.jpg,.jpeg,.png,.webp,.gif,.doc,.docx,.csv,.txt,.xls,.xlsx,.ppt,.pptx,.rtf,.odt";

export function getDocumentExtension(fileName = "", mimeType = ""): string {
  const cleanName = fileName.trim();
  const dotIdx = cleanName.lastIndexOf(".");
  if (dotIdx !== -1 && dotIdx < cleanName.length - 1) {
    return cleanName.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
  }
  const cleanMime = mimeType.toLowerCase();
  if (cleanMime === "application/pdf") return "pdf";
  if (cleanMime === "image/jpeg") return "jpg";
  if (cleanMime === "image/png") return "png";
  if (cleanMime === "image/webp") return "webp";
  if (cleanMime === "image/gif") return "gif";
  if (cleanMime === "image/svg+xml") return "svg";
  if (cleanMime === "text/csv") return "csv";
  if (cleanMime === "text/plain") return "txt";
  if (cleanMime.includes("wordprocessingml")) return "docx";
  if (cleanMime === "application/msword") return "doc";
  if (cleanMime.includes("spreadsheetml")) return "xlsx";
  if (cleanMime === "application/vnd.ms-excel") return "xls";
  return "";
}

export function detectDocumentKind(mimeType = "", fileName = ""): DocumentKind {
  const cleanMime = mimeType.trim().toLowerCase();
  const ext = getDocumentExtension(fileName, cleanMime);

  if (cleanMime === "application/pdf" || ext === "pdf") {
    return "pdf";
  }
  if (cleanMime.startsWith("image/") || IMAGE_EXTENSIONS.has(ext)) {
    return "image";
  }
  return "other";
}

export function getFormatLabel(fileName = "", mimeType = ""): string {
  const ext = getDocumentExtension(fileName, mimeType);
  if (ext) return ext.toUpperCase();
  const sub = mimeType.split("/")[1]?.split(";")[0]?.trim();
  return sub ? sub.toUpperCase() : "FILE";
}

export function isAllowedUploadFile(file: File): boolean {
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("image/") || mime === "application/pdf") return true;
  if (
    mime === "text/plain" ||
    mime === "text/csv" ||
    mime === "application/msword" ||
    mime.includes("wordprocessingml") ||
    mime.includes("spreadsheetml") ||
    mime.includes("presentationml") ||
    mime === "application/vnd.ms-excel" ||
    mime === "application/rtf"
  ) {
    return true;
  }
  const ext = getDocumentExtension(file.name, mime);
  return ALLOWED_UPLOAD_EXTENSIONS.has(ext);
}
