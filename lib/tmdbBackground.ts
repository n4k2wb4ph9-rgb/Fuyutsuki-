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

type TmdbImage = { file_path?: string; width?: number; height?: number };
type TmdbResult = {
  ok: true;
  source: 'tmdb';
  tmdbId: number;
  mediaType: TmdbMediaType;
  backdropUrl: string;
  posterUrl: string | null;
  backdropPath: string;
  posterPath: string | null;
  width: number | null;
  height: number | null;
  cached: boolean;
};

export type TmdbBackgroundResponse = TmdbResult | {
  ok: false;
  reason: 'not_configured' | 'no_tmdb_id' | 'no_backdrop' | 'tmdb_error' | 'resolution_error';
  error?: string;
  cached?: boolean;
};

const API_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p/original';
const REQUEST_TIMEOUT_MS = 6_000;
const CACHE_TTL_MS = 30 * 60_000;
const cache = new Map<string, { expiresAt: number; value: TmdbBackgroundResponse }>();

function cacheResult(key: string, value: TmdbBackgroundResponse, ttlMs: number): void {
  if (cache.size >= 2_000) {
    const now = Date.now();
    for (const [cacheKey, entry] of cache) {
      if (entry.expiresAt <= now || cache.size >= 1_500) cache.delete(cacheKey);
    }
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

function configuredCredentials(): { token?: string; apiKey?: string } {
  const token = process.env.TMDB_ACCESS_TOKEN?.trim() || process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  return { token: token || undefined, apiKey: apiKey || undefined };
}

export function isTmdbConfigured(): boolean {
  const { token, apiKey } = configuredCredentials();
  return Boolean(token || apiKey);
}

function hasFormatType(format?: string): TmdbMediaType | undefined {
  const normalized = format?.trim().toUpperCase();
  if (!normalized) return undefined;
  if (normalized === 'MOVIE' || normalized === 'FILM') return 'movie';
  if (['TV', 'OVA', 'ONA', 'SPECIAL', 'SERIES', 'TV_SHORT'].includes(normalized)) return 'tv';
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

function record(value: unknown): Record<string, unknown> | undefined {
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
  if (error instanceof Error) return error.name === 'AbortError' || error.name === 'TimeoutError'
    ? 'TMDB request timed out.'
    : redactText(error.message);
  return 'Unknown TMDB error';
}

function requestUrl(path: string, params: Record<string, string> = {}): URL {
  const url = new URL(`${API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const { apiKey } = configuredCredentials();
  if (!process.env.TMDB_ACCESS_TOKEN?.trim() && !process.env.TMDB_READ_ACCESS_TOKEN?.trim() && apiKey) {
    url.searchParams.set('api_key', apiKey);
  }
  return url;
}

function loggedUrl(url: URL): string {
  const copy = new URL(url);
  if (copy.searchParams.has('api_key')) copy.searchParams.set('api_key', '[REDACTED]');
  return copy.toString();
}

function createRequestTimeout(externalSignal?: AbortSignal): { signal: AbortSignal; dispose: () => void } {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) abortFromCaller();
  else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => {
    controller.abort(new DOMException('TMDB request timed out.', 'TimeoutError'));
  }, REQUEST_TIMEOUT_MS);
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abortFromCaller);
    },
  };
}

async function fetchJson(url: URL, externalSignal?: AbortSignal): Promise<{ status: number; json?: unknown; body?: string }> {
  const { token } = configuredCredentials();
  const timeout = createRequestTimeout(externalSignal);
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
    return { status: response.status, json, body: response.ok ? undefined : body.slice(0, 500) };
  } finally {
    timeout.dispose();
  }
}

function apiRequest(url: URL, signal?: AbortSignal) {
  console.info('[TMDB] request URL:', loggedUrl(url));
  return fetchJson(url, signal);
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
  const titles = record(value);
  if (!titles) return undefined;
  for (const key of ['english', 'en', 'romaji', 'romanized', 'canonical', 'native', 'ja']) {
    const title = titles[key];
    if (typeof title === 'string' && title.trim()) return title.trim();
  }
  return undefined;
}

async function resolveFromAnikura(input: ResolveInput, signal?: AbortSignal): Promise<{ tmdbId?: number; mediaType?: TmdbMediaType; title?: string; year?: number; format?: string }> {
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
    const json = record(await response.json());
    const data = record(json?.data);
    const ids = record(data?.ids);
    const tmdbId = positiveInt(ids?.tmdb ?? data?.tmdbId ?? data?.tmdb_id);
    const format = String(data?.format ?? data?.mediaFormat ?? data?.subtype ?? '');
    const type = format.toLowerCase().includes('movie') ? 'movie' : hasFormatType(format);
    const title = titleFrom(data?.title ?? data?.titles ?? data?.name);
    const year = yearOf(data?.year ?? data?.seasonYear ?? data?.startDate);
    if (tmdbId) console.info('[TMDB] Anikura catalog supplied a TMDB ID.', { tmdbId, mediaType: type || null });
    return { tmdbId, mediaType: type, title, year, format: format || undefined };
  } catch (error) {
    console.warn('[TMDB] Anikura catalog lookup failed:', safeError(error));
    return {};
  }
}

async function resolveFromKitsu(kitsuId: number, signal?: AbortSignal): Promise<{ tmdbId?: number; mediaType?: TmdbMediaType }> {
  try {
    const response = await fetch(`https://kitsu.io/api/edge/anime/${kitsuId}/mappings`, {
      headers: { accept: 'application/vnd.api+json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return {};
    const json = record(await response.json());
    const data = Array.isArray(json?.data) ? json.data : [];
    for (const item of data) {
      const attributes = record(record(item)?.attributes);
      const site = String(attributes?.externalSite || '').toLowerCase();
      if (!site.includes('themoviedb') && !site.includes('tmdb')) continue;
      const id = positiveInt(attributes?.externalId);
      if (!id) continue;
      const mediaType: TmdbMediaType | undefined = site.includes('/movie') ? 'movie' : site.includes('/tv') ? 'tv' : undefined;
      return { tmdbId: id, mediaType };
    }
  } catch (error) {
    console.warn('[TMDB] Kitsu mapping lookup failed:', safeError(error));
  }
  return {};
}

async function fetchKitsuMetadata(kitsuId: number, signal?: AbortSignal): Promise<{ title?: string; year?: number; format?: string; mediaType?: TmdbMediaType }> {
  try {
    const response = await fetch(`https://kitsu.io/api/edge/anime/${kitsuId}`, {
      headers: { accept: 'application/vnd.api+json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return {};
    const json = record(await response.json());
    const attributes = record(record(json?.data)?.attributes);
    const titles = record(attributes?.titles);
    const format = String(attributes?.subtype || '');
    return {
      title: titleFrom(titles) || titleFrom(attributes?.canonicalTitle),
      year: yearOf(attributes?.startDate),
      format: format || undefined,
      mediaType: format.toLowerCase() === 'movie' ? 'movie' : 'tv',
    };
  } catch (error) {
    console.warn('[TMDB] Kitsu metadata lookup failed:', safeError(error));
    return {};
  }
}

async function resolveFromAniList(input: ResolveInput, signal?: AbortSignal): Promise<{ tmdbId?: number; mediaType?: TmdbMediaType; title?: string; year?: number; format?: string }> {
  if (!input.malId && !input.anilistId) return {};
  try {
    const query = `query ($id: Int, $idMal: Int) { Media(id: $id, idMal: $idMal, type: ANIME) { externalLinks { site url } format seasonYear title { english romaji native } } }`;
    const response = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables: { id: input.anilistId, idMal: input.malId } }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return {};
    const json = record(await response.json());
    const media = record(record(json?.data)?.Media);
    const links = Array.isArray(media?.externalLinks) ? media.externalLinks : [];
    const title = titleFrom(media?.title);
    const year = yearOf(media?.seasonYear);
    const format = typeof media?.format === 'string' ? media.format : undefined;
    const mediaType = hasFormatType(format);
    for (const item of links) {
      const link = record(item);
      const urlText = String(link?.url || '');
      if (!/themoviedb\.org\/(tv|movie)\/\d+/i.test(urlText)) continue;
      const match = urlText.match(/themoviedb\.org\/(tv|movie)\/(\d+)/i);
      const tmdbId = positiveInt(match?.[2]);
      if (tmdbId) return { tmdbId, mediaType: match?.[1].toLowerCase() as TmdbMediaType, title, year, format };
    }
    return { mediaType, title, year, format };
  } catch (error) {
    console.warn('[TMDB] AniList external link lookup failed:', safeError(error));
    return {};
  }
}

async function searchTmdb(input: ResolveInput, signal?: AbortSignal): Promise<{ tmdbId?: number; mediaType?: TmdbMediaType }> {
  if (!input.title) return {};
  const url = requestUrl('/search/multi', {
    query: input.title,
    language: 'en-US',
    page: '1',
    include_adult: 'false',
  });
  try {
    const result = await apiRequest(url, signal);
    console.info('[TMDB] status:', result.status);
    if (result.status < 200 || result.status >= 300) {
      console.warn('[TMDB] Search status:', result.status);
      console.error('[TMDB] error:', redactText(result.body || `TMDB search returned HTTP ${result.status}.`));
      return {};
    }
    const rows = Array.isArray(record(result.json)?.results) ? record(result.json)!.results as unknown[] : [];
    const expected = hasFormatType(input.format);
    const target = cleanTitle(input.title);
    const ranked = rows.flatMap((value) => {
      const row = record(value);
      const mediaType = row?.media_type;
      const id = positiveInt(row?.id);
      if (!row || !id || (mediaType !== 'tv' && mediaType !== 'movie')) return [];
      const name = cleanTitle(String(row.name || row.title || ''));
      const dateYear = yearOf(row.first_air_date ?? row.release_date);
      const genreIds = Array.isArray(row.genre_ids) ? row.genre_ids : [];
      let score = titleSimilarity(target, name) * 100;
      if (genreIds.includes(16)) score += 12;
      if (input.year && dateYear) score += Math.max(0, 12 - Math.abs(input.year - dateYear) * 5);
      if (expected && mediaType === expected) score += 25;
      return [{ id, mediaType: mediaType as TmdbMediaType, score }];
    }).sort((a, b) => b.score - a.score);
    const best = ranked[0];
    if (best && best.score >= 45) return { tmdbId: best.id, mediaType: best.mediaType };
  } catch (error) {
    console.warn('[TMDB] Search failed:', safeError(error));
  }
  return {};
}

async function fetchDetail(tmdbId: number, mediaType: TmdbMediaType, signal?: AbortSignal) {
  const url = requestUrl(`/${mediaType}/${tmdbId}`, {
    language: 'en-US',
    append_to_response: 'images,external_ids',
    include_image_language: 'en,ja,null',
  });
  const response = await apiRequest(url, signal);
  console.info('[TMDB] status:', response.status);
  if (response.body) console.warn('[TMDB] error body:', redactText(response.body));
  if (response.status < 200 || response.status >= 300) {
    console.error('[TMDB] error:', redactText(response.body || `TMDB ${mediaType} request returned HTTP ${response.status}.`));
    return null;
  }
  const json = record(response.json);
  const images = record(json?.images);
  const backdrops = Array.isArray(images?.backdrops) ? images.backdrops as TmdbImage[] : [];
  const backdrop = (typeof json?.backdrop_path === 'string' && json.backdrop_path
    ? { file_path: json.backdrop_path, width: null, height: null }
    : null) || backdrops.find((image) => typeof image.file_path === 'string' && image.file_path.startsWith('/')) || null;
  const poster = typeof json?.poster_path === 'string' && json.poster_path
    ? json.poster_path
    : (Array.isArray(images?.posters) ? (images!.posters as TmdbImage[]).find((image) => typeof image.file_path === 'string')?.file_path : undefined) || null;
  console.info('[TMDB] backdrop_path:', json?.backdrop_path || null);
  console.info('[TMDB] images.backdrops count:', backdrops.length);
  const backdropPath = typeof backdrop?.file_path === 'string' ? backdrop.file_path : null;
  console.info('[TMDB] final background URL:', backdropPath ? `${IMAGE_BASE}${backdropPath}` : null);
  if (!backdropPath || !backdrop) {
    console.error('[TMDB] error: TMDB returned no usable backdrop_path or images.backdrops entry.');
    return null;
  }
  const imageMetadata = backdrops.find((image) => image.file_path === backdropPath);
  return {
    backdropPath,
    posterPath: poster,
    width: typeof imageMetadata?.width === 'number' ? imageMetadata.width
      : typeof backdrop.width === 'number' ? backdrop.width : null,
    height: typeof imageMetadata?.height === 'number' ? imageMetadata.height
      : typeof backdrop.height === 'number' ? backdrop.height : null,
  };
}

export async function resolveTmdbBackground(input: ResolveInput, signal?: AbortSignal): Promise<TmdbBackgroundResponse> {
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

  if (!isTmdbConfigured()) {
    console.error('[TMDB] Configuration error: set TMDB_ACCESS_TOKEN (recommended) or TMDB_API_KEY on the backend.');
    return { ok: false, reason: 'not_configured', error: 'TMDB is not configured on the server.' };
  }

  const key = [input.tmdbId, input.mediaType, input.kitsuId, input.malId, input.anilistId, input.anikuraId, cleanTitle(title), input.year, format].join('|');
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return { ...cached.value, cached: true } as TmdbBackgroundResponse;

  try {
    let targetId = input.tmdbId;
    let mediaType = input.mediaType || hasFormatType(format);
    let resolvedTitle = title;
    let resolvedYear = input.year;
    let resolvedFormat = format;
    if (!targetId) {
      const catalog = await resolveFromAnikura(safeInput, signal);
      targetId = catalog.tmdbId;
      mediaType = mediaType || catalog.mediaType;
      resolvedTitle ||= catalog.title;
      resolvedYear ||= catalog.year;
      resolvedFormat ||= catalog.format;
    }
    if (!targetId && input.kitsuId) {
      if (!targetId) {
        const mapping = await resolveFromKitsu(input.kitsuId, signal);
        targetId = mapping.tmdbId;
        mediaType = mediaType || mapping.mediaType;
      }
      if (!resolvedTitle) {
        const kitsu = await fetchKitsuMetadata(input.kitsuId, signal);
        resolvedTitle ||= kitsu.title;
        resolvedYear ||= kitsu.year;
        resolvedFormat ||= kitsu.format;
        mediaType = mediaType || kitsu.mediaType;
      }
    }
    if (!targetId) {
      const links = await resolveFromAniList(safeInput, signal);
      targetId = targetId || links.tmdbId;
      mediaType = mediaType || links.mediaType;
      resolvedTitle ||= links.title;
      resolvedYear ||= links.year;
      resolvedFormat ||= links.format;
    }
    if (!targetId) {
      const searchInput = {
        ...safeInput,
        title: resolvedTitle,
        year: resolvedYear,
        format: resolvedFormat,
      };
      if (resolvedTitle && resolvedTitle !== title) {
        console.info('[TMDB] inferred search metadata:', {
          title: resolvedTitle,
          year: resolvedYear ?? null,
          format: resolvedFormat ?? null,
        });
      }
      const searched = await searchTmdb(searchInput, signal);
      targetId = searched.tmdbId;
      // The search result carries TMDB's authoritative namespace. Let it correct
      // stale/incorrect catalog format hints (e.g. a film marked TV in our source).
      mediaType = searched.mediaType || mediaType;
    }
    if (!targetId) {
      console.info('[TMDB] resolved target:', { tmdbId: null, mediaType: null });
      console.error('[TMDB] error: no TMDB ID could be resolved for this anime.');
      const failure: TmdbBackgroundResponse = { ok: false, reason: 'no_tmdb_id' };
      cacheResult(key, failure, 5 * 60_000);
      return failure;
    }

    mediaType = mediaType || hasFormatType(format);
    console.info('[TMDB] resolved target:', { tmdbId: targetId, mediaType: mediaType || 'unknown' });
    const types: TmdbMediaType[] = mediaType ? [mediaType] : ['tv', 'movie'];
    for (const type of types) {
      const detail = await fetchDetail(targetId, type, signal);
      if (!detail) continue;
      const success: TmdbResult = {
        ok: true,
        source: 'tmdb',
        tmdbId: targetId,
        mediaType: type,
        backdropUrl: `${IMAGE_BASE}${detail.backdropPath}`,
        posterUrl: detail.posterPath ? `${IMAGE_BASE}${detail.posterPath}` : null,
        backdropPath: detail.backdropPath,
        posterPath: detail.posterPath,
        width: detail.width,
        height: detail.height,
        cached: false,
      };
      cacheResult(key, success, CACHE_TTL_MS);
      return success;
    }
    const failure: TmdbBackgroundResponse = { ok: false, reason: 'no_backdrop' };
    cacheResult(key, failure, 5 * 60_000);
    return failure;
  } catch (error) {
    const message = safeError(error);
    console.error('[TMDB] error:', message);
    if (signal?.aborted) return { ok: false, reason: 'resolution_error', error: 'Request cancelled.' };
    return { ok: false, reason: 'tmdb_error', error: message };
  }
}
