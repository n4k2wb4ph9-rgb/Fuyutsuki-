/**
 * TMDB images helper — posters/backdrops for detail heroes.
 * Requires TMDB_READ_ACCESS_TOKEN (v4 read access token) on the server.
 */

export interface TmdbImageItem {
  file_path: string;
  width: number;
  height: number;
  iso_639_1: string | null;
  vote_average: number;
  vote_count: number;
  aspect_ratio?: number;
}

export interface TmdbImagesResult {
  id: number;
  posters: TmdbImageItem[];
  backdrops: TmdbImageItem[];
  preferredHeroUrl: string | null;
  preferredPosterUrl: string | null;
  preferredBackdropUrl: string | null;
}

const IMAGE_BASE = 'https://image.tmdb.org/t/p/original';

function getToken(): string | null {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  return token || null;
}

function toUrl(path: string | null | undefined): string | null {
  if (!path || typeof path !== 'string') return null;
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${IMAGE_BASE}${p}`;
}

function pickFirstNoLanguage(items: TmdbImageItem[]): TmdbImageItem | null {
  if (!items.length) return null;
  const noLang = items.filter((i) => i.iso_639_1 == null);
  const pool = noLang.length > 0 ? noLang : items;
  return pool[0] ?? null;
}

export async function fetchTmdbImages(params: {
  tvId?: number;
  movieId?: number;
  signal?: AbortSignal;
}): Promise<TmdbImagesResult | null> {
  const token = getToken();
  if (!token) return null;
  const tvId = params.tvId;
  const movieId = params.movieId;
  if (!tvId && !movieId) return null;

  const path = tvId ? `/3/tv/${tvId}/images` : `/3/movie/${movieId}/images`;
  const url = `https://api.themoviedb.org${path}?include_image_language=null,en,ja`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    signal: params.signal ?? AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    id?: number;
    posters?: TmdbImageItem[];
    backdrops?: TmdbImageItem[];
  };
  const posters = Array.isArray(json.posters) ? json.posters : [];
  const backdrops = Array.isArray(json.backdrops) ? json.backdrops : [];
  const firstPoster = pickFirstNoLanguage(posters);
  const firstBackdrop = pickFirstNoLanguage(backdrops);
  const preferredPosterUrl = toUrl(firstPoster?.file_path);
  const preferredBackdropUrl = toUrl(firstBackdrop?.file_path);
  const preferredHeroUrl = preferredPosterUrl || preferredBackdropUrl;

  return {
    id: json.id ?? tvId ?? movieId ?? 0,
    posters,
    backdrops,
    preferredHeroUrl,
    preferredPosterUrl,
    preferredBackdropUrl,
  };
}

export async function findTmdbIdFromMal(
  malId: number,
  signal?: AbortSignal
): Promise<{ tvId?: number; movieId?: number } | null> {
  const token = getToken();
  if (!token || !malId) return null;
  for (const source of ['myanimelist_tv', 'myanimelist_movie'] as const) {
    const url = `https://api.themoviedb.org/3/find/${malId}?external_source=${source}`;
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal: signal ?? AbortSignal.timeout(12000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        tv_results?: Array<{ id: number }>;
        movie_results?: Array<{ id: number }>;
      };
      if (source === 'myanimelist_tv' && json.tv_results?.[0]?.id) {
        return { tvId: json.tv_results[0].id };
      }
      if (source === 'myanimelist_movie' && json.movie_results?.[0]?.id) {
        return { movieId: json.movie_results[0].id };
      }
    } catch {
      /* try next */
    }
  }
  return null;
}
