const DB_NAME = "msn_meeseva_files_v1";
const STORE_NAME = "uploaded_blobs";
const DB_VERSION = 1;

// Safe inline base64 limit persisted alongside IndexedDB so real uploads survive reloads & cross-tab sync
export const MAX_INLINE_DATA_URL_BYTES = 2 * 1024 * 1024; // 2 MB

interface StoredFileBlob {
  id: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
  savedAt: string;
}

// In-memory fallback if IndexedDB is blocked (e.g., private browsing edge cases)
const memoryFallback = new Map<string, StoredFileBlob>();

// Session-scoped blob: URL cache revoked ONLY on file replace, delete, clear, or page unload
const sessionBlobUrls = new Map<string, string>();
let unloadListenerBound = false;

function bindUnloadCleanup(): void {
  if (unloadListenerBound || typeof window === "undefined") return;
  unloadListenerBound = true;
  window.addEventListener("beforeunload", () => {
    for (const url of sessionBlobUrls.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    sessionBlobUrls.clear();
  });
}

export function getOrCreateSessionBlobUrl(fileKey: string, blob: Blob): string {
  bindUnloadCleanup();
  const existing = sessionBlobUrls.get(fileKey);
  if (existing) return existing;
  const nextUrl = URL.createObjectURL(blob);
  sessionBlobUrls.set(fileKey, nextUrl);
  return nextUrl;
}

export function getSessionBlobUrl(fileKey: string): string | null {
  return sessionBlobUrls.get(fileKey) ?? null;
}

export function revokeSessionBlobUrl(fileKey: string): void {
  const existing = sessionBlobUrls.get(fileKey);
  if (existing) {
    try {
      URL.revokeObjectURL(existing);
    } catch {
      // ignore
    }
    sessionBlobUrls.delete(fileKey);
  }
}

export function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read file as data URL"));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader error"));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = "application/octet-stream"): Blob | null {
  try {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const base64 = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+)/i);
    const mimeType = mimeMatch?.[1] || fallbackMime;
    const isBase64 = /;base64/i.test(header);

    if (!isBase64) {
      return new Blob([decodeURIComponent(base64)], { type: mimeType });
    }

    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

export async function saveUploadedFile(file: File, id?: string): Promise<string> {
  const fileId = id ?? `FILE-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const record: StoredFileBlob = {
    id: fileId,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    blob: file,
    savedAt: new Date().toISOString(),
  };

  // Replace any prior cached object URL for this key cleanly
  revokeSessionBlobUrl(fileId);
  memoryFallback.set(fileId, record);
  getOrCreateSessionBlobUrl(fileId, file);

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // in-memory fallback already populated above
  }
  return fileId;
}

export async function getUploadedFile(fileId: string): Promise<StoredFileBlob | null> {
  const memRecord = memoryFallback.get(fileId);
  if (memRecord?.blob) return memRecord;

  try {
    const db = await openDB();
    const record = await new Promise<StoredFileBlob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(fileId);
      req.onsuccess = () => resolve((req.result as StoredFileBlob | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record?.blob) {
      memoryFallback.set(fileId, record);
      return record;
    }
  } catch {
    // fall through
  }
  return null;
}

export async function deleteUploadedFile(fileId: string): Promise<void> {
  memoryFallback.delete(fileId);
  revokeSessionBlobUrl(fileId);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(fileId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function clearAllUploadedFiles(): Promise<void> {
  memoryFallback.clear();
  for (const url of sessionBlobUrls.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
  sessionBlobUrls.clear();
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
