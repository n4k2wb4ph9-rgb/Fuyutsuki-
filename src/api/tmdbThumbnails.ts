export interface TmdbEpisodeThumbnail {
  stillUrl: string;
  title?: string;
  overview?: string;
  runtime?: number;
}

export interface TmdbThumbnailsResult {
  ok: boolean;
  source?: 'tmdb';
  tmdbId?: number;
  mediaType?: 'tv' | 'movie';
  movieThumbnailUrl?: string;
  runtimeMinutes?: number;
  seasonNumber?: number;
  resolvedSeasonNumber?: number;
  episodes?: Record<number, TmdbEpisodeThumbnail>;
  cached?: boolean;
  reason?: string;
  error?: string;
}

export async function fetchTmdbThumbnails(params: {
  tmdbId?: number;
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
  anikuraId?: number | string;
  mediaFormat?: string;
  title?: string;
  nativeTitle?: string;
  year?: string;
  seasonNumber?: number;
  signal?: AbortSignal;
}): Promise<TmdbThumbnailsResult | null> {
  const query = new URLSearchParams();
  for (const key of ['tmdbId', 'kitsuId', 'malId', 'anilistId'] as const) {
    const value = params[key];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
      query.set(key, String(value));
    }
  }
  const anikuraId = String(params.anikuraId ?? '').trim();
  if (/^\d{1,10}$/.test(anikuraId) && Number(anikuraId) > 0) {
    query.set('anikuraId', anikuraId);
  }

  const format = params.mediaFormat?.trim() || '';
  const normalized = format.toUpperCase();
  const type =
    normalized === 'MOVIE' || normalized === 'FILM'
      ? 'movie'
      : ['TV', 'OVA', 'ONA', 'SPECIAL', 'SERIES', 'TV_SHORT'].includes(normalized)
        ? 'tv'
        : undefined;
  if (type) query.set('type', type);
  if (format) query.set('format', format.slice(0, 30));
  if (params.title?.trim()) query.set('title', params.title.trim().slice(0, 200));
  if (params.nativeTitle?.trim()) query.set('nativeTitle', params.nativeTitle.trim().slice(0, 200));
  const yearMatch = params.year?.match(/\b(\d{4})\b/);
  if (yearMatch) query.set('year', yearMatch[1]);
  if (Number.isInteger(params.seasonNumber) && params.seasonNumber! >= 0 && params.seasonNumber! <= 99) {
    query.set('seasonNumber', String(params.seasonNumber));
  }
  if (!query.size) return { ok: false, reason: 'no_tmdb_id' };

  try {
    const response = await fetch(`/api/tmdb/thumbnails?${query.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: params.signal,
    });
    return (await response.json()) as TmdbThumbnailsResult;
  } catch (error) {
    if (params.signal?.aborted) return null;
    return {
      ok: false,
      reason: 'request_failed',
      error: error instanceof Error ? error.message : 'TMDB thumbnails request failed.',
    };
  }
}
