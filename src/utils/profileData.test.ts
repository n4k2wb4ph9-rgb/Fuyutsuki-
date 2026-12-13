import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AnimeEntry } from '../data/mockData';
import {
  buildContinueWatchingBlocks,
  buildFavoriteGenres,
  buildFranchiseCollections,
  buildProfilePlaylists,
  buildProfileTrailers,
  buildSimilarTasteItems,
  computeProfileStats,
  deriveDynamicProfilePalette,
  mapAniListMediaNodeToEntry,
} from './profileData';

const SAMPLE_ANIME: AnimeEntry[] = [
  {
    id: '101',
    title: 'Frieren: Beyond Journey’s End',
    genre: 'Fantasy',
    genres: ['Fantasy', 'Adventure', 'Drama'],
    categoryLabel: 'TV Show • Fantasy',
    releaseYear: '2023',
    mediaFormat: 'TV',
    averageScore: 91,
    totalEpisodes: 28,
    rating: 'TV-14',
    studio: 'Madhouse',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB'],
    synopsis: 'A mage travels north.',
    posterUrl: 'https://example.com/frieren.jpg',
    bannerImage: 'https://example.com/frieren-banner.jpg',
    artTheme: {
      from: '#050A1F',
      via: '#0E1F47',
      to: '#000000',
      accent: '#0A84FF',
      motif: 'aurora',
    },
    seasons: [],
    trailers: [
      {
        id: 't-101',
        title: 'Frieren Official PV',
        thumbnailUrl: 'https://example.com/frieren-pv.jpg',
      },
    ],
    relatedIds: ['102'],
    relatedItems: [{ id: '102', title: 'Frieren Season 2' }],
  },
  {
    id: '102',
    title: 'Frieren Season 2',
    genre: 'Fantasy',
    genres: ['Fantasy', 'Drama'],
    categoryLabel: 'TV Show • Fantasy',
    releaseYear: '2026',
    mediaFormat: 'TV',
    averageScore: 89,
    totalEpisodes: 12,
    rating: 'TV-14',
    studio: 'Madhouse',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB'],
    synopsis: 'Continuation.',
    posterUrl: 'https://example.com/frieren2.jpg',
    artTheme: {
      from: '#050A1F',
      via: '#0E1F47',
      to: '#000000',
      accent: '#64D2FF',
      motif: 'aurora',
    },
    seasons: [],
  },
  {
    id: '205',
    title: 'Your Name.',
    genre: 'Romance',
    genres: ['Romance', 'Drama'],
    categoryLabel: 'Movie • Romance',
    releaseYear: '2016',
    mediaFormat: 'MOVIE',
    averageScore: 88,
    totalEpisodes: 1,
    rating: 'PG-13',
    studio: 'CoMix Wave Films',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB'],
    synopsis: 'Two strangers swap bodies.',
    posterUrl: 'https://example.com/yourname.jpg',
    artTheme: {
      from: '#120A1A',
      via: '#2A154A',
      to: '#000000',
      accent: '#BF5AF2',
      motif: 'prism',
    },
    seasons: [],
  },
];

describe('profileData pure helpers', () => {
  it('maps AniList favorites using extra-large artwork and the first main studio', () => {
    const favorite = mapAniListMediaNodeToEntry({
      id: 501,
      title: { english: 'Real Favorite', romaji: 'Real Favorite R', native: '本当の推し' },
      coverImage: {
        extraLarge: 'https://img.example/favorite-xl.jpg',
        large: 'https://img.example/favorite-large.jpg',
        color: '#456789',
      },
      episodes: 24,
      duration: 24,
      format: 'TV',
      seasonYear: 2024,
      studios: { nodes: [{ name: 'First Studio' }, { name: 'Second Studio' }] },
    });

    assert.ok(favorite);
    assert.equal(favorite.posterUrl, 'https://img.example/favorite-xl.jpg');
    assert.equal(favorite.studio, 'First Studio');
    assert.equal(favorite.totalEpisodes, 24);
    assert.equal(favorite.episodeDurationMinutes, 24);
  });

  it('computes accurate local anime watch stats and days watched', () => {
    const stats = computeProfileStats({
      watchStatusMap: { '101': 'completed', '205': 'completed', '102': 'watching' },
      watchedEpisodes: { '102:s1:e1': true, '102:s1:e2': true },
      watchHistory: [
        {
          animeId: '102',
          season: 1,
          episodeNumber: 3,
          title: 'Frieren Season 2',
          episodeTitle: 'Episode 3',
          currentTime: 600,
          duration: 1440,
          watchedAt: 1000,
        },
      ],
      favoriteIds: ['101', '205'],
      catalogMap: {
        '101': SAMPLE_ANIME[0],
        '102': SAMPLE_ANIME[1],
        '205': SAMPLE_ANIME[2],
      },
    });

    assert.equal(stats.completedCount, 2);
    assert.equal(stats.watchingCount, 1);
    assert.equal(stats.episodesWatched, 29);
    assert.equal(stats.favoritesCount, 2);
    assert.equal(stats.meanScore, 89);
    assert.ok(Number(stats.totalDaysWatched) > 0);
  });

  it('prefers external tracker stats when synced from AniList/MAL', () => {
    const stats = computeProfileStats({
      watchStatusMap: {},
      watchedEpisodes: {},
      watchHistory: [],
      favoriteIds: [],
      catalogMap: {},
      externalStats: {
        completedCount: 1204,
        watchingCount: 14,
        planToWatchCount: 42,
        episodesWatched: 14800,
        minutesWatched: 355200,
        meanScore: 84,
      },
    });

    assert.equal(stats.completedCount, 1204);
    assert.equal(stats.totalDaysWatched, '246.7');
    assert.equal(stats.meanScore, 84);
  });

  it('formats continue watching blocks from watchHistory with remaining time', () => {
    const blocks = buildContinueWatchingBlocks(
      [
        {
          animeId: '101',
          season: 1,
          episodeNumber: 12,
          title: 'Frieren',
          episodeTitle: 'A Real Hero',
          currentTime: 720,
          duration: 1440,
          watchedAt: 5000,
        },
      ],
      { '101': SAMPLE_ANIME[0] },
      SAMPLE_ANIME
    );

    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].episodeNumber, 12);
    assert.equal(blocks[0].progressPercent, 50);
    assert.equal(blocks[0].minutesLeftLabel, '12m left');
  });

  it('groups franchises and extracts unique trailers/genres/playlists/similar items', () => {
    const franchises = buildFranchiseCollections(SAMPLE_ANIME);
    assert.equal(franchises.length, 2);
    assert.equal(franchises[0].name, 'Frieren');

    const trailers = buildProfileTrailers(SAMPLE_ANIME);
    assert.equal(trailers.length, 3);
    assert.equal(trailers[0].title, 'Frieren Official PV');

    const genres = buildFavoriteGenres(SAMPLE_ANIME, SAMPLE_ANIME);
    assert.equal(genres[0].genre, 'Drama');
    assert.equal(genres[1].genre, 'Fantasy');

    const playlists = buildProfilePlaylists({
      favoriteEntries: [SAMPLE_ANIME[0]],
      watchingEntries: [SAMPLE_ANIME[1]],
      planEntries: [SAMPLE_ANIME[2]],
      fallbackPool: SAMPLE_ANIME,
    });
    assert.equal(playlists.length, 3);
    assert.equal(playlists[0].kicker, 'Essentials');

    const similar = buildSimilarTasteItems(SAMPLE_ANIME);
    assert.equal(similar.length, 8);

    const palette = deriveDynamicProfilePalette('#bf5af2');
    assert.equal(palette.accentHex, '#BF5AF2');
  });
});
