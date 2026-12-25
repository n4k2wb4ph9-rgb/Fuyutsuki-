export interface TmdbArtworkEpisode {
  episode_number: number;
  name: string;
  overview: string;
  stillUrl: string | null;
  runtime: number | null;
  air_date: string | null;
  vote_average: number | null;
}

export interface TmdbArtworkVideo {
  key: string;
  name: string;
  type: string;
  site: string;
  official: boolean;
  published_at: string | null;
  duration?: string;
  thumbnailUrl: string;
}

export interface TmdbArtworkSuccess {
  ok: true;
  tmdbId: number;
  mediaType: 'tv' | 'movie';
  seasonNumber: number | null;
  posterUrl: string | null;
  heroUrl?: string | null;
  seasonBackdropUrl?: string | null;
  logoUrl?: string | null;
  franchiseLogoUrl?: string | null;
  seasonName: string | null;
  episodes: TmdbArtworkEpisode[];
  videos: TmdbArtworkVideo[];
  overview?: string;
  nativeTitle?: string | null;
  airDate?: string | null;
  showAirDate?: string | null;
  voteAverage?: number | null;
  showRuntime?: number | null;
  runtime?: number | null;
  episodeCount?: number;
  cached: boolean;
}

export interface TmdbArtworkFailure {
  ok: false;
  reason?: string;
  error?: string;
}

export type TmdbArtworkResult = TmdbArtworkSuccess | TmdbArtworkFailure;

const SUCCESS_TTL_MS = 24 * 60 * 60_000;
const FAILURE_TTL_MS = 5 * 60_000;
const clientCache = new Map<string, { expiresAt: number; value: TmdbArtworkResult }>();

export function buildClientSeasonCacheKey(
  mediaType: 'tv' | 'movie',
  idKey: string,
  seasonNumber: number | null,
  identity: { anilistId?: number; malId?: number } = {},
): string {
  return mediaType === 'movie'
    ? `tmdb_metadata_v7_movie_${identity.anilistId ? `al-${identity.anilistId}` : idKey}`
    : `tmdb_metadata_v7_tv_${identity.anilistId ? `al-${identity.anilistId}` : idKey}_s${seasonNumber ?? 1}`;
}

export interface TmdbArtworkRequestParams {
  mediaType: 'tv' | 'movie';
  tmdbId?: number;
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
  anikuraId?: number | string;
  parentAnilistId?: number;
  parentMalId?: number;
  parentKitsuId?: number;
  parentTitle?: string;
  episodeCount?: number;
  title?: string;
  nativeTitle?: string;
  seasonTitle?: string;
  year?: string;
  format?: string;
  seasonNumber?: number;
  episodeRangeStart?: number;
  signal?: AbortSignal;
}

export async function fetchTmdbDetailArtwork(
  params: TmdbArtworkRequestParams,
): Promise<TmdbArtworkResult | null> {
  const idPart = params.anilistId
    ? `al-${params.anilistId}`
    : params.tmdbId
      ? `tmdb-${params.tmdbId}`
      : `fallback-${params.malId || params.kitsuId || params.title || 'unknown'}`;
  const cacheKey = buildClientSeasonCacheKey(
    params.mediaType,
    idPart,
    params.mediaType === 'movie' ? null : (params.seasonNumber ?? 1),
    { anilistId: params.anilistId, malId: params.malId },
  );
  const cached = clientCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value.ok ? { ...cached.value, cached: true } : cached.value;
  }

  const query = new URLSearchParams();
  for (const key of ['tmdbId', 'kitsuId', 'malId', 'anilistId', 'parentAnilistId', 'parentMalId', 'parentKitsuId', 'episodeRangeStart', 'episodeCount'] as const) {
    const val = params[key];
    if (typeof val === 'number' && Number.isSafeInteger(val) && val > 0) {
      query.set(key, String(val));
    }
  }
  const anikuraId = String(params.anikuraId ?? '').trim();
  if (/^\d{1,10}$/.test(anikuraId) && Number(anikuraId) > 0) {
    query.set('anikuraId', anikuraId);
  }
  if (params.parentTitle?.trim()) query.set('parentTitle', params.parentTitle.trim().slice(0, 200));
  if (params.title?.trim()) query.set('title', params.title.trim().slice(0, 200));
  if (params.nativeTitle?.trim()) query.set('nativeTitle', params.nativeTitle.trim().slice(0, 200));
  if (params.seasonTitle?.trim()) query.set('seasonTitle', params.seasonTitle.trim().slice(0, 200));
  if (params.format?.trim()) query.set('format', params.format.trim().slice(0, 30));
  const yearMatch = params.year?.match(/\b(\d{4})\b/);
  if (yearMatch) query.set('year', yearMatch[1]);

  if (params.mediaType === 'tv') {
    const seasonNum =
      typeof params.seasonNumber === 'number' &&
      Number.isInteger(params.seasonNumber) &&
      params.seasonNumber >= 0
        ? params.seasonNumber
        : 1;
    query.set('seasonNumber', String(seasonNum));
  }

  const endpoint =
    params.mediaType === 'movie'
      ? `/api/tmdb/movie-artwork?${query.toString()}`
      : `/api/tmdb/season-artwork?${query.toString()}`;

  try {
    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      signal: params.signal,
    });
    const data = (await res.json()) as TmdbArtworkResult;
    if (params.signal?.aborted) return null;
    clientCache.set(cacheKey, {
      expiresAt: Date.now() + (data.ok ? SUCCESS_TTL_MS : FAILURE_TTL_MS),
      value: data,
    });
    return data;
  } catch (error) {
    if (params.signal?.aborted) return null;
    return {
      ok: false,
      reason: 'request_failed',
      error: error instanceof Error ? error.message : 'TMDB artwork request failed.',
    };
  }
}
