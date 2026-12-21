type TmdbMediaType = 'tv' | 'movie';

type ResolveInput = {
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
  anikuraId?: number;
  tmdbId?: number;
  mediaType?: TmdbMediaType;
  title?: string;
  nativeTitle?: string;
  year?: number;
  format?: string;
  seasonNumber?: number;
  artworkType?: TmdbArtworkType;
};

type TmdbPoster = {
  file_path?: string;
  iso_639_1?: string | null;
  width?: number;
  height?: number;
  vote_average?: number;
  vote_count?: number;
};

export type TmdbArtworkType = 'logo' | 'hero' | 'poster';

type TmdbHeroSuccess = {
  ok: true;
  source: 'tmdb';
  tmdbId: number;
  mediaType: TmdbMediaType;
  heroUrl?: string;
  posterUrl?: string;
  posterPath?: string;
  logoUrl?: string;
  logoPath?: string;
  logoWidth?: number | null;
  logoHeight?: number | null;
  logoLanguage?: string | null;
  width: number | null;
  height: number | null;
  iso_639_1: string | null;
  cached: boolean;
  seasonNumber?: number;
  resolvedSeasonNumber?: number;
};

export type TmdbHeroResponse = TmdbHeroSuccess | {
  ok: false;
  reason: 'not_configured' | 'no_tmdb_id' | 'no_poster' | 'tmdb_error' | 'resolution_error';
  error?: string;
  cached?: boolean;
};

export type TmdbEpisodeThumbnail = {
  stillUrl: string;
  title?: string;
  overview?: string;
  runtime?: number;
};

type TmdbThumbnailsSuccess = {
  ok: true;
  source: 'tmdb';
  tmdbId: number;
  mediaType: TmdbMediaType;
  movieThumbnailUrl?: string;
  runtimeMinutes?: number;
  seasonNumber?: number;
  resolvedSeasonNumber?: number;
  episodes: Record<number, TmdbEpisodeThumbnail>;
  cached: boolean;
};

export type TmdbThumbnailsResponse = TmdbThumbnailsSuccess | {
  ok: false;
  reason: 'not_configured' | 'no_tmdb_id' | 'no_thumbnails' | 'tmdb_error' | 'resolution_error';
  error?: string;
  cached?: boolean;
};

const API_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p/original';
const THUMB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w780';
const REQUEST_TIMEOUT_MS = 6_000;
const SUCCESS_TTL_MS = 24 * 60 * 60_000;
const FAILURE_TTL_MS = 5 * 60_000;
const cache = new Map<string, { expiresAt: number; value: TmdbHeroResponse }>();
const thumbsCache = new Map<string, { expiresAt: number; value: TmdbThumbnailsResponse }>();
let warnedMissingTmdbConfig = false;

type MediaHint = { tmdbId?: number; mediaType?: TmdbMediaType; title?: string; year?: number; format?: string };

function cacheResult(key: string, value: TmdbHeroResponse, ttlMs: number): void {
  if (cache.size >= 2_000) {
    const now = Date.now();
    for (const [cacheKey, entry] of cache) {
      if (entry.expiresAt <= now || cache.size >= 1_500) cache.delete(cacheKey);
    }
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

function cacheThumbResult(key: string, value: TmdbThumbnailsResponse, ttlMs: number): void {
  if (thumbsCache.size >= 2_000) {
    const now = Date.now();
    for (const [cacheKey, entry] of thumbsCache) {
      if (entry.expiresAt <= now || thumbsCache.size >= 1_500) thumbsCache.delete(cacheKey);
    }
  }
  thumbsCache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

function credentials(): { token?: string; apiKey?: string } {
  const token = process.env.TMDB_ACCESS_TOKEN?.trim() || process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  return { token: token || undefined, apiKey: apiKey || undefined };
}

export function isTmdbConfigured(): boolean {
  const { token, apiKey } = credentials();
  return Boolean(token || apiKey);
}

export function getTmdbHealth(): { ok: true; configured: boolean; authMode: 'bearer' | 'api_key' | null } {
  const { token, apiKey } = credentials();
  return { ok: true, configured: Boolean(token || apiKey), authMode: token ? 'bearer' : apiKey ? 'api_key' : null };
}

function mediaTypeFromFormat(format?: string): TmdbMediaType | undefined {
  const normalized = format?.trim().toUpperCase();
  if (normalized === 'MOVIE' || normalized === 'FILM') return 'movie';
  if (normalized && ['TV', 'OVA', 'ONA', 'SPECIAL', 'SERIES', 'TV_SHORT'].includes(normalized)) return 'tv';
  return undefined;
}

function positiveInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === 'string' && /^\d{1,12}$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function redactText(value: string): string {
  let redacted = value;
  for (const secret of [
    process.env.TMDB_ACCESS_TOKEN?.trim(),
    process.env.TMDB_READ_ACCESS_TOKEN?.trim(),
    process.env.TMDB_API_KEY?.trim(),
  ]) {
    if (secret) redacted = redacted.replaceAll(secret, '[REDACTED]');
  }
  return redacted.slice(0, 500);
}

function safeError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return 'TMDB request timed out.';
    return redactText(error.message);
  }
  return 'Unknown TMDB error';
}

function requestUrl(path: string, params: Record<string, string> = {}): URL {
  const url = new URL(`${API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const { token, apiKey } = credentials();
  if (!token && apiKey) url.searchParams.set('api_key', apiKey);
  return url;
}

function loggedUrl(url: URL): string {
  const safeUrl = new URL(url);
  if (safeUrl.searchParams.has('api_key')) safeUrl.searchParams.set('api_key', '[REDACTED]');
  return safeUrl.toString();
}

function requestTimeout(externalSignal?: AbortSignal): { signal: AbortSignal; dispose: () => void } {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) abortFromCaller();
  else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => controller.abort(new DOMException('TMDB request timed out.', 'TimeoutError')), REQUEST_TIMEOUT_MS);
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abortFromCaller);
    },
  };
}

async function tmdbRequest(url: URL, signal?: AbortSignal): Promise<{ status: number; json?: unknown; body?: string }> {
  const { token } = credentials();
  const timeout = requestTimeout(signal);
  console.info('[TMDB] request URL:', loggedUrl(url));
  try {
    const response = await fetch(url, {
      headers: {
        accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: timeout.signal,
    });
    const body = await response.text();
    let json: unknown;
    try { json = body ? JSON.parse(body) : {}; } catch { json = undefined; }
    console.info('[TMDB] status:', response.status);
    return { status: response.status, json, body: response.ok ? undefined : body.slice(0, 500) };
  } finally {
    timeout.dispose();
  }
}

function cleanTitle(title?: string): string {
  return (title || '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function titleSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.8;
  const left = new Set(a.split(' '));
  const right = new Set(b.split(' '));
  const intersection = [...left].filter((token) => right.has(token)).length;
  return intersection / Math.max(left.size, right.size, 1);
}

function yearOf(value: unknown): number | undefined {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value : '';
  const match = text.match(/\b(\d{4})\b/);
  return match ? Number(match[1]) : undefined;
}

function titleFrom(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined;
  const titles = asRecord(value);
  if (!titles) return undefined;
  for (const key of ['english', 'en', 'romaji', 'romanized', 'canonical', 'native', 'ja']) {
    const title = titles[key];
    if (typeof title === 'string' && title.trim()) return title.trim();
  }
  return undefined;
}

async function resolveFromAnikura(input: ResolveInput, signal?: AbortSignal): Promise<MediaHint> {
  const params = new URLSearchParams();
  if (input.malId) params.set('mal', String(input.malId));
  else if (input.anilistId) params.set('anilist', String(input.anilistId));
  else if (input.anikuraId) params.set('id', String(input.anikuraId));
  else return {};
  try {
    const response = await fetch(`https://anikura.club/api/v1/catalog?${params}`, {
      headers: { accept: 'application/json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return {};
    const json = asRecord(await response.json());
    const data = asRecord(json?.data);
    const ids = asRecord(data?.ids);
    const tmdbId = positiveInt(ids?.tmdb ?? data?.tmdbId ?? data?.tmdb_id);
    const format = String(data?.format ?? data?.mediaFormat ?? data?.subtype ?? '');
    const mediaType = format.toLowerCase().includes('movie') ? 'movie' : mediaTypeFromFormat(format);
    return {
      tmdbId,
      mediaType,
      title: titleFrom(data?.title ?? data?.titles ?? data?.name),
      year: yearOf(data?.year ?? data?.seasonYear ?? data?.startDate),
      format: format || undefined,
    };
  } catch (error) {
    console.warn('[TMDB] Anikura catalog lookup failed:', safeError(error));
    return {};
  }
}

async function resolveFromKitsu(kitsuId: number, signal?: AbortSignal): Promise<MediaHint> {
  try {
    const response = await fetch(`https://kitsu.io/api/edge/anime/${kitsuId}/mappings`, {
      headers: { accept: 'application/vnd.api+json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return {};
    const json = asRecord(await response.json());
    const rows = Array.isArray(json?.data) ? json.data : [];
    for (const item of rows) {
      const attributes = asRecord(asRecord(item)?.attributes);
      const site = String(attributes?.externalSite || '').toLowerCase();
      if (!site.includes('themoviedb') && !site.includes('tmdb')) continue;
      const tmdbId = positiveInt(attributes?.externalId);
      if (!tmdbId) continue;
      const mediaType: TmdbMediaType | undefined = site.includes('/movie') ? 'movie' : site.includes('/tv') ? 'tv' : undefined;
      return { tmdbId, mediaType };
    }
  } catch (error) {
    console.warn('[TMDB] Kitsu mapping lookup failed:', safeError(error));
  }
  return {};
}

function trimSubtitle(title: string): string {
  return title.replace(/\s*[:：–—-]\s*(?:the\s+)?(?:movie|film)\s*$/i, '').trim();
}

function trimSeasonSuffix(title: string): string {
  return title.replace(
    /\s*(?:[:：–—-]\s*)?(?:season\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|final)|(?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|final)\s+season|part\s*\d+|cour\s*\d+)\s*$/i,
    ''
  ).trim();
}

async function searchTmdb(input: ResolveInput, signal?: AbortSignal): Promise<MediaHint> {
  const originalTitle = input.title?.trim();
  if (!originalTitle) return {};
  const nativeTitle = input.nativeTitle?.trim();
  const queries = [
    originalTitle,
    nativeTitle,
    trimSubtitle(originalTitle),
    trimSeasonSuffix(originalTitle),
    nativeTitle ? trimSeasonSuffix(nativeTitle) : undefined,
  ]
    .filter((query): query is string => Boolean(query))
    .filter((query, index, all) => all.findIndex((candidate) => cleanTitle(candidate) === cleanTitle(query)) === index);
  const expectedType = mediaTypeFromFormat(input.format);
  const types: TmdbMediaType[] = expectedType === 'movie' ? ['movie', 'tv']
    : expectedType === 'tv' ? ['tv', 'movie']
    : ['movie', 'tv'];
  const candidates: Array<{
    id: number;
    mediaType: TmdbMediaType;
    title: string;
    titleScore: number;
    yearDifference?: number;
    japanese: boolean;
    queryIndex: number;
    typePriority: number;
  }> = [];

  for (const [queryIndex, query] of queries.entries()) {
    for (const mediaType of types) {
      const url = requestUrl(`/search/${mediaType}`, {
        query,
        language: 'en-US',
        page: '1',
        include_adult: 'false',
      });
      try {
        const result = await tmdbRequest(url, signal);
        if (result.status < 200 || result.status >= 300) {
          console.error('[TMDB] error:', redactText(result.body || `TMDB ${mediaType} search returned HTTP ${result.status}.`));
          continue;
        }
        const response = asRecord(result.json);
        const rows = Array.isArray(response?.results) ? response.results : [];
        for (const value of rows) {
          const row = asRecord(value);
          const id = positiveInt(row?.id);
          if (!row || !id) continue;
          const resultTitle = String(row.title || row.name || '');
          const originalResultTitle = String(row.original_title || row.original_name || '');
          const queryTitle = cleanTitle(query);
          const titleScore = Math.max(
            titleSimilarity(queryTitle, cleanTitle(resultTitle)),
            titleSimilarity(queryTitle, cleanTitle(originalResultTitle))
          );
          if (titleScore < 0.35) continue;
          const releaseYear = yearOf(mediaType === 'movie' ? row.release_date : row.first_air_date);
          const yearDifference = input.year && releaseYear ? Math.abs(input.year - releaseYear) : undefined;
          candidates.push({
            id,
            mediaType,
            title: resultTitle || originalResultTitle || query,
            titleScore,
            yearDifference,
            japanese: row.original_language === 'ja',
            queryIndex,
            typePriority: expectedType === mediaType ? 1 : 0,
          });
        }
      } catch (error) {
        console.warn(`[TMDB] ${mediaType} search failed:`, safeError(error));
      }
    }
  }

  candidates.sort((a, b) => {
    const aYearMatch = a.yearDifference !== undefined && a.yearDifference <= 1;
    const bYearMatch = b.yearDifference !== undefined && b.yearDifference <= 1;
    const aPreferred = aYearMatch && a.japanese;
    const bPreferred = bYearMatch && b.japanese;
    return Number(bPreferred) - Number(aPreferred) ||
      Number(bYearMatch) - Number(aYearMatch) ||
      Number(b.japanese) - Number(a.japanese) ||
      b.titleScore - a.titleScore ||
      b.typePriority - a.typePriority ||
      a.queryIndex - b.queryIndex;
  });

  const match = candidates[0];
  if (!match) return {};
  console.info('[TMDB] search match:', {
    tmdbId: match.id,
    mediaType: match.mediaType,
    title: match.title,
    yearDifference: match.yearDifference ?? null,
    originalLanguage: match.japanese ? 'ja' : 'other',
  });
  return { tmdbId: match.id, mediaType: match.mediaType, title: match.title };
}

function posterPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/')) return undefined;
  return value;
}

export const SHOW_TITLE_ART_ASPECT = 716 / 301;
export const MOVIE_TITLE_ART_ASPECT = 1270 / 269;
export const POSTER_ART_ASPECT = 2000 / 3000;

export function buildTmdbArtworkCacheKey(params: {
  mediaType: TmdbMediaType | 'unknown';
  tmdbId: number | string;
  seasonNumber?: number | null;
  artworkType: TmdbArtworkType;
}): string {
  const seasonSegment =
    typeof params.seasonNumber === 'number' && Number.isInteger(params.seasonNumber) && params.seasonNumber >= 0
      ? `s${params.seasonNumber}`
      : 'show';
  return `v4_${params.mediaType}_${params.tmdbId}_${seasonSegment}_${params.artworkType}`;
}

function isTargetPosterResolution(image: TmdbPoster): boolean {
  return (image.width ?? 0) >= 2000 && (image.height ?? 0) >= 3000;
}

function posterPixelArea(image: TmdbPoster): number {
  return Math.max(0, image.width ?? 0) * Math.max(0, image.height ?? 0);
}

function comparePosterResolution(a: TmdbPoster, b: TmdbPoster): number {
  const aTarget = Number(isTargetPosterResolution(a));
  const bTarget = Number(isTargetPosterResolution(b));
  if (bTarget !== aTarget) return bTarget - aTarget;
  const areaDifference = posterPixelArea(b) - posterPixelArea(a);
  if (areaDifference !== 0) return areaDifference;
  const voteAverageDifference = (b.vote_average ?? 0) - (a.vote_average ?? 0);
  if (voteAverageDifference !== 0) return voteAverageDifference;
  return (b.vote_count ?? 0) - (a.vote_count ?? 0);
}

export function selectBestPoster(
  rawPosters: unknown,
  fallbackPosterPath?: string | null,
): { poster?: TmdbPoster; source: 'null' | 'ja' | 'en' | 'poster_path' | 'none'; postersCount: number; languageNeutralCount: number; japaneseCount: number } {
  const seenPaths = new Set<string>();
  const candidates = (Array.isArray(rawPosters) ? rawPosters : [])
    .map((item, originalOrder) => ({ image: asRecord(item) as TmdbPoster | undefined, originalOrder }))
    .filter((item): item is { image: TmdbPoster; originalOrder: number } => {
      const path = posterPath(item.image?.file_path);
      if (!item.image || !path || seenPaths.has(path)) return false;
      seenPaths.add(path);
      return true;
    });
  const languageNeutral = candidates.filter(({ image }) => image.iso_639_1 === null);
  const japanese = candidates.filter(({ image }) => image.iso_639_1 === 'ja');
  const english = candidates.filter(({ image }) => image.iso_639_1 === 'en');

  // Preserve the language tier priority; rank within a tier only by resolution.
  let tier: typeof candidates;
  let source: 'null' | 'ja' | 'en' | 'poster_path' | 'none';
  if (languageNeutral.length > 0) {
    tier = languageNeutral;
    source = 'null';
  } else if (japanese.length > 0) {
    tier = japanese;
    source = 'ja';
  } else if (english.length > 0) {
    tier = english;
    source = 'en';
  } else {
    tier = [];
    source = 'none';
  }

  // sort() is stable, so equal resolution candidates retain TMDB's original order.
  const selected = [...tier].sort((a, b) => comparePosterResolution(a.image, b.image))[0];
  let poster = selected?.image;
  if (!poster) {
    const cleanFallback = posterPath(fallbackPosterPath);
    if (cleanFallback) {
      poster = { file_path: cleanFallback, iso_639_1: null, width: undefined, height: undefined };
      source = 'poster_path';
    }
  }

  const candidateLog = ({ image, originalOrder }: { image: TmdbPoster; originalOrder: number }) => ({
    originalOrder,
    file_path: image.file_path ?? null,
    iso_639_1: image.iso_639_1 ?? null,
    width: image.width ?? null,
    height: image.height ?? null,
    score: {
      meets2000x3000: isTargetPosterResolution(image),
      pixelArea: posterPixelArea(image),
    },
    selectedTier: tier.some((item) => item.image === image),
  });
  const reason = poster
    ? source === 'poster_path'
      ? 'no null/ja/en images.posters candidate; used top-level poster_path'
      : `${source} language tier; target resolution first, then pixel area; original TMDB order breaks ties`
    : 'no eligible poster candidate';
  console.info(
    `[TMDB POSTER] target=2000x3000 noLanguageCandidates=${JSON.stringify(languageNeutral.map(candidateLog))} candidates=${JSON.stringify(candidates.map(candidateLog))} winner=${poster?.file_path ?? null} reason=${JSON.stringify(reason)}`,
  );

  return {
    poster,
    source,
    postersCount: candidates.length,
    languageNeutralCount: languageNeutral.length,
    japaneseCount: japanese.length,
  };
}

export function selectTitleLogo(rawLogos: unknown, mediaType: TmdbMediaType): TmdbPoster | undefined {
  const candidates = (Array.isArray(rawLogos) ? rawLogos : [])
    .map((item, originalOrder) => ({ image: asRecord(item) as TmdbPoster | undefined, originalOrder }))
    .filter((item): item is { image: TmdbPoster; originalOrder: number } =>
      Boolean(item.image && posterPath(item.image.file_path)));
  const english = candidates.filter(({ image }) => image.iso_639_1 === 'en');
  const japanese = candidates.filter(({ image }) => image.iso_639_1 === 'ja');
  const languageNeutral = candidates.filter(({ image }) => image.iso_639_1 === null);

  // TMDB has already ranked each language pool. Filter by language, preserve its
  // order, and take its first usable file path without aspect/dimension scoring.
  const tier = english.length > 0 ? english : japanese.length > 0 ? japanese : languageNeutral;
  const winner = tier[0]?.image;
  const candidateLog = ({ image, originalOrder }: { image: TmdbPoster; originalOrder: number }) => ({
    originalOrder,
    file_path: image.file_path ?? null,
    iso_639_1: image.iso_639_1 ?? null,
    width: image.width ?? null,
    height: image.height ?? null,
    score: tier.findIndex((item) => item.image === image) + 1 || null,
    selected: image === winner,
  });
  const reason = winner
    ? `first candidate in ${winner.iso_639_1 ?? 'null'} language tier, retaining TMDB order`
    : 'no en/ja/null logo candidate';
  console.info(
    `[TMDB LOGO] type=${mediaType} candidates=${JSON.stringify(candidates.map(candidateLog))} winner=${winner?.file_path ?? null} reason=${JSON.stringify(reason)}`,
  );
  return winner;
}

/** Selects the best 16:9 widescreen movie backdrop (preferring language-neutral null > en > ja). */
export function selectMovieBackdrop(
  rawBackdrops: unknown,
  fallbackBackdropPath?: unknown,
): TmdbPoster | undefined {
  const candidates = (Array.isArray(rawBackdrops) ? rawBackdrops : [])
    .map((item) => asRecord(item) as TmdbPoster | undefined)
    .filter((item): item is TmdbPoster => Boolean(item && posterPath(item.file_path)));

  const langRank = (lang?: string | null) =>
    lang === null || lang === undefined || lang === '' ? 0 : lang === 'en' ? 1 : lang === 'ja' ? 2 : 3;

  const aspectDelta = (item: TmdbPoster) => {
    const w = typeof item.width === 'number' && item.width > 0 ? item.width : 0;
    const h = typeof item.height === 'number' && item.height > 0 ? item.height : 0;
    if (!w || !h) return 1;
    return Math.abs(w / h - 16 / 9);
  };

  if (candidates.length > 0) {
    const sorted = [...candidates].sort((a, b) => {
      const rankDiff = langRank(a.iso_639_1) - langRank(b.iso_639_1);
      if (rankDiff !== 0) return rankDiff;
      const deltaDiff = aspectDelta(a) - aspectDelta(b);
      if (Math.abs(deltaDiff) > 0.08) return deltaDiff;
      const voteAvgDiff = (b.vote_average ?? 0) - (a.vote_average ?? 0);
      if (Math.abs(voteAvgDiff) > 0.01) return voteAvgDiff;
      return (b.vote_count ?? 0) - (a.vote_count ?? 0);
    });
    return sorted[0];
  }

  const cleanFallback = posterPath(fallbackBackdropPath);
  if (cleanFallback) {
    return { file_path: cleanFallback, iso_639_1: null };
  }
  return undefined;
}

async function fetchPoster(
  tmdbId: number,
  mediaType: TmdbMediaType,
  signal?: AbortSignal,
  separateImagesRequest = false,
): Promise<{
  poster?: TmdbPoster;
  posters: TmdbPoster[];
  fallbackPosterPath?: string;
  logo?: TmdbPoster;
  source: 'null' | 'ja' | 'en' | 'poster_path' | 'none';
  postersCount: number;
  languageNeutralCount: number;
} | null> {
  const detailsUrl = requestUrl(`/${mediaType}/${tmdbId}`, {
    language: 'en-US',
    ...(separateImagesRequest ? {} : {
      append_to_response: 'images',
      include_image_language: 'ja,en,null',
    }),
  });
  const [detailsResponse, imagesResponse] = await Promise.all([
    tmdbRequest(detailsUrl, signal),
    separateImagesRequest
      ? tmdbRequest(requestUrl(`/${mediaType}/${tmdbId}/images`, {
          include_image_language: 'ja,en,null',
        }), signal)
      : Promise.resolve(null),
  ]);
  if (detailsResponse.body) console.warn('[TMDB] error body:', redactText(detailsResponse.body));
  if (detailsResponse.status < 200 || detailsResponse.status >= 300) {
    console.error('[TMDB] error:', redactText(detailsResponse.body || `TMDB ${mediaType} request returned HTTP ${detailsResponse.status}.`));
    return null;
  }
  if (imagesResponse?.body) console.warn('[TMDB] image error body:', redactText(imagesResponse.body));

  const details = asRecord(detailsResponse.json);
  const images = asRecord(separateImagesRequest ? imagesResponse?.json : details?.images);
  const topLevelPoster = posterPath(details?.poster_path);
  const rawPosters = Array.isArray(images?.posters) ? images.posters : [];
  const posters = rawPosters
    .map((item) => asRecord(item) as TmdbPoster | undefined)
    .filter((item): item is TmdbPoster => Boolean(item && posterPath(item.file_path)));
  const posterPick = selectBestPoster(posters, topLevelPoster);
  const logo = selectTitleLogo(images?.logos, mediaType);
  console.info('[TMDB] logo assets count:', Array.isArray(images?.logos) ? images.logos.length : 0);
  console.info('[TMDB] selected title logo:', logo?.file_path ?? null);
  console.info('[TMDB] posters count:', posterPick.postersCount);
  console.info('[TMDB] Japanese posters count:', posterPick.japaneseCount);
  console.info('[TMDB] language-neutral posters count:', posterPick.languageNeutralCount);

  if (!posterPick.poster?.file_path && !logo?.file_path) return null;
  if (posterPick.poster?.file_path) console.info('[TMDB] selected poster:', {
    file_path: posterPick.poster.file_path,
    iso_639_1: posterPick.poster.iso_639_1 ?? null,
    width: posterPick.poster.width ?? null,
    height: posterPick.poster.height ?? null,
    vote_average: posterPick.poster.vote_average ?? null,
    vote_count: posterPick.poster.vote_count ?? null,
    source: posterPick.source,
  });
  return {
    poster: posterPick.poster,
    posters,
    fallbackPosterPath: topLevelPoster,
    logo,
    source: posterPick.source,
    postersCount: posterPick.postersCount,
    languageNeutralCount: posterPick.languageNeutralCount,
  };
}

async function fetchSeasonArtwork(
  tmdbId: number,
  requestedSeason: number,
  title: string | undefined,
  signal?: AbortSignal,
): Promise<{ actualSeason: number; poster?: TmdbPoster; hero?: TmdbPoster; logo?: TmdbPoster } | null> {
  const show = await tmdbRequest(requestUrl(`/tv/${tmdbId}`, { language: 'en-US' }), signal);
  if (show.status < 200 || show.status >= 300) return null;
  const seasons = asRecord(show.json)?.seasons;
  const list = (Array.isArray(seasons) ? seasons : [])
    .map(asRecord)
    .filter((item): item is Record<string, unknown> => Boolean(item));
  const normalize = (value: unknown) => typeof value === 'string'
    ? value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    : '';
  // Prefer explicit title matches before numeric index so AniList/TMDB numbering
  // disagreements (especially named finales and Specials) can resolve accurately.
  // Never match a generic show title onto Season 1 when requestedSeason !== 1.
  let season: Record<string, unknown> | undefined;
  if (title) {
    const key = normalize(title);
    season = list.find((item) => {
      const candidateNum = Number(item.season_number);
      if (requestedSeason !== 1 && candidateNum === 1) return false;
      if (requestedSeason === 0 && candidateNum !== 0) return false;
      const name = normalize(item.name);
      if (!name || !(name === key || name.includes(key) || key.includes(name))) return false;
      const titleSuffix = key.startsWith(name) ? key.slice(name.length).trim() : '';
      if (titleSuffix && /\b(?:season|special|ova|oad)\b/.test(titleSuffix)) return false;
      return true;
    });
  }
  season ||= list.find((item) => Number(item.season_number) === requestedSeason);
  if (!season) {
    console.warn('[TMDB] requested season unavailable:', { tmdbId, requestedSeason, seasons: list.map((s) => ({ season_number: s.season_number, name: s.name })) });
    return null;
  }
  const actualSeason = Number(season.season_number);
  const [result, seasonImagesResult, seriesArtwork] = await Promise.all([
    tmdbRequest(requestUrl(`/tv/${tmdbId}/season/${actualSeason}`, { language: 'en-US' }), signal),
    tmdbRequest(requestUrl(`/tv/${tmdbId}/season/${actualSeason}/images`, {
      include_image_language: 'ja,en,null',
    }), signal),
    // Always load the series-level image pool. Season 1 may merge its posters with
    // that pool; later seasons never inherit series posters or logos.
    fetchPoster(tmdbId, 'tv', signal, true),
  ]);
  if (result.status < 200 || result.status >= 300) return null;
  const details = asRecord(result.json);
  const images = asRecord(seasonImagesResult.json);
  const seasonPosterPath = posterPath(details?.poster_path);
  const seasonPosters = (Array.isArray(images?.posters) ? images.posters : [])
    .map((item) => asRecord(item) as TmdbPoster | undefined)
    .filter((item): item is TmdbPoster => Boolean(item && posterPath(item.file_path)));
  const mergedPosters = new Map<string, TmdbPoster>();
  for (const item of seasonPosters) {
    const path = posterPath(item.file_path);
    if (path && !mergedPosters.has(path)) mergedPosters.set(path, item);
  }
  if (actualSeason === 1) {
    for (const item of seriesArtwork?.posters ?? []) {
      const path = posterPath(item.file_path);
      if (path && !mergedPosters.has(path)) mergedPosters.set(path, item);
    }
  }
  const posterPick = selectBestPoster(
    [...mergedPosters.values()],
    seasonPosterPath || (actualSeason === 1 ? seriesArtwork?.fallbackPosterPath : undefined),
  );
  const poster = posterPick.poster;
  const hero = poster;
  // TMDB season image payloads may contain unreliable logo selections. Original title
  // logos come from series images only, and are used for Season 1 only.
  const logo = actualSeason === 1 ? seriesArtwork?.logo : undefined;
  console.info('[TMDB] season artwork:', {
    tmdbId, requestedSeason, actualSeason, title: season.name,
    imageCounts: {
      posters: posterPick.postersCount,
      noLanguagePosters: posterPick.languageNeutralCount,
      logos: Array.isArray(images?.logos) ? images.logos.length : 0,
    },
    posterSource: posterPick.source,
    poster: poster?.file_path ?? null,
    hero: hero?.file_path ?? null,
    logo: logo?.file_path ?? null,
  });
  return { actualSeason, poster, hero, logo };
}

export async function resolveTmdbHero(input: ResolveInput, signal?: AbortSignal): Promise<TmdbHeroResponse> {
  const title = input.title?.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200) || undefined;
  const nativeTitle = input.nativeTitle?.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200) || undefined;
  const format = input.format?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30) || undefined;
  const safeInput = { ...input, title, nativeTitle, format };
  console.info('[TMDB] resolve input:', {
    kitsuId: input.kitsuId ?? null,
    malId: input.malId ?? null,
    anilistId: input.anilistId ?? null,
    tmdbId: input.tmdbId ?? null,
    title: title ?? null,
    nativeTitle: nativeTitle ?? null,
    year: input.year ?? null,
    format: format ?? null,
    seasonNumber: input.seasonNumber ?? null,
  });

  const { token, apiKey } = credentials();
  const authMode = token ? 'bearer' : apiKey ? 'api_key' : 'none';
  const cacheMediaType = input.mediaType || mediaTypeFromFormat(format) || 'unknown';
  const cacheArtworkType = input.artworkType || 'hero';
  const cacheId = input.tmdbId ?? `al-${input.anilistId || input.malId || input.kitsuId || cleanTitle(title) || 'none'}`;
  const cacheKey = `${buildTmdbArtworkCacheKey({
    mediaType: cacheMediaType,
    tmdbId: cacheId,
    seasonNumber: input.seasonNumber,
    artworkType: cacheArtworkType,
  })}_${authMode}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return { ...cached.value, cached: true } as TmdbHeroResponse;

  if (!token && !apiKey) {
    if (!warnedMissingTmdbConfig) {
      warnedMissingTmdbConfig = true;
      console.warn('[TMDB] Not configured: set TMDB_ACCESS_TOKEN (recommended) or TMDB_API_KEY on the backend to enable TMDB hero artwork and logos.');
    }
    const failure: TmdbHeroResponse = { ok: false, reason: 'not_configured', error: 'TMDB is not configured on the server.' };
    cacheResult(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }

  try {
    let tmdbId = input.tmdbId;
    let mediaType = input.mediaType || mediaTypeFromFormat(format);
    let source: 'metadata' | 'anikura' | 'kitsu' | 'tmdb_search' = 'metadata';
    let resolvedTitle = title;
    let resolvedTargetTitle = title;
    let resolvedYear = input.year;
    let resolvedFormat = format;

    if (!tmdbId) {
      const catalog = await resolveFromAnikura(safeInput, signal);
      if (catalog.tmdbId) {
        tmdbId = catalog.tmdbId;
        mediaType = mediaType || catalog.mediaType;
        source = 'anikura';
      }
      resolvedTitle ||= catalog.title;
      resolvedTargetTitle ||= catalog.title;
      resolvedYear ||= catalog.year;
      resolvedFormat ||= catalog.format;
    }
    if (!tmdbId && input.kitsuId) {
      const mapping = await resolveFromKitsu(input.kitsuId, signal);
      if (mapping.tmdbId) {
        tmdbId = mapping.tmdbId;
        mediaType = mapping.mediaType || mediaType;
        source = 'kitsu';
      }
    }
    if (!tmdbId) {
      const searched = await searchTmdb({ ...safeInput, title: resolvedTitle, year: resolvedYear, format: resolvedFormat }, signal);
      if (searched.tmdbId) {
        tmdbId = searched.tmdbId;
        mediaType = searched.mediaType || mediaType;
        resolvedTargetTitle = searched.title || resolvedTargetTitle;
        source = 'tmdb_search';
      }
    }

    if (!tmdbId) {
      console.info('[TMDB] resolved target:', {
        tmdbId: null,
        mediaType: null,
        title: resolvedTargetTitle || nativeTitle || null,
        source: null,
      });
      console.error('[TMDB] error: no TMDB ID could be resolved for this anime.');
      const failure: TmdbHeroResponse = { ok: false, reason: 'no_tmdb_id' };
      cacheResult(cacheKey, failure, FAILURE_TTL_MS);
      return failure;
    }

    console.info('[TMDB] resolved target:', {
      tmdbId,
      mediaType: mediaType ?? 'unknown',
      title: resolvedTargetTitle || resolvedTitle || nativeTitle || null,
      source,
    });
    const types: TmdbMediaType[] = mediaType ? [mediaType] : ['tv', 'movie'];
    if (Number.isInteger(input.seasonNumber) && input.seasonNumber! >= 0 && types.includes('tv')) {
      const season = await fetchSeasonArtwork(tmdbId, input.seasonNumber!, resolvedTargetTitle || title, signal);
      if (!season) {
        const failure: TmdbHeroResponse = { ok: false, reason: 'no_poster' };
        cacheResult(cacheKey, failure, FAILURE_TTL_MS);
        return failure;
      }
      const posterUrl = season.poster?.file_path ? `${IMAGE_BASE}${season.poster.file_path}` : undefined;
      const heroUrl = season.hero?.file_path ? `${IMAGE_BASE}${season.hero.file_path}` : posterUrl;
      const logoUrl = season.logo?.file_path ? `${IMAGE_BASE}${season.logo.file_path}` : undefined;
      console.info('[TMDB] season status/art:', { tmdbId, requestedSeason: input.seasonNumber, resolvedSeason: season.actualSeason, posterUrl: posterUrl ?? null, heroUrl: heroUrl ?? null, logoUrl: logoUrl ?? null });
      if (!posterUrl && !logoUrl) {
        const failure: TmdbHeroResponse = { ok: false, reason: 'no_poster' };
        cacheResult(cacheKey, failure, FAILURE_TTL_MS);
        return failure;
      }
      const success: TmdbHeroSuccess = {
        ok: true, source: 'tmdb', tmdbId, mediaType: 'tv', heroUrl,
        posterUrl, posterPath: season.poster?.file_path, logoUrl, logoPath: season.logo?.file_path,
        logoWidth: season.logo?.width ?? null, logoHeight: season.logo?.height ?? null,
        logoLanguage: season.logo?.iso_639_1 ?? null,
        width: season.hero?.width ?? season.poster?.width ?? null, height: season.hero?.height ?? season.poster?.height ?? null,
        iso_639_1: season.poster?.iso_639_1 ?? null, cached: false,
        seasonNumber: input.seasonNumber, resolvedSeasonNumber: season.actualSeason,
      };
      cacheResult(cacheKey, success, SUCCESS_TTL_MS);
      return success;
    }
    for (const type of types) {
      const result = await fetchPoster(tmdbId, type, signal);
      if (!result) continue;
      const path = result.poster?.file_path;
      const logoPath = result.logo?.file_path;
      if (!path && !logoPath) continue;
      const posterUrl = path ? `${IMAGE_BASE}${path}` : undefined;
      const logoUrl = logoPath ? `${IMAGE_BASE}${logoPath}` : undefined;
      console.info('[TMDB] final poster URL:', posterUrl ?? null);
      console.info('[TMDB] final title logo URL:', logoUrl ?? null);
      const success: TmdbHeroSuccess = {
        ok: true,
        source: 'tmdb',
        tmdbId,
        mediaType: type,
        heroUrl: posterUrl,
        posterUrl,
        posterPath: path,
        logoUrl,
        logoPath,
        logoWidth: typeof result.logo?.width === 'number' ? result.logo.width : null,
        logoHeight: typeof result.logo?.height === 'number' ? result.logo.height : null,
        logoLanguage: result.logo?.iso_639_1 ?? null,
        width: typeof result.poster?.width === 'number' ? result.poster.width : null,
        height: typeof result.poster?.height === 'number' ? result.poster.height : null,
        iso_639_1: result.poster?.iso_639_1 ?? null,
        cached: false,
      };
      cacheResult(cacheKey, success, SUCCESS_TTL_MS);
      return success;
    }

    const failure: TmdbHeroResponse = { ok: false, reason: 'no_poster' };
    cacheResult(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  } catch (error) {
    const message = safeError(error);
    console.error('[TMDB] error:', message);
    if (signal?.aborted) return { ok: false, reason: 'resolution_error', error: 'Request cancelled.' };
    const failure: TmdbHeroResponse = { ok: false, reason: 'tmdb_error', error: message };
    cacheResult(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }
}

async function resolveTmdbSeasonNumber(
  tmdbId: number,
  requestedSeason: number,
  title: string | undefined,
  signal?: AbortSignal,
): Promise<number | null> {
  const show = await tmdbRequest(requestUrl(`/tv/${tmdbId}`, { language: 'en-US' }), signal);
  if (show.status < 200 || show.status >= 300) return null;
  const seasons = asRecord(show.json)?.seasons;
  const list = (Array.isArray(seasons) ? seasons : [])
    .map(asRecord)
    .filter((item): item is Record<string, unknown> => Boolean(item));
  const normalize = (value: unknown) =>
    typeof value === 'string'
      ? value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
      : '';
  let season: Record<string, unknown> | undefined;
  if (title) {
    const key = normalize(title);
    season = list.find((item) => {
      const candidateNum = Number(item.season_number);
      if (requestedSeason !== 1 && candidateNum === 1) return false;
      if (requestedSeason === 0 && candidateNum !== 0) return false;
      const name = normalize(item.name);
      if (!name || !(name === key || name.includes(key) || key.includes(name))) return false;
      const titleSuffix = key.startsWith(name) ? key.slice(name.length).trim() : '';
      if (titleSuffix && /\b(?:season|special|ova|oad)\b/.test(titleSuffix)) return false;
      return true;
    });
  }
  season ||= list.find((item) => Number(item.season_number) === requestedSeason);
  if (!season) return null;
  const actual = Number(season.season_number);
  return Number.isInteger(actual) && actual >= 0 ? actual : null;
}

export async function resolveTmdbThumbnails(
  input: ResolveInput,
  signal?: AbortSignal,
): Promise<TmdbThumbnailsResponse> {
  const title = input.title?.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200) || undefined;
  const nativeTitle = input.nativeTitle?.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200) || undefined;
  const format = input.format?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30) || undefined;
  const safeInput = { ...input, title, nativeTitle, format };

  const { token, apiKey } = credentials();
  const authMode = token ? 'bearer' : apiKey ? 'api_key' : 'none';
  const cacheMediaType = input.mediaType || mediaTypeFromFormat(format) || 'unknown';
  const cacheId = input.tmdbId ?? `al-${input.anilistId || input.malId || input.kitsuId || cleanTitle(title) || 'none'}`;
  const cacheSeason = Number.isInteger(input.seasonNumber) ? input.seasonNumber : 1;
  const cacheKey = `tmdb_thumbs_v2_${cacheMediaType}_${cacheId}_s${cacheSeason}_${authMode}`;
  const cached = thumbsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value, cached: true } as TmdbThumbnailsResponse;
  }

  if (!token && !apiKey) {
    const failure: TmdbThumbnailsResponse = {
      ok: false,
      reason: 'not_configured',
      error: 'TMDB is not configured on the server.',
    };
    cacheThumbResult(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }

  try {
    let tmdbId = input.tmdbId;
    let mediaType = input.mediaType || mediaTypeFromFormat(format);
    let resolvedTitle = title;
    let resolvedTargetTitle = title;
    let resolvedYear = input.year;
    let resolvedFormat = format;

    if (!tmdbId) {
      const catalog = await resolveFromAnikura(safeInput, signal);
      if (catalog.tmdbId) {
        tmdbId = catalog.tmdbId;
        mediaType = mediaType || catalog.mediaType;
      }
      resolvedTitle ||= catalog.title;
      resolvedTargetTitle ||= catalog.title;
      resolvedYear ||= catalog.year;
      resolvedFormat ||= catalog.format;
    }
    if (!tmdbId && input.kitsuId) {
      const mapping = await resolveFromKitsu(input.kitsuId, signal);
      if (mapping.tmdbId) {
        tmdbId = mapping.tmdbId;
        mediaType = mapping.mediaType || mediaType;
      }
    }
    if (!tmdbId) {
      const searched = await searchTmdb(
        { ...safeInput, title: resolvedTitle, year: resolvedYear, format: resolvedFormat },
        signal,
      );
      if (searched.tmdbId) {
        tmdbId = searched.tmdbId;
        mediaType = searched.mediaType || mediaType;
        resolvedTargetTitle = searched.title || resolvedTargetTitle;
      }
    }

    if (!tmdbId) {
      const failure: TmdbThumbnailsResponse = { ok: false, reason: 'no_tmdb_id' };
      cacheThumbResult(cacheKey, failure, FAILURE_TTL_MS);
      return failure;
    }

    const effectiveType: TmdbMediaType = mediaType === 'movie' ? 'movie' : 'tv';

    if (effectiveType === 'movie') {
      const response = await tmdbRequest(
        requestUrl(`/movie/${tmdbId}`, {
          language: 'en-US',
          append_to_response: 'images',
          include_image_language: 'null,en,ja',
        }),
        signal,
      );
      if (response.status < 200 || response.status >= 300) {
        const failure: TmdbThumbnailsResponse = { ok: false, reason: 'no_thumbnails' };
        cacheThumbResult(cacheKey, failure, FAILURE_TTL_MS);
        return failure;
      }
      const details = asRecord(response.json);
      const images = asRecord(details?.images);
      const backdrop = selectMovieBackdrop(images?.backdrops, details?.backdrop_path);
      const runtimeRaw = details?.runtime;
      const runtimeMinutes =
        typeof runtimeRaw === 'number' && Number.isFinite(runtimeRaw) && runtimeRaw > 0
          ? Math.round(runtimeRaw)
          : undefined;
      if (!backdrop?.file_path) {
        const failure: TmdbThumbnailsResponse = { ok: false, reason: 'no_thumbnails' };
        cacheThumbResult(cacheKey, failure, FAILURE_TTL_MS);
        return failure;
      }
      const success: TmdbThumbnailsSuccess = {
        ok: true,
        source: 'tmdb',
        tmdbId,
        mediaType: 'movie',
        movieThumbnailUrl: `${THUMB_IMAGE_BASE}${backdrop.file_path}`,
        runtimeMinutes,
        episodes: {},
        cached: false,
      };
      cacheThumbResult(cacheKey, success, SUCCESS_TTL_MS);
      return success;
    }

    const requestedSeason = Number.isInteger(input.seasonNumber) && input.seasonNumber! >= 0
      ? input.seasonNumber!
      : 1;
    const actualSeason = await resolveTmdbSeasonNumber(
      tmdbId,
      requestedSeason,
      resolvedTargetTitle || title,
      signal,
    );
    if (actualSeason === null) {
      const failure: TmdbThumbnailsResponse = { ok: false, reason: 'no_thumbnails' };
      cacheThumbResult(cacheKey, failure, FAILURE_TTL_MS);
      return failure;
    }

    const seasonRes = await tmdbRequest(
      requestUrl(`/tv/${tmdbId}/season/${actualSeason}`, { language: 'en-US' }),
      signal,
    );
    if (seasonRes.status < 200 || seasonRes.status >= 300) {
      const failure: TmdbThumbnailsResponse = { ok: false, reason: 'no_thumbnails' };
      cacheThumbResult(cacheKey, failure, FAILURE_TTL_MS);
      return failure;
    }

    const rawEpisodes = asRecord(seasonRes.json)?.episodes;
    const episodes: Record<number, TmdbEpisodeThumbnail> = {};
    if (Array.isArray(rawEpisodes)) {
      for (const raw of rawEpisodes) {
        const ep = asRecord(raw);
        if (!ep) continue;
        const epNum = positiveInt(ep.episode_number);
        const stillPath = posterPath(ep.still_path);
        if (!epNum || !stillPath) continue;
        const epTitle = typeof ep.name === 'string' && ep.name.trim() ? ep.name.trim() : undefined;
        const epOverview = typeof ep.overview === 'string' && ep.overview.trim() ? ep.overview.trim() : undefined;
        const epRuntime =
          typeof ep.runtime === 'number' && Number.isFinite(ep.runtime) && ep.runtime > 0
            ? Math.round(ep.runtime)
            : undefined;
        episodes[epNum] = {
          stillUrl: `${THUMB_IMAGE_BASE}${stillPath}`,
          title: epTitle,
          overview: epOverview,
          runtime: epRuntime,
        };
      }
    }

    if (Object.keys(episodes).length === 0) {
      const failure: TmdbThumbnailsResponse = { ok: false, reason: 'no_thumbnails' };
      cacheThumbResult(cacheKey, failure, FAILURE_TTL_MS);
      return failure;
    }

    const success: TmdbThumbnailsSuccess = {
      ok: true,
      source: 'tmdb',
      tmdbId,
      mediaType: 'tv',
      seasonNumber: requestedSeason,
      resolvedSeasonNumber: actualSeason,
      episodes,
      cached: false,
    };
    cacheThumbResult(cacheKey, success, SUCCESS_TTL_MS);
    return success;
  } catch (error) {
    const message = safeError(error);
    if (signal?.aborted) {
      return { ok: false, reason: 'resolution_error', error: 'Request cancelled.' };
    }
    const failure: TmdbThumbnailsResponse = { ok: false, reason: 'tmdb_error', error: message };
    cacheThumbResult(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }
}
