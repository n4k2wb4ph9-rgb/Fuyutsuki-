#!/usr/bin/env python3
"""Prefer first TMDB 'No Language' poster as detail hero background."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

LIB = r'''/**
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
'''

API = r'''export interface TmdbHeroImages {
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
'''

ROOT = Path(__file__).resolve().parents[1]
(ROOT / 'lib/tmdbImages.ts').write_text(LIB, encoding='utf-8')
print('lib/tmdbImages.ts')
(ROOT / 'src/api/tmdbImages.ts').write_text(API, encoding='utf-8')
print('src/api/tmdbImages.ts')

server = ROOT / 'server.ts'
t = server.read_text(encoding='utf-8')
if "from './lib/tmdbImages" not in t:
    if "from './lib/aioMetadata.ts';" in t:
        t = t.replace(
            "from './lib/aioMetadata.ts';",
            "from './lib/aioMetadata.ts';\nimport { fetchTmdbImages, findTmdbIdFromMal } from './lib/tmdbImages.ts';",
            1,
        )
    else:
        t = "import { fetchTmdbImages, findTmdbIdFromMal } from './lib/tmdbImages.ts';\n" + t

if '/api/tmdb/images' not in t:
    route = '''
  // TMDB images — first "No Language" poster preferred for detail heroes
  app.get('/api/tmdb/images', async (req: Request, res: Response) => {
    try {
      const tvId = parsePositiveInt(req.query.tvId);
      const movieId = parsePositiveInt(req.query.movieId);
      const malId = parsePositiveInt(req.query.malId);
      let resolvedTv = tvId;
      let resolvedMovie = movieId;
      if (!resolvedTv && !resolvedMovie && malId) {
        const found = await findTmdbIdFromMal(malId);
        if (found?.tvId) resolvedTv = found.tvId;
        else if (found?.movieId) resolvedMovie = found.movieId;
      }
      if (!resolvedTv && !resolvedMovie) {
        res.status(400).json({ ok: false, error: 'Provide tvId, movieId, or malId.' });
        return;
      }
      const images = await fetchTmdbImages({ tvId: resolvedTv, movieId: resolvedMovie });
      if (!images) {
        res.status(502).json({
          ok: false,
          error: process.env.TMDB_READ_ACCESS_TOKEN?.trim()
            ? 'TMDB images unavailable.'
            : 'TMDB_READ_ACCESS_TOKEN is not configured on the server.',
        });
        return;
      }
      res.json({
        ok: true,
        tmdbId: images.id,
        tvId: resolvedTv || null,
        movieId: resolvedMovie || null,
        preferredHeroUrl: images.preferredHeroUrl,
        preferredPosterUrl: images.preferredPosterUrl,
        preferredBackdropUrl: images.preferredBackdropUrl,
        posterCount: images.posters.length,
        backdropCount: images.backdrops.length,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TMDB images failed';
      res.status(502).json({ ok: false, error: message });
    }
  });

'''
    marker = "  app.post('/api/auth/signup'"
    idx = t.find(marker)
    if idx < 0:
        raise SystemExit('signup route not found')
    t = t[:idx] + route + t[idx:]
    print('server route added')
else:
    print('server route exists')
server.write_text(t, encoding='utf-8')

dp = ROOT / 'src/pages/DetailPage.tsx'
dt = dp.read_text(encoding='utf-8')
if 'fetchTmdbHeroImages' not in dt:
    dt = dt.replace(
        "import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';",
        "import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';\nimport { fetchTmdbHeroImages } from '../api/tmdbImages';",
        1,
    )
if 'tmdbHeroUrl' not in dt:
    dt = dt.replace(
        '  const [aioMeta, setAioMeta] = useState<AioMetaData | null>(null);',
        '  const [aioMeta, setAioMeta] = useState<AioMetaData | null>(null);\n  const [tmdbHeroUrl, setTmdbHeroUrl] = useState<string | null>(null);',
        1,
    )
if 'setTmdbHeroUrl(null)' not in dt:
    dt = dt.replace(
        '    setAioMetaResolved(false);',
        '    setAioMetaResolved(false);\n    setTmdbHeroUrl(null);',
        1,
    )
if 'TMDB first' not in dt:
    effect = '''
  // TMDB first "No Language" poster as preferred detail hero (e.g. Erased red key visual)
  useEffect(() => {
    if (!anime?.id) return;
    const controller = new AbortController();
    const tmdbId = anime.tmdbId;
    const malId = anime.malId;
    if (!tmdbId && !malId) return;

    fetchTmdbHeroImages({
      tmdbId,
      malId,
      mediaFormat: anime.mediaFormat || anime.rawFormat,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      const url = result?.preferredHeroUrl?.trim();
      if (url) setTmdbHeroUrl(url);
    });

    return () => controller.abort();
  }, [anime?.id, anime?.tmdbId, anime?.malId, anime?.mediaFormat, anime?.rawFormat]);

'''
    marker = '  const ambientImageUrl = activeSeasonMedia.heroImageUrl;'
    if marker in dt:
        dt = dt.replace(marker, effect + marker, 1)
if 'detailHeroUrl' not in dt:
    dt = dt.replace(
        '  const ambientImageUrl = activeSeasonMedia.heroImageUrl;\n  const mobileAmbientImageUrl = activeSeasonMedia.heroImageUrl;',
        '  const detailHeroUrl = tmdbHeroUrl || activeSeasonMedia.heroImageUrl;\n  const ambientImageUrl = detailHeroUrl;\n  const mobileAmbientImageUrl = detailHeroUrl;',
    )
    dt = dt.replace(
        'heroImageUrl={activeSeasonMedia.heroImageUrl}',
        'heroImageUrl={detailHeroUrl}',
    )
dp.write_text(dt, encoding='utf-8')
print('DetailPage wired')
print('DONE')
