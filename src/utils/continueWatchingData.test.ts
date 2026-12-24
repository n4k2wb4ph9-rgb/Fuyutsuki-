import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AnimeEntry } from '../types/anime';
import {
  advanceOrCompleteWatchHistory,
  buildContinueWatchingListItems,
  deriveContinueWatchingItems,
  formatContinueCardLabel,
  formatContinueTimeLeft,
} from './continueWatchingData';

const SAMPLE_ITEMS: AnimeEntry[] = [
  {
    id: '21519',
    title: 'Your Name.',
    genre: 'Romance',
    genres: ['Romance', 'Drama'],
    categoryLabel: 'Movie • Romance',
    releaseYear: '2016',
    mediaFormat: 'MOVIE',
    totalEpisodes: 1,
    episodeDurationMinutes: 106,
    rating: 'PG-13',
    studio: 'CoMix Wave Films',
    regionOfOrigin: 'Japan',
    badges: ['HD'],
    synopsis: 'Two strangers.',
    bannerImage: 'https://example.com/yourname-banner.jpg',
    artTheme: {
      from: '#050A1F',
      via: '#0E1F47',
      to: '#000000',
      accent: '#0A84FF',
      motif: 'aurora',
    },
    seasons: [],
    relatedIds: [],
    cast: [],
  },
  {
    id: '21234',
    title: 'ERASED',
    genre: 'Mystery',
    genres: ['Mystery', 'Psychological'],
    categoryLabel: 'TV Show • Mystery',
    releaseYear: '2016',
    mediaFormat: 'TV',
    totalEpisodes: 12,
    episodeDurationMinutes: 25,
    rating: 'TV-14',
    studio: 'A-1 Pictures',
    regionOfOrigin: 'Japan',
    badges: ['HD'],
    synopsis: 'Revival.',
    bannerImage: 'https://example.com/erased-banner.jpg',
    logoUrl: 'https://example.com/erased-logo.png',
    artTheme: {
      from: '#1A0A0A',
      via: '#4A1515',
      to: '#000000',
      accent: '#FF453A',
      motif: 'blades',
    },
    seasons: [],
    relatedIds: [],
    cast: [],
  },
  {
    id: '154587',
    title: 'Frieren',
    genre: 'Fantasy',
    genres: ['Fantasy', 'Adventure'],
    categoryLabel: 'TV Show • Fantasy',
    releaseYear: '2023',
    mediaFormat: 'TV',
    totalEpisodes: 28,
    episodeDurationMinutes: 24,
    rating: 'TV-14',
    studio: 'Madhouse',
    regionOfOrigin: 'Japan',
    badges: ['HD'],
    synopsis: 'Journey.',
    heroUrl: 'https://example.com/frieren-hero.jpg',
    artTheme: {
      from: '#050A1F',
      via: '#0E1F47',
      to: '#000000',
      accent: '#0A84FF',
      motif: 'aurora',
    },
    seasons: [],
    relatedIds: [],
    cast: [],
  },
];

describe('continueWatchingData formatting and edge rules', () => {
  it('formats remaining seconds cleanly as <1m, {m}m, or {h}h {m}m', () => {
    assert.equal(formatContinueTimeLeft(42), '<1m');
    assert.equal(formatContinueTimeLeft(0), '<1m');
    assert.equal(formatContinueTimeLeft(60), '1m');
    assert.equal(formatContinueTimeLeft(25 * 60), '25m');
    assert.equal(formatContinueTimeLeft(64 * 60), '1h 4m');
    assert.equal(formatContinueTimeLeft(120 * 60), '2h');
  });

  it('formats TV and Movie card labels consistently', () => {
    assert.equal(
      formatContinueCardLabel({
        season: 1,
        episodeNumber: 4,
        isMovie: false,
        remainingSeconds: 25 * 60,
      }),
      'S1, E4 · 25m'
    );
    assert.equal(
      formatContinueCardLabel({
        season: 1,
        episodeNumber: 1,
        isMovie: true,
        remainingSeconds: 55 * 60,
      }),
      'Film · 55m'
    );
  });

  it('returns empty list without fake trending fillers when nothing has been watched', () => {
    const items = deriveContinueWatchingItems({
      watchHistory: [],
      catalogMap: { '21234': SAMPLE_ITEMS[1] },
      trendingAnime: SAMPLE_ITEMS,
    });
    assert.equal(items.length, 0);

    const rows = buildContinueWatchingListItems({
      watchHistory: [],
      catalogMap: { '21234': SAMPLE_ITEMS[1] },
      trendingAnime: SAMPLE_ITEMS,
    });
    assert.equal(rows.length, 0);
  });

  it('deduplicates multiple episodes per anime to newest watchedAt and sorts newest first', () => {
    const items = deriveContinueWatchingItems({
      watchHistory: [
        {
          animeId: '21234',
          season: 1,
          episodeNumber: 3,
          episodeTitle: 'Episode 3',
          currentTime: 600,
          duration: 1500,
          progress: 40,
          watchedAt: 1000,
        },
        {
          animeId: '21234',
          season: 1,
          episodeNumber: 4,
          episodeTitle: 'Episode 4',
          currentTime: 300,
          duration: 1500,
          progress: 20,
          watchedAt: 3000,
        },
        {
          animeId: '21519',
          season: 1,
          episodeNumber: 1,
          episodeTitle: 'Your Name.',
          currentTime: 51 * 60,
          duration: 106 * 60,
          progress: 48,
          watchedAt: 2000,
        },
      ],
      catalogMap: {
        '21519': SAMPLE_ITEMS[0],
        '21234': SAMPLE_ITEMS[1],
      },
      trendingAnime: SAMPLE_ITEMS,
    });

    assert.equal(items.length, 2);
    assert.equal(items[0].animeId, '21234');
    assert.equal(items[0].episodeNumber, 4);
    assert.equal(items[0].label, 'S1, E4 · 20m');
    assert.equal(items[0].progressPct, 20);
    assert.equal(items[0].logoUrl, 'https://example.com/erased-logo.png');

    assert.equal(items[1].animeId, '21519');
    assert.equal(items[1].label, 'Film · 55m');
    assert.equal(items[1].isMovie, true);
  });

  it('excludes episodes watched < 30s and <= 5% unless explicitly exited', () => {
    const items = deriveContinueWatchingItems({
      watchHistory: [
        {
          animeId: '21234',
          season: 1,
          episodeNumber: 1,
          episodeTitle: 'Episode 1',
          currentTime: 18,
          duration: 1500,
          progress: 1,
          watchedAt: 5000,
        },
        {
          animeId: '154587',
          season: 1,
          episodeNumber: 2,
          episodeTitle: 'Episode 2',
          currentTime: 20,
          duration: 1440,
          progress: 1,
          watchedAt: 4000,
          explicitExit: true,
        },
      ],
      catalogMap: {
        '21234': SAMPLE_ITEMS[1],
        '154587': SAMPLE_ITEMS[2],
      },
    });

    assert.equal(items.length, 1);
    assert.equal(items[0].animeId, '154587');
  });

  it('removes final episode or movie in last 60s and bumps non-final episode to next episode', () => {
    const items = deriveContinueWatchingItems({
      watchHistory: [
        {
          animeId: '21234',
          season: 1,
          episodeNumber: 12, // final episode (totalEpisodes = 12)
          episodeTitle: 'Episode 12',
          currentTime: 1460,
          duration: 1500, // 40s left <= 60s
          progress: 97,
          watchedAt: 6000,
        },
        {
          animeId: '21519', // movie
          season: 1,
          episodeNumber: 1,
          episodeTitle: 'Movie',
          currentTime: 6320,
          duration: 6360, // 40s left <= 60s
          progress: 99,
          watchedAt: 5500,
        },
        {
          animeId: '154587',
          season: 1,
          episodeNumber: 5, // non-final (totalEpisodes = 28)
          episodeTitle: 'Episode 5',
          currentTime: 1400,
          duration: 1440, // 40s left <= 60s
          progress: 97,
          watchedAt: 5000,
        },
      ],
      catalogMap: {
        '21519': SAMPLE_ITEMS[0],
        '21234': SAMPLE_ITEMS[1],
        '154587': SAMPLE_ITEMS[2],
      },
    });

    assert.equal(items.length, 1);
    assert.equal(items[0].animeId, '154587');
    assert.equal(items[0].episodeNumber, 6);
    assert.equal(items[0].progressPct, 0);
    assert.equal(items[0].resumeTime, undefined);
    assert.equal(items[0].label, 'S1, E6 · 24m');
  });

  it('advanceOrCompleteWatchHistory bumps TV episode with 0 progress and completes final/movie', () => {
    const nonFinal = advanceOrCompleteWatchHistory({
      history: [
        {
          animeId: '21234',
          season: 1,
          episodeNumber: 4,
          episodeTitle: 'Episode 4',
          currentTime: 600,
          duration: 1500,
          progress: 40,
          watchedAt: 1000,
        },
      ],
      animeId: '21234',
      season: 1,
      episodeNumber: 4,
      totalEpisodes: 12,
      isMovie: false,
      durationSeconds: 1500,
      now: 2000,
    });

    assert.equal(nonFinal.completed, false);
    assert.equal(nonFinal.nextEpisode, 5);
    assert.equal(nonFinal.nextHistory.length, 1);
    assert.equal(nonFinal.nextHistory[0].episodeNumber, 5);
    assert.equal(nonFinal.nextHistory[0].progress, 0);
    assert.equal(nonFinal.nextHistory[0].currentTime, 0);

    const movieRes = advanceOrCompleteWatchHistory({
      history: nonFinal.nextHistory,
      animeId: '21234',
      season: 1,
      episodeNumber: 12,
      totalEpisodes: 12,
      isMovie: false,
    });
    assert.equal(movieRes.completed, true);
    assert.equal(movieRes.nextHistory.length, 0);
  });
});
