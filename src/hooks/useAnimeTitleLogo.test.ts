import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnimeEntry } from '../types/anime';
import { resolveAnimeTitleLogo } from './useAnimeTitleLogo';

function anime(overrides: Partial<AnimeEntry>): AnimeEntry {
  return {
    id: '14813',
    title: 'The Apothecary Diaries',
    genre: 'Drama',
    genres: ['Drama'],
    categoryLabel: 'Anime',
    releaseYear: '2023',
    rating: 'TV-14',
    studio: 'TOHO animation',
    regionOfOrigin: 'Japan',
    badges: [],
    synopsis: '',
    ...overrides,
  };
}

test('keeps the existing title artwork ahead of a fuzzy external match', () => {
  assert.equal(
    resolveAnimeTitleLogo(
      anime({ logoUrl: 'https://assets.example/apothecary-diaries-original-logo.png' }),
      'https://image.tmdb.org/t/p/original/unrelated-logo.png'
    ),
    'https://assets.example/apothecary-diaries-original-logo.png'
  );
});

test('rejects poster images as title art and falls back to the resolved logo', () => {
  const posterUrl = 'https://assets.example/apothecary-diaries-poster.jpg';
  assert.equal(
    resolveAnimeTitleLogo(
      anime({ logoUrl: posterUrl, posterUrl }),
      'https://image.tmdb.org/t/p/original/apothecary-logo.png'
    ),
    'https://image.tmdb.org/t/p/original/apothecary-logo.png'
  );
});

test('returns no title art when neither source supplies a valid logo', () => {
  assert.equal(resolveAnimeTitleLogo(anime({}), null), null);
});
