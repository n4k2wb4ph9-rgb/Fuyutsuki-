export type TmdbMediaType = 'tv' | 'movie';

export interface TmdbImageConfig {
  secureBaseUrl: string;
  logoSizes: string[];
  backdropSizes: string[];
  posterSizes: string[];
  fetchedAt: number;
}

export interface TmdbImageItem {
  file_path: string;
  iso_639_1: string | null;
  width: number;
  height: number;
  vote_average: number;
  aspect_ratio: number;
}

export interface TitleArtwork {
  tmdbId: number;
  mediaType: TmdbMediaType;
  logoUrl: string | null;
  backdropUrl: string | null;
  posterUrl: string | null;
  logoAspectRatio?: number;
}

export interface TmdbSearchCandidate {
  id: number;
  media_type?: string;
  name?: string;
  original_name?: string;
  title?: string;
  original_title?: string;
  first_air_date?: string;
  release_date?: string;
  genre_ids?: number[];
  popularity?: number;
}

const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const CONFIG_TTL_MS = 24 * 60 * 60 * 1000;
const ARTWORK_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;

let cachedConfig: TmdbImageConfig | null = null;
let configInFlight: Promise<TmdbImageConfig | null> | null = null;

const artworkCache = new Map<string, { expiresAt: number; value: TitleArtwork | null }>();
const artworkInFlight = new Map<string, Promise<TitleArtwork | null>>();
const aniZipTmdbIdCache = new Map<number, number | null>();

export function getTmdbReadToken(): string | null {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  return token && token.length > 0 ? token : null;
}

export function isTmdbConfigured(): boolean {
  return getTmdbReadToken() !== null;
}

export function selectOptimalSizeBucket(
  availableSizes: string[] | undefined,
  preferredOrder: string[],
  fallbackBucket: string
): string {
  if (!Array.isArray(availableSizes) || availableSizes.length === 0) {
    return fallbackBucket;
  }
  for (const candidate of preferredOrder) {
    if (availableSizes.includes(candidate)) {
      return candidate;
    }
  }
  return availableSizes[availableSizes.length - 1] || fallbackBucket;
}

export function selectBestLogo(logos: TmdbImageItem[] | undefined | null): TmdbImageItem | null {
  if (!Array.isArray(logos) || logos.length === 0) {
    return null;
  }

  const validLogos = logos.filter(
    (item) => typeof item?.file_path === 'string' && item.file_path.trim().length > 0
  );
  if (validLogos.length === 0) {
    return null;
  }

  const languageRank = (lang: string | null | undefined): number => {
    const normalized = typeof lang === 'string' ? lang.trim().toLowerCase() : '';
    if (normalized === 'en') return 2;
    if (normalized === '' || lang === null || lang === undefined) return 1;
    return 0;
  };

  const formatWeight = (filePath: string): number => {
    const lower = filePath.toLowerCase();
    if (lower.endsWith('.svg')) return 2;
    if (lower.endsWith('.png')) return 1;
    return 0;
  };

  const sorted = [...validLogos].sort((a, b) => {
    const langDiff = languageRank(b.iso_639_1) - languageRank(a.iso_639_1);
    if (langDiff !== 0) return langDiff;

    const voteDiff = (b.vote_average ?? 0) - (a.vote_average ?? 0);
    if (Math.abs(voteDiff) > 0.001) return voteDiff;

    const widthDiff = (b.width ?? 0) - (a.width ?? 0);
    if (widthDiff !== 0) return widthDiff;

    return formatWeight(b.file_path) - formatWeight(a.file_path);
  });

  return sorted[0] ?? null;
}

export function selectBestBackdrop(
  backdrops: TmdbImageItem[] | undefined | null,
  defaultPath?: string | null
): string | null {
  if (Array.isArray(backdrops) && backdrops.length > 0) {
    const valid = backdrops.filter(
      (item) =>
        typeof item?.file_path === 'string' &&
        item.file_path.trim().length > 0 &&
        (item.aspect_ratio === undefined || item.aspect_ratio >= 1.5)
    );

    const pool = valid.length > 0 ? valid : backdrops.filter((item) => item?.file_path);

    if (pool.length > 0) {
      const langRank = (lang: string | null | undefined): number => {
        if (lang === null || lang === undefined || lang === '') return 2; // Textless preferred
        if (lang.toLowerCase() === 'en') return 1;
        return 0;
      };

      const sorted = [...pool].sort((a, b) => {
        const langDiff = langRank(b.iso_639_1) - langRank(a.iso_639_1);
        if (langDiff !== 0) return langDiff;

        const voteDiff = (b.vote_average ?? 0) - (a.vote_average ?? 0);
        if (Math.abs(voteDiff) > 0.001) return voteDiff;

        return (b.width ?? 0) - (a.width ?? 0);
      });

      const bestPath = sorted[0]?.file_path?.trim();
      if (bestPath) return bestPath;
    }
  }

  return typeof defaultPath === 'string' && defaultPath.trim().length > 0
    ? defaultPath.trim()
    : null;
}

export function normalizeAnimeTitleForSearch(title: string): string {
  return title
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(season|cour|part)\s*\d+\b/gi, ' ')
    .replace(/\b\d+(st|nd|rd|th)\s+season\b/gi, ' ')
    .replace(/\b(tv|ova|ona|movie|special)\b$/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pickBestTmdbSearchMatch(
  results: TmdbSearchCandidate[] | undefined | null,
  params: { title: string; year?: string; mediaFormat?: 'TV' | 'MOVIE' }
): { id: number; mediaType: TmdbMediaType } | null {
  if (!Array.isArray(results) || results.length === 0) {
    return null;
  }

  const normalizedQuery = normalizeAnimeTitleForSearch(params.title).toLowerCase();
  const expectedType: TmdbMediaType | null =
    params.mediaFormat === 'MOVIE'
      ? 'movie'
      : params.mediaFormat === 'TV'
        ? 'tv'
        : null;

  const filtered = results.filter(
    (r) => r && typeof r.id === 'number' && (r.media_type === 'tv' || r.media_type === 'movie')
  );
  if (filtered.length === 0) return null;

  const scoreCandidate = (item: TmdbSearchCandidate): number => {
    let score = 0;
    const itemType = item.media_type as TmdbMediaType;

    // Anime lives under Animation genre (16) on TMDB
    if (Array.isArray(item.genre_ids) && item.genre_ids.includes(16)) {
      score += 50;
    }

    if (expectedType && itemType === expectedType) {
      score += 20;
    }

    const candidateTitle = (
      item.name ||
      item.title ||
      item.original_name ||
      item.original_title ||
      ''
    )
      .trim()
      .toLowerCase();

    if (candidateTitle === normalizedQuery) {
      score += 40;
    } else if (
      candidateTitle.includes(normalizedQuery) ||
      normalizedQuery.includes(candidateTitle)
    ) {
      score += 20;
    }

    const dateStr = item.first_air_date || item.release_date || '';
    if (params.year && dateStr.startsWith(params.year)) {
      score += 15;
    }

    score += Math.min(10, (item.popularity ?? 0) / 50);
    return score;
  };

  const ranked = [...filtered].sort((a, b) => scoreCandidate(b) - scoreCandidate(a));
  const top = ranked[0];
  if (!top) return null;
  return {
    id: top.id,
    mediaType: top.media_type === 'movie' ? 'movie' : 'tv',
  };
}

function setBoundedCache<V>(
  cache: Map<string, { expiresAt: number; value: V }>,
  key: string,
  value: V,
  ttlMs: number
) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

async function fetchTmdbJson<T>(pathAndQuery: string, signal?: AbortSignal): Promise<T | null> {
  const token = getTmdbReadToken();
  if (!token) return null;

  try {
    const res = await fetch(`${TMDB_API_BASE}${pathAndQuery}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal,
    });
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getImageConfig(signal?: AbortSignal): Promise<TmdbImageConfig | null> {
  if (!isTmdbConfigured()) return null;

  if (cachedConfig && Date.now() - cachedConfig.fetchedAt < CONFIG_TTL_MS) {
    return cachedConfig;
  }

  if (configInFlight) {
    return configInFlight;
  }

  configInFlight = (async () => {
    try {
      const data = await fetchTmdbJson<{
        images?: {
          secure_base_url?: string;
          logo_sizes?: string[];
          backdrop_sizes?: string[];
          poster_sizes?: string[];
        };
      }>('/configuration', signal);

      const baseUrl = data?.images?.secure_base_url;
      if (!baseUrl) return null;

      const parsed: TmdbImageConfig = {
        secureBaseUrl: baseUrl,
        logoSizes: data.images?.logo_sizes ?? ['w300', 'w500', 'original'],
        backdropSizes: data.images?.backdrop_sizes ?? ['w780', 'w1280', 'original'],
        posterSizes: data.images?.poster_sizes ?? ['w342', 'w500', 'w780', 'original'],
        fetchedAt: Date.now(),
      };
      cachedConfig = parsed;
      return parsed;
    } finally {
      configInFlight = null;
    }
  })();

  return configInFlight;
}

interface TmdbDetailResponse {
  id: number;
  backdrop_path?: string | null;
  poster_path?: string | null;
  images?: {
    logos?: TmdbImageItem[];
    backdrops?: TmdbImageItem[];
    posters?: TmdbImageItem[];
  };
}

export async function getTitleArtwork(
  tmdbId: number,
  mediaType: TmdbMediaType,
  signal?: AbortSignal
): Promise<TitleArtwork | null> {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0 || !isTmdbConfigured()) {
    return null;
  }

  const cacheKey = `${mediaType}:${tmdbId}`;
  const cached = artworkCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const pending = artworkInFlight.get(cacheKey);
  if (pending) {
    return pending;
  }

  const task = (async (): Promise<TitleArtwork | null> => {
    try {
      const [config, detail] = await Promise.all([
        getImageConfig(signal),
        fetchTmdbJson<TmdbDetailResponse>(
          `/${mediaType}/${tmdbId}?append_to_response=images&include_image_language=en,null`,
          signal
        ),
      ]);

      if (!config || !detail) {
        return null;
      }

      const logoSize = selectOptimalSizeBucket(
        config.logoSizes,
        ['w500', 'w300', 'original'],
        'w500'
      );
      const backdropSize = selectOptimalSizeBucket(
        config.backdropSizes,
        ['w1280', 'original', 'w780'],
        'w1280'
      );
      const posterSize = selectOptimalSizeBucket(
        config.posterSizes,
        ['w500', 'w780', 'w342', 'original'],
        'w500'
      );

      const bestLogo = selectBestLogo(detail.images?.logos);
      const bestBackdropPath = selectBestBackdrop(
        detail.images?.backdrops,
        detail.backdrop_path
      );
      const posterPath = detail.poster_path || detail.images?.posters?.[0]?.file_path || null;

      const buildUrl = (size: string, filePath: string | null): string | null => {
        if (!filePath) return null;
        return `${config.secureBaseUrl}${size}${filePath}`;
      };

      const artwork: TitleArtwork = {
        tmdbId,
        mediaType,
        logoUrl: bestLogo ? buildUrl(logoSize, bestLogo.file_path) : null,
        backdropUrl: buildUrl(backdropSize, bestBackdropPath),
        posterUrl: buildUrl(posterSize, posterPath),
        logoAspectRatio: bestLogo?.aspect_ratio,
      };

      setBoundedCache(artworkCache, cacheKey, artwork, ARTWORK_TTL_MS);
      return artwork;
    } catch {
      return null;
    } finally {
      artworkInFlight.delete(cacheKey);
    }
  })();

  artworkInFlight.set(cacheKey, task);
  return task;
}

async function lookupTmdbIdViaAniZip(
  anilistId: number,
  signal?: AbortSignal
): Promise<number | null> {
  if (aniZipTmdbIdCache.has(anilistId)) {
    return aniZipTmdbIdCache.get(anilistId) ?? null;
  }

  try {
    const res = await fetch(`https://api.ani.zip/mappings?anilist_id=${anilistId}`, {
      signal,
    });
    if (!res.ok) {
      aniZipTmdbIdCache.set(anilistId, null);
      return null;
    }
    const json = (await res.json()) as {
      mappings?: { themoviedb_id?: number | string | null } | null;
    };
    const rawId = Number(json?.mappings?.themoviedb_id);
    const resolved = Number.isInteger(rawId) && rawId > 0 ? rawId : null;
    aniZipTmdbIdCache.set(anilistId, resolved);
    return resolved;
  } catch {
    return null;
  }
}

export async function resolveAnimeArtwork(
  params: {
    tmdbId?: number;
    mediaType?: TmdbMediaType;
    anilistId?: number;
    title?: string;
    nativeTitle?: string;
    year?: string;
    format?: 'TV' | 'MOVIE';
  },
  signal?: AbortSignal
): Promise<{ configured: boolean; artwork: TitleArtwork | null }> {
  if (!isTmdbConfigured()) {
    return { configured: false, artwork: null };
  }

  if (params.tmdbId && params.tmdbId > 0) {
    const preferredType: TmdbMediaType =
      params.mediaType ?? (params.format === 'MOVIE' ? 'movie' : 'tv');
    const artwork =
      (await getTitleArtwork(params.tmdbId, preferredType, signal)) ??
      (await getTitleArtwork(
        params.tmdbId,
        preferredType === 'tv' ? 'movie' : 'tv',
        signal
      ));
    return { configured: true, artwork };
  }

  if (params.anilistId && Number.isInteger(params.anilistId) && params.anilistId > 0) {
    const mappedTmdbId = await lookupTmdbIdViaAniZip(params.anilistId, signal);
    if (mappedTmdbId) {
      const primaryType: TmdbMediaType = params.format === 'MOVIE' ? 'movie' : 'tv';
      const artwork =
        (await getTitleArtwork(mappedTmdbId, primaryType, signal)) ??
        (await getTitleArtwork(
          mappedTmdbId,
          primaryType === 'tv' ? 'movie' : 'tv',
          signal
        ));
      if (artwork) {
        return { configured: true, artwork };
      }
    }
  }

  const rawTitle = params.title?.trim() || params.nativeTitle?.trim();
  if (!rawTitle) {
    return { configured: true, artwork: null };
  }

  const query = normalizeAnimeTitleForSearch(rawTitle) || rawTitle;
  const searchParams = new URLSearchParams({
    query,
    include_adult: 'false',
    language: 'en-US',
    page: '1',
  });

  const searchRes = await fetchTmdbJson<{ results?: TmdbSearchCandidate[] }>(
    `/search/multi?${searchParams.toString()}`,
    signal
  );

  const match = pickBestTmdbSearchMatch(searchRes?.results, {
    title: rawTitle,
    year: params.year,
    mediaFormat: params.format,
  });

  if (!match) {
    return { configured: true, artwork: null };
  }

  const artwork = await getTitleArtwork(match.id, match.mediaType, signal);
  return { configured: true, artwork };
}
