import type { TrailerItem } from '../types/anime';
import { parseJikanPromoVideos } from '../utils/trailers';

const JIKAN_BASE = 'https://api.jikan.moe/v4';
const CACHE_PREFIX = 'jikan_trailers_v1_';
const SUCCESS_TTL_MS = 24 * 60 * 60_000;
const FAILURE_TTL_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 8_000;

interface CachedEntry {
  expiresAt: number;
  trailers: TrailerItem[];
}

const memoryCache = new Map<string, CachedEntry>();

function readCache(key: string): TrailerItem[] | null {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && mem.expiresAt > now) return mem.trailers;

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry;
    if (
      parsed &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > now &&
      Array.isArray(parsed.trailers)
    ) {
      memoryCache.set(key, parsed);
      return parsed.trailers;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeCache(key: string, trailers: TrailerItem[], ttlMs: number): void {
  const entry: CachedEntry = { expiresAt: Date.now() + ttlMs, trailers };
  memoryCache.set(key, entry);
  try {
    window.localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Fetches every official promo/PV/teaser/trailer for a MyAnimeList ID via Jikan v4.
 * No API key required; cached for 24h on success and 5m on empty/failure.
 */
export async function fetchMalAnimeTrailers(
  malId: number,
  options?: { signal?: AbortSignal },
): Promise<TrailerItem[]> {
  if (!Number.isSafeInteger(malId) || malId <= 0) return [];

  const cacheKey = `${CACHE_PREFIX}${malId}`;
  const cached = readCache(cacheKey);
  if (cached !== null) return cached;

  const controller = new AbortController();
  const onAbort = () => controller.abort(options?.signal?.reason);
  if (options?.signal?.aborted) return [];
  options?.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${JIKAN_BASE}/anime/${malId}/videos`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      writeCache(cacheKey, [], FAILURE_TTL_MS);
      return [];
    }
    const json: unknown = await res.json();
    const trailers = parseJikanPromoVideos(json);
    writeCache(cacheKey, trailers, trailers.length > 0 ? SUCCESS_TTL_MS : FAILURE_TTL_MS);
    return trailers;
  } catch {
    if (!options?.signal?.aborted) {
      writeCache(cacheKey, [], FAILURE_TTL_MS);
    }
    return [];
  } finally {
    window.clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onAbort);
  }
}
