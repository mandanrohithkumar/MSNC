import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEMO_ACCOUNTS, ROOT_SUPER_ADMIN_ACCOUNT, ROOT_SUPER_ADMIN_EMAIL } from "@/lib/constants";

export type DirectMessageRole = "customer" | "owner" | "super_admin";
export type DirectMessageStatus = "Sent" | "Delivered" | "Read";

export interface DirectMessageRecord {
  id: string;
  senderId: string;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  senderRole: DirectMessageRole;
  recipientId: string;
  recipientName: string;
  recipientEmail: string;
  recipientRole: DirectMessageRole;
  applicationId?: string;
  subject?: string;
  body: string;
  status: DirectMessageStatus;
  createdAt: string;
  readAt?: string;
}

export interface PublicStaffRecipient {
  id: string;
  name: string;
  email: string;
  role: "owner" | "super_admin";
  avatarInitials: string;
  isOnline?: boolean;
}

interface MessageStoreFile {
  version: 1;
  updatedAt: string;
  messages: DirectMessageRecord[];
  staffDirectory: PublicStaffRecipient[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const PRIMARY_PATH = path.join(DATA_DIR, "direct-messages.json");
const TMP_PATH = path.join("/tmp", "msn-direct-messages.json");
const KV_KEY = "msn:direct_messages:v1";
const MAX_MESSAGES = 500;

const ROOT_ADMIN_RECIPIENT: PublicStaffRecipient = {
  id: ROOT_SUPER_ADMIN_ACCOUNT.id,
  name: ROOT_SUPER_ADMIN_ACCOUNT.name,
  email: ROOT_SUPER_ADMIN_EMAIL,
  role: "super_admin",
  avatarInitials: ROOT_SUPER_ADMIN_ACCOUNT.avatarInitials,
  isOnline: false,
};

const DEFAULT_OWNER_RECIPIENT: PublicStaffRecipient = {
  id: DEMO_ACCOUNTS.owner.id,
  name: DEMO_ACCOUNTS.owner.name,
  email: DEMO_ACCOUNTS.owner.email,
  role: "owner",
  avatarInitials: DEMO_ACCOUNTS.owner.avatarInitials,
  isOnline: true,
};

interface GlobalMessageRuntime {
  loaded?: boolean;
  store?: MessageStoreFile;
}

const g = globalThis as typeof globalThis & { __msnDirectMessages?: GlobalMessageRuntime };

function getKvConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim() ||
    "";
  if (!url || !token) return null;
  return { url, token };
}

function defaultStore(): MessageStoreFile {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    messages: [],
    staffDirectory: [ROOT_ADMIN_RECIPIENT, DEFAULT_OWNER_RECIPIENT],
  };
}

function ensureRootAdmin(list: PublicStaffRecipient[]): PublicStaffRecipient[] {
  const byKey = new Map<string, PublicStaffRecipient>();
  byKey.set(ROOT_SUPER_ADMIN_EMAIL.toLowerCase(), ROOT_ADMIN_RECIPIENT);
  const hasRealOwner = list.some(
    (s) => s && s.role === "owner" && s.email && s.email.toLowerCase() !== ROOT_SUPER_ADMIN_EMAIL.toLowerCase()
  );
  if (!hasRealOwner) {
    byKey.set(DEFAULT_OWNER_RECIPIENT.email.toLowerCase(), DEFAULT_OWNER_RECIPIENT);
  }
  for (const item of list) {
    if (!item || !item.id || !item.name || !item.email) continue;
    const role: "owner" | "super_admin" =
      item.role === "super_admin" ? "super_admin" : "owner";
    const key = item.email.trim().toLowerCase();
    const existing = byKey.get(key);
    byKey.set(key, {
      id: item.id,
      name: item.name.trim(),
      email: item.email.trim(),
      role: existing?.email.toLowerCase() === ROOT_SUPER_ADMIN_EMAIL.toLowerCase()
        ? "super_admin"
        : role,
      avatarInitials:
        item.avatarInitials ||
        item.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? "")
          .join("") ||
        "MS",
      isOnline: Boolean(item.isOnline),
    });
  }
  return Array.from(byKey.values());
}

function readDisk(filePath: string): MessageStoreFile | null {
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<MessageStoreFile>;
    if (parsed && Array.isArray(parsed.messages)) {
      return {
        version: 1,
        updatedAt:
          typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        messages: parsed.messages.slice(0, MAX_MESSAGES),
        staffDirectory: ensureRootAdmin(
          Array.isArray(parsed.staffDirectory) ? parsed.staffDirectory : []
        ),
      };
    }
  } catch {
    // ignore missing/corrupt file
  }
  return null;
}

function getRuntimeStore(): MessageStoreFile {
  if (!g.__msnDirectMessages) g.__msnDirectMessages = {};
  if (!g.__msnDirectMessages.loaded) {
    g.__msnDirectMessages.loaded = true;
    g.__msnDirectMessages.store =
      readDisk(PRIMARY_PATH) ?? readDisk(TMP_PATH) ?? defaultStore();
  }
  if (!g.__msnDirectMessages.store) {
    g.__msnDirectMessages.store = defaultStore();
  }
  g.__msnDirectMessages.store.staffDirectory = ensureRootAdmin(
    g.__msnDirectMessages.store.staffDirectory
  );
  return g.__msnDirectMessages.store;
}

function flushDisk(store: MessageStoreFile): void {
  const payload = JSON.stringify(store, null, 2);
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${PRIMARY_PATH}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, payload, "utf8");
    renameSync(tmp, PRIMARY_PATH);
  } catch {
    // Read-only serverless root — fallback to /tmp
    try {
      writeFileSync(TMP_PATH, payload, "utf8");
    } catch {
      // keep in-memory store active
    }
  }
}

async function readKvStore(): Promise<MessageStoreFile | null> {
  const kv = getKvConfig();
  if (!kv) return null;
  try {
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_KEY)}`, {
      headers: { Authorization: `Bearer ${kv.token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data?.result) return null;
    const parsed = JSON.parse(data.result) as Partial<MessageStoreFile>;
    if (!parsed || !Array.isArray(parsed.messages)) return null;
    return {
      version: 1,
      updatedAt:
        typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      messages: parsed.messages.slice(0, MAX_MESSAGES),
      staffDirectory: ensureRootAdmin(
        Array.isArray(parsed.staffDirectory) ? parsed.staffDirectory : []
      ),
    };
  } catch {
    return null;
  }
}

async function writeKvStore(store: MessageStoreFile): Promise<void> {
  const kv = getKvConfig();
  if (!kv) return;
  try {
    await fetch(`${kv.url}/set/${encodeURIComponent(KV_KEY)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kv.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(JSON.stringify(store)),
    });
  } catch {
    // non-fatal
  }
}

export async function loadMessageStoreAsync(): Promise<MessageStoreFile> {
  const local = getRuntimeStore();
  const remote = await readKvStore();
  if (!remote) return local;

  // Merge messages by ID (newest first)
  const msgMap = new Map<string, DirectMessageRecord>();
  for (const m of [...remote.messages, ...local.messages]) {
    if (!m?.id) continue;
    const prev = msgMap.get(m.id);
    if (!prev || (m.status === "Read" && prev.status !== "Read")) {
      msgMap.set(m.id, m);
    }
  }
  const merged: MessageStoreFile = {
    version: 1,
    updatedAt: new Date().toISOString(),
    messages: Array.from(msgMap.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, MAX_MESSAGES),
    staffDirectory: ensureRootAdmin([...remote.staffDirectory, ...local.staffDirectory]),
  };
  g.__msnDirectMessages!.store = merged;
  flushDisk(merged);
  return merged;
}

export async function addDirectMessageAsync(
  msg: Omit<DirectMessageRecord, "id" | "createdAt" | "status"> & {
    id?: string;
    createdAt?: string;
  }
): Promise<DirectMessageRecord> {
  const store = await loadMessageStoreAsync();
  const created: DirectMessageRecord = {
    ...msg,
    id:
      msg.id?.trim() ||
      `DMSG-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    status: "Sent",
    createdAt: msg.createdAt || new Date().toISOString(),
  };
  store.messages = [created, ...store.messages.filter((m) => m.id !== created.id)].slice(
    0,
    MAX_MESSAGES
  );
  store.updatedAt = new Date().toISOString();
  flushDisk(store);
  await writeKvStore(store);
  return created;
}

export async function markDirectMessagesReadAsync(input: {
  ids?: string[];
  viewerRole: DirectMessageRole;
  viewerId?: string;
  viewerEmail?: string;
}): Promise<number> {
  const store = await loadMessageStoreAsync();
  const now = new Date().toISOString();
  const idSet = new Set(input.ids ?? []);
  const emailLower = (input.viewerEmail ?? "").trim().toLowerCase();
  let updatedCount = 0;

  store.messages = store.messages.map((m) => {
    if (m.status === "Read") return m;
    const idMatch = idSet.size > 0 && idSet.has(m.id);
    const recipientMatch =
      m.recipientRole === input.viewerRole &&
      ((input.viewerId && m.recipientId === input.viewerId) ||
        (emailLower && m.recipientEmail.toLowerCase() === emailLower) ||
        input.viewerRole === "super_admin");
    if (idSet.size > 0 ? idMatch : recipientMatch) {
      updatedCount += 1;
      return { ...m, status: "Read", readAt: now };
    }
    return m;
  });

  if (updatedCount > 0) {
    store.updatedAt = now;
    flushDisk(store);
    await writeKvStore(store);
  }
  return updatedCount;
}

export async function syncStaffDirectoryAsync(
  staff: PublicStaffRecipient[]
): Promise<PublicStaffRecipient[]> {
  const store = await loadMessageStoreAsync();
  store.staffDirectory = ensureRootAdmin([...staff]);
  store.updatedAt = new Date().toISOString();
  flushDisk(store);
  await writeKvStore(store);
  return store.staffDirectory;
}

export async function deleteDirectMessageAsync(id: string): Promise<boolean> {
  const store = await loadMessageStoreAsync();
  const before = store.messages.length;
  store.messages = store.messages.filter((m) => m.id !== id);
  if (store.messages.length === before) return false;
  store.updatedAt = new Date().toISOString();
  flushDisk(store);
  await writeKvStore(store);
  return true;
}
