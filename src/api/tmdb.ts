export interface TmdbTitleArtwork {
  tmdbId: number;
  mediaType: 'tv' | 'movie';
  logoUrl: string | null;
  backdropUrl: string | null;
  posterUrl: string | null;
  logoAspectRatio?: number;
}

export interface TmdbLookupParams {
  tmdbId?: number;
  mediaType?: 'tv' | 'movie';
  anilistId?: number;
  title?: string;
  nativeTitle?: string;
  year?: string;
  format?: 'TV' | 'MOVIE';
}

interface CachedTmdbResult {
  configured: boolean;
  artwork: TmdbTitleArtwork | null;
  timestamp: number;
}

const SESSION_CACHE_PREFIX = 'tmdb_artwork_v1:';
const CACHE_TTL_MS = 30 * 60 * 1000;

const memoryCache = new Map<string, CachedTmdbResult>();
const inFlightMap = new Map<string, Promise<{ configured: boolean; artwork: TmdbTitleArtwork | null }>>();
let tmdbServerConfiguredHint: boolean | null = null;

function buildCacheKey(params: TmdbLookupParams): string {
  if (params.tmdbId) return `tmdb:${params.mediaType || 'auto'}:${params.tmdbId}`;
  if (params.anilistId) return `anilist:${params.anilistId}`;
  return `title:${(params.title || params.nativeTitle || '').trim().toLowerCase()}:${params.format || ''}:${params.year || ''}`;
}

export async function fetchTmdbTitleArtwork(
  params: TmdbLookupParams,
  signal?: AbortSignal
): Promise<{ configured: boolean; artwork: TmdbTitleArtwork | null }> {
  if (!params.tmdbId && !params.anilistId && !params.title && !params.nativeTitle) {
    return { configured: false, artwork: null };
  }

  if (tmdbServerConfiguredHint === false) {
    return { configured: false, artwork: null };
  }

  const key = buildCacheKey(params);
  const memHit = memoryCache.get(key);
  if (memHit && Date.now() - memHit.timestamp < CACHE_TTL_MS) {
    return { configured: memHit.configured, artwork: memHit.artwork };
  }

  try {
    const rawSession = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    if (rawSession) {
      const parsed = JSON.parse(rawSession) as CachedTmdbResult;
      if (parsed && Date.now() - parsed.timestamp < CACHE_TTL_MS) {
        if (!parsed.configured) {
          tmdbServerConfiguredHint = false;
        }
        memoryCache.set(key, parsed);
        return { configured: parsed.configured, artwork: parsed.artwork };
      }
    }
  } catch {
    // Ignore sessionStorage errors
  }

  const existing = inFlightMap.get(key);
  if (existing) {
    return existing;
  }

  const query = new URLSearchParams();
  if (params.tmdbId) query.set('tmdbId', String(params.tmdbId));
  if (params.mediaType) query.set('mediaType', params.mediaType);
  if (params.anilistId) query.set('anilistId', String(params.anilistId));
  if (params.title) query.set('title', params.title.slice(0, 200));
  if (params.nativeTitle) query.set('nativeTitle', params.nativeTitle.slice(0, 200));
  if (params.year && /^\d{4}$/.test(params.year)) query.set('year', params.year);
  if (params.format) query.set('format', params.format);

  const task = (async () => {
    try {
      const res = await fetch(`/api/tmdb/artwork?${query.toString()}`, {
        signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        return { configured: true, artwork: null };
      }
      const data = (await res.json()) as {
        configured?: boolean;
        artwork?: TmdbTitleArtwork | null;
      };
      const configured = Boolean(data?.configured);
      const artwork = data?.artwork ?? null;

      if (!configured) {
        tmdbServerConfiguredHint = false;
      }

      const record: CachedTmdbResult = {
        configured,
        artwork,
        timestamp: Date.now(),
      };
      memoryCache.set(key, record);
      try {
        sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${key}`, JSON.stringify(record));
      } catch {
        // Ignore sessionStorage quota errors
      }
      return { configured, artwork };
    } catch {
      return { configured: true, artwork: null };
    } finally {
      inFlightMap.delete(key);
    }
  })();

  inFlightMap.set(key, task);
  return task;
}
