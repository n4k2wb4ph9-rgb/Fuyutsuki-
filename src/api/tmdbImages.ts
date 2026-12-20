export interface TmdbHeroImages {
  ok: boolean;
  tmdbId?: number;
  tvId?: number | null;
  movieId?: number | null;
  preferredHeroUrl?: string | null;
  preferredPosterUrl?: string | null;
  preferredBackdropUrl?: string | null;
  posterCount?: number;
  backdropCount?: number;
  error?: string;
}

export async function fetchTmdbHeroImages(params: {
  tmdbId?: number;
  malId?: number;
  mediaFormat?: string;
  signal?: AbortSignal;
}): Promise<TmdbHeroImages | null> {
  const qs = new URLSearchParams();
  if (params.tmdbId) {
    const isMovie =
      params.mediaFormat === 'MOVIE' ||
      params.mediaFormat === 'Movie' ||
      params.mediaFormat === 'movie';
    if (isMovie) qs.set('movieId', String(params.tmdbId));
    else qs.set('tvId', String(params.tmdbId));
  }
  if (params.malId) qs.set('malId', String(params.malId));
  if (![...qs.keys()].length) return null;

  try {
    const res = await fetch(`/api/tmdb/images?${qs.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: params.signal,
    });
    const data = (await res.json()) as TmdbHeroImages;
    if (!res.ok || !data?.ok) return data?.error ? data : null;
    return data;
  } catch {
    return null;
  }
}
