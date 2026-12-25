import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchTmdbDetailArtwork, type TmdbArtworkSuccess } from '../api/tmdbArtwork';

export type ArtworkMediaType = 'tv' | 'movie';
export type ArtworkType = 'logo' | 'hero' | 'poster';

export const ARTWORK_CACHE_VERSION = 'artwork_v7_';
export const ARTWORK_SUCCESS_TTL_MS = 24 * 60 * 60 * 1000;
export const ARTWORK_FAILURE_TTL_MS = 5 * 60 * 1000;
export const TV_LOGO_TARGET_ASPECT = 716 / 301;
export const MOVIE_LOGO_TARGET_ASPECT = 1270 / 269;
export const POSTER_TARGET_ASPECT = 2000 / 3000;

const STORAGE_PREFIX = 'fuyu_artwork:';
const FRANCHISE_ROOT_PREFIX = 'franchise_root_v7_';
const LEGACY_CACHE_PREFIXES = [
  'entry_v6_',
  'artwork_v6_',
  'ratings_v6_',
  'franchise_root_v6_',
  'tmdb_metadata_v6_',
  'tmdb_thumbs_v6_',

  'anikura_cache:',
  'tmdb_hero_',
  'tmdb_logo_',
  'tmdb_season_',
  'tmdb_bg_',
  'artwork_cache_',
  'fuyu_artwork_v1:',
  'homeTmdbHeroCache',
];
const MAX_MEMORY_ENTRIES = 500;

export interface ArtworkResolveRequest {
  selectedAnimeId: string;
  selectedSeasonNumber: number;
  tmdbSeasonNumber?: number;
  selectedMediaType: ArtworkMediaType;
  tmdbId?: number;
  anilistId?: number;
  malId?: number;
  kitsuId?: number;
  anikuraId?: number | string;
  franchiseRootAnilistId?: number;
  parentAnilistId?: number;
  parentMalId?: number;
  parentKitsuId?: number;
  parentTitle?: string;
  episodeCount?: number;
  title?: string;
  nativeTitle?: string;
  seasonTitle?: string;
  year?: string;
  format?: string;
  isUnreleased?: boolean;
}

export interface ResolvedArtwork {
  ok: boolean;
  selectionKey: string;
  mediaType: ArtworkMediaType;
  seasonNumber: number;
  resolvedSeasonNumber?: number;
  tmdbId?: number;
  heroUrl: string | null;
  posterUrl: string | null;
  logoUrl: string | null;
  logoWidth: number | null;
  logoHeight: number | null;
  logoAspectRatio: number;
  source: 'tmdb' | 'none';
  cached: boolean;
  detail?: TmdbArtworkSuccess;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  savedAt: number;
}

const memoryCache = new Map<string, CacheEntry<ResolvedArtwork>>();
const inFlightRequests = new Map<string, Promise<ResolvedArtwork>>();
let legacyPurged = false;

export function normalizeMediaType(format?: string | null): ArtworkMediaType {
  const normalized = (format ?? '').trim().toUpperCase();
  return normalized === 'MOVIE' || normalized === 'FILM' ? 'movie' : 'tv';
}

export function getTargetLogoAspect(mediaType: ArtworkMediaType): number {
  return mediaType === 'movie' ? MOVIE_LOGO_TARGET_ASPECT : TV_LOGO_TARGET_ASPECT;
}

export function isCurrentArtworkCacheKey(key: string): boolean {
  return key.startsWith(ARTWORK_CACHE_VERSION);
}

export function buildArtworkCacheKey(params: {
  mediaType: ArtworkMediaType;
  tmdbId?: number | string | null;
  anilistId?: number | string | null;
  seasonNumber?: number | null;
  artworkType: ArtworkType;
}): string {
  const identity = params.anilistId !== undefined && params.anilistId !== null && String(params.anilistId).trim()
    ? `al-${String(params.anilistId).trim()}`
    : params.tmdbId !== undefined && params.tmdbId !== null && String(params.tmdbId).trim()
      ? `tmdb-${String(params.tmdbId).trim()}`
      : 'unknown';
  const seasonPart =
    typeof params.seasonNumber === 'number' && Number.isInteger(params.seasonNumber) && params.seasonNumber >= 0
      ? `s${params.seasonNumber}`
      : 'show';
  return `${ARTWORK_CACHE_VERSION}${params.mediaType}_${identity}_${seasonPart}_${params.artworkType}`;
}

export function buildSelectionKey(request: Pick<
  ArtworkResolveRequest,
  'selectedAnimeId' | 'selectedSeasonNumber' | 'selectedMediaType'
>): string {
  return `${request.selectedMediaType}:${request.selectedAnimeId}:${request.selectedSeasonNumber}`;
}

export function buildLogoCrossfadeKey(
  anilistId: string | number | undefined,
  seasonNumber: number,
  logoUrl?: string | null,
): string {
  return `${anilistId ?? 'unknown'}-${seasonNumber}-${logoUrl || 'text'}`;
}

export function buildHeroCrossfadeKey(
  anilistId: string | number | undefined,
  seasonNumber: number,
  heroUrl?: string | null,
): string {
  return `${anilistId ?? 'unknown'}-${seasonNumber}-${heroUrl || 'loading'}`;
}

export function isWideArtworkDimensions(width: number, height: number): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 && width / height >= 1.2;
}

export function resolveCardThumbnailUrl(source?: {
  /** Explicit, already season-scoped artwork supplied by the caller. */
  preferredPosterUrl?: string;
  anilistPoster?: string;
  posterUrl?: string;
  anikuraPoster?: string;
  bannerImage?: string;
  heroUrl?: string;
}): string | undefined {
  if (!source) return undefined;
  const clean = (value?: string) => {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    return trimmed || undefined;
  };
  const preferredPoster = clean(source.preferredPosterUrl);
  if (preferredPoster) return preferredPoster;

  const anilistPoster = clean(source.anilistPoster);
  if (anilistPoster) return anilistPoster;

  const anikuraPoster = clean(source.anikuraPoster);
  if (anikuraPoster && !/image\.tmdb\.org\/t\/p\//i.test(anikuraPoster)) return anikuraPoster;

  const isTmdbUrl = (value?: string) => Boolean(value && /image\.tmdb\.org\/t\/p\//i.test(value));
  const tmdbPoster = [source.posterUrl, anikuraPoster]
    .map(clean)
    .find(isTmdbUrl);
  if (tmdbPoster) return tmdbPoster;

  return clean(source.posterUrl) || anikuraPoster;
}

export function resolveSeasonFallbackArtwork(params: {
  seasonNumber: number;
  isSpecials?: boolean;
  seasonBanner?: string | null;
  seasonPoster?: string | null;
  seasonLogo?: string | null;
  seasonEntryBanner?: string | null;
  seasonEntryPoster?: string | null;
  seasonEntryLogo?: string | null;
  baseBanner?: string | null;
  basePoster?: string | null;
  baseLogo?: string | null;
}): {
  heroUrl?: string;
  posterUrl?: string;
  logoUrl?: string;
} {
  const clean = (v?: string | null) => {
    const t = typeof v === 'string' ? v.trim() : '';
    return t || undefined;
  };
  const isBaseSeries = params.seasonNumber === 1 && !params.isSpecials;
  const baseLogo = clean(params.baseLogo);

  const heroUrl =
    clean(params.seasonBanner) ||
    clean(params.seasonEntryBanner) ||
    clean(params.seasonPoster) ||
    clean(params.seasonEntryPoster) ||
    (isBaseSeries ? clean(params.baseBanner) || clean(params.basePoster) : undefined);

  const posterUrl =
    clean(params.seasonPoster) ||
    clean(params.seasonEntryPoster) ||
    (isBaseSeries ? clean(params.basePoster) : undefined);

  const seasonLogoCandidate = clean(params.seasonLogo) || clean(params.seasonEntryLogo);
  const seasonSpecificLogo = seasonLogoCandidate && seasonLogoCandidate !== baseLogo ? seasonLogoCandidate : undefined;
  const logoUrl = seasonSpecificLogo || (isBaseSeries ? baseLogo : undefined);

  return { heroUrl, posterUrl, logoUrl };
}

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readFranchiseRootCache(anilistId?: number): { tmdbId?: number; seriesLogo?: string } | null {
  if (!anilistId || !Number.isSafeInteger(anilistId) || anilistId <= 0) return null;
  const storage = getStorage();
  try {
    const value = storage?.getItem(`${FRANCHISE_ROOT_PREFIX}${anilistId}`);
    return value ? JSON.parse(value) as { tmdbId?: number; seriesLogo?: string } : null;
  } catch {
    return null;
  }
}

export function getCachedFranchiseRootLogo(anilistId?: number): string | undefined {
  return readFranchiseRootCache(anilistId)?.seriesLogo;
}

function writeFranchiseRootCache(anilistId: number | undefined, value: { tmdbId?: number; seriesLogo?: string }): void {
  if (!anilistId || !Number.isSafeInteger(anilistId) || anilistId <= 0) return;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(`${FRANCHISE_ROOT_PREFIX}${anilistId}`, JSON.stringify({
      rootAnilistId: anilistId,
      tmdbId: value.tmdbId,
      seriesLogo: value.seriesLogo,
    }));
  } catch {
    // Persistent root mapping is an optimization; continue without local storage.
  }
}

export function purgeLegacyArtworkCache(storageOverride?: Storage | null): number {
  const storage = storageOverride === undefined ? getStorage() : storageOverride;
  if (!storage) return 0;
  let removed = 0;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) continue;
      if (key.startsWith(STORAGE_PREFIX)) {
        const inner = key.slice(STORAGE_PREFIX.length);
        if (!isCurrentArtworkCacheKey(inner)) keysToRemove.push(key);
        continue;
      }
      if (LEGACY_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
      removed++;
    }
  } catch {
    // Ignore storage quota/access errors.
  }
  return removed;
}

export function clearArtworkResolverCache(): void {
  memoryCache.clear();
  inFlightRequests.clear();
  const storage = getStorage();
  if (!storage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) keysToRemove.push(key);
    }
    for (const key of keysToRemove) storage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

function readCacheEntry(cacheKey: string, now = Date.now()): ResolvedArtwork | null {
  if (!isCurrentArtworkCacheKey(cacheKey)) return null;
  const mem = memoryCache.get(cacheKey);
  if (mem) {
    if (mem.expiresAt > now) return { ...mem.value, cached: true };
    memoryCache.delete(cacheKey);
  }

  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(`${STORAGE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<ResolvedArtwork>;
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= now) {
      storage.removeItem(`${STORAGE_PREFIX}${cacheKey}`);
      return null;
    }
    memoryCache.set(cacheKey, parsed);
    return { ...parsed.value, cached: true };
  } catch {
    return null;
  }
}

function writeCacheEntry(cacheKey: string, value: ResolvedArtwork, ttlMs: number, now = Date.now()): void {
  if (!isCurrentArtworkCacheKey(cacheKey)) return;
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    for (const [k, entry] of memoryCache) {
      if (entry.expiresAt <= now || memoryCache.size >= Math.floor(MAX_MEMORY_ENTRIES * 0.8)) {
        memoryCache.delete(k);
      }
    }
  }
  const entry: CacheEntry<ResolvedArtwork> = {
    value: { ...value, cached: false },
    expiresAt: now + ttlMs,
    savedAt: now,
  };
  memoryCache.set(cacheKey, entry);

  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(`${STORAGE_PREFIX}${cacheKey}`, JSON.stringify(entry));
  } catch {
    // Ignore quota errors gracefully; in-memory cache still works.
  }
}

export function getCachedArtwork(request: ArtworkResolveRequest, artworkType: ArtworkType = 'hero'): ResolvedArtwork | null {
  const key = buildArtworkCacheKey({
    mediaType: request.selectedMediaType,
    anilistId: request.anilistId || request.selectedAnimeId,
    seasonNumber: request.selectedMediaType === 'movie' ? null : request.selectedSeasonNumber,
    artworkType,
  });
  return readCacheEntry(key);
}

export function preloadImage(url: string | null | undefined, signal?: AbortSignal): Promise<boolean> {
  if (!url) return Promise.resolve(false);
  if (typeof Image === 'undefined') return Promise.resolve(true);
  if (signal?.aborted) return Promise.resolve(false);

  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const onAbort = () => finish(false);
    signal?.addEventListener('abort', onAbort, { once: true });
    img.referrerPolicy = 'no-referrer';
    img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => finish(false);
    img.src = url;
  });
}

function mapTmdbResult(
  request: ArtworkResolveRequest,
  result: TmdbArtworkSuccess | null,
): ResolvedArtwork {
  const selectionKey = buildSelectionKey(request);
  const targetAspect = getTargetLogoAspect(request.selectedMediaType);
  if (!result?.ok) {
    return {
      ok: false,
      selectionKey,
      mediaType: request.selectedMediaType,
      seasonNumber: request.selectedSeasonNumber,
      tmdbId: request.tmdbId,
      heroUrl: null,
      posterUrl: null,
      logoUrl: null,
      logoWidth: null,
      logoHeight: null,
      logoAspectRatio: targetAspect,
      source: 'none',
      cached: false,
    };
  }
  return {
    ok: true,
    selectionKey,
    mediaType: result.mediaType || request.selectedMediaType,
    seasonNumber: request.selectedSeasonNumber,
    resolvedSeasonNumber: result.seasonNumber ?? undefined,
    tmdbId: result.tmdbId ?? request.tmdbId,
    heroUrl: result.heroUrl || result.posterUrl || null,
    posterUrl: result.posterUrl || null,
    logoUrl: result.logoUrl || null,
    logoWidth: null,
    logoHeight: null,
    logoAspectRatio: targetAspect,
    source: 'tmdb',
    cached: Boolean(result.cached),
    detail: result,
  };
}

export async function resolveArtwork(
  request: ArtworkResolveRequest,
  options?: { signal?: AbortSignal },
): Promise<ResolvedArtwork> {
  if (!legacyPurged) {
    legacyPurged = true;
    purgeLegacyArtworkCache();
  }
  if (request.isUnreleased || options?.signal?.aborted) {
    return mapTmdbResult(request, null);
  }

  const seasonForKey = request.selectedMediaType === 'movie' ? null : request.selectedSeasonNumber;
  const heroCacheKey = buildArtworkCacheKey({
    mediaType: request.selectedMediaType,
    anilistId: request.anilistId || request.selectedAnimeId,
    seasonNumber: seasonForKey,
    artworkType: 'hero',
  });
  const logoCacheKey = buildArtworkCacheKey({
    mediaType: request.selectedMediaType,
    anilistId: request.anilistId || request.selectedAnimeId,
    seasonNumber: seasonForKey,
    artworkType: 'logo',
  });
  const posterCacheKey = buildArtworkCacheKey({
    mediaType: request.selectedMediaType,
    anilistId: request.anilistId || request.selectedAnimeId,
    seasonNumber: seasonForKey,
    artworkType: 'poster',
  });

  const cached = readCacheEntry(heroCacheKey);
  if (cached) return cached;

  const existingInFlight = inFlightRequests.get(heroCacheKey);
  if (existingInFlight) return existingInFlight;

  const promise = (async (): Promise<ResolvedArtwork> => {
    const numericId = Number(request.selectedAnimeId);
    const rootCache = readFranchiseRootCache(request.franchiseRootAnilistId);
    const result = await fetchTmdbDetailArtwork({
      mediaType: request.selectedMediaType,
      tmdbId: request.tmdbId || rootCache?.tmdbId,
      kitsuId: request.kitsuId,
      malId: request.malId,
      anilistId:
        request.anilistId ||
        (Number.isSafeInteger(numericId) && numericId > 0 ? numericId : undefined),
      anikuraId: request.anikuraId,
      parentAnilistId: request.parentAnilistId,
      parentMalId: request.parentMalId,
      parentKitsuId: request.parentKitsuId,
      parentTitle: request.parentTitle,
      episodeCount: request.episodeCount,
      format: request.format || (request.selectedMediaType === 'movie' ? 'MOVIE' : 'TV'),
      title: request.title,
      nativeTitle: request.nativeTitle,
      seasonTitle: request.seasonTitle,
      year: request.year,
      seasonNumber: request.selectedMediaType === 'movie' ? undefined : (request.tmdbSeasonNumber ?? request.selectedSeasonNumber),
      signal: options?.signal,
    });

    const mapped = mapTmdbResult(request, result?.ok ? result : null);
    if (result?.ok && request.franchiseRootAnilistId) {
      writeFranchiseRootCache(request.franchiseRootAnilistId, {
        tmdbId: result.tmdbId,
        seriesLogo: result.franchiseLogoUrl || (request.selectedSeasonNumber === 1 ? result.logoUrl || undefined : rootCache?.seriesLogo),
      });
    }
    if (!options?.signal?.aborted && (!result || !('reason' in result) || result.reason !== 'request_failed')) {
      const ttl = mapped.ok && (mapped.heroUrl || mapped.logoUrl)
        ? ARTWORK_SUCCESS_TTL_MS
        : ARTWORK_FAILURE_TTL_MS;
      writeCacheEntry(heroCacheKey, mapped, ttl);
      writeCacheEntry(logoCacheKey, mapped, ttl);
      writeCacheEntry(posterCacheKey, mapped, ttl);
    }
    return mapped;
  })().finally(() => {
    inFlightRequests.delete(heroCacheKey);
  });

  inFlightRequests.set(heroCacheKey, promise);
  return promise;
}

export interface UseResolvedArtworkResult {
  selectionKey: string;
  heroUrl: string | null;
  posterUrl: string | null;
  logoUrl: string | null;
  detail?: TmdbArtworkSuccess;
  logoAspectRatio: number;
  resolvedSeasonNumber?: number;
  tmdbId?: number;
  isLoading: boolean;
  isHeroReady: boolean;
  reportHeroError: () => void;
  reportLogoError: () => void;
}

export function useResolvedArtwork(
  request: ArtworkResolveRequest | null,
): UseResolvedArtworkResult {
  const selectionKey = request ? buildSelectionKey(request) : '';
  const targetLogoAspect = getTargetLogoAspect(request?.selectedMediaType ?? 'tv');
  const requestIdRef = useRef(0);

  const [state, setState] = useState<{
    selectionKey: string;
    heroUrl: string | null;
    posterUrl: string | null;
    logoUrl: string | null;
    logoAspectRatio: number;
    resolvedSeasonNumber?: number;
    tmdbId?: number;
    isLoading: boolean;
    isHeroReady: boolean;
    heroFailed: boolean;
    logoFailed: boolean;
    detail?: TmdbArtworkSuccess;
  }>(() => ({
    selectionKey,
    heroUrl: null,
    posterUrl: null,
    logoUrl: null,
    logoAspectRatio: targetLogoAspect,
    isLoading: Boolean(request),
    isHeroReady: false,
    heroFailed: false,
    logoFailed: false,
  }));

  const stableDepKey = useMemo(() => {
    if (!request) return '';
    return JSON.stringify([
      request.selectedAnimeId,
      request.selectedSeasonNumber,
      request.tmdbSeasonNumber ?? request.selectedSeasonNumber,
      request.selectedMediaType,
      request.tmdbId ?? null,
      request.anilistId ?? null,
      request.malId ?? null,
      request.kitsuId ?? null,
      request.anikuraId ?? null,
      request.franchiseRootAnilistId ?? null,
      request.parentAnilistId ?? null,
      request.parentMalId ?? null,
      request.parentKitsuId ?? null,
      request.parentTitle ?? '',
      request.episodeCount ?? null,
      request.title ?? '',
      request.nativeTitle ?? '',
      request.seasonTitle ?? '',
      request.year ?? '',
      request.format ?? '',
      Boolean(request.isUnreleased),
    ]);
  }, [
    request?.selectedAnimeId,
    request?.selectedSeasonNumber,
    request?.tmdbSeasonNumber,
    request?.selectedMediaType,
    request?.tmdbId,
    request?.anilistId,
    request?.malId,
    request?.kitsuId,
    request?.anikuraId,
    request?.franchiseRootAnilistId,
    request?.parentAnilistId,
    request?.parentMalId,
    request?.parentKitsuId,
    request?.parentTitle,
    request?.episodeCount,
    request?.title,
    request?.nativeTitle,
    request?.seasonTitle,
    request?.year,
    request?.format,
    request?.isUnreleased,
  ]);

  useEffect(() => {
    if (!request || !stableDepKey) {
      requestIdRef.current += 1;
      setState({
        selectionKey: '',
        heroUrl: null,
        posterUrl: null,
        logoUrl: null,
        logoAspectRatio: TV_LOGO_TARGET_ASPECT,
        isLoading: false,
        isHeroReady: false,
        heroFailed: false,
        logoFailed: false,
      });
      return;
    }

    const requestId = ++requestIdRef.current;
    const controller = new AbortController();

    // Immediately clear old artwork so previous season/show never flashes.
    setState({
      selectionKey,
      heroUrl: null,
      posterUrl: null,
      logoUrl: null,
      logoAspectRatio: getTargetLogoAspect(request.selectedMediaType),
      isLoading: true,
      isHeroReady: false,
      heroFailed: false,
      logoFailed: false,
    });

    resolveArtwork(request, { signal: controller.signal })
      .then(async (resolved) => {
        if (controller.signal.aborted || requestIdRef.current !== requestId) return;
        const heroCandidate = resolved.heroUrl;
        const heroPreloaded = heroCandidate
          ? await preloadImage(heroCandidate, controller.signal)
          : false;
        if (controller.signal.aborted || requestIdRef.current !== requestId) return;
        setState({
          selectionKey,
          heroUrl: heroPreloaded ? heroCandidate : null,
          posterUrl: resolved.posterUrl,
          logoUrl: resolved.logoUrl,
          logoAspectRatio: resolved.logoAspectRatio,
          resolvedSeasonNumber: resolved.resolvedSeasonNumber,
          tmdbId: resolved.tmdbId,
          isLoading: false,
          isHeroReady: heroPreloaded,
          heroFailed: Boolean(heroCandidate && !heroPreloaded),
          logoFailed: false,
          detail: resolved.detail,
        });
      })
      .catch(() => {
        if (controller.signal.aborted || requestIdRef.current !== requestId) return;
        setState({
          selectionKey,
          heroUrl: null,
          posterUrl: null,
          logoUrl: null,
          logoAspectRatio: getTargetLogoAspect(request.selectedMediaType),
          isLoading: false,
          isHeroReady: false,
          heroFailed: false,
          logoFailed: false,
        });
      });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableDepKey]);

  const isCurrent = state.selectionKey === selectionKey;
  return {
    selectionKey,
    heroUrl: isCurrent && !state.heroFailed ? state.heroUrl : null,
    posterUrl: isCurrent ? state.posterUrl : null,
    logoUrl: isCurrent && !state.logoFailed ? state.logoUrl : null,
    detail: isCurrent ? state.detail : undefined,
    logoAspectRatio: isCurrent ? state.logoAspectRatio : targetLogoAspect,
    resolvedSeasonNumber: isCurrent ? state.resolvedSeasonNumber : undefined,
    tmdbId: isCurrent ? state.tmdbId : undefined,
    isLoading: !isCurrent || state.isLoading,
    isHeroReady: isCurrent && state.isHeroReady && !state.heroFailed,
    reportHeroError: () => {
      setState((prev) =>
        prev.selectionKey === selectionKey ? { ...prev, heroFailed: true, isHeroReady: false } : prev
      );
    },
    reportLogoError: () => {
      setState((prev) =>
        prev.selectionKey === selectionKey ? { ...prev, logoFailed: true } : prev
      );
    },
  };
}
