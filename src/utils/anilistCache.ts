import type { AniListListsSuccess } from '../api/authClient';

export const ANILIST_CACHE_PREFIX = 'anilist_cache_';
export const ANILIST_LIST_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_VERSION = 1;

export interface AniListCacheStorage {
  readonly length: number;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
}

interface AniListListsCacheEnvelope {
  version: number;
  cachedAt: number;
  payload: AniListListsSuccess;
}

export interface AniListListsCacheSnapshot {
  payload: AniListListsSuccess;
  cachedAt: number;
}

function getStorage(storage?: AniListCacheStorage | null): AniListCacheStorage | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Cache one complete authenticated AniList collection per account. The username is
 * preferred so the localStorage key stays recognizable; the AniList ID is a fallback.
 */
export function getAniListListsCacheKey(
  usernameOrId: string | number | null | undefined
): string | null {
  const identity = String(usernameOrId ?? '').trim().toLowerCase();
  if (!identity) return null;
  return `${ANILIST_CACHE_PREFIX}${encodeURIComponent(identity)}_lists`;
}

function isAniListListsSuccess(value: unknown): value is AniListListsSuccess {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AniListListsSuccess>;
  return (
    candidate.ok === true &&
    typeof candidate.username === 'string' &&
    Array.isArray(candidate.entries) &&
    Array.isArray(candidate.lists) &&
    Array.isArray(candidate.favorites) &&
    candidate.lists.every(
      (list) =>
        Boolean(list) &&
        typeof list.id === 'string' &&
        typeof list.name === 'string' &&
        Array.isArray(list.entries)
    )
  );
}

export function readAniListListsCacheSnapshot(
  usernameOrId: string | number | null | undefined,
  storage?: AniListCacheStorage | null
): AniListListsCacheSnapshot | null {
  const key = getAniListListsCacheKey(usernameOrId);
  const target = getStorage(storage);
  if (!key || !target) return null;

  try {
    const raw = target.getItem(key);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as Partial<AniListListsCacheEnvelope>;
    if (
      envelope.version !== CACHE_VERSION ||
      !Number.isFinite(envelope.cachedAt) ||
      !isAniListListsSuccess(envelope.payload)
    ) {
      return null;
    }
    return { payload: envelope.payload, cachedAt: envelope.cachedAt as number };
  } catch {
    return null;
  }
}

/** Read cached data even when stale, so it can render while an expired cache refreshes. */
export function readAniListListsCache(
  usernameOrId: string | number | null | undefined,
  storage?: AniListCacheStorage | null
): AniListListsSuccess | null {
  return readAniListListsCacheSnapshot(usernameOrId, storage)?.payload ?? null;
}

export function isAniListListsCacheFresh(cachedAt: number, now = Date.now()): boolean {
  return (
    Number.isFinite(cachedAt) &&
    cachedAt > 0 &&
    now >= cachedAt &&
    now - cachedAt < ANILIST_LIST_CACHE_TTL_MS
  );
}

export function writeAniListListsCache(
  usernameOrId: string | number | null | undefined,
  payload: AniListListsSuccess,
  storage?: AniListCacheStorage | null
): boolean {
  const key = getAniListListsCacheKey(usernameOrId);
  const target = getStorage(storage);
  if (!key || !target || !isAniListListsSuccess(payload)) return false;

  try {
    target.setItem(
      key,
      JSON.stringify({ version: CACHE_VERSION, cachedAt: Date.now(), payload })
    );
    return true;
  } catch {
    // The app continues to work online when browser storage is full or unavailable.
    return false;
  }
}

/** Remove every user-scoped AniList cache entry (called during logout). */
export function clearAniListListsCache(storage?: AniListCacheStorage | null): void {
  const target = getStorage(storage);
  if (!target) return;

  try {
    const keys: string[] = [];
    for (let index = 0; index < target.length; index += 1) {
      const key = target.key(index);
      if (key?.startsWith(ANILIST_CACHE_PREFIX)) keys.push(key);
    }
    for (const key of keys) target.removeItem(key);
  } catch {
    // Ignore restricted or unavailable localStorage.
  }
}
