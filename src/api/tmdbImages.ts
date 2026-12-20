export interface TmdbBackgroundResult {
  ok: boolean;
  source?: 'tmdb';
  tmdbId?: number;
  mediaType?: 'tv' | 'movie';
  backdropUrl?: string;
  posterUrl?: string | null;
  backdropPath?: string;
  posterPath?: string | null;
  width?: number | null;
  height?: number | null;
  cached?: boolean;
  reason?: string;
  error?: string;
}

export async function fetchTmdbBackground(params: {
  tmdbId?: number;
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
  anikuraId?: number | string;
  mediaFormat?: string;
  title?: string;
  year?: string;
  signal?: AbortSignal;
}): Promise<TmdbBackgroundResult | null> {
  const query = new URLSearchParams();
  for (const key of ['tmdbId', 'kitsuId', 'malId', 'anilistId'] as const) {
    const value = params[key];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) query.set(key, String(value));
  }
  const anikuraId = String(params.anikuraId ?? '').trim();
  if (/^\d{1,10}$/.test(anikuraId) && Number(anikuraId) > 0) query.set('anikuraId', anikuraId);
  const format = params.mediaFormat?.trim() || '';
  const type = format.toUpperCase() === 'MOVIE' ? 'movie'
    : ['TV', 'OVA', 'ONA', 'SPECIAL', 'SERIES', 'TV_SHORT'].includes(format.toUpperCase()) ? 'tv'
    : undefined;
  if (type) query.set('type', type);
  if (format) query.set('format', format.slice(0, 30));
  if (params.title?.trim()) query.set('title', params.title.trim().slice(0, 200));
  const yearMatch = params.year?.match(/\b(\d{4})\b/);
  if (yearMatch) query.set('year', yearMatch[1]);
  if (!query.size) return { ok: false, reason: 'no_tmdb_id' };

  try {
    const response = await fetch(`/api/tmdb/background?${query.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: params.signal,
    });
    return await response.json() as TmdbBackgroundResult;
  } catch (error) {
    if (params.signal?.aborted) return null;
    return {
      ok: false,
      reason: 'request_failed',
      error: error instanceof Error ? error.message : 'TMDB background request failed.',
    };
  }
}
