import test from 'node:test';
import assert from 'node:assert/strict';
import type { AnimeEntry } from '../types/anime';
import {
  buildAniListHeroDeck,
  buildHomeCarouselCollections,
  HOME_HERO_FEED_REFRESH_INTERVAL_MS,
  HOME_HERO_ROTATION_INTERVAL_MS,
  deriveSpotlightCallout,
  formatContinueCardEpisodeLabel,
  formatHomeHeroMeta,
} from './homeCarousels';

function makeAnime(id: string, overrides: Partial<AnimeEntry> = {}): AnimeEntry {
  return {
    id,
    title: `Anime ${id}`,
    mediaFormat: 'TV',
    genre: 'Action',
    genres: ['Action', 'Comedy'],
    categoryLabel: 'TV Show · Action',
    releaseYear: '2025',
    rating: 'TV-14',
    studio: 'Studio',
    regionOfOrigin: 'Japan',
    badges: ['HD'],
    synopsis: 'Synopsis text',
    artTheme: {
      from: '#000',
      via: '#111',
      to: '#000',
      accent: '#0A84FF',
      motif: 'aurora',
    },
    seasons: [{ seasonNumber: 1, label: 'Season 1', episodes: [] }],
    relatedIds: [],
    cast: [],
    ...overrides,
  };
}

test('buildHomeCarouselCollections groups and deduplicates genre carousels cleanly', () => {
  const items = [
    makeAnime('1', { genres: ['Action', 'Fantasy'], genre: 'Action' }),
    makeAnime('2', { genres: ['Comedy', 'Romance'], genre: 'Comedy', status: 'RELEASING' }),
    makeAnime('3', { genres: ['Drama', 'Sci-Fi'], genre: 'Drama', mediaFormat: 'MOVIE' }),
    makeAnime('4', { genres: ['Comedy', 'Action'], genre: 'Comedy' }),
  ];

  const collections = buildHomeCarouselCollections({
    trending: items,
    moviesPool: [items[2], items[2]],
    genrePools: {
      Comedy: [items[1], items[3]],
    },
  });

  assert.equal(collections.top10.length, 4);
  assert.equal(collections.tvShows.some((a) => a.mediaFormat === 'MOVIE'), false);
  assert.deepEqual(
    collections.movies.map((m) => m.id),
    ['3']
  );
  assert.deepEqual(
    collections.comedySpotlights.map((c) => c.id),
    ['2', '4']
  );
  assert.equal(collections.fantasy[0]?.id, '1');
  assert.equal(collections.drama[0]?.id, '3');
  assert.equal(collections.sciFi[0]?.id, '3');
});

test('deriveSpotlightCallout builds Apple TV style spotlight kicker, meta, and rank callout', () => {
  const airingComedy = makeAnime('c1', {
    mediaFormat: 'TV',
    genres: ['Comedy', 'Drama'],
    status: 'RELEASING',
    averageScore: 88,
  });

  const first = deriveSpotlightCallout(airingComedy, 0, 'Comedy');
  assert.equal(first.kicker, 'New Season');
  assert.equal(first.metaLine, 'TV Show · Comedy · Drama');
  assert.equal(first.callout, '#1 Comedy Anime');

  const fourth = deriveSpotlightCallout(
    makeAnime('c4', { mediaFormat: 'MOVIE', genres: ['Comedy'], averageScore: 91 }),
    3,
    'Comedy'
  );
  assert.equal(fourth.metaLine, 'Movie · Comedy');
  assert.equal(fourth.callout, '91% Viewer Score');
});

test('formatHomeHeroMeta and formatContinueCardEpisodeLabel format compact Apple TV strings', () => {
  const hero = formatHomeHeroMeta({
    mediaFormat: 'TV',
    genres: ['Anime', 'Action', 'Drama'],
    rating: 'TV-MA',
  });
  assert.equal(hero.genreLine, 'Series · Anime · Action');
  assert.equal(hero.ratingLabel, 'TV-MA');

  assert.equal(
    formatContinueCardEpisodeLabel({
      season: 1,
      episodeNumber: 13,
      duration: 2040,
      currentTime: 0,
    }),
    'S1, E13 · 34m'
  );
  assert.equal(
    formatContinueCardEpisodeLabel({ season: 2, episodeNumber: 4 }, 24),
    'S2, E4 · 24m'
  );
});

test('buildAniListHeroDeck uses only fresh feed entries, deduplicates, and prioritizes widescreen art', () => {
  const bannerTitle = makeAnime('live-banner', { bannerImage: 'https://anilist.example/banner.jpg' });
  const heroTitle = makeAnime('live-hero', { heroUrl: 'https://anilist.example/hero.jpg' });
  const posterTitle = makeAnime('live-poster', { posterUrl: 'https://anilist.example/poster.jpg' });
  const oldCatalogTitle = makeAnime('old-catalog-title', { bannerImage: 'https://old.example/banner.jpg' });

  const deck = buildAniListHeroDeck([
    posterTitle,
    heroTitle,
    bannerTitle,
    heroTitle,
  ], 3);

  assert.deepEqual(deck.map((item) => item.id), ['live-banner', 'live-hero', 'live-poster']);
  assert.equal(deck.some((item) => item.id === oldCatalogTitle.id), false);
  assert.equal(HOME_HERO_ROTATION_INTERVAL_MS, 5_000);
  assert.equal(HOME_HERO_FEED_REFRESH_INTERVAL_MS, 5 * 60_000);
});

test('buildAniListHeroDeck returns no stale fallback titles for an empty live feed', () => {
  assert.deepEqual(buildAniListHeroDeck([]), []);
});
