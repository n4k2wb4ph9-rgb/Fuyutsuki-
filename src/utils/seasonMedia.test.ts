import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry, type AnimeEntry } from '../data/mockData';
import type { AioMetaData } from '../api/aioMeta';
import {
  isNumberedSeasonTitle,
  mergeDetailSeasons,
  resolveActiveSeasonMedia,
} from './seasonMedia';

function makeAnime(overrides: Partial<AnimeEntry> & { id: string; title: string }): AnimeEntry {
  return {
    ...createFallbackAnimeEntry(overrides.id),
    ...overrides,
  };
}

function makeAioMeta(overrides: Partial<AioMetaData> & { id: string; name: string }): AioMetaData {
  return {
    description: '',
    poster: null,
    background: null,
    logo: null,
    year: null,
    genres: [],
    runtime: null,
    status: null,
    videos: [],
    ...overrides,
  };
}

test('mergeDetailSeasons combines Season 1 and Season 2 sequel entries with distinct artwork and maps SeasonData.id', () => {
  const clannad = makeAnime({
    id: '2167',
    title: 'Clannad',
    posterUrl: 'https://example.com/clannad-poster.jpg',
    bannerImage: 'https://example.com/clannad-banner.jpg',
    releaseYear: '2007',
  });

  const afterStory = makeAnime({
    id: '4181',
    title: 'Clannad: After Story',
    posterUrl: 'https://example.com/after-story-poster.jpg',
    bannerImage: 'https://example.com/after-story-banner.jpg',
    releaseYear: '2008',
    synopsis: 'Life after graduation.',
  });

  const s1Meta = makeAioMeta({
    id: '2167',
    name: 'Clannad',
    background: 'https://aio.example/clannad-bg.jpg',
    poster: 'https://aio.example/clannad-poster.jpg',
    logo: 'https://aio.example/clannad-logo.png',
  });

  const s2Meta = makeAioMeta({
    id: '4181',
    name: 'Clannad: After Story',
    background: 'https://aio.example/after-story-bg.jpg',
    poster: 'https://aio.example/after-story-poster.jpg',
    logo: 'https://aio.example/after-story-logo.png',
  });

  const seasons = mergeDetailSeasons({
    baseAnime: clannad,
    baseAioMeta: s1Meta,
    aioSeasons: [],
    sequelChain: [clannad, afterStory],
    seasonAioMetaMap: { '4181': s2Meta },
  });

  assert.equal(seasons.length, 2);
  assert.equal(seasons[0].id, '2167');
  assert.equal(seasons[0].seasonNumber, 1);
  assert.equal(seasons[0].heroImageUrl, 'https://aio.example/clannad-bg.jpg');
  assert.equal(seasons[0].logoUrl, 'https://aio.example/clannad-logo.png');

  assert.equal(seasons[1].id, '4181');
  assert.equal(seasons[1].seasonNumber, 2);
  assert.equal(seasons[1].animeId, '4181');
  assert.equal(seasons[1].title, 'Clannad: After Story');
  assert.equal(seasons[1].heroImageUrl, 'https://aio.example/after-story-bg.jpg');
  assert.equal(seasons[1].posterUrl, 'https://aio.example/after-story-poster.jpg');
  assert.equal(seasons[1].logoUrl, 'https://aio.example/after-story-logo.png');
});

test('resolveActiveSeasonMedia switches artwork and falls back to parent logo onto differently named Season 2 when Season 2 AIO meta has no logo', () => {
  const clannad = makeAnime({
    id: '2167',
    title: 'Clannad',
    posterUrl: 'https://example.com/clannad-poster.jpg',
    bannerImage: 'https://example.com/clannad-banner.jpg',
  });
  const afterStory = makeAnime({
    id: '4181',
    title: 'Clannad: After Story',
    posterUrl: 'https://example.com/after-story-poster.jpg',
    bannerImage: 'https://example.com/after-story-banner.jpg',
    synopsis: 'After graduation.',
  });

  const s1Meta = makeAioMeta({
    id: '2167',
    name: 'Clannad',
    background: 'https://aio.example/clannad-bg.jpg',
    logo: 'https://aio.example/clannad-logo.png',
  });

  const s2MetaNoLogo = makeAioMeta({
    id: '4181',
    name: 'Clannad: After Story',
    background: 'https://aio.example/after-story-bg.jpg',
    poster: 'https://aio.example/after-story-poster.jpg',
  });

  const seasons = mergeDetailSeasons({
    baseAnime: clannad,
    baseAioMeta: s1Meta,
    aioSeasons: [],
    sequelChain: [clannad, afterStory],
    seasonAioMetaMap: { '4181': s2MetaNoLogo },
  });

  const s1Active = resolveActiveSeasonMedia({
    baseAnime: clannad,
    baseAioMeta: s1Meta,
    currentSeason: seasons[0],
    sequelChain: [clannad, afterStory],
    seasonAioMetaMap: { '4181': s2MetaNoLogo },
  });

  const s2Active = resolveActiveSeasonMedia({
    baseAnime: clannad,
    baseAioMeta: s1Meta,
    currentSeason: seasons[1],
    sequelChain: [clannad, afterStory],
    seasonAioMetaMap: { '4181': s2MetaNoLogo },
  });

  assert.equal(s1Active.logoUrl, 'https://aio.example/clannad-logo.png');
  assert.equal(s1Active.usingParentLogoFallback, false);
  assert.equal(s1Active.heroImageUrl, 'https://aio.example/clannad-bg.jpg');

  assert.equal(s2Active.effectiveAnimeId, '4181');
  assert.equal(s2Active.title, 'Clannad: After Story');
  assert.equal(s2Active.logoUrl, 'https://aio.example/clannad-logo.png');
  assert.equal(s2Active.usingParentLogoFallback, true);
  assert.equal(s2Active.heroImageUrl, 'https://aio.example/after-story-bg.jpg');
  assert.equal(s2Active.posterUrl, 'https://aio.example/after-story-poster.jpg');
});

test('mergeDetailSeasons and resolveActiveSeasonMedia ignore duplicate parent AIO meta on sequel and use sequel art plus AIO season 2 episodes', () => {
  const clannad = makeAnime({
    id: '2167',
    title: 'Clannad',
    posterUrl: 'https://anilist.example/clannad-poster.jpg',
    bannerImage: 'https://anilist.example/clannad-banner.jpg',
    releaseYear: '2007',
    averageScore: 76,
    cast: [{ id: 'c1', initials: 'TO', name: 'Tomoya Okazaki', character: 'Tomoya', imageUrl: 'https://anilist.example/c1.jpg' }],
  });
  const afterStory = makeAnime({
    id: '4181',
    title: 'Clannad: After Story',
    posterUrl: 'https://anilist.example/after-story-poster.jpg',
    bannerImage: 'https://anilist.example/after-story-banner.jpg',
    releaseYear: '2008',
    averageScore: 89,
    synopsis: 'Life after graduation.',
    cast: [{ id: 'c2', initials: 'NF', name: 'Nagisa Furukawa', character: 'Nagisa', imageUrl: 'https://anilist.example/c2.jpg' }],
  });

  const sharedParentMeta = makeAioMeta({
    id: '2167',
    name: 'Clannad',
    background: 'https://metahub.example/tt1118804-bg.jpg',
    poster: 'https://tvdb.example/80644-poster.jpg',
    logo: 'https://metahub.example/tt1118804-logo.png',
    videos: [
      {
        id: 'tt1118804:1:1',
        title: 'On the Hillside Path',
        season: 1,
        episode: 1,
        thumbnail: null,
        overview: 'S1 E1',
        released: null,
        runtime: '25min',
      },
      {
        id: 'kitsu:3505:1',
        title: 'A Farewell to the End of Summer',
        season: 2,
        episode: 1,
        thumbnail: 'https://tvdb.example/s2-ep1.jpg',
        overview: 'S2 E1',
        released: null,
        runtime: '25min',
      },
    ],
  });

  const duplicateSequelMeta = {
    ...sharedParentMeta,
    id: '4181',
  };

  const aioSeasons = [
    {
      seasonNumber: 1,
      label: 'Season 1',
      episodes: [
        {
          number: 1,
          title: 'On the Hillside Path',
          duration: '25m',
          description: 'S1 E1',
          artTheme: clannad.artTheme,
        },
      ],
    },
    {
      seasonNumber: 2,
      label: 'Season 2',
      episodes: [
        {
          number: 1,
          title: 'A Farewell to the End of Summer',
          duration: '25m',
          description: 'S2 E1',
          imageUrl: 'https://tvdb.example/s2-ep1.jpg',
          artTheme: clannad.artTheme,
        },
      ],
    },
  ];

  const seasons = mergeDetailSeasons({
    baseAnime: clannad,
    baseAioMeta: sharedParentMeta,
    aioSeasons,
    sequelChain: [clannad, afterStory],
    seasonAioMetaMap: { '4181': duplicateSequelMeta },
  });

  assert.equal(seasons.length, 2);
  assert.equal(seasons[1].id, '4181');
  assert.equal(seasons[1].title, 'Clannad: After Story');
  assert.equal(seasons[1].heroImageUrl, 'https://anilist.example/after-story-banner.jpg');
  assert.equal(seasons[1].posterUrl, 'https://anilist.example/after-story-poster.jpg');
  assert.equal(seasons[1].logoUrl, 'https://metahub.example/tt1118804-logo.png');
  assert.equal(seasons[1].episodes[0].title, 'A Farewell to the End of Summer');

  const s2Active = resolveActiveSeasonMedia({
    baseAnime: clannad,
    baseAioMeta: sharedParentMeta,
    currentSeason: seasons[1],
    sequelChain: [clannad, afterStory],
    seasonAioMetaMap: { '4181': duplicateSequelMeta },
  });

  assert.equal(s2Active.effectiveAnimeId, '4181');
  assert.equal(s2Active.title, 'Clannad: After Story');
  assert.equal(s2Active.heroImageUrl, 'https://anilist.example/after-story-banner.jpg');
  assert.equal(s2Active.posterUrl, 'https://anilist.example/after-story-poster.jpg');
  assert.equal(s2Active.logoUrl, 'https://metahub.example/tt1118804-logo.png');
  assert.equal(s2Active.usingParentLogoFallback, true);
  assert.equal(s2Active.averageScore, 89);
  assert.equal(s2Active.cast[0].name, 'Nagisa Furukawa');
  assert.equal(s2Active.releaseYear, '2008');
  assert.equal(s2Active.hasAioVideos, true);
});

test('isNumberedSeasonTitle distinguishes numbered sequels from named sequels', () => {
  assert.equal(isNumberedSeasonTitle('Black Clover Season 2'), true);
  assert.equal(isNumberedSeasonTitle('Jujutsu Kaisen 2nd Season'), true);
  assert.equal(isNumberedSeasonTitle('Attack on Titan Final Season'), true);
  assert.equal(isNumberedSeasonTitle('Clannad: After Story'), false);
});

test('Black Clover Season 2 updates artwork, synopsis, ratings, and cast while falling back to parent Black Clover logo', () => {
  const blackCloverS1 = makeAnime({
    id: '97940',
    title: 'Black Clover',
    posterUrl: 'https://anilist.example/bc1-poster.jpg',
    bannerImage: 'https://anilist.example/bc1-banner.jpg',
    releaseYear: '2017',
    status: 'FINISHED',
    averageScore: 79,
    synopsis: 'Asta and Yuno grow up in Hage.',
    cast: [{ id: 'bc-c1', initials: 'AS', name: 'Asta', character: 'Asta', imageUrl: 'https://anilist.example/asta.jpg' }],
  });

  const blackCloverS2 = makeAnime({
    id: '195604',
    title: 'Black Clover Season 2',
    posterUrl: 'https://anilist.example/bc2-poster.jpg',
    bannerImage: 'https://anilist.example/bc2-spade-banner.jpg',
    releaseYear: '2026',
    status: 'RELEASING',
    averageScore: 88,
    synopsis: 'As tyranny engulfs the Clover Kingdom, the battle shifts to the Spade Kingdom.',
    cast: [{ id: 'bc-c2', initials: 'YS', name: 'Yami Sukehiro', character: 'Yami', imageUrl: 'https://anilist.example/yami.jpg' }],
  });

  const parentAioMeta = makeAioMeta({
    id: '97940',
    name: 'Black Clover',
    background: 'https://metahub.example/tt7441658-bg.jpg',
    poster: 'https://metahub.example/tt7441658-poster.jpg',
    logo: 'https://metahub.example/tt7441658-logo.png',
  });

  const duplicateS2Meta = {
    ...parentAioMeta,
    id: '195604',
  };

  const seasons = mergeDetailSeasons({
    baseAnime: blackCloverS1,
    baseAioMeta: parentAioMeta,
    aioSeasons: [],
    sequelChain: [blackCloverS1, blackCloverS2],
    seasonAioMetaMap: { '195604': duplicateS2Meta },
  });

  assert.equal(seasons.length, 2);
  assert.equal(seasons[1].id, '195604');
  assert.equal(seasons[1].animeId, '195604');
  assert.equal(seasons[1].heroImageUrl, 'https://anilist.example/bc2-spade-banner.jpg');
  assert.equal(seasons[1].posterUrl, 'https://anilist.example/bc2-poster.jpg');
  assert.equal(seasons[1].logoUrl, 'https://metahub.example/tt7441658-logo.png');

  const s2Active = resolveActiveSeasonMedia({
    baseAnime: blackCloverS1,
    baseAioMeta: parentAioMeta,
    currentSeason: seasons[1],
    sequelChain: [blackCloverS1, blackCloverS2],
    seasonAioMetaMap: { '195604': duplicateS2Meta },
  });

  assert.equal(s2Active.effectiveAnimeId, '195604');
  assert.equal(s2Active.heroImageUrl, 'https://anilist.example/bc2-spade-banner.jpg');
  assert.equal(s2Active.posterUrl, 'https://anilist.example/bc2-poster.jpg');
  assert.equal(s2Active.logoUrl, 'https://metahub.example/tt7441658-logo.png');
  assert.equal(s2Active.description, 'As tyranny engulfs the Clover Kingdom, the battle shifts to the Spade Kingdom.');
  assert.equal(s2Active.averageScore, 88);
  assert.equal(s2Active.releaseYear, '2026');
  assert.equal(s2Active.status, 'RELEASING');
  assert.equal(s2Active.cast[0].name, 'Yami Sukehiro');
});

test('resolveActiveSeasonMedia falls back to parent backdrop and poster when sequel lacks artwork', () => {
  const parent = makeAnime({
    id: '100',
    title: 'Parent Show',
    posterUrl: 'https://anilist.example/parent-poster.jpg',
    bannerImage: 'https://anilist.example/parent-banner.jpg',
  });
  const sequelNoArt = makeAnime({
    id: '101',
    title: 'Parent Show Season 2',
    posterUrl: '',
    bannerImage: undefined,
    heroUrl: undefined,
  });

  const parentAioMeta = makeAioMeta({
    id: '100',
    name: 'Parent Show',
    background: 'https://aio.example/parent-bg.jpg',
    poster: 'https://aio.example/parent-poster.jpg',
    logo: 'https://aio.example/parent-logo.png',
  });

  const seasons = mergeDetailSeasons({
    baseAnime: parent,
    baseAioMeta: parentAioMeta,
    aioSeasons: [],
    sequelChain: [parent, sequelNoArt],
  });

  const s2Active = resolveActiveSeasonMedia({
    baseAnime: parent,
    baseAioMeta: parentAioMeta,
    currentSeason: seasons[1],
    sequelChain: [parent, sequelNoArt],
  });

  assert.equal(s2Active.heroImageUrl, 'https://aio.example/parent-bg.jpg');
  assert.equal(s2Active.posterUrl, 'https://aio.example/parent-poster.jpg');
  assert.equal(s2Active.logoUrl, 'https://aio.example/parent-logo.png');
});

