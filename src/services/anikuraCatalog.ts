import { createFallbackAnimeEntry, type AnimeEntry, type EpisodeItem, type SeasonData } from '../data/mockData';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';

const API_PREFIX = '/api/metadata/anikura';
const KITSU_EDGE = 'https://kitsu.io/api/edge';
const ANILIST_GRAPHQL = 'https://graphql.anilist.co';
const REQUEST_TIMEOUT_MS = 12_000;
const CATALOG_TTL_MS = 10 * 60 * 1_000;
const FEED_TTL_MS = 5 * 60 * 1_000;
const COMMENTS_TTL_MS = 4 * 60 * 1_000;
const KITSU_MAPPING_STORAGE_KEY = 'anikura.kitsu-mappings.v1';
const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v7:';
const MAX_PERSISTED_RESPONSE_CACHE_ENTRIES = 100;
const MAX_PERSISTED_RESPONSE_CACHE_CHARS = 300_000;

const DEFAULT_ART_THEME: AnimeEntry['artTheme'] = {
  from: '#101827',
  via: '#1d2740',
  to: '#050608',
  accent: '#0A84FF',
  motif: 'aurora',
};

export interface AnikuraEpisode {
  number: number;
  title: string;
  synopsis?: string;
  durationMinutes?: number;
  thumbnail?: string;
  releasedAt?: string;
}

export interface AnikuraRating {
  source: string;
  score?: number | string;
  label?: string;
  url?: string;
}

/** Normalized response shared by catalog, search, discovery, and schedule APIs. */
export interface AnikuraMetadata {
  id: string;
  anikuraId?: string;
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
  tmdbId?: number;
  title: string;
  englishTitle?: string;
  romajiTitle?: string;
  nativeTitle?: string;
  synopsis: string;
  poster?: string;
  banner?: string;
  logo?: string;
  year?: string;
  status?: string;
  score?: number;
  rating?: string;
  ratings: AnikuraRating[];
  totalEpisodes?: number;
  durationMinutes?: number;
  mediaFormat?: 'TV' | 'MOVIE';
  rawFormat?: string;
  genres: string[];
  episodes: AnikuraEpisode[];
}

export interface AnikuraCatalogLookup {
  id?: number | string;
  anikuraId?: number | string;
  kitsuId?: number | string;
  malId?: number | string;
  anilistId?: number | string;
  tmdbId?: number | string;
  title?: string;
}

export interface ResolvedAnikuraIds {
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
  tmdbId?: number;
}

export interface AnikuraComment {
  id: string;
  username: string;
  avatar?: string;
  timestamp?: string;
  body: string;
}

export interface AnikuraCommentsResult {
  comments: AnikuraComment[];
  count: number;
}

export interface AnikuraScheduleEntry {
  anime: AnikuraMetadata;
  episode: number;
  airingAt: number;
}

interface TimedValue<T> {
  expiresAt: number;
  value: T;
}

type TimedCache<T> = Map<string, TimedValue<T>>;

interface KitsuMappingRecord extends ResolvedAnikuraIds {
  kitsuId: number;
}

const cacheNamespaces = new WeakMap<object, string>();

function createTimedCache<T>(namespace: string): TimedCache<T> {
  const cache: TimedCache<T> = new Map();
  cacheNamespaces.set(cache, namespace);
  return cache;
}

const catalogCache = createTimedCache<AnikuraMetadata | null>('catalog');
const searchCache = createTimedCache<AnimeEntry[]>('search');
const discoveryCache = createTimedCache<AnimeEntry[]>('discovery');
const scheduleCache = createTimedCache<AnikuraScheduleEntry[]>('schedule');
const commentsCache = createTimedCache<AnikuraCommentsResult>('comments');
const kitsuMappingMemoryCache = new Map<string, KitsuMappingRecord>();

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = value.trim();
  return clean || undefined;
}

function toPositiveId(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === 'string' && /^\d{1,12}$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

function readFirstString(source: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = source[key];
    const direct = nonEmptyString(value);
    if (direct) return direct;
    const nested = asRecord(value);
    if (nested) {
      for (const nestedKey of ['url', 'src', 'original', 'large', 'extraLarge']) {
        const image = nonEmptyString(nested[nestedKey]);
        if (image) return image;
      }
    }
  }
  return undefined;
}

function readFirstNumber(source: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return undefined;
}

function parseTitle(value: unknown): {
  title?: string;
  englishTitle?: string;
  romajiTitle?: string;
  nativeTitle?: string;
} {
  const titleRecord = asRecord(value);
  if (!titleRecord) {
    const title = nonEmptyString(value);
    return title ? { title } : {};
  }
  const englishTitle = readFirstString(titleRecord, ['english', 'en', 'englishTitle', 'english_title']);
  const romajiTitle = readFirstString(titleRecord, ['romaji', 'romanized', 'romajiTitle', 'romaji_title']);
  const nativeTitle = readFirstString(titleRecord, ['native', 'japanese', 'ja', 'nativeTitle', 'native_title']);
  const title =
    readFirstString(titleRecord, ['preferred', 'display', 'canonical', 'title', 'name']) ||
    englishTitle ||
    romajiTitle ||
    nativeTitle;
  return { title, englishTitle, romajiTitle, nativeTitle };
}

function parseGenres(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      const record = asRecord(item);
      return nonEmptyString(record?.name) || nonEmptyString(record?.title) || '';
    })
    .filter(Boolean)
    .slice(0, 20);
}

function parseRatings(value: unknown): AnikuraRating[] {
  if (Array.isArray(value)) {
    return value
      .map((item): AnikuraRating | undefined => {
        const record = asRecord(item);
        if (!record) return undefined;
        const source =
          readFirstString(record, ['source', 'provider', 'site', 'name', 'label']) || 'Rating';
        const rawScore = record.score ?? record.rating ?? record.value;
        const score = typeof rawScore === 'number' || typeof rawScore === 'string' ? rawScore : undefined;
        return {
          source,
          score,
          label: readFirstString(record, ['label', 'text', 'ratingLabel']),
          url: readFirstString(record, ['url', 'link']),
        } satisfies AnikuraRating;
      })
      .filter((rating): rating is AnikuraRating => Boolean(rating));
  }
  const record = asRecord(value);
  if (!record) return [];
  return Object.entries(record).flatMap(([source, rawScore]) => {
    if (typeof rawScore !== 'number' && typeof rawScore !== 'string') return [];
    return [{ source, score: rawScore }];
  });
}

function parseEpisodeNumber(source: Record<string, unknown>, fallback: number): number {
  return (
    toPositiveId(source.number) ??
    toPositiveId(source.episode) ??
    toPositiveId(source.episodeNumber) ??
    toPositiveId(source.episode_number) ??
    fallback
  );
}

function parseEpisodes(source: Record<string, unknown>): AnikuraEpisode[] {
  const rawEpisodes = source.episodes ?? source.episodeList ?? source.episode_list;
  if (!Array.isArray(rawEpisodes)) return [];
  return rawEpisodes
    .map((rawEpisode, index): AnikuraEpisode | undefined => {
      const episode = asRecord(rawEpisode);
      if (!episode) return undefined;
      const number = parseEpisodeNumber(episode, index + 1);
      const title =
        readFirstString(episode, ['title', 'name', 'episodeTitle', 'episode_title']) ||
        `Episode ${number}`;
      const rawDuration = readFirstNumber(episode, ['durationMinutes', 'duration_minutes', 'duration', 'runtime']);
      const durationMinutes =
        typeof rawDuration === 'number' && rawDuration > 0
          ? rawDuration > 180
            ? Math.round(rawDuration / 60)
            : Math.round(rawDuration)
          : undefined;
      return {
        number,
        title,
        synopsis: readFirstString(episode, ['synopsis', 'description', 'overview']),
        durationMinutes,
        thumbnail: readFirstString(episode, ['thumbnail', 'image', 'poster']),
        releasedAt: readFirstString(episode, ['releasedAt', 'released_at', 'airDate', 'air_date']),
      } satisfies AnikuraEpisode;
    })
    .filter((episode): episode is AnikuraEpisode => Boolean(episode))
    .sort((a, b) => a.number - b.number);
}

function parseId(source: Record<string, unknown>, direct: string[], nested: string[]): number | undefined {
  const directId = readFirstNumber(source, direct);
  if (directId && directId > 0) return Math.floor(directId);
  const ids = asRecord(source.ids) || asRecord(source.externalIds) || asRecord(source.external_ids);
  if (!ids) return undefined;
  return readFirstNumber(ids, nested);
}

function normalizeScore(value: unknown): number | undefined {
  const record = asRecord(value);
  const raw = record ? record.score ?? record.average ?? record.value : value;
  const parsed = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return Math.round(parsed <= 10 ? parsed * 10 : Math.min(100, parsed));
}

/** Normalize the variable public API payload to the single shape used by the app. */
export function normalizeAnikuraMetadata(value: unknown): AnikuraMetadata | null {
  const source = asRecord(value);
  if (!source) return null;
  const nestedMedia =
    asRecord(source.anime) ||
    asRecord(source.media) ||
    asRecord(source.catalogItem) ||
    asRecord(source.item) ||
    asRecord(source.entry) ||
    asRecord(source.result);
  const item = nestedMedia ? { ...source, ...nestedMedia } : source;
  const ids = asRecord(item.ids) || asRecord(item.externalIds) || asRecord(item.external_ids);
  const titles = parseTitle(item.title ?? item.titles ?? item.name);
  const title = titles.title || nonEmptyString(item.name) || nonEmptyString(item.englishTitle) || nonEmptyString(item.english_title);
  if (!title) return null;

  const anikuraRaw = item.anikuraId ?? item.anikura_id ?? item.catalogId ?? item.catalog_id ?? item.id;
  const anikuraId = typeof anikuraRaw === 'string' || typeof anikuraRaw === 'number'
    ? String(anikuraRaw).trim() || undefined
    : undefined;
  const kitsuId = parseId(item, ['kitsuId', 'kitsu_id'], ['kitsu', 'kitsuId', 'kitsu_id']);
  const malId = parseId(item, ['malId', 'mal_id', 'mal'], ['mal', 'malId', 'mal_id', 'myanimelist']);
  const anilistId = parseId(item, ['anilistId', 'anilist_id', 'anilist'], ['anilist', 'anilistId', 'anilist_id']);
  const tmdbId = parseId(item, ['tmdbId', 'tmdb_id', 'tmdb'], ['tmdb', 'tmdbId', 'tmdb_id']);
  const rawYear = item.year ?? item.seasonYear ?? item.season_year ?? item.releaseYear ?? item.release_year ?? item.startDate;
  const year = typeof rawYear === 'number'
    ? String(Math.floor(rawYear))
    : nonEmptyString(rawYear)?.match(/\d{4}/)?.[0];
  const rawEpisodes = item.episodes;
  const episodeCount =
    typeof rawEpisodes === 'number'
      ? rawEpisodes
      : readFirstNumber(item, ['episodeCount', 'episode_count', 'totalEpisodes', 'total_episodes']);
  const duration = readFirstNumber(item, ['durationMinutes', 'duration_minutes', 'episodeDuration', 'episode_duration', 'duration', 'runtime']);
  const format = (readFirstString(item, ['format', 'type', 'mediaType', 'media_type']) || '').toUpperCase();
  const ratings = parseRatings(item.ratings ?? item.ratingSources ?? item.rating_sources);
  const score = normalizeScore(item.score ?? item.averageScore ?? item.average_score ?? item.rating);
  const genres = parseGenres(item.genres ?? item.genre);
  const episodes = parseEpisodes(item);

  return {
    id: anikuraId || (anilistId ? String(anilistId) : malId ? `mal-${malId}` : title.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
    anikuraId,
    kitsuId,
    malId,
    anilistId,
    tmdbId,
    title,
    englishTitle: titles.englishTitle || nonEmptyString(item.englishTitle) || nonEmptyString(item.english_title),
    romajiTitle: titles.romajiTitle || nonEmptyString(item.romajiTitle) || nonEmptyString(item.romaji_title),
    nativeTitle: titles.nativeTitle || nonEmptyString(item.nativeTitle) || nonEmptyString(item.native_title),
    synopsis: readFirstString(item, ['synopsis', 'description', 'overview', 'summary']) || '',
    poster: readFirstString(item, ['poster', 'posterUrl', 'poster_url', 'cover', 'coverImage', 'cover_image']),
    banner: readFirstString(item, ['banner', 'bannerUrl', 'banner_url', 'background', 'backdrop', 'backdropUrl', 'backdrop_url']),
    logo: readFirstString(item, ['logo', 'logoUrl', 'logo_url']),
    year,
    status: readFirstString(item, ['status', 'airingStatus', 'airing_status']),
    score,
    rating: readFirstString(item, ['ratingLabel', 'rating_label', 'contentRating', 'content_rating']),
    ratings,
    totalEpisodes: episodeCount && episodeCount > 0 ? Math.floor(episodeCount) : episodes.length || undefined,
    durationMinutes: duration && duration > 0 ? Math.round(duration > 180 ? duration / 60 : duration) : undefined,
    mediaFormat: /MOVIE|FILM/.test(format) ? 'MOVIE' : 'TV',
    rawFormat: format || undefined,
    genres,
    episodes,
  };
}

function collectRecords(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const source = asRecord(value);
  if (!source) return [];
  for (const key of ['results', 'items', 'entries', 'anime', 'catalog', 'schedule', 'comments']) {
    const candidate = source[key];
    if (Array.isArray(candidate)) return candidate;
  }
  if (source.data && source.data !== value) return collectRecords(source.data);
  return [];
}

function responseCacheStorageKey(namespace: string, key: string): string {
  return `${RESPONSE_CACHE_STORAGE_PREFIX}${namespace}:${encodeURIComponent(key)}`;
}

function removeStorageItem(storage: Storage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Storage may be disabled or quota-restricted.
  }
}

function prunePersistentResponseCaches(
  storage: Storage,
  now = Date.now(),
  maxEntries = MAX_PERSISTED_RESPONSE_CACHE_ENTRIES
): void {
  const keys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(RESPONSE_CACHE_STORAGE_PREFIX)) keys.push(key);
    }
  } catch {
    return;
  }

  const validEntries: Array<{ key: string; savedAt: number }> = [];
  for (const key of keys) {
    try {
      const raw = storage.getItem(key);
      const record = raw ? asRecord(JSON.parse(raw)) : undefined;
      const expiresAt = record?.expiresAt;
      if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= now) {
        removeStorageItem(storage, key);
        continue;
      }
      const savedAt = record && typeof record.savedAt === 'number' && Number.isFinite(record.savedAt)
        ? record.savedAt
        : 0;
      validEntries.push({ key, savedAt });
    } catch {
      removeStorageItem(storage, key);
    }
  }

  if (validEntries.length <= maxEntries) return;
  validEntries.sort((a, b) => a.savedAt - b.savedAt);
  for (const entry of validEntries.slice(0, validEntries.length - maxEntries)) {
    removeStorageItem(storage, entry.key);
  }
}

function readPersistentResponseCache<T>(namespace: string, key: string): TimedValue<T> | undefined {
  const storage = safeLocalStorage();
  if (!storage) return undefined;
  const storageKey = responseCacheStorageKey(namespace, key);
  let serialized: string | null;
  try {
    serialized = storage.getItem(storageKey);
  } catch {
    return undefined;
  }
  if (!serialized) return undefined;

  try {
    const record = asRecord(JSON.parse(serialized));
    const expiresAt = record?.expiresAt;
    if (
      !record ||
      record.namespace !== namespace ||
      record.key !== key ||
      typeof expiresAt !== 'number' ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= Date.now() ||
      !('value' in record)
    ) {
      removeStorageItem(storage, storageKey);
      return undefined;
    }
    return { expiresAt, value: record.value as T };
  } catch {
    removeStorageItem(storage, storageKey);
    return undefined;
  }
}

function writePersistentResponseCache<T>(
  namespace: string,
  key: string,
  entry: TimedValue<T>
): void {
  const storage = safeLocalStorage();
  if (!storage) return;
  const storageKey = responseCacheStorageKey(namespace, key);
  const savedAt = Date.now();
  try {
    const serialized = JSON.stringify({
      namespace,
      key,
      value: entry.value,
      expiresAt: entry.expiresAt,
      savedAt,
    });
    if (serialized.length > MAX_PERSISTED_RESPONSE_CACHE_CHARS) return;

    try {
      storage.setItem(storageKey, serialized);
    } catch {
      prunePersistentResponseCaches(storage, savedAt, Math.floor(MAX_PERSISTED_RESPONSE_CACHE_ENTRIES / 2));
      storage.setItem(storageKey, serialized);
    }
    prunePersistentResponseCaches(storage, savedAt);
  } catch {
    // Persistent caching is best-effort; memory caching and the live response still work.
  }
}

function readCache<T>(cache: TimedCache<T>, key: string): T | undefined {
  const now = Date.now();
  const inMemory = cache.get(key);
  if (inMemory && inMemory.expiresAt > now) return inMemory.value;
  if (inMemory) cache.delete(key);

  const namespace = cacheNamespaces.get(cache);
  if (!namespace) return undefined;
  const persisted = readPersistentResponseCache<T>(namespace, key);
  if (!persisted) return undefined;
  cache.set(key, persisted);
  return persisted.value;
}

function writeCache<T>(cache: TimedCache<T>, key: string, value: T, ttlMs: number): void {
  const entry = { value, expiresAt: Date.now() + ttlMs };
  cache.set(key, entry);
  const namespace = cacheNamespaces.get(cache);
  if (namespace) writePersistentResponseCache(namespace, key, entry);
}

function withRequestTimeout(parentSignal?: AbortSignal): { signal: AbortSignal; dispose: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const abortFromParent = () => controller.abort();
  if (parentSignal?.aborted) controller.abort();
  else parentSignal?.addEventListener('abort', abortFromParent, { once: true });
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', abortFromParent);
    },
  };
}

async function parseAnikuraEnvelope(response: Response, path: string): Promise<unknown> {
  const payload = await response.json() as unknown;
  const envelope = asRecord(payload);
  if (!response.ok || envelope?.ok !== true) {
    const message = nonEmptyString(envelope?.error) || `Anikura ${path} request failed.`;
    throw new Error(message);
  }
  return envelope.data;
}

async function fetchAnikuraData(path: string, params: URLSearchParams, signal?: AbortSignal): Promise<unknown> {
  const query = params.toString();
  const proxyUrl = `${API_PREFIX}/${path}${query ? `?${query}` : ''}`;
  const directUrl = `https://anikura.club/api/v1/${path}${query ? `?${query}` : ''}`;
  const timeout = withRequestTimeout(signal);
  try {
    try {
      const response = await fetch(proxyUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: timeout.signal,
      });
      return await parseAnikuraEnvelope(response, path);
    } catch (proxyError) {
      if (typeof console !== 'undefined') {
        console.warn('[Anikura] proxy failed, trying direct API', proxyError);
      }
      const response = await fetch(directUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: timeout.signal,
        mode: 'cors',
      });
      const data = await parseAnikuraEnvelope(response, path);
      if (typeof console !== 'undefined') {
        console.log('[Anikura] direct API ok', path, query);
      }
      return data;
    }
  } finally {
    timeout.dispose();
  }
}

async function fetchExternalJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const timeout = withRequestTimeout(signal);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      signal: timeout.signal,
    });
    if (!response.ok) throw new Error(`Metadata mapping request failed (${response.status}).`);
    return await response.json() as unknown;
  } finally {
    timeout.dispose();
  }
}

async function fetchAniListIds(params: { anilistId?: number; malId?: number }, signal?: AbortSignal): Promise<ResolvedAnikuraIds> {
  const mediaQuery = `query ($id: Int, $mal: Int) { Media(id: $id, idMal: $mal, type: ANIME) { id idMal } }`;
  const timeout = withRequestTimeout(signal);
  try {
    const response = await fetch(ANILIST_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: mediaQuery,
        variables: { id: params.anilistId, mal: params.malId },
      }),
      signal: timeout.signal,
    });
    if (!response.ok) return {};
    const json = asRecord(await response.json());
    const data = asRecord(json?.data);
    const media = asRecord(data?.Media);
    const anilistId = toPositiveId(media?.id);
    const malId = toPositiveId(media?.idMal);
    return {
      ...(anilistId ? { anilistId } : {}),
      ...(malId ? { malId } : {}),
    };
  } finally {
    timeout.dispose();
  }
}


interface AniListArtwork {
  anilistId?: number;
  malId?: number;
  poster?: string;
  banner?: string;
}

async function fetchAniListArtwork(
  params: { anilistId?: number; malId?: number },
  signal?: AbortSignal
): Promise<AniListArtwork> {
  if (!params.anilistId && !params.malId) return {};
  const mediaQuery = `query ($id: Int, $mal: Int) {
    Media(id: $id, idMal: $mal, type: ANIME) {
      id
      idMal
      coverImage { extraLarge large }
      bannerImage
    }
  }`;
  const timeout = withRequestTimeout(signal);
  try {
    const response = await fetch(ANILIST_GRAPHQL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Client-Name': 'Fuyu',
      },
      body: JSON.stringify({
        query: mediaQuery,
        variables: { id: params.anilistId || null, mal: params.malId || null },
      }),
      signal: timeout.signal,
    });
    if (!response.ok) return {};
    const json = asRecord(await response.json());
    const media = asRecord(asRecord(json?.data)?.Media);
    if (!media) return {};
    const cover = asRecord(media.coverImage);
    const poster =
      nonEmptyString(cover?.extraLarge) ||
      nonEmptyString(cover?.large) ||
      undefined;
    const bannerImage = nonEmptyString(media.bannerImage) || undefined;
    const banner = bannerImage || poster || undefined;
    return {
      anilistId: toPositiveId(media.id),
      malId: toPositiveId(media.idMal),
      poster,
      banner,
    };
  } catch {
    return {};
  } finally {
    timeout.dispose();
  }
}

async function fillMissingArtworkFromAniList(
  metadata: AnikuraMetadata,
  signal?: AbortSignal
): Promise<AnikuraMetadata> {
  const needsPoster = !nonEmptyString(metadata.poster);
  const needsBanner = !nonEmptyString(metadata.banner);
  if (!needsPoster && !needsBanner) return metadata;

  const art = await fetchAniListArtwork(
    { anilistId: metadata.anilistId, malId: metadata.malId },
    signal
  );
  if (!art.poster && !art.banner) return metadata;

  const next: AnikuraMetadata = {
    ...metadata,
    anilistId: metadata.anilistId || art.anilistId,
    malId: metadata.malId || art.malId,
  };
  if (needsPoster && art.poster) next.poster = art.poster;
  const hasAnikuraId = Boolean(next.anikuraId || next.id);
  if (needsBanner && art.banner && !hasAnikuraId) next.banner = art.banner;
  if (typeof console !== 'undefined') {
    console.log('[Anikura] AniList artwork fill', {
      needsPoster,
      needsBanner,
      poster: next.poster || null,
      banner: next.banner || null,
    });
  }
  return next;
}

function safeLocalStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function readPersistedKitsuMappings(): Record<string, KitsuMappingRecord> {
  const storage = safeLocalStorage();
  if (!storage) return {};
  try {
    const value = JSON.parse(storage.getItem(KITSU_MAPPING_STORAGE_KEY) || '{}') as unknown;
    const record = asRecord(value);
    if (!record) return {};
    return Object.fromEntries(
      Object.entries(record).flatMap(([key, item]) => {
        const candidate = asRecord(item);
        const kitsuId = toPositiveId(candidate?.kitsuId);
        if (!candidate || !kitsuId) return [];
        return [[key, {
          kitsuId,
          malId: toPositiveId(candidate.malId),
          anilistId: toPositiveId(candidate.anilistId),
          tmdbId: toPositiveId(candidate.tmdbId),
        } satisfies KitsuMappingRecord]];
      })
    );
  } catch {
    return {};
  }
}

function rememberKitsuMapping(ids: ResolvedAnikuraIds): void {
  const kitsuId = toPositiveId(ids.kitsuId);
  if (!kitsuId) return;
  const mapping: KitsuMappingRecord = {
    kitsuId,
    malId: toPositiveId(ids.malId),
    anilistId: toPositiveId(ids.anilistId),
    tmdbId: toPositiveId(ids.tmdbId),
  };
  const aliases = [
    `kitsu:${kitsuId}`,
    mapping.malId ? `mal:${mapping.malId}` : undefined,
    mapping.anilistId ? `anilist:${mapping.anilistId}` : undefined,
    mapping.tmdbId ? `tmdb:${mapping.tmdbId}` : undefined,
  ].filter((key): key is string => Boolean(key));
  aliases.forEach((key) => kitsuMappingMemoryCache.set(key, mapping));

  const storage = safeLocalStorage();
  if (!storage) return;
  try {
    const existing = readPersistedKitsuMappings();
    aliases.forEach((key) => {
      const previous = existing[key];
      existing[key] = {
        kitsuId,
        malId: mapping.malId || previous?.malId,
        anilistId: mapping.anilistId || previous?.anilistId,
        tmdbId: mapping.tmdbId || previous?.tmdbId,
      };
    });
    storage.setItem(KITSU_MAPPING_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Storage can be disabled or full; the in-memory cache still works this session.
  }
}

function lookupKitsuMapping(key: string): KitsuMappingRecord | undefined {
  const fromMemory = kitsuMappingMemoryCache.get(key);
  if (fromMemory) return fromMemory;
  const persisted = readPersistedKitsuMappings()[key];
  if (persisted) {
    kitsuMappingMemoryCache.set(key, persisted);
    return persisted;
  }
  return undefined;
}

function mergeResolvedIds(
  preferred: ResolvedAnikuraIds,
  fallback: ResolvedAnikuraIds
): ResolvedAnikuraIds {
  return {
    kitsuId: preferred.kitsuId ?? fallback.kitsuId,
    malId: preferred.malId ?? fallback.malId,
    anilistId: preferred.anilistId ?? fallback.anilistId,
    tmdbId: preferred.tmdbId ?? fallback.tmdbId,
  };
}

async function findKitsuIdFromExternal(
  externalSite: 'anilist/anime' | 'myanimelist/anime',
  externalId: number,
  signal?: AbortSignal
): Promise<number | undefined> {
  const key = `${externalSite.startsWith('anilist') ? 'anilist' : 'mal'}:${externalId}`;
  const cached = lookupKitsuMapping(key);
  if (cached) return cached.kitsuId;
  const params = new URLSearchParams({
    'filter[externalSite]': externalSite,
    'filter[externalId]': String(externalId),
    include: 'item',
  });
  try {
    const json = asRecord(await fetchExternalJson(`${KITSU_EDGE}/mappings?${params}`, signal));
    const mappings = Array.isArray(json?.data) ? json.data : [];
    const first = asRecord(mappings[0]);
    const relationships = asRecord(first?.relationships);
    const item = asRecord(relationships?.item);
    const itemData = asRecord(item?.data);
    const kitsuId = toPositiveId(itemData?.id);
    if (kitsuId) {
      rememberKitsuMapping({
        kitsuId,
        ...(externalSite.startsWith('anilist') ? { anilistId: externalId } : { malId: externalId }),
      });
    }
    return kitsuId;
  } catch {
    return undefined;
  }
}

async function readKitsuExternalIds(kitsuId: number, signal?: AbortSignal): Promise<ResolvedAnikuraIds> {
  const params = new URLSearchParams({ include: 'mappings' });
  try {
    const json = asRecord(await fetchExternalJson(`${KITSU_EDGE}/anime/${kitsuId}?${params}`, signal));
    const included = Array.isArray(json?.included) ? json.included : [];
    const ids: ResolvedAnikuraIds = { kitsuId };
    for (const rawMapping of included) {
      const mapping = asRecord(rawMapping);
      const attributes = asRecord(mapping?.attributes);
      const site = nonEmptyString(attributes?.externalSite)?.toLowerCase();
      const id = toPositiveId(attributes?.externalId);
      if (!id || !site) continue;
      if (site.includes('myanimelist') || site === 'mal/anime') ids.malId = ids.malId || id;
      else if (site.includes('anilist')) ids.anilistId = ids.anilistId || id;
      else if (site.includes('tmdb')) ids.tmdbId = ids.tmdbId || id;
    }
    return ids;
  } catch {
    return { kitsuId };
  }
}

/** Resolve missing MAL/AniList IDs from AniList first, then permanent Kitsu mappings. */
export async function resolveAnikuraIds(
  input: AnikuraCatalogLookup,
  signal?: AbortSignal,
  options: { require?: 'mal' | 'all' } = {}
): Promise<ResolvedAnikuraIds> {
  let ids: ResolvedAnikuraIds = {
    kitsuId: toPositiveId(input.kitsuId),
    malId: toPositiveId(input.malId),
    anilistId: toPositiveId(input.anilistId),
    tmdbId: toPositiveId(input.tmdbId),
  };

  if (ids.kitsuId) {
    const cached = lookupKitsuMapping(`kitsu:${ids.kitsuId}`);
    if (cached) ids = mergeResolvedIds(ids, cached);
  }
  if (ids.malId) {
    const cached = lookupKitsuMapping(`mal:${ids.malId}`);
    if (cached) ids = mergeResolvedIds(ids, cached);
  }
  if (ids.anilistId) {
    const cached = lookupKitsuMapping(`anilist:${ids.anilistId}`);
    if (cached) ids = mergeResolvedIds(ids, cached);
  }

  if ((!ids.malId || !ids.anilistId) && (ids.anilistId || ids.malId)) {
    try {
      ids = mergeResolvedIds(
        ids,
        await fetchAniListIds({ anilistId: ids.anilistId, malId: ids.malId }, signal)
      );
    } catch {
      // Kitsu mapping lookup below is a non-blocking fallback.
    }
  }
  if (options.require === 'mal' && ids.malId) {
    if (ids.kitsuId) rememberKitsuMapping(ids);
    return ids;
  }

  let kitsuId = ids.kitsuId;
  if (!kitsuId && ids.anilistId) {
    kitsuId = await findKitsuIdFromExternal('anilist/anime', ids.anilistId, signal);
  }
  if (!kitsuId && ids.malId) {
    kitsuId = await findKitsuIdFromExternal('myanimelist/anime', ids.malId, signal);
  }
  if (kitsuId && (!ids.malId || !ids.anilistId || !ids.tmdbId)) {
    const mapped = await readKitsuExternalIds(kitsuId, signal);
    ids = mergeResolvedIds(ids, { ...mapped, kitsuId });
  }
  if (ids.kitsuId) rememberKitsuMapping(ids);
  return ids;
}

function catalogQueryFromIds(ids: ResolvedAnikuraIds, input: AnikuraCatalogLookup): URLSearchParams {
  const params = new URLSearchParams();
  const anikuraId = nonEmptyString(input.anikuraId ?? input.id) || toPositiveId(input.anikuraId ?? input.id);
  if (anikuraId) params.set('id', String(anikuraId));
  if (ids.malId) params.set('mal', String(ids.malId));
  if (ids.anilistId) params.set('anilist', String(ids.anilistId));
  if (ids.tmdbId) params.set('tmdb', String(ids.tmdbId));
  return params;
}

function catalogCacheKey(params: URLSearchParams): string {
  const sorted = Array.from(params.entries()).sort(([a], [b]) => a.localeCompare(b));
  return sorted.map(([key, value]) => `${key}=${value}`).join('&');
}

/** Load one title from the primary catalog. Failures are surfaced to callers for clean fallback. */
export async function fetchAnikuraCatalog(
  input: AnikuraCatalogLookup,
  options: { signal?: AbortSignal; bypassCache?: boolean } = {}
): Promise<AnikuraMetadata | null> {
  let ids: ResolvedAnikuraIds = {
    kitsuId: toPositiveId(input.kitsuId),
    malId: toPositiveId(input.malId),
    anilistId: toPositiveId(input.anilistId),
    tmdbId: toPositiveId(input.tmdbId),
  };
  if (ids.kitsuId && (!ids.malId && !ids.anilistId && !ids.tmdbId)) {
    ids = await resolveAnikuraIds(input, options.signal);
  }

  let params = catalogQueryFromIds(ids, input);
  if (params.size === 0 && nonEmptyString(input.title)) {
    const matches = await fetchAnikuraSearch(input.title!, { light: true, signal: options.signal });
    const first = matches[0];
    if (first) {
      const mappedIds = await resolveAnikuraIds({
        malId: first.malId,
        anilistId: first.anilistId || (/^\d+$/.test(first.id) ? first.id : undefined),
        kitsuId: first.kitsuId,
        tmdbId: first.tmdbId,
      }, options.signal);
      params = catalogQueryFromIds(mappedIds, { anikuraId: first.anikuraId });
      if (params.size === 0) return normalizeAnikuraMetadata(first);
    }
  }
  if (params.size === 0) return null;

  const cacheKey = catalogCacheKey(params);
  if (!options.bypassCache) {
    const cached = readCache(catalogCache, cacheKey);
    if (cached !== undefined) return cached;
  }
  const data = await fetchAnikuraData('catalog', params, options.signal);
  let normalized = normalizeAnikuraMetadata(data) || collectRecords(data)
    .map(normalizeAnikuraMetadata)
    .find((item): item is AnikuraMetadata => Boolean(item)) || null;
  if (normalized) {
    normalized = await fillMissingArtworkFromAniList({
      ...normalized,
      malId: normalized.malId || ids.malId || input.malId,
      anilistId: normalized.anilistId || ids.anilistId || input.anilistId,
    }, options.signal);
    // Never let AniList/TMDB banners masquerade as Anikura art on the detail hero.
    {
      const anikuraId = normalized.anikuraId || normalized.id;
      const numericAnikuraId =
        (typeof anikuraId === 'number' && anikuraId > 0 ? anikuraId : undefined) ||
        (typeof anikuraId === 'string' && /^\d+$/.test(anikuraId) ? Number(anikuraId) : undefined);
      if (numericAnikuraId) {
        const cdnBanner = `https://www.anikura.club/media/anime/${numericAnikuraId}/background.jpg`;
        const cdnPoster = `https://www.anikura.club/media/anime/${numericAnikuraId}/poster.jpg`;
        const bannerIsAnikura = Boolean(normalized.banner && /anikura\.club\/media\//i.test(normalized.banner));
        const posterIsAnikura = Boolean(normalized.poster && /anikura\.club\/media\//i.test(normalized.poster));
        if (!bannerIsAnikura) normalized = { ...normalized, banner: cdnBanner };
        if (!posterIsAnikura) normalized = { ...normalized, poster: cdnPoster };
      }
    }
    rememberKitsuMapping(normalized);
    if (normalized.malId || normalized.anilistId || normalized.tmdbId) {
      const fullParams = catalogQueryFromIds({
        malId: normalized.malId,
        anilistId: normalized.anilistId,
        kitsuId: normalized.kitsuId,
        tmdbId: normalized.tmdbId,
      }, { anikuraId: normalized.anikuraId });
      writeCache(catalogCache, catalogCacheKey(fullParams), normalized, CATALOG_TTL_MS);
    }
  }
  writeCache(catalogCache, cacheKey, normalized, CATALOG_TTL_MS);
  return normalized;
}

function mapToAnimeEntry(metadata: AnikuraMetadata, index: number, fallback?: AnimeEntry): AnimeEntry {
  const stableId = metadata.anilistId
    ? String(metadata.anilistId)
    : fallback?.id || (metadata.malId ? `mal-${metadata.malId}` : `anikura-${metadata.anikuraId || metadata.id}`);
  const entry = fallback || createFallbackAnimeEntry(stableId);
  const genres = metadata.genres.length > 0 ? metadata.genres : entry.genres?.length ? entry.genres : ['Anime'];
  const artTheme = entry.artTheme || DEFAULT_ART_THEME;
  const episodeItems: EpisodeItem[] = metadata.episodes.map((episode) => ({
    number: episode.number,
    title: episode.title,
    duration: `${episode.durationMinutes || metadata.durationMinutes || entry.episodeDurationMinutes || 24}m`,
    description: episode.synopsis || metadata.synopsis || entry.synopsis || '',
    imageUrl: metadata.poster || entry.posterUrl,
    artTheme,
  }));
  let seasons = entry.seasons ? [...entry.seasons] : [];
  if (episodeItems.length > 0) {
    const firstSeasonIndex = seasons.findIndex((season) => season.seasonNumber === 1);
    const seasonOne: SeasonData = {
      ...(firstSeasonIndex >= 0 ? seasons[firstSeasonIndex] : {}),
      id: firstSeasonIndex >= 0 ? seasons[firstSeasonIndex].id : stableId,
      seasonNumber: 1,
      label: 'Season 1',
      animeId: stableId,
      title: metadata.title,
      synopsis: metadata.synopsis || entry.synopsis,
      posterUrl: metadata.poster || entry.posterUrl,
      heroImageUrl: metadata.banner || entry.bannerImage || entry.heroUrl,
      logoUrl: entry.logoUrl,
      episodes: episodeItems,
    };
    if (firstSeasonIndex >= 0) seasons[firstSeasonIndex] = seasonOne;
    else seasons = [seasonOne, ...seasons];
  }

  return {
    ...entry,
    id: stableId,
    anikuraId: metadata.anikuraId,
    kitsuId: metadata.kitsuId || entry.kitsuId,
    malId: metadata.malId || entry.malId,
    anilistId: metadata.anilistId || entry.anilistId,
    tmdbId: metadata.tmdbId || entry.tmdbId,
    title: metadata.title || entry.title,
    englishTitle: metadata.englishTitle || entry.englishTitle,
    romajiTitle: metadata.romajiTitle || entry.romajiTitle,
    nativeTitle: metadata.nativeTitle || entry.nativeTitle,
    synopsis: metadata.synopsis || entry.synopsis,
    posterUrl: metadata.poster || entry.posterUrl,
    anikuraPoster: metadata.poster || entry.anikuraPoster,
    bannerImage: metadata.banner || entry.bannerImage,
    heroUrl: metadata.banner || entry.heroUrl || entry.bannerImage,
    anikuraBanner: metadata.banner || entry.anikuraBanner,
    anikuraEpisodes: episodeItems.length > 0 || entry.anikuraEpisodes,
    anikuraTitle: metadata.title || entry.anikuraTitle,
    anikuraSynopsis: metadata.synopsis || entry.anikuraSynopsis,
    releaseYear: metadata.year || entry.releaseYear,
    status: metadata.status || entry.status,
    averageScore: metadata.score ?? entry.averageScore,
    totalEpisodes: metadata.totalEpisodes ?? entry.totalEpisodes,
    episodeDurationMinutes: metadata.durationMinutes ?? entry.episodeDurationMinutes,
    mediaFormat: metadata.mediaFormat || entry.mediaFormat,
    rawFormat: metadata.rawFormat || entry.rawFormat,
    genre: genres[0] || entry.genre || 'Anime',
    genres,
    rating: metadata.rating || entry.rating,
    seasons,
    artTheme,
    badges: entry.badges?.length ? entry.badges : ['HD', 'SUB', 'DUB', 'CC'],
  };
}

export function mapAnikuraMetadataToAnimeEntry(metadata: AnikuraMetadata, index = 0, fallback?: AnimeEntry): AnimeEntry {
  return mapToAnimeEntry(metadata, index, fallback);
}

/** Merge Anikura-first metadata while retaining AIO clearlogo and graceful artwork fallbacks. */
export function mergeAnikuraMetadataIntoAnimeEntry(
  anime: AnimeEntry,
  metadata: AnikuraMetadata | null,
  aioMeta?: AioMetaData | null
): AnimeEntry {
  if (!metadata) {
    return {
      ...anime,
      posterUrl: anime.posterUrl || aioMeta?.poster || undefined,
      bannerImage: anime.bannerImage || anime.heroUrl || undefined,
      heroUrl: anime.heroUrl || anime.bannerImage || undefined,
      logoUrl: aioMeta?.logo || anime.logoUrl,
    };
  }
  const mapped = mapToAnimeEntry(metadata, 0, anime);
  return {
    ...mapped,
    posterUrl: metadata.poster || aioMeta?.poster || anime.posterUrl,
    anikuraPoster: metadata.poster || anime.anikuraPoster,
    bannerImage: metadata.banner || anime.anikuraBanner || undefined,
    heroUrl: metadata.banner || anime.anikuraBanner || undefined,
    anikuraBanner: metadata.banner || anime.anikuraBanner,
    logoUrl: aioMeta?.logo || anime.logoUrl,
    cast: anime.cast,
    averageScore: metadata.score ?? anime.averageScore,
    rating: metadata.rating || anime.rating,
  };
}

/** Fetch Anikura and AIO independently so an upstream failure never blocks detail or playback. */
export async function fetchMergedAnimeMetadata(
  anime: AnimeEntry,
  options: { signal?: AbortSignal; bypassCache?: boolean } = {}
): Promise<{ anime: AnimeEntry; anikura: AnikuraMetadata | null; aioMeta: AioMetaData | null }> {
  const numericId = toPositiveId(anime.anilistId) || (/^\d+$/.test(anime.id) ? toPositiveId(anime.id) : undefined);
  const [anikuraResult, aioResult] = await Promise.allSettled([
    fetchAnikuraCatalog({
      anikuraId: anime.anikuraId,
      kitsuId: anime.kitsuId,
      malId: anime.malId,
      anilistId: numericId,
      tmdbId: anime.tmdbId,
      title: anime.title,
    }, options),
    fetchAioMeta(anime.id, {
      title: anime.title,
      type: anime.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      kitsuId: anime.kitsuId,
      signal: options.signal,
    }),
  ]);
  const anikura = anikuraResult.status === 'fulfilled' ? anikuraResult.value : null;
  const aioMeta = aioResult.status === 'fulfilled' ? aioResult.value : null;
  return {
    anime: mergeAnikuraMetadataIntoAnimeEntry(anime, anikura, aioMeta),
    anikura,
    aioMeta,
  };
}

function extractCommentRecords(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  const record = asRecord(data);
  if (!record) return [];
  for (const key of ['comments', 'items', 'results', 'entries']) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

function normalizeComment(value: unknown, index: number): AnikuraComment | null {
  const source = asRecord(value);
  if (!source) return null;
  const user = asRecord(source.user) || asRecord(source.author) || asRecord(source.profile);
  const username =
    readFirstString(source, ['username', 'userName', 'user_name', 'authorName', 'author_name']) ||
    readFirstString(user || {}, ['username', 'name', 'displayName', 'display_name']) ||
    'Anime fan';
  const avatar =
    readFirstString(source, ['avatar', 'avatarUrl', 'avatar_url', 'profileImage', 'profile_image']) ||
    readFirstString(user || {}, ['avatar', 'avatarUrl', 'avatar_url', 'image', 'profileImage']);
  const body = readFirstString(source, ['body', 'comment', 'content', 'text', 'message']);
  if (!body) return null;
  return {
    id: readFirstString(source, ['id', 'commentId', 'comment_id']) || `comment-${index + 1}`,
    username,
    avatar,
    timestamp: readFirstString(source, ['timestamp', 'createdAt', 'created_at', 'date', 'time']),
    body,
  };
}

/** Search is cached for five minutes and returns normalized anime-card entries. */
export async function fetchAnikuraSearch(
  query: string,
  options: { light?: boolean; signal?: AbortSignal; bypassCache?: boolean } = {}
): Promise<AnimeEntry[]> {
  const cleanQuery = query.trim().replace(/\s+/g, ' ');
  if (!cleanQuery) return [];
  const light = options.light ?? true;
  const cacheKey = `${cleanQuery.toLocaleLowerCase()}|light=${light}`;
  if (!options.bypassCache) {
    const cached = readCache(searchCache, cacheKey);
    if (cached) return cached;
  }
  const params = new URLSearchParams({ q: cleanQuery, light: String(light) });
  const data = await fetchAnikuraData('search', params, options.signal);
  const entries = collectRecords(data)
    .map(normalizeAnikuraMetadata)
    .filter((item): item is AnikuraMetadata => Boolean(item))
    .map((item, index) => mapToAnimeEntry(item, index));
  writeCache(searchCache, cacheKey, entries, FEED_TTL_MS);
  return entries;
}

/** Anikura top lists are keyed by filter/page/limit for the five-minute discovery cache. */
export async function fetchAnikuraTop(
  filter: 'airing' | 'popular',
  options: { page?: number; limit?: number; signal?: AbortSignal; bypassCache?: boolean } = {}
): Promise<AnimeEntry[]> {
  const page = Math.max(1, Math.floor(options.page || 1));
  const limit = Math.min(50, Math.max(1, Math.floor(options.limit || 24)));
  const cacheKey = `top:${filter}:${page}:${limit}`;
  if (!options.bypassCache) {
    const cached = readCache(discoveryCache, cacheKey);
    if (cached) return cached;
  }
  const params = new URLSearchParams({ filter, page: String(page), limit: String(limit) });
  const data = await fetchAnikuraData('top', params, options.signal);
  const entries = collectRecords(data)
    .map(normalizeAnikuraMetadata)
    .filter((item): item is AnikuraMetadata => Boolean(item))
    .map((item, index) => mapToAnimeEntry(item, index));
  writeCache(discoveryCache, cacheKey, entries, FEED_TTL_MS);
  return entries;
}

/** Trending feed; defaults match the Home request and is cached for five minutes. */
export async function fetchAnikuraTrending(
  options: { window?: '24h' | string; limit?: number; signal?: AbortSignal; bypassCache?: boolean } = {}
): Promise<AnimeEntry[]> {
  const windowName = options.window || '24h';
  const limit = Math.min(50, Math.max(1, Math.floor(options.limit || 10)));
  const cacheKey = `trending:${windowName}:${limit}`;
  if (!options.bypassCache) {
    const cached = readCache(discoveryCache, cacheKey);
    if (cached) return cached;
  }
  const params = new URLSearchParams({ window: windowName, limit: String(limit) });
  const data = await fetchAnikuraData('trending', params, options.signal);
  const entries = collectRecords(data)
    .map(normalizeAnikuraMetadata)
    .filter((item): item is AnikuraMetadata => Boolean(item))
    .map((item, index) => mapToAnimeEntry(item, index));
  writeCache(discoveryCache, cacheKey, entries, FEED_TTL_MS);
  return entries;
}

function parseAiringAt(source: Record<string, unknown>): number | undefined {
  const raw = source.airingAt ?? source.airing_at ?? source.airAt ?? source.air_at ?? source.time ?? source.airingTime;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw > 10_000_000_000 ? Math.floor(raw / 1000) : Math.floor(raw);
  if (typeof raw === 'string') {
    const numeric = Number(raw);
    if (Number.isFinite(numeric) && numeric > 0) return numeric > 10_000_000_000 ? Math.floor(numeric / 1000) : Math.floor(numeric);
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return Math.floor(parsed / 1000);
  }
  return undefined;
}

/** Daily schedule normalized to the same IDs/artwork shape used by the other feeds. */
export async function fetchAnikuraSchedule(
  date: string,
  options: { signal?: AbortSignal; bypassCache?: boolean } = {}
): Promise<AnikuraScheduleEntry[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  if (!options.bypassCache) {
    const cached = readCache(scheduleCache, date);
    if (cached) return cached;
  }
  const data = await fetchAnikuraData('schedule', new URLSearchParams({ date }), options.signal);
  const entries = collectRecords(data).flatMap((raw) => {
    const source = asRecord(raw);
    const anime = normalizeAnikuraMetadata(raw);
    if (!source || !anime) return [];
    const episode =
      toPositiveId(source.episode) ??
      toPositiveId(source.episodeNumber) ??
      toPositiveId(source.episode_number) ??
      1;
    const airingAt = parseAiringAt(source);
    if (!airingAt) return [];
    return [{ anime, episode, airingAt }];
  }).sort((a, b) => a.airingAt - b.airingAt);
  writeCache(scheduleCache, date, entries, FEED_TTL_MS);
  return entries;
}

/** Episode comments use MAL ID + episode as the key and a four-minute cache. */
export async function fetchAnikuraComments(
  malId: number | string,
  episode: number,
  options: { signal?: AbortSignal; bypassCache?: boolean } = {}
): Promise<AnikuraCommentsResult> {
  const mal = toPositiveId(malId);
  const ep = toPositiveId(episode);
  if (!mal || !ep) throw new Error('A MAL ID and episode number are required to load comments.');
  const cacheKey = `${mal}:${ep}`;
  if (!options.bypassCache) {
    const cached = readCache(commentsCache, cacheKey);
    if (cached) return cached;
  }
  const params = new URLSearchParams({ mal: String(mal), episode: String(ep) });
  const data = await fetchAnikuraData('comments', params, options.signal);
  const source = asRecord(data);
  const comments = extractCommentRecords(data)
    .map(normalizeComment)
    .filter((comment): comment is AnikuraComment => Boolean(comment));
  const count = readFirstNumber(source || {}, ['count', 'total', 'totalCount', 'total_count']) ?? comments.length;
  const result = { comments, count: Math.max(comments.length, Math.floor(count)) };
  writeCache(commentsCache, cacheKey, result, COMMENTS_TTL_MS);
  return result;
}

/** Used by SchedulePage to turn normalized Anikura records into its existing view model. */
export function mapAnikuraScheduleEntry(entry: AnikuraScheduleEntry, index = 0): {
  id: number;
  airingAt: number;
  episode: number;
  media: AnimeEntry;
} {
  return {
    id: entry.airingAt * 100 + entry.episode,
    airingAt: entry.airingAt,
    episode: entry.episode,
    media: mapToAnimeEntry(entry.anime, index),
  };
}

/** Clear process-memory caches only; persisted response data and Kitsu mappings survive reloads. */
export function clearAnikuraMemoryCaches(): void {
  catalogCache.clear();
  searchCache.clear();
  discoveryCache.clear();
  scheduleCache.clear();
  commentsCache.clear();
  kitsuMappingMemoryCache.clear();
}
