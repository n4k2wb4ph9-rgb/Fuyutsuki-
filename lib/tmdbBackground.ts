type TmdbMediaType = 'tv' | 'movie';

type ResolveInput = {
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
  anikuraId?: number;
  tmdbId?: number;
  mediaType?: TmdbMediaType;
  title?: string;
  year?: number;
  format?: string;
};

type TmdbPoster = {
  file_path?: string;
  iso_639_1?: string | null;
  width?: number;
  height?: number;
  vote_average?: number;
  vote_count?: number;
};

type TmdbHeroSuccess = {
  ok: true;
  source: 'tmdb';
  tmdbId: number;
  mediaType: TmdbMediaType;
  heroUrl: string;
  posterUrl: string;
  posterPath: string;
  width: number | null;
  height: number | null;
  iso_639_1: string | null;
  cached: boolean;
};

export type TmdbHeroResponse = TmdbHeroSuccess | {
  ok: false;
  reason: 'not_configured' | 'no_tmdb_id' | 'no_poster' | 'tmdb_error' | 'resolution_error';
  error?: string;
  cached?: boolean;
};

const API_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p/original';
const REQUEST_TIMEOUT_MS = 6_000;
const SUCCESS_TTL_MS = 24 * 60 * 60_000;
const FAILURE_TTL_MS = 5 * 60_000;
const cache = new Map<string, { expiresAt: number; value: TmdbHeroResponse }>();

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

async function searchTmdb(input: ResolveInput, signal?: AbortSignal): Promise<MediaHint> {
  if (!input.title) return {};
  const url = requestUrl('/search/multi', {
    query: input.title,
    language: 'en-US',
    page: '1',
    include_adult: 'false',
  });
  try {
    const result = await tmdbRequest(url, signal);
    if (result.status < 200 || result.status >= 300) {
      console.error('[TMDB] error:', redactText(result.body || `TMDB search returned HTTP ${result.status}.`));
      return {};
    }
    const response = asRecord(result.json);
    const rows = Array.isArray(response?.results) ? response.results : [];
    const expectedType = mediaTypeFromFormat(input.format);
    const targetTitle = cleanTitle(input.title);
    const ranked = rows.flatMap((value) => {
      const row = asRecord(value);
      const mediaType = row?.media_type;
      const id = positiveInt(row?.id);
      if (!row || !id || (mediaType !== 'tv' && mediaType !== 'movie')) return [];
      const name = cleanTitle(String(row.name || row.title || ''));
      const releaseYear = yearOf(row.first_air_date ?? row.release_date);
      const yearDifference = input.year && releaseYear ? Math.abs(input.year - releaseYear) : undefined;
      let score = titleSimilarity(targetTitle, name) * 100;
      if (Array.isArray(row.genre_ids) && row.genre_ids.includes(16)) score += 12;
      if (yearDifference !== undefined && yearDifference <= 2) score += 18 - yearDifference * 5;
      if (expectedType && mediaType === expectedType) score += 25;
      return [{ id, mediaType: mediaType as TmdbMediaType, score }];
    }).sort((a, b) => b.score - a.score);
    const match = ranked[0];
    return match && match.score >= 45
      ? { tmdbId: match.id, mediaType: match.mediaType }
      : {};
  } catch (error) {
    console.warn('[TMDB] Search failed:', safeError(error));
    return {};
  }
}

function sortPosters(posters: TmdbPoster[]): TmdbPoster[] {
  return [...posters].sort((a, b) =>
    (b.width ?? 0) - (a.width ?? 0) ||
    (b.vote_average ?? 0) - (a.vote_average ?? 0) ||
    (b.vote_count ?? 0) - (a.vote_count ?? 0)
  );
}

function posterPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/')) return undefined;
  return value;
}

async function fetchPoster(tmdbId: number, mediaType: TmdbMediaType, signal?: AbortSignal): Promise<{
  poster: TmdbPoster;
  postersCount: number;
  languageNeutralCount: number;
} | null> {
  const url = requestUrl(`/${mediaType}/${tmdbId}`, {
    language: 'en-US',
    append_to_response: 'images',
    include_image_language: 'en,null',
  });
  const response = await tmdbRequest(url, signal);
  if (response.body) console.warn('[TMDB] error body:', redactText(response.body));
  if (response.status < 200 || response.status >= 300) {
    console.error('[TMDB] error:', redactText(response.body || `TMDB ${mediaType} request returned HTTP ${response.status}.`));
    return null;
  }

  const details = asRecord(response.json);
  const images = asRecord(details?.images);
  const posters = (Array.isArray(images?.posters) ? images.posters : [])
    .map((item) => asRecord(item) as TmdbPoster | undefined)
    .filter((item): item is TmdbPoster => Boolean(item && posterPath(item.file_path)));
  const languageNeutral = posters.filter((poster) => poster.iso_639_1 === null);
  console.info('[TMDB] posters count:', posters.length);
  console.info('[TMDB] language-neutral posters count:', languageNeutral.length);

  const eligibleNeutral = languageNeutral.filter((poster) =>
    (poster.width ?? 0) >= 1000 && (poster.height ?? 0) >= 1500
  );
  let selected = sortPosters(eligibleNeutral)[0];
  if (!selected) {
    selected = sortPosters(posters)[0];
  }
  if (!selected && posters.length === 0) {
    const path = posterPath(details?.poster_path);
    if (path) selected = { file_path: path, width: undefined, height: undefined, iso_639_1: null };
  }
  if (!selected?.file_path) return null;
  console.info('[TMDB] selected poster:', {
    file_path: selected.file_path,
    width: selected.width ?? null,
    height: selected.height ?? null,
    iso_639_1: selected.iso_639_1 ?? null,
  });
  return { poster: selected, postersCount: posters.length, languageNeutralCount: languageNeutral.length };
}

export async function resolveTmdbHero(input: ResolveInput, signal?: AbortSignal): Promise<TmdbHeroResponse> {
  const title = input.title?.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200) || undefined;
  const format = input.format?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30) || undefined;
  const safeInput = { ...input, title, format };
  console.info('[TMDB] resolve input:', {
    kitsuId: input.kitsuId ?? null,
    malId: input.malId ?? null,
    anilistId: input.anilistId ?? null,
    tmdbId: input.tmdbId ?? null,
    title: title ?? null,
    year: input.year ?? null,
    format: format ?? null,
  });

  const { token, apiKey } = credentials();
  const authMode = token ? 'bearer' : apiKey ? 'api_key' : 'none';
  const cacheKey = [input.tmdbId, input.mediaType, input.kitsuId, input.malId, input.anilistId, input.anikuraId, cleanTitle(title), input.year, format, authMode].join('|');
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return { ...cached.value, cached: true } as TmdbHeroResponse;

  if (!token && !apiKey) {
    console.error('[TMDB] Configuration error: set TMDB_ACCESS_TOKEN (recommended) or TMDB_API_KEY on the backend.');
    const failure: TmdbHeroResponse = { ok: false, reason: 'not_configured', error: 'TMDB is not configured on the server.' };
    cacheResult(cacheKey, failure, FAILURE_TTL_MS);
    return failure;
  }

  try {
    let tmdbId = input.tmdbId;
    let mediaType = input.mediaType || mediaTypeFromFormat(format);
    let source: 'metadata' | 'anikura' | 'kitsu' | 'tmdb_search' = 'metadata';
    let resolvedTitle = title;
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
        source = 'tmdb_search';
      }
    }

    if (!tmdbId) {
      console.info('[TMDB] resolved id:', { tmdbId: null, mediaType: null, source: null });
      console.error('[TMDB] error: no TMDB ID could be resolved for this anime.');
      const failure: TmdbHeroResponse = { ok: false, reason: 'no_tmdb_id' };
      cacheResult(cacheKey, failure, FAILURE_TTL_MS);
      return failure;
    }

    console.info('[TMDB] resolved id:', { tmdbId, mediaType: mediaType ?? 'unknown', source });
    const types: TmdbMediaType[] = mediaType ? [mediaType] : ['tv', 'movie'];
    for (const type of types) {
      const result = await fetchPoster(tmdbId, type, signal);
      if (!result) continue;
      const path = result.poster.file_path!;
      const heroUrl = `${IMAGE_BASE}${path}`;
      console.info('[TMDB] final hero URL:', heroUrl);
      const success: TmdbHeroSuccess = {
        ok: true,
        source: 'tmdb',
        tmdbId,
        mediaType: type,
        heroUrl,
        posterUrl: heroUrl,
        posterPath: path,
        width: typeof result.poster.width === 'number' ? result.poster.width : null,
        height: typeof result.poster.height === 'number' ? result.poster.height : null,
        iso_639_1: result.poster.iso_639_1 ?? null,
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
