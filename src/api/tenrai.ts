import type { AnimeEntry, ArtTheme } from '../types/anime';
import { fetchAnimeByMalIds } from './anilist';

export const TENRAI_BASE_URL = 'https://api.tenrai.org/v1';
export const TENRAI_UPCOMING_CACHE_KEY = 'tenrai_upcoming_v1';
export const TENRAI_UPCOMING_TTL_MS = 8 * 60 * 60 * 1000;
export const TENRAI_SEARCH_TTL_MS = 12 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 6_000;
const MIN_REQUEST_INTERVAL_MS = 260;
const MAX_REQUESTS_PER_MINUTE = 120;

export interface TenraiAnime {
  mal_id: number;
  url?: string | null;
  title?: string | null;
  title_english?: string | null;
  title_japanese?: string | null;
  titles?: Array<{ type?: string; title?: string }>;
  title_synonyms?: string[];
  type?: string | null;
  source?: string | null;
  episodes?: number | null;
  status?: string | null;
  airing?: boolean | null;
  aired?: {
    from?: string | null;
    to?: string | null;
    string?: string | null;
    prop?: {
      from?: { day?: number | null; month?: number | null; year?: number | null };
      to?: { day?: number | null; month?: number | null; year?: number | null };
    };
  } | null;
  duration?: string | null;
  rating?: string | null;
  score?: number | null;
  synopsis?: string | null;
  background?: string | null;
  season?: string | null;
  year?: number | null;
  broadcast?: { string?: string | null } | null;
  producers?: Array<{ name?: string }>;
  licensors?: Array<{ name?: string }>;
  studios?: Array<{ name?: string }>;
  genres?: Array<{ name?: string }>;
  themes?: Array<{ name?: string }>;
  demographics?: Array<{ name?: string }>;
  trailer?: {
    youtube_id?: string | null;
    url?: string | null;
    embed_url?: string | null;
    images?: { maximum_image_url?: string | null; large_image_url?: string | null };
  } | null;
  images?: {
    jpg?: { large_image_url?: string | null; image_url?: string | null };
    webp?: { large_image_url?: string | null };
  };
  approved?: boolean;
}

export interface TenraiUpcomingMetadata {
  status?: string;
  releaseDateLabel: string;
  format?: string;
  source?: string;
  rating?: string;
  episodes?: number;
  season?: string;
  year?: number;
  broadcast?: string;
  approved?: boolean;
  malUrl?: string;
  trailerYoutubeId?: string;
  studios: string[];
  genres: string[];
}

interface TenraiListResponse {
  data?: TenraiAnime[];
}

interface StoredUpcomingCache {
  timestamp: number;
  data: TenraiAnime[];
}

const searchCache = new Map<string, { timestamp: number; data: TenraiAnime[] }>();
const searchInflight = new Map<string, Promise<TenraiAnime[]>>();
let upcomingMemoryCache: StoredUpcomingCache | null = null;
let upcomingInflight: Promise<TenraiAnime[]> | null = null;
let requestTimes: number[] = [];
let lastRequestAt = 0;
let requestQueue: Promise<void> = Promise.resolve();

const DEFAULT_THEME: ArtTheme = {
  from: '#050A1F', via: '#0E1F47', to: '#000000', accent: '#0A84FF', motif: 'portal',
};

function abortError(): DOMException {
  return new DOMException('The operation was aborted', 'AbortError');
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, Math.max(0, ms));
    function done() {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }
    function onAbort() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(abortError());
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function enterRequestQueue(signal?: AbortSignal): Promise<void> {
  let release!: () => void;
  const previous = requestQueue;
  requestQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try {
    if (signal?.aborted) throw abortError();
    const now = Date.now();
    requestTimes = requestTimes.filter((time) => now - time < 60_000);
    const spacingDelay = Math.max(0, MIN_REQUEST_INTERVAL_MS - (now - lastRequestAt));
    const minuteDelay = requestTimes.length >= MAX_REQUESTS_PER_MINUTE
      ? Math.max(0, 60_000 - (now - requestTimes[0]))
      : 0;
    await wait(Math.max(spacingDelay, minuteDelay), signal);
    const sentAt = Date.now();
    requestTimes.push(sentAt);
    lastRequestAt = sentAt;
  } finally {
    release();
  }
}

function retryAfterMs(value: string | null): number {
  if (!value) return 1_000;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 1_000;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal?.aborted) throw abortError();
    await enterRequestQueue(signal);
    const timeoutController = new AbortController();
    const timeoutId = setTimeout(() => timeoutController.abort(), REQUEST_TIMEOUT_MS);
    const abortFromCaller = () => timeoutController.abort();
    signal?.addEventListener('abort', abortFromCaller, { once: true });
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: timeoutController.signal,
      });
      if (response.status === 429 && attempt === 0) {
        await wait(retryAfterMs(response.headers.get('Retry-After')), signal);
        continue;
      }
      if (!response.ok) throw new Error(`Tenrai HTTP ${response.status}`);
      return await response.json() as T;
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener('abort', abortFromCaller);
    }
  }
  throw new Error('Tenrai rate limit retry exhausted');
}

function readStoredUpcoming(): StoredUpcomingCache | null {
  if (upcomingMemoryCache) return upcomingMemoryCache;
  try {
    const raw = localStorage.getItem(TENRAI_UPCOMING_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredUpcomingCache;
    if (!Number.isFinite(parsed.timestamp) || !Array.isArray(parsed.data)) return null;
    upcomingMemoryCache = parsed;
    return parsed;
  } catch {
    return null;
  }
}

function saveUpcoming(items: TenraiAnime[]): void {
  const value = { timestamp: Date.now(), data: items };
  upcomingMemoryCache = value;
  try {
    localStorage.setItem(TENRAI_UPCOMING_CACHE_KEY, JSON.stringify(value));
  } catch {
    // Private browsing/quota failures should not prevent in-memory use.
  }
}

function names(items?: Array<{ name?: string }>): string[] {
  return [...new Set((items ?? []).map((item) => item.name?.trim()).filter((name): name is string => Boolean(name)))];
}

export function formatTenraiReleaseDate(raw?: string | null): string {
  const value = raw?.trim();
  if (!value) return 'Release date TBA';
  const exact = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (exact) {
    const date = new Date(Date.UTC(Number(exact[1]), Number(exact[2]) - 1, Number(exact[3])));
    if (date.getUTCFullYear() === Number(exact[1]) && date.getUTCMonth() === Number(exact[2]) - 1 && date.getUTCDate() === Number(exact[3])) {
      return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
    }
    return `${exact[1]}-${exact[2]}-${exact[3]}`;
  }
  const month = value.match(/^(\d{4})-(\d{2})$/);
  if (month) {
    const monthNumber = Number(month[2]);
    if (monthNumber >= 1 && monthNumber <= 12) {
      return `${new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, monthNumber - 1, 1)))} ${month[1]}`;
    }
    return value;
  }
  const year = value.match(/^(\d{4})$/);
  if (year) return year[1];
  return 'Release date TBA';
}

export function mapTenraiAnimeToEntry(
  anime: TenraiAnime,
  index = 0,
  existing?: AnimeEntry,
): AnimeEntry {
  const malId = Number(anime.mal_id);
  const title = anime.title_english?.trim() || anime.title?.trim() || `MAL #${malId}`;
  const japanese = anime.title_japanese?.trim();
  const genreNames = [...new Set([
    ...names(anime.genres), ...names(anime.themes), ...names(anime.demographics),
  ])];
  const studioNames = names(anime.studios);
  const type = anime.type?.trim() || undefined;
  const rawDate = anime.aired?.from || '';
  const year = anime.year ?? (Number(rawDate.match(/^(\d{4})/)?.[1]) || undefined);
  const episodes = Number.isInteger(anime.episodes) && (anime.episodes ?? 0) > 0 ? anime.episodes ?? undefined : undefined;
  const fallbackPoster = anime.images?.webp?.large_image_url || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || undefined;
  const matchedAnilistId = existing?.anilistId || (existing && /^\d+$/.test(existing.id) ? Number(existing.id) : undefined);
  const chosenId = existing?.id || `mal-${malId}`;
  const score = typeof anime.score === 'number' && Number.isFinite(anime.score) ? Math.round(anime.score * 10) : undefined;
  const metadata: TenraiUpcomingMetadata = {
    status: anime.status || undefined,
    releaseDateLabel: formatTenraiReleaseDate(rawDate),
    format: type,
    source: anime.source || undefined,
    rating: anime.rating || undefined,
    episodes,
    season: anime.season || undefined,
    year,
    broadcast: anime.broadcast?.string || undefined,
    approved: anime.approved,
    malUrl: anime.url || undefined,
    trailerYoutubeId: anime.trailer?.youtube_id || undefined,
    studios: studioNames,
    genres: genreNames,
  };

  return {
    ...(existing || {} as AnimeEntry),
    id: chosenId,
    malId,
    anilistId: matchedAnilistId,
    title,
    englishTitle: anime.title_english?.trim() || undefined,
    romajiTitle: anime.title?.trim() || title,
    nativeTitle: japanese && japanese !== title ? japanese : undefined,
    genre: genreNames[0] || 'Anime',
    genres: genreNames,
    categoryLabel: genreNames[0] || 'Anime',
    releaseYear: year ? String(year) : '',
    season: anime.season || undefined,
    source: anime.source || undefined,
    status: 'Not yet aired',
    mediaFormat: type?.toUpperCase() === 'MOVIE' ? 'MOVIE' : type ? 'TV' : existing?.mediaFormat,
    rawFormat: type || undefined,
    totalEpisodes: episodes,
    averageScore: score,
    rating: anime.rating || 'Unknown',
    studio: studioNames.join(', ') || 'Unknown',
    regionOfOrigin: existing?.regionOfOrigin || 'Japan',
    badges: [...new Set([...(existing?.badges || []), 'Coming soon'])],
    synopsis: anime.synopsis?.trim() || '',
    posterUrl: existing?.posterUrl || existing?.anilistPoster || fallbackPoster,
    anilistPoster: existing?.anilistPoster,
    bannerImage: existing?.bannerImage,
    heroUrl: existing?.heroUrl || existing?.bannerImage || existing?.posterUrl || fallbackPoster,
    artTheme: existing?.artTheme || DEFAULT_THEME,
    seasons: existing?.seasons || [],
    isUpcoming: true,
    upcoming: metadata,
    externalLinks: [
      ...(existing?.externalLinks || []),
      ...(anime.url ? [{ site: 'MyAnimeList', url: anime.url }] : []),
    ],
    episodeDurationMinutes: undefined,
    ...(index >= 0 ? {} : {}),
  };
}

export function mergeTenraiWithExistingEntries(
  tenraiItems: TenraiAnime[],
  existingEntries: AnimeEntry[] = [],
): AnimeEntry[] {
  const byMalId = new Map<number, AnimeEntry>();
  for (const entry of existingEntries) {
    if (entry.malId) byMalId.set(entry.malId, entry);
  }
  const seen = new Set<number>();
  return tenraiItems.flatMap((item, index) => {
    if (!Number.isInteger(item.mal_id) || item.mal_id <= 0 || seen.has(item.mal_id)) return [];
    seen.add(item.mal_id);
    return [mapTenraiAnimeToEntry(item, index, byMalId.get(item.mal_id))];
  });
}

async function resolveExistingAniListEntries(items: TenraiAnime[], known: AnimeEntry[], signal?: AbortSignal): Promise<AnimeEntry[]> {
  const knownByMalId = new Map(known.filter((entry) => entry.malId).map((entry) => [entry.malId!, entry]));
  const missingIds = [...new Set(items.map((item) => item.mal_id).filter((id) => Number.isInteger(id) && id > 0 && !knownByMalId.has(id)))];
  if (!missingIds.length) return mergeTenraiWithExistingEntries(items, known);
  try {
    const resolved = await fetchAnimeByMalIds(missingIds, signal);
    return mergeTenraiWithExistingEntries(items, [...known, ...resolved]);
  } catch {
    return mergeTenraiWithExistingEntries(items, known);
  }
}

export async function fetchTenraiUpcoming(signal?: AbortSignal, forceRefresh = false): Promise<TenraiAnime[]> {
  const cached = readStoredUpcoming();
  if (!forceRefresh && cached && Date.now() - cached.timestamp < TENRAI_UPCOMING_TTL_MS) return cached.data;
  if (upcomingInflight) return upcomingInflight;
  const params = new URLSearchParams({
    sfw: 'true', 'sfw-strict': 'true', unapproved: 'true', limit: '20', page: '1',
    order_by: 'members', sort: 'desc', filter: 'tv,movie,ova,ona,special',
  });
  const request = fetchJson<TenraiListResponse>(`${TENRAI_BASE_URL}/seasons/upcoming?${params}`, signal)
    .then((json) => {
      const items = Array.isArray(json.data) ? json.data : [];
      saveUpcoming(items);
      return items;
    })
    .catch((error: unknown) => {
      if (cached?.data?.length) return cached.data;
      throw error;
    })
    .finally(() => {
      if (upcomingInflight === request) upcomingInflight = null;
    });
  upcomingInflight = request;
  return request;
}

export async function fetchTenraiUpcomingEntries(
  signal?: AbortSignal,
  knownEntries: AnimeEntry[] = [],
  forceRefresh = false,
): Promise<AnimeEntry[]> {
  const items = await fetchTenraiUpcoming(signal, forceRefresh);
  return resolveExistingAniListEntries(items, knownEntries, signal);
}

export async function fetchTenraiSearchData(query: string, signal?: AbortSignal): Promise<TenraiAnime[]> {
  const clean = query.trim().replace(/\s+/g, ' ');
  if (clean.length < 2) return [];
  const key = clean.toLocaleLowerCase();
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.timestamp < TENRAI_SEARCH_TTL_MS) return cached.data;
  let pending = searchInflight.get(key);
  if (!pending) {
    const params = new URLSearchParams({
      q: clean, status: 'upcoming', sfw: 'true', 'sfw-strict': 'true',
      unapproved: 'true', order_by: 'members', sort: 'desc', limit: '25', page: '1',
    });
    pending = fetchJson<TenraiListResponse>(`${TENRAI_BASE_URL}/anime?${params}`, signal)
      .then((json) => Array.isArray(json.data) ? json.data : [])
      .then((data) => {
        searchCache.set(key, { timestamp: Date.now(), data });
        return data;
      })
      .catch(() => cached?.data || [])
      .finally(() => searchInflight.delete(key));
    searchInflight.set(key, pending);
  }
  return pending;
}

export async function mapTenraiUpcomingItems(
  items: TenraiAnime[],
  knownEntries: AnimeEntry[] = [],
  signal?: AbortSignal,
): Promise<AnimeEntry[]> {
  return resolveExistingAniListEntries(items, knownEntries, signal);
}

export async function searchTenraiUpcoming(
  query: string,
  signal?: AbortSignal,
  knownEntries: AnimeEntry[] = [],
): Promise<AnimeEntry[]> {
  const items = await fetchTenraiSearchData(query, signal);
  return mapTenraiUpcomingItems(items, knownEntries, signal);
}

export async function fetchTenraiAnimeByMalId(malId: number, signal?: AbortSignal, existing?: AnimeEntry): Promise<AnimeEntry | null> {
  if (!Number.isInteger(malId) || malId <= 0) return null;
  const cachedList = readStoredUpcoming()?.data || [];
  const inCache = cachedList.find((item) => item.mal_id === malId);
  if (inCache) return mapTenraiAnimeToEntry(inCache, 0, existing);
  try {
    const json = await fetchJson<{ data?: TenraiAnime }>(`${TENRAI_BASE_URL}/anime/${malId}/full`, signal);
    return json.data?.mal_id ? mapTenraiAnimeToEntry(json.data, 0, existing) : null;
  } catch {
    return null;
  }
}

export function __resetTenraiStateForTests(): void {
  searchCache.clear();
  searchInflight.clear();
  upcomingMemoryCache = null;
  upcomingInflight = null;
  requestTimes = [];
  lastRequestAt = 0;
  requestQueue = Promise.resolve();
}
