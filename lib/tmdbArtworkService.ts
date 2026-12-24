export type TmdbMediaType = 'tv' | 'movie';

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

export interface TmdbArtworkResponseSuccess {
  ok: true;
  tmdbId: number;
  mediaType: TmdbMediaType;
  seasonNumber: number | null;
  posterUrl: string | null;
  logoUrl?: string | null;
  seasonName: string | null;
  episodes: TmdbArtworkEpisode[];
  videos: TmdbArtworkVideo[];
  overview?: string;
  nativeTitle?: string | null;
  airDate?: string | null;
  voteAverage?: number | null;
  runtime?: number | null;
  episodeCount?: number;

  cached: boolean;
}

export type TmdbArtworkResponse =
  | TmdbArtworkResponseSuccess
  | {
      ok: false;
      reason: 'not_configured' | 'no_tmdb_id' | 'not_found' | 'tmdb_error' | 'invalid_params';
      error?: string;
      cached?: boolean;
    };

export interface TmdbTargetInput {
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
  anikuraId?: number;
  tmdbId?: number;
  title?: string;
  nativeTitle?: string;
  seasonTitle?: string;
  year?: number;
  format?: string;
  seasonNumber?: number;
  episodeRangeStart?: number;
  episodeRangeEnd?: number;
}

export interface ResolvedTmdbTarget {
  tmdbId: number;
  mediaType: TmdbMediaType;
  seasonNumber: number | null;
  title?: string;
}

export interface TmdbPosterCandidate {
  file_path?: string;
  iso_639_1?: string | null;
  width?: number;
  height?: number;
  aspect_ratio?: number;
  vote_average?: number;
  vote_count?: number;
  _pool?: 'season' | 'series';
}

export interface TmdbVideoCandidate {
  id?: string;
  key?: string;
  name?: string;
  type?: string;
  site?: string;
  official?: boolean;
  published_at?: string | null;
  duration?: string | number;
  runtime?: number;
}

export interface TmdbSeasonSummary {
  season_number?: number;
  name?: string;
  overview?: string;
  episode_count?: number;
  air_date?: string;
  poster_path?: string | null;
}

const API_BASE = 'https://api.themoviedb.org/3';
const ORIGINAL_IMAGE_BASE = 'https://image.tmdb.org/t/p/original';
const STILL_IMAGE_BASE = 'https://image.tmdb.org/t/p/w780';
const REQUEST_TIMEOUT_MS = 7_000;
const SUCCESS_TTL_MS = 24 * 60 * 60_000;
const FAILURE_TTL_MS = 5 * 60_000;

const artworkCache = new Map<string, { expiresAt: number; value: TmdbArtworkResponse }>();

const VIDEO_TYPE_RANK: Record<string, number> = {
  trailer: 0,
  teaser: 1,
  clip: 2,
  featurette: 3,
  recap: 4,
  'behind the scenes': 5,
};

function getCredentials(): { token?: string; apiKey?: string } {
  const token =
    process.env.TMDB_ACCESS_TOKEN?.trim() ||
    process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  return { token: token || undefined, apiKey: apiKey || undefined };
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
  return redacted.slice(0, 400);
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
    ? (value as Record<string, unknown>)
    : undefined;
}

function cleanFilePath(value: unknown): string | undefined {
  return typeof value === 'string' && value.startsWith('/') ? value : undefined;
}

function normalizeText(value?: string | null): string {
  return (value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function stripSeasonSuffix(title: string): string {
  return title.replace(
    /\s*(?:[:：–—-]\s*)?(?:season\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|final)|(?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|final)\s+season|part\s*\d+|cour\s*\d+)\s*$/i,
    '',
  ).trim();
}

function mediaTypeFromFormat(format?: string): TmdbMediaType | undefined {
  const upper = format?.trim().toUpperCase();
  if (upper === 'MOVIE' || upper === 'FILM') return 'movie';
  if (upper && ['TV', 'OVA', 'ONA', 'SPECIAL', 'SERIES', 'TV_SHORT'].includes(upper)) {
    return 'tv';
  }
  return undefined;
}

function setCached(key: string, value: TmdbArtworkResponse, ttlMs: number): void {
  if (artworkCache.size >= 1_500) {
    const now = Date.now();
    for (const [k, entry] of artworkCache) {
      if (entry.expiresAt <= now || artworkCache.size >= 1_000) artworkCache.delete(k);
    }
  }
  artworkCache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

export function clearTmdbArtworkCache(): void {
  artworkCache.clear();
}

export function buildSeasonCacheKey(
  tmdbId: number,
  seasonNumber: number,
  identity: { anilistId?: number; malId?: number } = {},
): string {
  return `tmdb_metadata_v9_tv_tmdb-${tmdbId}_al-${identity.anilistId ?? 'na'}_mal-${identity.malId ?? 'na'}_s${seasonNumber}`;
}

export function buildMovieCacheKey(
  tmdbId: number,
  identity: { anilistId?: number; malId?: number } = {},
): string {
  return `tmdb_metadata_v9_movie_tmdb-${tmdbId}_al-${identity.anilistId ?? 'na'}_mal-${identity.malId ?? 'na'}`;
}

function buildRequestUrl(path: string, params: Record<string, string> = {}): URL {
  const url = new URL(`${API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const { token, apiKey } = getCredentials();
  if (!token && apiKey) url.searchParams.set('api_key', apiKey);
  return url;
}

async function tmdbFetchJson(
  path: string,
  params: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<{ status: number; json?: unknown }> {
  const { token } = getCredentials();
  const url = buildRequestUrl(path, params);
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(
    () => controller.abort(new DOMException('TMDB request timed out.', 'TimeoutError')),
    REQUEST_TIMEOUT_MS,
  );
  try {
    const res = await fetch(url, {
      headers: {
        accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = undefined;
    }
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Selects the best 2000x3000 No Language (iso_639_1 === null) poster.
 * - For season 0 (Specials), pass an empty seriesPosters array so Season 1 art is never reused.
 * - For specific non-1 seasons/arcs, season-level No Language posters take precedence over series-level ones.
 * - Falls back to ja -> en -> top-level poster_path.
 */
export function selectBestNoLangPoster(params: {
  seasonPosters: TmdbPosterCandidate[];
  seriesPosters?: TmdbPosterCandidate[];
  fallbackPosterPath?: string | null;
  seasonNumber?: number | null;
  preferredExactSize?: { width: number; height: number } | null;
  preferredFilePath?: string | null;
}): { poster: TmdbPosterCandidate | null; noLangCount: number; posterUrl: string | null } {
  const seasonNum = params.seasonNumber ?? 1;
  const allowSeriesPool = seasonNum === 1;

  const merged = new Map<string, TmdbPosterCandidate>();
  for (const raw of params.seasonPosters) {
    const fp = cleanFilePath(raw?.file_path);
    if (!fp) continue;
    if (!merged.has(fp)) merged.set(fp, { ...raw, file_path: fp, _pool: 'season' });
  }
  if (allowSeriesPool && params.seriesPosters) {
    for (const raw of params.seriesPosters) {
      const fp = cleanFilePath(raw?.file_path);
      if (!fp) continue;
      if (!merged.has(fp)) merged.set(fp, { ...raw, file_path: fp, _pool: 'series' });
    }
  }

  const all = [...merged.values()];
  const preferredFp = cleanFilePath(params.preferredFilePath);
  if (preferredFp) {
    const forced = all.find((p) => p.file_path === preferredFp);
    if (forced) {
      return {
        poster: forced,
        noLangCount: all.filter((p) => p.iso_639_1 === null).length,
        posterUrl: `${ORIGINAL_IMAGE_BASE}${preferredFp}`,
      };
    }
  }
  const preferredSize = params.preferredExactSize;
  const matchesPreferredSize = (p: TmdbPosterCandidate) =>
    Boolean(
      preferredSize &&
        (p.width ?? 0) === preferredSize.width &&
        (p.height ?? 0) === preferredSize.height,
    );
  const isMaxRes = (p: TmdbPosterCandidate) =>
    (p.width ?? 0) >= 2000 && (p.height ?? 0) >= 3000;
  const pixelArea = (p: TmdbPosterCandidate) => (p.width ?? 0) * (p.height ?? 0);

  const sortPool = (pool: TmdbPosterCandidate[], preferSeasonPool: boolean) =>
    [...pool].sort((a, b) => {
      const aPref = matchesPreferredSize(a) ? 1 : 0;
      const bPref = matchesPreferredSize(b) ? 1 : 0;
      if (bPref !== aPref) return bPref - aPref;
      if (preferSeasonPool) {
        const aSeason = a._pool === 'season' ? 1 : 0;
        const bSeason = b._pool === 'season' ? 1 : 0;
        if (bSeason !== aSeason) return bSeason - aSeason;
      }
      if (!preferredSize) {
        const aMax = isMaxRes(a) ? 1 : 0;
        const bMax = isMaxRes(b) ? 1 : 0;
        if (bMax !== aMax) return bMax - aMax;
      }
      const areaDiff = pixelArea(b) - pixelArea(a);
      if (areaDiff !== 0) return areaDiff;
      const voteAvgDiff = (b.vote_average ?? 0) - (a.vote_average ?? 0);
      if (Math.abs(voteAvgDiff) > 0.001) return voteAvgDiff;
      return (b.vote_count ?? 0) - (a.vote_count ?? 0);
    });

  const noLang = all.filter((p) => p.iso_639_1 === null);
  const preferSeason = seasonNum > 1;
  if (noLang.length > 0) {
    const winner = sortPool(noLang, preferSeason)[0];
    return {
      poster: winner,
      noLangCount: noLang.length,
      posterUrl: winner.file_path ? `${ORIGINAL_IMAGE_BASE}${winner.file_path}` : null,
    };
  }

  const ja = all.filter((p) => p.iso_639_1 === 'ja');
  if (ja.length > 0) {
    const winner = sortPool(ja, preferSeason)[0];
    return {
      poster: winner,
      noLangCount: 0,
      posterUrl: winner.file_path ? `${ORIGINAL_IMAGE_BASE}${winner.file_path}` : null,
    };
  }

  const en = all.filter((p) => p.iso_639_1 === 'en');
  if (en.length > 0) {
    const winner = sortPool(en, preferSeason)[0];
    return {
      poster: winner,
      noLangCount: 0,
      posterUrl: winner.file_path ? `${ORIGINAL_IMAGE_BASE}${winner.file_path}` : null,
    };
  }

  const fb = cleanFilePath(params.fallbackPosterPath);
  if (fb) {
    const fallbackCandidate: TmdbPosterCandidate = { file_path: fb, iso_639_1: null };
    return {
      poster: fallbackCandidate,
      noLangCount: 0,
      posterUrl: `${ORIGINAL_IMAGE_BASE}${fb}`,
    };
  }

  return { poster: null, noLangCount: 0, posterUrl: null };
}

/** Selects the English-first TMDB title logo preserving TMDB order within the chosen language pool. */
export function selectSeasonTitleLogo(
  rawLogos: unknown,
  options?: {
    preferredExactSize?: { width: number; height: number } | null;
    preferredFilePath?: string | null;
  },
): string | null {
  const candidates = (Array.isArray(rawLogos) ? rawLogos : [])
    .map(asRecord)
    .filter((item): item is Record<string, unknown> => Boolean(item && cleanFilePath(item.file_path)));

  const preferredFp = cleanFilePath(options?.preferredFilePath);
  if (preferredFp) {
    const forced = candidates.find((item) => cleanFilePath(item.file_path) === preferredFp);
    if (forced) return `${ORIGINAL_IMAGE_BASE}${preferredFp}`;
  }

  const english = candidates.filter((item) => item.iso_639_1 === 'en');
  const japanese = candidates.filter((item) => item.iso_639_1 === 'ja');
  const noLang = candidates.filter((item) => item.iso_639_1 === null);
  let pool = english.length > 0 ? english : japanese.length > 0 ? japanese : noLang;

  const pref = options?.preferredExactSize;
  if (pref && pool.length > 1) {
    const sized = pool.filter(
      (item) =>
        Number(item.width) === pref.width && Number(item.height) === pref.height,
    );
    if (sized.length > 0) pool = sized;
  }

  const winnerPath = cleanFilePath(pool[0]?.file_path);
  return winnerPath ? `${ORIGINAL_IMAGE_BASE}${winnerPath}` : null;
}

/** Deduplicates, filters to YouTube, and sorts all TMDB videos (official -> type priority -> published_at desc). */
export function mergeAndSortYoutubeVideos(
  primaryVideos: TmdbVideoCandidate[],
  fallbackVideos: TmdbVideoCandidate[] = [],
): TmdbArtworkVideo[] {
  const seenKeys = new Set<string>();
  const seenIds = new Set<string>();
  const merged: TmdbArtworkVideo[] = [];

  for (const raw of [...primaryVideos, ...fallbackVideos]) {
    const site = String(raw?.site || '').trim();
    const key = String(raw?.key || '').trim();
    const id = String(raw?.id || '').trim();
    if (!key || site.toLowerCase() !== 'youtube') continue;
    if (seenKeys.has(key) || (id && seenIds.has(id))) continue;
    seenKeys.add(key);
    if (id) seenIds.add(id);
    merged.push({
      key,
      name: String(raw?.name || 'Trailer').trim() || 'Trailer',
      type: String(raw?.type || 'Trailer').trim() || 'Trailer',
      site: 'YouTube',
      official: Boolean(raw?.official),
      published_at: typeof raw?.published_at === 'string' && raw.published_at.trim()
        ? raw.published_at.trim()
        : null,
      duration: typeof raw?.duration === 'string' && raw.duration.trim()
        ? raw.duration.trim()
        : typeof raw?.duration === 'number' && raw.duration > 0
          ? `${Math.round(raw.duration)}m`
          : typeof raw?.runtime === 'number' && raw.runtime > 0
            ? `${Math.round(raw.runtime)}m`
            : undefined,
      thumbnailUrl: `https://img.youtube.com/vi/${encodeURIComponent(key)}/maxresdefault.jpg`,
    });
  }

  merged.sort((a, b) => {
    const officialDiff = Number(b.official) - Number(a.official);
    if (officialDiff !== 0) return officialDiff;
    const rankA = VIDEO_TYPE_RANK[a.type.toLowerCase()] ?? 6;
    const rankB = VIDEO_TYPE_RANK[b.type.toLowerCase()] ?? 6;
    if (rankA !== rankB) return rankA - rankB;
    const timeA = a.published_at ? Date.parse(a.published_at) : 0;
    const timeB = b.published_at ? Date.parse(b.published_at) : 0;
    return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0);
  });

  return merged;
}

/**
 * Maps an anime season/arc label (e.g. "Drum Island", "Alabasta", "Season 6", "Specials")
 * to the matching TMDB season_number using title matching, episode range, or numeric fallback.
 */
export function matchTmdbSeasonNumber(params: {
  seasons: TmdbSeasonSummary[];
  requestedSeasonNumber?: number;
  seasonTitle?: string;
  episodeRangeStart?: number;
}): number | null {
  const valid = params.seasons.filter(
    (s) => typeof s.season_number === 'number' && Number.isInteger(s.season_number) && s.season_number >= 0,
  );
  if (valid.length === 0) return null;

  const requested = params.requestedSeasonNumber;
  const titleKey = normalizeText(params.seasonTitle);

  if (titleKey) {
    if (/\b(?:specials?|ovas?|oads?)\b/.test(titleKey)) {
      const zero = valid.find((s) => s.season_number === 0);
      if (zero) return zero.season_number!;
    }
    const exactMatch = valid.find((s) => normalizeText(s.name) === titleKey);
    if (exactMatch) return exactMatch.season_number!;

    const partialMatch = valid.find((s) => {
      const name = normalizeText(s.name);
      if (!name || name === 'season 1') return false;
      if (requested !== undefined && requested !== 1 && s.season_number === 1) return false;
      if (requested === 0 && s.season_number !== 0) return false;
      return name.includes(titleKey) || titleKey.includes(name);
    });
    if (partialMatch) return partialMatch.season_number!;
  }

  // Optional episode-range match for long-running shows split into arcs on TMDB (e.g. One Piece).
  if (typeof params.episodeRangeStart === 'number' && params.episodeRangeStart > 0) {
    let cursor = 1;
    const regular = valid
      .filter((s) => s.season_number! > 0)
      .sort((a, b) => a.season_number! - b.season_number!);
    for (const season of regular) {
      const count = typeof season.episode_count === 'number' && season.episode_count > 0
        ? season.episode_count
        : 0;
      if (count > 0) {
        const end = cursor + count - 1;
        if (params.episodeRangeStart >= cursor && params.episodeRangeStart <= end) {
          return season.season_number!;
        }
        cursor = end + 1;
      }
    }
  }

  if (typeof requested === 'number' && Number.isInteger(requested) && requested >= 0) {
    const byNum = valid.find((s) => s.season_number === requested);
    if (byNum) return byNum.season_number!;
  }

  return null;
}

export async function resolveTmdbTarget(
  input: TmdbTargetInput,
  signal?: AbortSignal,
): Promise<ResolvedTmdbTarget | null> {
  const { token, apiKey } = getCredentials();
  if (!token && !apiKey) return null;

  let tmdbId = positiveInt(input.tmdbId);
  let mediaType = mediaTypeFromFormat(input.format);
  let resolvedTitle = input.title?.trim();

  if (!tmdbId && (input.malId || input.anilistId || input.anikuraId)) {
    const params = new URLSearchParams();
    if (input.malId) params.set('mal', String(input.malId));
    else if (input.anilistId) params.set('anilist', String(input.anilistId));
    else if (input.anikuraId) params.set('id', String(input.anikuraId));
    try {
      const res = await fetch(`https://anikura.club/api/v1/catalog?${params}`, {
        headers: { accept: 'application/json' },
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
          : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.ok) {
        const json = asRecord(await res.json());
        const data = asRecord(json?.data);
        const ids = asRecord(data?.ids);
        tmdbId = positiveInt(ids?.tmdb ?? data?.tmdbId ?? data?.tmdb_id);
        const fmt = String(data?.format ?? data?.mediaFormat ?? '');
        mediaType = mediaType || mediaTypeFromFormat(fmt);
      }
    } catch {
      // Ignore lookup failure and fall back to Kitsu / TMDB search
    }
  }

  if (!tmdbId && input.kitsuId) {
    try {
      const res = await fetch(`https://kitsu.io/api/edge/anime/${input.kitsuId}/mappings`, {
        headers: { accept: 'application/vnd.api+json' },
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
          : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.ok) {
        const json = asRecord(await res.json());
        const rows = Array.isArray(json?.data) ? json.data : [];
        for (const item of rows) {
          const attrs = asRecord(asRecord(item)?.attributes);
          const site = String(attrs?.externalSite || '').toLowerCase();
          if (!site.includes('themoviedb') && !site.includes('tmdb')) continue;
          const mapped = positiveInt(attrs?.externalId);
          if (!mapped) continue;
          tmdbId = mapped;
          mediaType = site.includes('/movie') ? 'movie' : site.includes('/tv') ? 'tv' : mediaType;
          break;
        }
      }
    } catch {
      // Ignore lookup failure and fall back to TMDB search
    }
  }

  if (!tmdbId && resolvedTitle) {
    const baseTitle = stripSeasonSuffix(resolvedTitle);
    const searchTitles = [
      ...(baseTitle && normalizeText(baseTitle) !== normalizeText(resolvedTitle) ? [baseTitle] : []),
      resolvedTitle,
      input.nativeTitle?.trim(),
    ].filter((title, index, all): title is string => Boolean(title?.trim()) &&
      all.findIndex((candidate) => normalizeText(candidate) === normalizeText(title)) === index);
    const types: TmdbMediaType[] = mediaType === 'movie'
      ? ['movie', 'tv']
      : mediaType === 'tv'
        ? ['tv', 'movie']
        : ['tv', 'movie'];
    search: for (const searchTitle of searchTitles) {
      for (const candidateType of types) {
        const searchRes = await tmdbFetchJson(
          `/search/${candidateType}`,
          { query: searchTitle, language: 'en-US', page: '1', include_adult: 'false' },
          signal,
        );
        if (searchRes.status < 200 || searchRes.status >= 300) continue;
        const rows = Array.isArray(asRecord(searchRes.json)?.results)
          ? (asRecord(searchRes.json)!.results as unknown[])
          : [];
        const eligible = rows
          .map((row) => asRecord(row))
          .filter((row): row is Record<string, unknown> => {
            if (!row || !positiveInt(row.id)) return false;
            const titleText = `${String(row.title || row.name || '')} ${String(row.original_title || row.original_name || '')}`;
            if (/\b(?:live[\s-]?action|the\s+final\s+act)\b/i.test(titleText)) return false;
            const genres = Array.isArray(row.genre_ids) ? row.genre_ids : [];
            if (genres.length > 0 && !genres.includes(16)) return false;
            return true;
          })
          .sort((a, b) => {
            const aAnim = Array.isArray(a.genre_ids) && a.genre_ids.includes(16) ? 1 : 0;
            const bAnim = Array.isArray(b.genre_ids) && b.genre_ids.includes(16) ? 1 : 0;
            if (bAnim !== aAnim) return bAnim - aAnim;
            const aJa = a.original_language === 'ja' ? 1 : 0;
            const bJa = b.original_language === 'ja' ? 1 : 0;
            return bJa - aJa;
          });
        const first = eligible[0];
        const id = positiveInt(first?.id);
        if (id) {
          tmdbId = id;
          mediaType = candidateType;
          resolvedTitle = String(first?.title || first?.name || resolvedTitle);
          break search;
        }
      }
    }
  }

  if (!tmdbId) return null;

  const finalType: TmdbMediaType = mediaType === 'movie' ? 'movie' : 'tv';
  if (finalType === 'movie') {
    return { tmdbId, mediaType: 'movie', seasonNumber: null, title: resolvedTitle };
  }

  let finalSeasonNumber =
    typeof input.seasonNumber === 'number' && Number.isInteger(input.seasonNumber) && input.seasonNumber >= 0
      ? input.seasonNumber
      : 1;

  if (input.seasonTitle || input.episodeRangeStart) {
    const showRes = await tmdbFetchJson(`/tv/${tmdbId}`, { language: 'en-US' }, signal);
    if (showRes.status >= 200 && showRes.status < 300) {
      const rawSeasons = asRecord(showRes.json)?.seasons;
      const seasons = (Array.isArray(rawSeasons) ? rawSeasons : [])
        .map((s) => asRecord(s) as TmdbSeasonSummary | undefined)
        .filter((s): s is TmdbSeasonSummary => Boolean(s));
      const matched = matchTmdbSeasonNumber({
        seasons,
        requestedSeasonNumber: finalSeasonNumber,
        seasonTitle: input.seasonTitle,
        episodeRangeStart: input.episodeRangeStart,
      });
      if (matched !== null) finalSeasonNumber = matched;
    }
  }

  return { tmdbId, mediaType: 'tv', seasonNumber: finalSeasonNumber, title: resolvedTitle };
}

export async function fetchSeasonArtwork(
  tmdbId: number,
  seasonNumber: number,
  signal?: AbortSignal,
  identity: { anilistId?: number; malId?: number } = {},
): Promise<TmdbArtworkResponse> {
  if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0 || !Number.isInteger(seasonNumber) || seasonNumber < 0) {
    return { ok: false, reason: 'invalid_params', error: 'Invalid tmdbId or seasonNumber.' };
  }

  const cacheKey = buildSeasonCacheKey(tmdbId, seasonNumber, identity);
  const cached = artworkCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value, cached: true };
  }

  const { token, apiKey } = getCredentials();
  if (!token && !apiKey) {
    const failure: TmdbArtworkResponse = {
      ok: false,
      reason: 'not_configured',
      error: 'TMDB is not configured on the server.',
    };
    setCached(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }

  console.info(`[TMDB] season request: /tv/${tmdbId}/season/${seasonNumber}`);

  try {
    const [seasonDetailsRes, seasonNativeDetailsRes, seasonImagesRes, seriesImagesRes, seasonVideosRes, seriesVideosRes] =
      await Promise.all([
        tmdbFetchJson(`/tv/${tmdbId}/season/${seasonNumber}`, { language: 'en-US' }, signal),
        tmdbFetchJson(`/tv/${tmdbId}/season/${seasonNumber}`, { language: 'ja-JP' }, signal),
        tmdbFetchJson(
          `/tv/${tmdbId}/season/${seasonNumber}/images`,
          { include_image_language: 'ja,en,null' },
          signal,
        ),
        seasonNumber === 0
          ? Promise.resolve({ status: 200, json: { posters: [] } })
          : tmdbFetchJson(`/tv/${tmdbId}/images`, { include_image_language: 'ja,en,null' }, signal),
        tmdbFetchJson(`/tv/${tmdbId}/season/${seasonNumber}/videos`, { include_video_language: 'en,ja,null' }, signal),
        tmdbFetchJson(`/tv/${tmdbId}/videos`, { include_video_language: 'en,ja,null' }, signal),
      ]);

    if (seasonDetailsRes.status === 404 && seasonImagesRes.status === 404) {
      const failure: TmdbArtworkResponse = { ok: false, reason: 'not_found' };
      setCached(cacheKey, failure, FAILURE_TTL_MS);
      return failure;
    }

    const details = asRecord(seasonDetailsRes.json);
    const nativeDetails = asRecord(seasonNativeDetailsRes.json);
    const seasonPostersRaw = asRecord(seasonImagesRes.json)?.posters;
    const seriesPostersRaw = asRecord(seriesImagesRes.json)?.posters;
    const seasonLogosRaw = asRecord(seasonImagesRes.json)?.logos;

    const seasonPosters = (Array.isArray(seasonPostersRaw) ? seasonPostersRaw : [])
      .map((item) => asRecord(item) as TmdbPosterCandidate | undefined)
      .filter((item): item is TmdbPosterCandidate => Boolean(item));
    const seriesPosters = (Array.isArray(seriesPostersRaw) ? seriesPostersRaw : [])
      .map((item) => asRecord(item) as TmdbPosterCandidate | undefined)
      .filter((item): item is TmdbPosterCandidate => Boolean(item));

    // Personal art picks: Even the Student Council Has Its Holes! → 1366x1948 No Language key arts
    const preferredExactSize =
      tmdbId === 283938 ? { width: 1366, height: 1948 } : null;
    const posterSelection = selectBestNoLangPoster({
      seasonPosters,
      seriesPosters,
      fallbackPosterPath: typeof details?.poster_path === 'string' ? details.poster_path : null,
      seasonNumber,
      preferredExactSize,
    });

    console.info(`[TMDB] season posters noLang count: ${posterSelection.noLangCount}`);
    console.info('[TMDB] selected season poster:', {
      file_path: posterSelection.poster?.file_path ?? null,
      width: posterSelection.poster?.width ?? null,
      height: posterSelection.poster?.height ?? null,
      iso_639_1: posterSelection.poster?.iso_639_1 ?? null,
    });

    // Prefer season logos; Season 1 falls back to series logos (EN clearlogos often live there).
    const seriesLogosRaw = asRecord(seriesImagesRes.json)?.logos;
    const seasonLogoCount = Array.isArray(seasonLogosRaw) ? seasonLogosRaw.length : 0;
    const logoSource =
      seasonLogoCount > 0
        ? seasonLogosRaw
        : seasonNumber === 1
          ? seriesLogosRaw
          : seasonLogosRaw;
    // Hello, I Am a Witch… — English clearlogo 1190x531
    const preferredLogoSize =
      tmdbId === 313068 ? { width: 1190, height: 531 } : null;
    const logoUrl = selectSeasonTitleLogo(logoSource, {
      preferredExactSize: preferredLogoSize,
    });

    const rawEpisodes = Array.isArray(details?.episodes) ? details!.episodes : [];
    const episodes: TmdbArtworkEpisode[] = [];
    for (const raw of rawEpisodes) {
      const ep = asRecord(raw);
      if (!ep) continue;
      const epNum = positiveInt(ep.episode_number);
      if (!epNum) continue;
      const stillPath = cleanFilePath(ep.still_path);
      episodes.push({
        episode_number: epNum,
        name: typeof ep.name === 'string' && ep.name.trim() ? ep.name.trim() : `Episode ${epNum}`,
        overview: typeof ep.overview === 'string' ? ep.overview.trim() : '',
        stillUrl: stillPath ? `${STILL_IMAGE_BASE}${stillPath}` : null,
        runtime:
          typeof ep.runtime === 'number' && Number.isFinite(ep.runtime) && ep.runtime > 0
            ? Math.round(ep.runtime)
            : null,
        air_date: typeof ep.air_date === 'string' && ep.air_date.trim() ? ep.air_date.trim() : null,
        vote_average:
          typeof ep.vote_average === 'number' && Number.isFinite(ep.vote_average)
            ? ep.vote_average
            : null,
      });
    }

    const seasonVideosRaw = asRecord(seasonVideosRes.json)?.results;
    const seriesVideosRaw = asRecord(seriesVideosRes.json)?.results;
    const seasonVideos = (Array.isArray(seasonVideosRaw) ? seasonVideosRaw : [])
      .map((item) => asRecord(item) as TmdbVideoCandidate | undefined)
      .filter((item): item is TmdbVideoCandidate => Boolean(item));
    const seriesVideos = (Array.isArray(seriesVideosRaw) ? seriesVideosRaw : [])
      .map((item) => asRecord(item) as TmdbVideoCandidate | undefined)
      .filter((item): item is TmdbVideoCandidate => Boolean(item));

    const videos = mergeAndSortYoutubeVideos(seasonVideos, seriesVideos);

    console.info(`[TMDB] season videos count: ${seasonVideos.length}`);
    console.info(`[TMDB] series videos count: ${seriesVideos.length}`);
    console.info(`[TMDB] episodes count: ${episodes.length}, videos count: ${videos.length}`);

    const response: TmdbArtworkResponseSuccess = {
      ok: true,
      tmdbId,
      mediaType: 'tv',
      seasonNumber,
      posterUrl: posterSelection.posterUrl,
      logoUrl,
      seasonName: typeof details?.name === 'string' && details.name.trim() ? details.name.trim() : null,
      episodes,
      videos,
      overview: typeof details?.overview === 'string' ? details.overview.trim() : '',
      nativeTitle: typeof nativeDetails?.name === 'string' && nativeDetails.name.trim()
        ? nativeDetails.name.trim()
        : null,
      airDate: typeof details?.air_date === 'string' && details.air_date.trim() ? details.air_date.trim() : null,
      voteAverage: typeof details?.vote_average === 'number' && Number.isFinite(details.vote_average)
        ? details.vote_average
        : null,
      runtime: episodes.length > 0
        ? Math.round(episodes.reduce((sum, ep) => sum + (ep.runtime ?? 0), 0) / episodes.filter((ep) => ep.runtime).length) || null
        : null,
      episodeCount: typeof details?.episode_count === 'number' && Number.isFinite(details.episode_count)
        ? details.episode_count
        : episodes.length,
      cached: false,
    };

    setCached(cacheKey, response, SUCCESS_TTL_MS);
    return response;
  } catch (error) {
    const message = error instanceof Error ? redactText(error.message) : 'TMDB error';
    if (signal?.aborted) {
      return { ok: false, reason: 'tmdb_error', error: 'Request cancelled.' };
    }
    const failure: TmdbArtworkResponse = { ok: false, reason: 'tmdb_error', error: message };
    setCached(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }
}

export async function fetchMovieArtwork(
  tmdbId: number,
  signal?: AbortSignal,
  identity: { anilistId?: number; malId?: number } = {},
): Promise<TmdbArtworkResponse> {
  if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0) {
    return { ok: false, reason: 'invalid_params', error: 'Invalid tmdbId.' };
  }

  const cacheKey = buildMovieCacheKey(tmdbId, identity);
  const cached = artworkCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value, cached: true };
  }

  const { token, apiKey } = getCredentials();
  if (!token && !apiKey) {
    const failure: TmdbArtworkResponse = {
      ok: false,
      reason: 'not_configured',
      error: 'TMDB is not configured on the server.',
    };
    setCached(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }

  console.info(`[TMDB] movie request: /movie/${tmdbId}`);

  try {
    const [movieRes, movieNativeRes, imagesRes, videosRes] = await Promise.all([
      tmdbFetchJson(`/movie/${tmdbId}`, { language: 'en-US' }, signal),
      tmdbFetchJson(`/movie/${tmdbId}`, { language: 'ja-JP' }, signal),
      tmdbFetchJson(`/movie/${tmdbId}/images`, { include_image_language: 'ja,en,null' }, signal),
      tmdbFetchJson(`/movie/${tmdbId}/videos`, { include_video_language: 'en,ja,null' }, signal),
    ]);

    if (movieRes.status === 404) {
      const failure: TmdbArtworkResponse = { ok: false, reason: 'not_found' };
      setCached(cacheKey, failure, FAILURE_TTL_MS);
      return failure;
    }

    const details = asRecord(movieRes.json);
    const nativeDetails = asRecord(movieNativeRes.json);
    const images = asRecord(imagesRes.json);
    const posters = (Array.isArray(images?.posters) ? images!.posters : [])
      .map((item) => asRecord(item) as TmdbPosterCandidate | undefined)
      .filter((item): item is TmdbPosterCandidate => Boolean(item));
    const backdrops = (Array.isArray(images?.backdrops) ? images!.backdrops : [])
      .map((item) => asRecord(item) as TmdbPosterCandidate | undefined)
      .filter((item): item is TmdbPosterCandidate => Boolean(item));

    const posterSelection = selectBestNoLangPoster({
      seasonPosters: posters,
      fallbackPosterPath: typeof details?.poster_path === 'string' ? details.poster_path : null,
      seasonNumber: 1,
    });

    console.info(`[TMDB] season posters noLang count: ${posterSelection.noLangCount}`);
    console.info('[TMDB] selected season poster:', {
      file_path: posterSelection.poster?.file_path ?? null,
      width: posterSelection.poster?.width ?? null,
      height: posterSelection.poster?.height ?? null,
      iso_639_1: posterSelection.poster?.iso_639_1 ?? null,
    });

    const logoUrl = selectSeasonTitleLogo(images?.logos);

    // Best 16:9 backdrop for the single movie "episode" card still (fallback to posterUrl).
    const backdropNoLang = backdrops.filter((b) => b.iso_639_1 === null);
    const chosenBackdrop = (backdropNoLang[0] ?? backdrops[0])?.file_path ?? cleanFilePath(details?.backdrop_path);
    const stillUrl = chosenBackdrop
      ? `${STILL_IMAGE_BASE}${chosenBackdrop}`
      : posterSelection.posterUrl;

    const runtime =
      typeof details?.runtime === 'number' && Number.isFinite(details.runtime) && details.runtime > 0
        ? Math.round(details.runtime)
        : null;
    const movieTitle =
      typeof details?.title === 'string' && details.title.trim()
        ? details.title.trim()
        : 'Movie';

    const episodes: TmdbArtworkEpisode[] = [
      {
        episode_number: 1,
        name: movieTitle,
        overview: typeof details?.overview === 'string' ? details.overview.trim() : '',
        stillUrl,
        runtime,
        air_date:
          typeof details?.release_date === 'string' && details.release_date.trim()
            ? details.release_date.trim()
            : null,
        vote_average:
          typeof details?.vote_average === 'number' && Number.isFinite(details.vote_average)
            ? details.vote_average
            : null,
      },
    ];

    const videosRaw = asRecord(videosRes.json)?.results;
    const videoCandidates = (Array.isArray(videosRaw) ? videosRaw : [])
      .map((item) => asRecord(item) as TmdbVideoCandidate | undefined)
      .filter((item): item is TmdbVideoCandidate => Boolean(item));
    const videos = mergeAndSortYoutubeVideos(videoCandidates);

    console.info(`[TMDB] episodes count: ${episodes.length}, videos count: ${videos.length}`);

    const response: TmdbArtworkResponseSuccess = {
      ok: true,
      tmdbId,
      mediaType: 'movie',
      seasonNumber: null,
      posterUrl: posterSelection.posterUrl,
      logoUrl,
      seasonName: null,
      episodes,
      videos,
      overview: typeof details?.overview === 'string' ? details.overview.trim() : '',
      nativeTitle: typeof nativeDetails?.title === 'string' && nativeDetails.title.trim()
        ? nativeDetails.title.trim()
        : null,
      airDate: episodes[0]?.air_date ?? null,
      voteAverage: episodes[0]?.vote_average ?? null,
      runtime,
      episodeCount: 1,
      cached: false,
    };

    setCached(cacheKey, response, SUCCESS_TTL_MS);
    return response;
  } catch (error) {
    const message = error instanceof Error ? redactText(error.message) : 'TMDB error';
    if (signal?.aborted) {
      return { ok: false, reason: 'tmdb_error', error: 'Request cancelled.' };
    }
    const failure: TmdbArtworkResponse = { ok: false, reason: 'tmdb_error', error: message };
    setCached(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }
}
