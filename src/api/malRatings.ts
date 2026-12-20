import { parseJikanScore } from '../utils/detailFormatters';

const JIKAN_BASE = 'https://api.jikan.moe/v4';
const CACHE_PREFIX = 'jikan_mal_score_v1_';
const SUCCESS_TTL_MS = 24 * 60 * 60_000;
const FAILURE_TTL_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 8_000;

interface CachedScoreEntry {
  expiresAt: number;
  score: string | null;
}

const memoryCache = new Map<string, CachedScoreEntry>();

function readScoreCache(key: string): string | null | undefined {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && mem.expiresAt > now) return mem.score;

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as CachedScoreEntry;
    if (
      parsed &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > now &&
      (typeof parsed.score === 'string' || parsed.score === null)
    ) {
      memoryCache.set(key, parsed);
      return parsed.score;
    }
  } catch {
    // Ignore storage read errors
  }
  return undefined;
}

function writeScoreCache(key: string, score: string | null, ttlMs: number): void {
  const entry: CachedScoreEntry = { expiresAt: Date.now() + ttlMs, score };
  memoryCache.set(key, entry);
  try {
    window.localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Fetches and caches the MyAnimeList score for a MAL ID via Jikan v4.
 */
export async function fetchMalAnimeScore(
  malId: number,
  options?: { signal?: AbortSignal }
): Promise<string | null> {
  if (!Number.isSafeInteger(malId) || malId <= 0) return null;

  const cacheKey = `${CACHE_PREFIX}${malId}`;
  const cached = readScoreCache(cacheKey);
  if (cached !== undefined) return cached;

  const controller = new AbortController();
  const onAbort = () => controller.abort(options?.signal?.reason);
  if (options?.signal?.aborted) return null;
  options?.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${JIKAN_BASE}/anime/${malId}`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      writeScoreCache(cacheKey, null, FAILURE_TTL_MS);
      return null;
    }
    const json: unknown = await res.json();
    const score = parseJikanScore(json);
    writeScoreCache(cacheKey, score, score ? SUCCESS_TTL_MS : FAILURE_TTL_MS);
    return score;
  } catch {
    if (!options?.signal?.aborted) {
      writeScoreCache(cacheKey, null, FAILURE_TTL_MS);
    }
    return null;
  } finally {
    window.clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onAbort);
  }
}
