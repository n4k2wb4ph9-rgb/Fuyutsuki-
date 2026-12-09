import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AnimeEntry } from '../data/mockData';
import {
  buildContinueWatchingListItems,
  formatContinueWatchingRowSubtitle,
  formatRemainingUpperLabel,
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
    title: 'Black Clover',
    genre: 'Action',
    genres: ['Action', 'Fantasy'],
    categoryLabel: 'TV Show • Action',
    releaseYear: '2017',
    mediaFormat: 'TV',
    totalEpisodes: 170,
    episodeDurationMinutes: 24,
    rating: 'TV-14',
    studio: 'Pierrot',
    regionOfOrigin: 'Japan',
    badges: ['HD'],
    synopsis: 'Magic Knights.',
    posterUrl: 'https://example.com/bc-poster.jpg',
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
];

describe('continueWatchingData formatting and queue building', () => {
  it('formats remaining minutes in Apple TV uppercase H M LEFT / M LEFT style', () => {
    assert.equal(formatRemainingUpperLabel(64), '1H 4M LEFT');
    assert.equal(formatRemainingUpperLabel(120), '2H LEFT');
    assert.equal(formatRemainingUpperLabel(55), '55M LEFT');
    assert.equal(formatRemainingUpperLabel(1), '1M LEFT');
  });

  it('formats series, movies, and next-up rows cleanly', () => {
    assert.equal(
      formatContinueWatchingRowSubtitle({
        season: 1,
        episodeNumber: 22,
        isMovie: false,
        isStarted: true,
        remainingMinutes: 23,
      }),
      'CONTINUE · S1, E22 · 23M LEFT'
    );
    assert.equal(
      formatContinueWatchingRowSubtitle({
        season: 1,
        episodeNumber: 1,
        isMovie: true,
        isStarted: true,
        remainingMinutes: 55,
      }),
      'CONTINUE · 55M LEFT'
    );
    assert.equal(
      formatContinueWatchingRowSubtitle({
        season: 1,
        episodeNumber: 2,
        isMovie: false,
        isStarted: false,
        remainingMinutes: 24,
      }),
      'NEXT · S1, E2'
    );
  });

  it('builds deduplicated Continue Watching rows followed by Next Up queue items', () => {
    const rows = buildContinueWatchingListItems({
      watchHistory: [
        {
          animeId: '21519',
          season: 1,
          episodeNumber: 1,
          title: 'Your Name.',
          episodeTitle: 'Your Name.',
          currentTime: 51 * 60,
          duration: 106 * 60,
          progress: 48,
          watchedAt: 2000,
        },
      ],
      watchedEpisodes: {
        '21234:s1:e1': true,
      },
      libraryIds: ['21234'],
      catalogMap: {
        '21519': SAMPLE_ITEMS[0],
        '21234': SAMPLE_ITEMS[1],
      },
      trendingAnime: SAMPLE_ITEMS,
    });

    assert.equal(rows.length, 2);
    assert.equal(rows[0].title, 'Your Name.');
    assert.equal(rows[0].subtitle, 'CONTINUE · 55M LEFT');
    assert.equal(rows[0].isHistoryRecord, true);

    assert.equal(rows[1].title, 'Black Clover');
    assert.equal(rows[1].subtitle, 'NEXT · S1, E2');
    assert.equal(rows[1].isHistoryRecord, false);
  });
});
