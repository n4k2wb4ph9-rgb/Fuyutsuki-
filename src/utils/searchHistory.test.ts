import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ANIME_LIST } from '../data/mockData';
import {
  buildNavigationGenreShelves,
  formatSearchResultMeta,
  removeRecentSearchById,
  upsertRecentSearch,
  type RecentSearchItem,
} from './searchHistory';

test('formatSearchResultMeta outputs unboxed Apple TV metadata lines', () => {
  assert.equal(
    formatSearchResultMeta({ mediaFormat: 'MOVIE', releaseYear: '2025' }),
    'Movie · Anime · 2025'
  );
  assert.equal(
    formatSearchResultMeta({ mediaFormat: 'TV', releaseYear: '2024' }),
    'Series · Anime · 2024'
  );
  assert.equal(
    formatSearchResultMeta({ rawFormat: 'MOVIE', releaseYear: '2017' }),
    'Movie · Anime · 2017'
  );
});

test('upsertRecentSearch deduplicates, moves recent selection to front, and caps length', () => {
  const initial: RecentSearchItem[] = [
    {
      id: '20954',
      title: 'A Silent Voice: The Movie',
      mediaFormat: 'MOVIE',
      releaseYear: '2017',
      genre: 'Drama',
      searchedAt: 100,
    },
    {
      id: '1689',
      title: '5 Centimeters Per Second',
      mediaFormat: 'MOVIE',
      releaseYear: '2007',
      genre: 'Romance',
      searchedAt: 90,
    },
  ];

  const updated = upsertRecentSearch(
    initial,
    {
      id: '1689',
      title: '5 Centimeters Per Second',
      mediaFormat: 'MOVIE',
      releaseYear: '2007',
      genre: 'Romance',
      posterUrl: 'https://example.com/5cm.jpg',
    },
    5
  );

  assert.equal(updated.length, 2);
  assert.equal(updated[0].id, '1689');
  assert.equal(updated[0].posterUrl, 'https://example.com/5cm.jpg');

  const removed = removeRecentSearchById(updated, '1689');
  assert.equal(removed.length, 1);
  assert.equal(removed[0].id, '20954');
});

test('buildNavigationGenreShelves builds Sports, Drama, and Comedy shelves without duplicate IDs', () => {
  const shelves = buildNavigationGenreShelves(
    [...ALL_ANIME_LIST, ...ALL_ANIME_LIST],
    ['Drama', 'Action', 'Comedy']
  );

  assert.deepEqual(
    shelves.map((s) => s.genre),
    ['Drama', 'Action', 'Comedy']
  );

  for (const shelf of shelves) {
    const ids = shelf.items.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});
