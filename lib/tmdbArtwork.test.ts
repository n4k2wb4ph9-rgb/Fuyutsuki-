import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAnimeTitleForSearch,
  pickBestTmdbSearchMatch,
  selectBestBackdrop,
  selectBestLogo,
  selectOptimalSizeBucket,
  type TmdbImageItem,
} from './tmdbArtwork';

test('selectOptimalSizeBucket selects preferred bucket from TMDB configuration list', () => {
  assert.equal(
    selectOptimalSizeBucket(['w92', 'w185', 'w300', 'w500', 'original'], ['w500', 'w300'], 'original'),
    'w500'
  );
  assert.equal(
    selectOptimalSizeBucket(['w300', 'w780', 'w1280', 'original'], ['w1280', 'original'], 'original'),
    'w1280'
  );
  assert.equal(selectOptimalSizeBucket([], ['w500'], 'original'), 'original');
});

test('selectBestLogo prefers en over null over other languages, then vote_average and width', () => {
  const logos: TmdbImageItem[] = [
    {
      file_path: '/jp-high.png',
      iso_639_1: 'ja',
      width: 1400,
      height: 500,
      vote_average: 9.0,
      aspect_ratio: 2.8,
    },
    {
      file_path: '/textless.png',
      iso_639_1: null,
      width: 1200,
      height: 400,
      vote_average: 8.5,
      aspect_ratio: 3.0,
    },
    {
      file_path: '/en-low.png',
      iso_639_1: 'en',
      width: 800,
      height: 300,
      vote_average: 5.2,
      aspect_ratio: 2.66,
    },
    {
      file_path: '/en-best.png',
      iso_639_1: 'en',
      width: 1000,
      height: 350,
      vote_average: 8.1,
      aspect_ratio: 2.85,
    },
  ];

  assert.equal(selectBestLogo(logos)?.file_path, '/en-best.png');

  // Falls back to null (textless) if no English logo exists
  assert.equal(
    selectBestLogo(logos.filter((l) => l.iso_639_1 !== 'en'))?.file_path,
    '/textless.png'
  );

  // Uses width tie-breaker when iso_639_1 and vote_average match
  const tiedLogos: TmdbImageItem[] = [
    {
      file_path: '/small.png',
      iso_639_1: 'en',
      width: 600,
      height: 200,
      vote_average: 7.0,
      aspect_ratio: 3.0,
    },
    {
      file_path: '/wide.png',
      iso_639_1: 'en',
      width: 1200,
      height: 400,
      vote_average: 7.0,
      aspect_ratio: 3.0,
    },
  ];
  assert.equal(selectBestLogo(tiedLogos)?.file_path, '/wide.png');
  assert.equal(selectBestLogo([]), null);
});

test('selectBestBackdrop prefers textless (null) wide backdrops and falls back to defaultPath', () => {
  const backdrops: TmdbImageItem[] = [
    {
      file_path: '/en-titled.jpg',
      iso_639_1: 'en',
      width: 1920,
      height: 1080,
      vote_average: 9.5,
      aspect_ratio: 1.778,
    },
    {
      file_path: '/textless-4k.jpg',
      iso_639_1: null,
      width: 3840,
      height: 2160,
      vote_average: 8.2,
      aspect_ratio: 1.778,
    },
  ];

  assert.equal(selectBestBackdrop(backdrops, '/default.jpg'), '/textless-4k.jpg');
  assert.equal(selectBestBackdrop([], '/default.jpg'), '/default.jpg');
  assert.equal(selectBestBackdrop([], null), null);
});

test('normalizeAnimeTitleForSearch strips season and part suffixes cleanly', () => {
  assert.equal(normalizeAnimeTitleForSearch('Solo Leveling Season 2'), 'Solo Leveling');
  assert.equal(
    normalizeAnimeTitleForSearch('Demon Slayer (TV) 2nd Season [HD]'),
    'Demon Slayer'
  );
});

test('pickBestTmdbSearchMatch prefers Animation genre and matching media format', () => {
  const match = pickBestTmdbSearchMatch(
    [
      {
        id: 101,
        media_type: 'movie',
        title: 'Solo Leveling Documentary',
        release_date: '2024-01-01',
        genre_ids: [99],
        popularity: 40,
      },
      {
        id: 202,
        media_type: 'tv',
        name: 'Solo Leveling',
        first_air_date: '2024-01-07',
        genre_ids: [16, 10759, 10765],
        popularity: 180,
      },
    ],
    { title: 'Solo Leveling', year: '2024', mediaFormat: 'TV' }
  );

  assert.deepEqual(match, { id: 202, mediaType: 'tv' });
});
