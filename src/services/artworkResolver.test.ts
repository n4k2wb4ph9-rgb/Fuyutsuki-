import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  ARTWORK_CACHE_VERSION,
  MOVIE_LOGO_TARGET_ASPECT,
  TV_LOGO_TARGET_ASPECT,
  buildArtworkCacheKey,
  buildHeroCrossfadeKey,
  buildLogoCrossfadeKey,
  clearArtworkResolverCache,
  getTargetLogoAspect,
  isCurrentArtworkCacheKey,
  isWideArtworkDimensions,
  normalizeMediaType,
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

test('builds v5 cache keys with mediaType, tmdbId, seasonNumber, and artworkType', () => {
  assert.equal(
    buildArtworkCacheKey({ mediaType: 'tv', tmdbId: 65930, seasonNumber: 6, artworkType: 'hero' }),
    'v5_tv_65930_s6_hero'
  );
  assert.equal(
    buildArtworkCacheKey({ mediaType: 'tv', tmdbId: 65930, seasonNumber: 0, artworkType: 'logo' }),
    'v5_tv_65930_s0_logo'
  );
  assert.equal(
    buildArtworkCacheKey({ mediaType: 'movie', tmdbId: 378064, seasonNumber: null, artworkType: 'poster' }),
    'v5_movie_378064_show_poster'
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

test('strict full-bleed artwork accepts landscape images and rejects portrait posters', () => {
  assert.equal(isWideArtworkDimensions(1920, 1080), true);
  assert.equal(isWideArtworkDimensions(1600, 1200), true);
  assert.equal(isWideArtworkDimensions(2000, 3000), false);
  assert.equal(isWideArtworkDimensions(1000, 1000), false);
  assert.equal(isWideArtworkDimensions(0, 1000), false);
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

test('resolveSeasonFallbackArtwork keeps backgrounds season-specific and falls back to original title art', () => {
  const s6 = resolveSeasonFallbackArtwork({
    seasonNumber: 6,
    baseBanner: 'https://anilist.co/s1-banner.jpg',
    basePoster: 'https://anilist.co/s1-poster.jpg',
    baseLogo: 'https://tmdb.org/s1-logo.png',
  });
  assert.equal(s6.heroUrl, undefined);
  assert.equal(s6.posterUrl, undefined);
  assert.equal(s6.logoUrl, 'https://tmdb.org/s1-logo.png');

  const specials = resolveSeasonFallbackArtwork({
    seasonNumber: 0,
    isSpecials: true,
    seasonBanner: 'https://anilist.co/special-banner.jpg',
    seasonPoster: 'https://anilist.co/special-poster.jpg',
    baseBanner: 'https://anilist.co/s1-banner.jpg',
    basePoster: 'https://anilist.co/s1-poster.jpg',
    baseLogo: 'https://tmdb.org/s1-logo.png',
  });
  assert.equal(specials.heroUrl, 'https://anilist.co/special-banner.jpg');
  assert.equal(specials.posterUrl, 'https://anilist.co/special-poster.jpg');
  assert.equal(specials.logoUrl, 'https://tmdb.org/s1-logo.png');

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

test('resolveCardThumbnailUrl prefers TMDB posters, then AniList covers, over provider imports', () => {
  assert.equal(
    resolveCardThumbnailUrl({
      anilistPoster: 'https://s4.anilist.co/cover.jpg',
      posterUrl: 'https://www.anikura.club/imported-blue-box.jpg',
      anikuraPoster: 'https://www.anikura.club/imported-blue-box.jpg',
    }),
    'https://s4.anilist.co/cover.jpg'
  );
  assert.equal(
    resolveCardThumbnailUrl({
      posterUrl: 'https://image.tmdb.org/t/p/original/black-clover-no-language.jpg',
      anilistPoster: 'https://s4.anilist.co/black-clover-cover.jpg',
      anikuraPoster: 'https://www.anikura.club/black-clover-poster.jpg',
    }),
    'https://image.tmdb.org/t/p/original/black-clover-no-language.jpg'
  );
  assert.equal(
    resolveCardThumbnailUrl({
      posterUrl: 'https://image.tmdb.org/t/p/original/fallback.jpg',
      bannerImage: 'https://cdn.example/banner.jpg',
    }),
    'https://image.tmdb.org/t/p/original/fallback.jpg'
  );
  assert.equal(
    resolveCardThumbnailUrl({
      preferredPosterUrl: 'https://cdn.example/season-2-poster.jpg',
      anilistPoster: 'https://s4.anilist.co/season-1-cover.jpg',
    }),
    'https://cdn.example/season-2-poster.jpg'
  );
});

test('purgeLegacyArtworkCache removes old cache entries while preserving current v5 keys', () => {
  const store = new Map<string, string>([
    ['fuyu_artwork:v2_tv_1_s1_hero', '{"value":{},"expiresAt":9999999999999}'],
    ['fuyu_artwork:v3_tv_1_s1_hero', '{"value":{},"expiresAt":9999999999999}'],
    ['fuyu_artwork:v5_tv_1_s1_hero', '{"value":{},"expiresAt":9999999999999}'],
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
  assert.equal(removed, 9);
  assert.equal(store.has('fuyu_artwork:v5_tv_1_s1_hero'), true);
  assert.equal(store.has('fuyu_artwork:v2_tv_1_s1_hero'), false);
  assert.equal(store.has('fuyu_artwork:v3_tv_1_s1_hero'), false);
  assert.equal(store.has('user_preference'), true);
  assert.equal(store.has('fuyu_artwork:legacy_tv_1_s1_hero'), false);
  assert.equal(store.has('anikura_cache:old'), false);
});

test('resolveArtwork caches per mediaType/tmdbId/season and never reuses S1 for S6', async () => {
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
