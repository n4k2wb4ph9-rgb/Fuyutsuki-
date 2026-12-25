import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  ARTWORK_CACHE_VERSION,
  MOVIE_LOGO_TARGET_ASPECT,
  TV_LOGO_TARGET_ASPECT,
  buildArtworkCacheKey,
  buildSelectionKey,
  buildHeroCrossfadeKey,
  buildLogoCrossfadeKey,
  clearArtworkResolverCache,
  getTargetLogoAspect,
  isCurrentArtworkCacheKey,
  normalizeMediaType,
  preloadImage,
  purgeLegacyArtworkCache,
  resolveArtwork,
  resolveCardThumbnailUrl,
  resolveSeasonFallbackArtwork,
} from './artworkResolver';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearArtworkResolverCache();
});

test('builds AniList-ID keyed v6 v7 cache keys with seasonNumber and artworkType', () => {
  assert.equal(
    buildArtworkCacheKey({ mediaType: 'tv', tmdbId: 65930, anilistId: 21459, seasonNumber: 6, artworkType: 'hero' }),
    'artwork_v7_tv_al-21459_s6_hero'
  );
  assert.equal(
    buildArtworkCacheKey({ mediaType: 'tv', tmdbId: 65930, anilistId: 21459, seasonNumber: 0, artworkType: 'logo' }),
    'artwork_v7_tv_al-21459_s0_logo'
  );
  assert.equal(
    buildArtworkCacheKey({ mediaType: 'movie', tmdbId: 378064, anilistId: 378064, seasonNumber: null, artworkType: 'poster' }),
    'artwork_v7_movie_al-378064_show_poster'
  );
  assert.equal(isCurrentArtworkCacheKey(`${ARTWORK_CACHE_VERSION}tv_1_s1_hero`), true);
  assert.equal(isCurrentArtworkCacheKey('legacy_tv_1_s1_hero'), false);
});

test('normalizes media types and exposes target logo aspect ratios', () => {
  assert.equal(normalizeMediaType('MOVIE'), 'movie');
  assert.equal(normalizeMediaType('FILM'), 'movie');
  assert.equal(normalizeMediaType('TV'), 'tv');
  assert.equal(normalizeMediaType('SPECIAL'), 'tv');
  assert.equal(normalizeMediaType('OVA'), 'tv');
  assert.equal(getTargetLogoAspect('tv'), TV_LOGO_TARGET_ASPECT);
  assert.equal(getTargetLogoAspect('movie'), MOVIE_LOGO_TARGET_ASPECT);
});

test('season selection identity changes for a distinct AniList entry or season', () => {
  const base = { selectedAnimeId: '21459', selectedSeasonNumber: 1, selectedMediaType: 'tv' as const };
  assert.equal(buildSelectionKey(base), 'tv:21459:1');
  assert.notEqual(buildSelectionKey(base), buildSelectionKey({ ...base, selectedAnimeId: '21460' }));
  assert.notEqual(buildSelectionKey(base), buildSelectionKey({ ...base, selectedSeasonNumber: 2 }));
});

test('preloadImage abort resolves false for a stale season image', async () => {
  const originalImage = globalThis.Image;
  class PendingImage {
    onload: ((event: Event) => void) | null = null;
    onerror: ((event: Event | string) => void) | null = null;
    naturalWidth = 0;
    naturalHeight = 0;
    referrerPolicy = '';
    set src(_value: string) {}
  }
  globalThis.Image = PendingImage as unknown as typeof Image;
  try {
    const controller = new AbortController();
    const pending = preloadImage('https://image.example/season-1.jpg', controller.signal);
    controller.abort();
    assert.equal(await pending, false);
  } finally {
    globalThis.Image = originalImage;
  }
});

test('builds stable crossfade keys per anilistId, seasonNumber, and artwork URL', () => {
  assert.equal(
    buildLogoCrossfadeKey(21459, 6, 'https://image.tmdb.org/t/p/original/s6-logo.png'),
    '21459-6-https://image.tmdb.org/t/p/original/s6-logo.png'
  );
  assert.equal(buildLogoCrossfadeKey(21459, 0, null), '21459-0-text');
  assert.equal(
    buildHeroCrossfadeKey(21459, 0, 'https://image.tmdb.org/t/p/original/special.jpg'),
    '21459-0-https://image.tmdb.org/t/p/original/special.jpg'
  );
});

test('resolveSeasonFallbackArtwork never borrows Season 1 artwork for Seasons 6-8 or Specials', () => {
  const s6 = resolveSeasonFallbackArtwork({
    seasonNumber: 6,
    baseBanner: 'https://anilist.co/s1-banner.jpg',
    basePoster: 'https://anilist.co/s1-poster.jpg',
    baseLogo: 'https://tmdb.org/s1-logo.png',
  });
  assert.equal(s6.heroUrl, undefined);
  assert.equal(s6.posterUrl, undefined);
  assert.equal(s6.logoUrl, undefined);

  const specials = resolveSeasonFallbackArtwork({
    seasonNumber: 0,
    isSpecials: true,
    seasonBanner: 'https://anilist.co/special-banner.jpg',
    seasonPoster: 'https://anilist.co/special-poster.jpg',
    seasonLogo: 'https://tmdb.org/s1-logo.png',
    baseBanner: 'https://anilist.co/s1-banner.jpg',
    basePoster: 'https://anilist.co/s1-poster.jpg',
    baseLogo: 'https://tmdb.org/s1-logo.png',
  });
  assert.equal(specials.heroUrl, 'https://anilist.co/special-banner.jpg');
  assert.equal(specials.posterUrl, 'https://anilist.co/special-poster.jpg');
  assert.equal(specials.logoUrl, undefined);

  const s1 = resolveSeasonFallbackArtwork({
    seasonNumber: 1,
    baseBanner: 'https://anilist.co/s1-banner.jpg',
    basePoster: 'https://anilist.co/s1-poster.jpg',
    baseLogo: 'https://tmdb.org/s1-logo.png',
  });
  assert.equal(s1.heroUrl, 'https://anilist.co/s1-banner.jpg');
  assert.equal(s1.posterUrl, 'https://anilist.co/s1-poster.jpg');
  assert.equal(s1.logoUrl, 'https://tmdb.org/s1-logo.png');
});

test('resolveCardThumbnailUrl keeps AniList cover art ahead of TMDB posters', () => {
  assert.equal(
    resolveCardThumbnailUrl({
      anilistPoster: 'https://s4.anilist.co/cover.jpg',
      posterUrl: 'https://image.tmdb.org/t/p/original/hero.jpg',
    }),
    'https://s4.anilist.co/cover.jpg'
  );
  assert.equal(
    resolveCardThumbnailUrl({
      posterUrl: 'https://image.tmdb.org/t/p/original/hero.jpg',
      anikuraPoster: 'https://www.anikura.club/poster.jpg',
    }),
    'https://www.anikura.club/poster.jpg'
  );
});

test('purgeLegacyArtworkCache removes legacy artwork entries while preserving v7 keys', () => {
  const store = new Map<string, string>([
    ['fuyu_artwork:v2_tv_1_s1_hero', '{"value":{},"expiresAt":9999999999999}'],
    ['fuyu_artwork:v3_tv_1_s1_hero', '{"value":{},"expiresAt":9999999999999}'],
    ['fuyu_artwork:v5_tv_1_s1_hero', '{"value":{},"expiresAt":9999999999999}'],
    ['fuyu_artwork:v6_tv_al-1_s1_hero', '{"value":{},"expiresAt":9999999999999}'],
    ['fuyu_artwork:artwork_v7_tv_al-1_s1_hero', '{"value":{},"expiresAt":9999999999999}'],
    ['artwork_cache_v2', '{}'],
    ['artwork_cache_stale', '{}'],
    ['tmdb_hero_cache_v1', '{}'],
    ['tmdb_hero_cache_old', '{}'],
    ['tmdb_logo_cache_v3', '{}'],
    ['fuyu_artwork:legacy_tv_1_s1_hero', '{}'],
    ['anikura_cache:old', '{}'],
    ['user_preference', 'dark'],
  ]);
  const fakeStorage = {
    get length() {
      return store.size;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    getItem(k: string) {
      return store.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      store.set(k, v);
    },
    removeItem(k: string) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  } as Storage;

  const removed = purgeLegacyArtworkCache(fakeStorage);
  assert.equal(removed, 11);
  assert.equal(store.has('fuyu_artwork:v6_tv_al-1_s1_hero'), false);
  assert.equal(store.has('fuyu_artwork:artwork_v7_tv_al-1_s1_hero'), true);
  assert.equal(store.has('fuyu_artwork:v2_tv_1_s1_hero'), false);
  assert.equal(store.has('fuyu_artwork:v3_tv_1_s1_hero'), false);
  assert.equal(store.has('user_preference'), true);
  assert.equal(store.has('fuyu_artwork:legacy_tv_1_s1_hero'), false);
  assert.equal(store.has('anikura_cache:old'), false);
});

test('resolveArtwork caches by AniList ID and season and never reuses S1 for S6', async () => {
  let calls = 0;
  globalThis.fetch = (async (input: string | URL | Request) => {
    calls++;
    const url = new URL(String(input), 'http://localhost:3000');
    const season = url.searchParams.get('seasonNumber');
    if (season === '6') {
      return new Response(JSON.stringify({ ok: false, reason: 'no_poster' }), { status: 200 });
    }
    return new Response(JSON.stringify({
      ok: true,
      source: 'tmdb',
      tmdbId: 65930,
      mediaType: 'tv',
      posterUrl: 'https://image.tmdb.org/t/p/original/s1.jpg',
      heroUrl: 'https://image.tmdb.org/t/p/original/s1.jpg',
      logoUrl: 'https://image.tmdb.org/t/p/original/s1-logo.png',
      logoWidth: 716,
      logoHeight: 301,
      resolvedSeasonNumber: 1,
    }), { status: 200 });
  }) as typeof fetch;

  const s1First = await resolveArtwork({
    selectedAnimeId: '21459',
    selectedSeasonNumber: 1,
    selectedMediaType: 'tv',
    tmdbId: 65930,
    title: 'My Hero Academia',
  });
  const s1Second = await resolveArtwork({
    selectedAnimeId: '21459',
    selectedSeasonNumber: 1,
    selectedMediaType: 'tv',
    tmdbId: 65930,
    title: 'My Hero Academia',
  });
  const s6 = await resolveArtwork({
    selectedAnimeId: '139630',
    selectedSeasonNumber: 6,
    selectedMediaType: 'tv',
    tmdbId: 65930,
    title: 'My Hero Academia Season 6',
  });

  assert.equal(calls, 2);
  assert.equal(s1First.heroUrl, 'https://image.tmdb.org/t/p/original/s1.jpg');
  assert.equal(s1Second.cached, true);
  assert.equal(s6.ok, false);
  assert.equal(s6.heroUrl, null);
  assert.equal(s6.logoUrl, null);
});


test('already-aborted season resolutions never start a TMDB request', async () => {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    throw new Error('An aborted request must not start');
  }) as typeof fetch;
  const controller = new AbortController();
  controller.abort();
  const result = await resolveArtwork({
    selectedAnimeId: '21459',
    anilistId: 21459,
    selectedSeasonNumber: 2,
    selectedMediaType: 'tv',
  }, { signal: controller.signal });
  assert.equal(calls, 0);
  assert.equal(result.heroUrl, null);
});

test('unreleased entries never issue TMDB artwork requests', async () => {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    throw new Error('TMDB should not be called for unreleased media');
  }) as typeof fetch;
  const result = await resolveArtwork({
    selectedAnimeId: '209827',
    anilistId: 209827,
    selectedSeasonNumber: 4,
    selectedMediaType: 'tv',
    isUnreleased: true,
  });
  assert.equal(calls, 0);
  assert.equal(result.heroUrl, null);
  assert.equal(result.logoUrl, null);
  assert.equal(result.source, 'none');
});
