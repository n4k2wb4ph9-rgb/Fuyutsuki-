import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPLE_TV_GENRE_CATEGORIES,
  findGenreCategory,
  deduplicateAnimeShelves,
  resolveGenreAmbientColor,
} from './genreData';
import { createFallbackAnimeEntry, type AnimeEntry } from '../data/mockData';

test('APPLE_TV_GENRE_CATEGORIES contains expected 3-column Apple TV grid categories', () => {
  assert.ok(APPLE_TV_GENRE_CATEGORIES.length >= 12);
  const slugs = APPLE_TV_GENRE_CATEGORIES.map((c) => c.slug);
  assert.ok(slugs.includes('action'));
  assert.ok(slugs.includes('romance'));
  assert.ok(slugs.includes('comedy'));
  assert.ok(slugs.includes('sci-fi'));
  assert.ok(slugs.includes('fantasy'));
  assert.ok(slugs.includes('drama'));
  assert.ok(slugs.includes('kids-family'));
  assert.ok(slugs.includes('horror'));

  for (const cat of APPLE_TV_GENRE_CATEGORIES) {
    assert.ok(cat.name.length > 0);
    assert.ok(cat.slug.length > 0);
    assert.ok(cat.gradientClass.includes('from-'));
    assert.match(cat.accentColor, /^#[\da-f]{6}$/i);
  }
});

test('findGenreCategory matches slugs and case-insensitively resolves genres', () => {
  const action = findGenreCategory('action');
  assert.equal(action.slug, 'action');
  assert.equal(action.name, 'Action');
  assert.equal(action.queryGenre, 'Action');

  const kidsFamily = findGenreCategory('kids-family');
  assert.equal(kidsFamily.slug, 'kids-family');
  assert.equal(kidsFamily.name, 'Kids & Family');

  const kidsFamilyByName = findGenreCategory('Kids & Family');
  assert.equal(kidsFamilyByName.slug, 'kids-family');

  const romance = findGenreCategory('ROMANCE');
  assert.equal(romance.slug, 'romance');

  const custom = findGenreCategory('cyberpunk');
  assert.equal(custom.name, 'Cyberpunk');
  assert.equal(custom.queryGenre, 'Cyberpunk');
});

test('genre ambient colors use artwork hues and retain a genre-specific fallback for every category', () => {
  const action = findGenreCategory('action');
  const drama = findGenreCategory('drama');

  assert.equal(resolveGenreAmbientColor(action, '#ABCDEF'), '#ABCDEF');
  assert.equal(resolveGenreAmbientColor(action, 'not-a-color'), action.accentColor);
  assert.equal(resolveGenreAmbientColor(drama), drama.accentColor);

  for (const category of APPLE_TV_GENRE_CATEGORIES) {
    assert.equal(resolveGenreAmbientColor(category), category.accentColor);
  }
});

test('deduplicateAnimeShelves separates anime between shelf1 and shelf2 without duplicates', () => {
  const a1 = { ...createFallbackAnimeEntry('1'), title: 'AOT' };
  const a2 = { ...createFallbackAnimeEntry('2'), title: 'JJK' };
  const a3 = { ...createFallbackAnimeEntry('3'), title: 'Chainsaw Man' };
  const a4 = { ...createFallbackAnimeEntry('4'), title: 'Demon Slayer' };
  const a5 = { ...createFallbackAnimeEntry('5'), title: 'Bleach' };

  const list1 = [a1, a2, a3];
  const list2 = [a2, a3, a4, a5];

  const { shelf1, shelf2 } = deduplicateAnimeShelves(list1, list2, 2, 2);

  assert.equal(shelf1.length, 2);
  assert.equal(shelf1[0].id, '1');
  assert.equal(shelf1[1].id, '2');

  assert.equal(shelf2.length, 2);
  // a2 was already in shelf1, so shelf2 should pick a3, a4, etc.
  assert.equal(shelf2[0].id, '3');
  assert.equal(shelf2[1].id, '4');

  // Verify no overlap between shelf1 and shelf2
  const shelf1Ids = new Set(shelf1.map((x) => x.id));
  for (const item of shelf2) {
    assert.equal(shelf1Ids.has(item.id), false);
  }
});

test('formatFeaturedCardMeta, formatChartGenres, and formatStandardCardMeta format unboxed metadata cleanly', async () => {
  const {
    formatFeaturedCardMeta,
    formatChartGenres,
    formatStandardCardMeta,
  } = await import('./genreData');

  assert.equal(
    formatFeaturedCardMeta({
      mediaFormat: 'TV',
      genre: 'Romance',
      genres: ['Romance', 'Drama', 'Comedy'],
    }),
    'TV Show · Romance · Drama'
  );

  assert.equal(
    formatFeaturedCardMeta({
      mediaFormat: 'MOVIE',
      genre: 'Action',
      genres: ['Action', 'Sci-Fi'],
    }),
    'Movie · Action · Sci-Fi'
  );

  assert.equal(
    formatChartGenres({ genre: 'Drama', genres: ['Drama', 'Musical'] }, 'Romance'),
    'Drama · Musical'
  );
  assert.equal(formatChartGenres({ genre: '', genres: [] }, 'Romance'), 'Romance');

  assert.equal(
    formatStandardCardMeta({
      releaseYear: '2024',
      studio: 'Kyoto Animation',
      mediaFormat: 'TV',
    }),
    '2024 · Kyoto Animation'
  );
});

test('buildGenrePageSections assigns hero, featured, top charts, trending, and recently added cleanly', async () => {
  const { buildGenrePageSections } = await import('./genreData');
  const makeItem = (id: string, banner?: string): AnimeEntry => ({
    ...createFallbackAnimeEntry(id),
    title: `Show ${id}`,
    bannerImage: banner,
  });

  const popular = Array.from({ length: 10 }, (_, idx) =>
    makeItem(`p${idx + 1}`, idx === 0 ? 'https://cdn.example/banner.jpg' : undefined)
  );
  const trending = Array.from({ length: 12 }, (_, idx) => makeItem(`t${idx + 1}`));
  const recent = Array.from({ length: 12 }, (_, idx) => makeItem(`r${idx + 1}`));

  const sections = buildGenrePageSections({ popular, trending, recent });

  assert.equal(sections.heroItem?.id, 'p1');
  assert.equal(sections.featured.length, 8);
  assert.equal(sections.topCharts.length, 10);
  assert.equal(sections.trending.length, 14);
  assert.equal(sections.recentlyAdded.length, 12);
  assert.equal(sections.trending.some((item) => item.id === 'p1'), false);
  assert.equal(sections.recentlyAdded.some((item) => item.id === 't1'), false);
});

