import type { LockerEntry } from "./types";

export interface VaultProfile {
  id: string;
  label: string;
  createdAt: string;
}

export const SELF_PROFILE_ID = "self";
export const DOC_VAULT_UPDATED_EVENT = "msn:doc-vault-updated";

export function getUserVaultKey(user?: { id?: string; email?: string } | null): string {
  return (user?.id || user?.email || "guest").replace(/[^a-zA-Z0-9_-]/g, "_");
}

function profilesStorageKey(userKey: string): string {
  return `msn_doc_profiles_v1_${userKey}`;
}

function activeProfileStorageKey(userKey: string): string {
  return `msn_doc_active_profile_v1_${userKey}`;
}

function profileVaultStorageKey(userKey: string, profileId: string): string {
  return `msn_doc_profile_vault_v1_${userKey}_${profileId}`;
}

export function emitVaultUpdated(userKey: string, profileId?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent(DOC_VAULT_UPDATED_EVENT, {
        detail: { userKey, profileId: profileId ?? null },
      })
    );
  } catch {
    // ignore
  }
}

export function readVaultProfiles(userKey: string): VaultProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(profilesStorageKey(userKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is VaultProfile =>
        Boolean(p) &&
        typeof (p as VaultProfile).id === "string" &&
        typeof (p as VaultProfile).label === "string" &&
        (p as VaultProfile).id !== SELF_PROFILE_ID
    );
  } catch {
    return [];
  }
}

export function writeVaultProfiles(userKey: string, profiles: VaultProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(profilesStorageKey(userKey), JSON.stringify(profiles));
    emitVaultUpdated(userKey);
  } catch {
    // ignore storage quota errors
  }
}

export function readActiveProfileId(userKey: string): string {
  if (typeof window === "undefined") return SELF_PROFILE_ID;
  try {
    const raw = window.localStorage.getItem(activeProfileStorageKey(userKey));
    if (!raw) return SELF_PROFILE_ID;
    if (raw === SELF_PROFILE_ID) return SELF_PROFILE_ID;
    const profiles = readVaultProfiles(userKey);
    return profiles.some((p) => p.id === raw) ? raw : SELF_PROFILE_ID;
  } catch {
    return SELF_PROFILE_ID;
  }
}

export function writeActiveProfileId(userKey: string, profileId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(activeProfileStorageKey(userKey), profileId);
    emitVaultUpdated(userKey, profileId);
  } catch {
    // ignore
  }
}

export function readProfileVault(
  userKey: string,
  profileId: string
): Record<string, LockerEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(profileVaultStorageKey(userKey, profileId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, LockerEntry>;
  } catch {
    return {};
  }
}

export function writeProfileVault(
  userKey: string,
  profileId: string,
  vault: Record<string, LockerEntry>
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      profileVaultStorageKey(userKey, profileId),
      JSON.stringify(vault)
    );
    emitVaultUpdated(userKey, profileId);
  } catch {
    // ignore storage quota errors
  }
}

export function upsertProfileVaultEntry(
  userKey: string,
  profileId: string,
  entry: LockerEntry
): Record<string, LockerEntry> {
  const current = readProfileVault(userKey, profileId);
  const next = { ...current, [entry.docTypeId]: entry };
  writeProfileVault(userKey, profileId, next);
  return next;
}

export function deleteProfileVault(userKey: string, profileId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(profileVaultStorageKey(userKey, profileId));
    emitVaultUpdated(userKey, profileId);
  } catch {
    // ignore
  }
}
