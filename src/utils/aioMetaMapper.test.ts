import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSeasonsFromAioVideos,
  formatAioRuntime,
  resolveDetailHeroMedia,
} from './aioMetaMapper';

const TEST_THEME = {
  from: '#050A1F',
  via: '#0E1F47',
  to: '#000000',
  accent: '#0A84FF',
  motif: 'portal' as const,
};

test('buildSeasonsFromAioVideos groups seasons, puts specials last, and preserves real episode titles', () => {
  const seasons = buildSeasonsFromAioVideos(
    [
      {
        id: 'tt:0:1',
        title: 'Recap Special',
        season: 0,
        episode: 1,
        thumbnail: null,
        overview: 'Special recap',
        released: null,
        runtime: '23min',
      },
      {
        id: 'kitsu:46231:2',
        title: 'If I Had One More Chance',
        season: 1,
        episode: 2,
        thumbnail: 'https://example.com/2.jpg',
        overview: 'Double dungeon',
        released: null,
        runtime: '23min',
      },
      {
        id: 'kitsu:46231:1',
        title: "I'm Used to It",
        season: 1,
        episode: 1,
        thumbnail: 'https://example.com/1.jpg',
        overview: 'Weakest hunter',
        released: null,
        runtime: '24min',
      },
    ],
    TEST_THEME,
    '24m',
    'https://example.com/bg.jpg'
  );

  assert.equal(seasons.length, 2);
  assert.equal(seasons[0].seasonNumber, 1);
  assert.equal(seasons[0].label, 'Season 1');
  assert.equal(seasons[0].episodes[0].title, "I'm Used to It");
  assert.equal(seasons[0].episodes[0].duration, '24m');
  assert.equal(seasons[0].episodes[1].title, 'If I Had One More Chance');
  assert.equal(seasons[1].seasonNumber, 0);
  assert.equal(seasons[1].label, 'Specials');
});

test('resolveDetailHeroMedia keeps poster art out of the full-bleed hero and falls back to wide artwork', () => {
  const full = resolveDetailHeroMedia({
    aioMeta: {
      id: 'kitsu:46231',
      name: 'Solo Leveling',
      description: 'Real meta description',
      poster: 'https://example.com/poster.jpg',
      background: 'https://example.com/bg.jpg',
      logo: 'https://example.com/logo.png',
      year: '2024',
      genres: [],
      runtime: '24min',
      status: null,
      videos: [],
    },
    fallbackTitle: 'Fallback Title',
    fallbackDescription: 'Fallback description',
  });

  assert.equal(full.title, 'Solo Leveling');
  assert.equal(full.description, 'Real meta description');
  assert.equal(full.posterUrl, 'https://example.com/poster.jpg');
  assert.equal(full.heroImageUrl, 'https://example.com/bg.jpg');
  assert.equal(full.logoUrl, 'https://example.com/logo.png');

  const anikuraBannerWins = resolveDetailHeroMedia({
    aioMeta: {
      id: 'kitsu:46231',
      name: 'AIO title',
      description: 'AIO description',
      poster: 'https://example.com/poster.jpg',
      background: 'https://example.com/aio-bg.jpg',
      logo: 'https://example.com/logo.png',
      year: null,
      genres: [],
      runtime: null,
      status: null,
      videos: [],
    },
    primaryBanner: 'https://www.anikura.club/media/anime/1384/background.jpg',
    fallbackTitle: 'Fallback Title',
    fallbackDescription: 'Fallback description',
  });
  assert.equal(anikuraBannerWins.heroImageUrl, 'https://example.com/aio-bg.jpg');

  const foreignBanner = resolveDetailHeroMedia({
    primaryBanner: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/21234-7lfSSPoMmwr2.jpg',
    fallbackBackdrop: 'https://image.tmdb.org/t/p/original/backdrop.jpg',
    fallbackTitle: 'Erased',
    fallbackDescription: '',
  });
  assert.equal(foreignBanner.heroImageUrl, 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/21234-7lfSSPoMmwr2.jpg');

  const missingBgAndLogo = resolveDetailHeroMedia({
    aioMeta: {
      id: 'kitsu:46231',
      name: 'Solo Leveling',
      description: 'Real meta description',
      poster: 'https://example.com/poster.jpg',
      background: null,
      logo: null,
      year: null,
      genres: [],
      runtime: null,
      status: null,
      videos: [],
    },
    fallbackTitle: 'Fallback Title',
    fallbackDescription: 'Fallback description',
    fallbackBackdrop: 'https://example.com/old-bg.jpg',
    fallbackLogo: 'https://example.com/old-logo.png',
  });

  assert.equal(missingBgAndLogo.heroImageUrl, 'https://example.com/old-bg.jpg');
  assert.equal(missingBgAndLogo.logoUrl, '');

  const failedBackground = resolveDetailHeroMedia({
    aioMeta: {
      id: 'kitsu:46231',
      name: 'Solo Leveling',
      description: '',
      poster: 'https://example.com/poster.jpg',
      background: 'https://broken.invalid/bg.jpg',
      logo: 'https://broken.invalid/logo.png',
      year: null,
      genres: [],
      runtime: null,
      status: null,
      videos: [],
    },
    backgroundFailed: true,
    logoFailed: true,
    fallbackTitle: 'Fallback Title',
    fallbackDescription: 'Fallback description',
  });

  assert.equal(failedBackground.heroImageUrl, undefined);
  assert.equal(failedBackground.logoUrl, '');
  assert.equal(failedBackground.description, 'Fallback description');
  assert.equal(formatAioRuntime('24min'), '24m');
});
