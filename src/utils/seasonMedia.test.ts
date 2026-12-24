import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry, type AnimeEntry } from '../types/anime';
import type { AioMetaData } from '../api/aioMeta';
import {
  applyCanonicalSeasonBinding,
  isLiveActionOrNonAnime,
  isNumberedSeasonTitle,
  isUnreleasedStatus,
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
    anikuraBanner: 'https://www.anikura.club/media/anime/2167/background.jpg',
    releaseYear: '2007',
  });

  const afterStory = makeAnime({
    id: '4181',
    title: 'Clannad: After Story',
    posterUrl: 'https://example.com/after-story-poster.jpg',
    anikuraBanner: 'https://www.anikura.club/media/anime/4181/background.jpg',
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

test('mergeDetailSeasons excludes franchise movies and groups OVA/ONA entries as Specials', () => {
  const base = makeAnime({ id: 'mha', title: 'My Hero Academia', rawFormat: 'TV' });
  const season2 = makeAnime({
    id: 'mha-s2', title: 'My Hero Academia Season 2', rawFormat: 'TV',
    seasons: [{ seasonNumber: 1, label: 'Season 1', episodes: [{ number: 1, title: 'S2E1', duration: '24m', description: '', artTheme: base.artTheme }] }],
  });
  const movie = makeAnime({ id: 'mha-movie', title: 'My Hero Academia: Two Heroes', rawFormat: 'MOVIE', mediaFormat: 'MOVIE' });
  const ova = makeAnime({ id: 'mha-ova', title: 'My Hero Academia OVA', rawFormat: 'OVA' });
  const ona = makeAnime({ id: 'mha-ona', title: 'My Hero Academia ONA', rawFormat: 'ONA' });

  const seasons = mergeDetailSeasons({
    baseAnime: base,
    aioSeasons: [],
    sequelChain: [base, movie, season2, ova, ona],
  });
  assert.deepEqual(seasons.map((season) => season.seasonNumber), [1, 2, 0]);
  assert.equal(seasons.some((season) => season.id === movie.id), false);
  assert.equal(seasons[1].title, season2.title);
  assert.equal(seasons[2].isSpecials, true);
  assert.equal(seasons[2].label, 'Specials');
});

test('standalone movies are represented as one feature film, never a season selector list', () => {
  const movie = makeAnime({ id: 'movie', title: 'Your Name', rawFormat: 'MOVIE', mediaFormat: 'MOVIE' });
  const seasons = mergeDetailSeasons({
    baseAnime: movie,
    aioSeasons: [{ seasonNumber: 2, label: 'Season 2', episodes: [] }],
    sequelChain: [movie],
  });
  assert.equal(seasons.length, 1);
  assert.equal(seasons[0].label, 'Feature Film');
  assert.equal(seasons[0].format, 'MOVIE');
});

test('resolveActiveSeasonMedia falls back to the original logo when a sequel has no season-specific logo', () => {
  const clannad = makeAnime({
    id: '2167',
    title: 'Clannad',
    posterUrl: 'https://example.com/clannad-poster.jpg',
    anikuraBanner: 'https://www.anikura.club/media/anime/2167/background.jpg',
  });
  const afterStory = makeAnime({
    id: '4181',
    title: 'Clannad: After Story',
    posterUrl: 'https://example.com/after-story-poster.jpg',
    anikuraBanner: 'https://www.anikura.club/media/anime/4181/background.jpg',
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

test('same-series Season 2 reuses only the original title logo when season art is absent', () => {
  const base = makeAnime({
    id: 'same-series',
    title: 'Series',
    posterUrl: 'https://art.example/s1-poster.jpg',
    bannerImage: 'https://art.example/s1-banner.jpg',
    logoUrl: 'https://art.example/s1-logo.png',
  });
  const baseMeta = makeAioMeta({
    id: 'same-series',
    name: 'Series',
    poster: 'https://aio.example/s1-poster.jpg',
    background: 'https://aio.example/s1-banner.jpg',
    logo: 'https://aio.example/s1-logo.png',
  });
  const s2 = resolveActiveSeasonMedia({
    baseAnime: base,
    baseAioMeta: baseMeta,
    currentSeason: {
      id: 'same-series',
      animeId: 'same-series',
      seasonNumber: 2,
      label: 'Season 2',
      title: 'Series Season 2',
      episodes: [],
      logoUrl: '',
    },
    sequelChain: [base],
  });
  assert.equal(s2.logoUrl, 'https://aio.example/s1-logo.png');
  assert.equal(s2.usingParentLogoFallback, true);
  assert.equal(s2.heroImageUrl, undefined);
  assert.equal(s2.posterUrl, undefined);
  assert.equal(s2.title, 'Series Season 2');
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
  assert.ok(seasons[1].heroImageUrl === undefined || typeof seasons[1].heroImageUrl === 'string');
  assert.equal(seasons[1].posterUrl, 'https://anilist.example/after-story-poster.jpg');
  assert.equal(seasons[1].logoUrl, '');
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
  assert.ok(s2Active.heroImageUrl === undefined || typeof s2Active.heroImageUrl === 'string');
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

test('Black Clover Season 2 uses its own artwork and falls back to original title art when needed', () => {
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
  assert.ok(seasons[1].heroImageUrl === undefined || typeof seasons[1].heroImageUrl === 'string');
  assert.equal(seasons[1].posterUrl, 'https://anilist.example/bc2-poster.jpg');
  assert.equal(seasons[1].logoUrl, '');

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
  assert.equal(s2Active.usingParentLogoFallback, true);
  assert.equal(s2Active.description, 'As tyranny engulfs the Clover Kingdom, the battle shifts to the Spade Kingdom.');
  assert.equal(s2Active.averageScore, 88);
  assert.equal(s2Active.releaseYear, '2026');
  assert.equal(s2Active.status, 'RELEASING');
  assert.equal(s2Active.cast[0].name, 'Yami Sukehiro');
});

test('resolveActiveSeasonMedia does not borrow parent backdrop or poster when sequel lacks artwork', () => {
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

  assert.equal(s2Active.heroImageUrl, undefined);
  assert.equal(s2Active.posterUrl, undefined);
  assert.equal(s2Active.logoUrl, 'https://aio.example/parent-logo.png');
  assert.equal(s2Active.usingParentLogoFallback, true);
});


test('season mapping keeps identities, uses season logos when present, and falls back only title art', () => {
  const base = makeAnime({
    id: 'MHA1', title: 'My Hero Academia',
    posterUrl: 'https://art.example/s1-poster.jpg',
    bannerImage: 'https://art.example/s1-banner.jpg',
    logoUrl: 'https://art.example/s1-logo.png',
  });
  const seasonSix = makeAnime({
    id: 'MHA6', title: 'My Hero Academia Season 6',
    posterUrl: 'https://art.example/s6-poster.jpg',
    bannerImage: 'https://art.example/s6-banner.jpg',
    logoUrl: 'https://art.example/s6-logo.png', rawFormat: 'TV',
  });
  const specials = makeAnime({
    id: 'MHAS', title: 'My Hero Academia Specials', rawFormat: 'SPECIAL',
  });
  const seasons = mergeDetailSeasons({
    baseAnime: base, aioSeasons: [], sequelChain: [base, seasonSix, specials],
  });
  assert.deepEqual(seasons.map((season) => season.seasonNumber), [1, 6, 0]);
  assert.equal(seasons[1].heroImageUrl, 'https://art.example/s6-banner.jpg');
  assert.equal(seasons[1].logoUrl, 'https://art.example/s6-logo.png');
  assert.equal(seasons[2].isSpecials, true);
  assert.equal(seasons[2].posterUrl, undefined);
  assert.equal(seasons[2].heroImageUrl, undefined);
  assert.equal(seasons[2].logoUrl, '');

  const specialMedia = resolveActiveSeasonMedia({
    baseAnime: base, currentSeason: seasons[2], sequelChain: [base, seasonSix, specials],
  });
  assert.equal(specialMedia.heroImageUrl, undefined);
  assert.equal(specialMedia.posterUrl, undefined);
  assert.equal(specialMedia.logoUrl, 'https://art.example/s1-logo.png');
  assert.equal(specialMedia.usingParentLogoFallback, true);
});

test('switching through Seasons 1–8 and Specials keeps artwork season-scoped and restores Season 1', () => {
  const entries = Array.from({ length: 8 }, (_, index) => {
    const number = index + 1;
    return makeAnime({
      id: `MHA-${number}`,
      title: number === 1 ? 'My Hero Academia' : `My Hero Academia Season ${number}`,
      posterUrl: `https://art.example/mha-${number}-poster.jpg`,
      bannerImage: `https://art.example/mha-${number}-banner.jpg`,
      logoUrl: `https://art.example/mha-${number}-logo.png`,
      rawFormat: 'TV',
    });
  });
  const special = makeAnime({
    id: 'MHA-specials', title: 'My Hero Academia Specials', rawFormat: 'SPECIAL',
    posterUrl: 'https://art.example/mha-special-poster.jpg',
    bannerImage: 'https://art.example/mha-special-banner.jpg',
    logoUrl: 'https://art.example/mha-special-logo.png',
  });
  const chain = [...entries, special];
  const seasons = mergeDetailSeasons({ baseAnime: entries[0], aioSeasons: [], sequelChain: chain });
  assert.deepEqual(seasons.map((season) => season.seasonNumber), [1, 2, 3, 4, 5, 6, 7, 8, 0]);

  const resolved = seasons.map((season) => resolveActiveSeasonMedia({
    baseAnime: entries[0], currentSeason: season, sequelChain: chain,
  }));
  assert.deepEqual(resolved.map((media) => media.heroImageUrl), [
    ...Array.from({ length: 8 }, (_, index) => `https://art.example/mha-${index + 1}-banner.jpg`),
    'https://art.example/mha-special-banner.jpg',
  ]);
  assert.deepEqual(resolved.map((media) => media.logoUrl), [
    ...Array.from({ length: 8 }, (_, index) => `https://art.example/mha-${index + 1}-logo.png`),
    'https://art.example/mha-special-logo.png',
  ]);
  assert.equal(resolved.at(-1)?.heroImageUrl, 'https://art.example/mha-special-banner.jpg');
  assert.equal(resolved[0].heroImageUrl, 'https://art.example/mha-1-banner.jpg');
  assert.equal(resolved[0].logoUrl, 'https://art.example/mha-1-logo.png');
});

test('isUnreleasedStatus recognizes AniList and Tenrai upcoming statuses only', () => {
  assert.equal(isUnreleasedStatus('NOT_YET_RELEASED'), true);
  assert.equal(isUnreleasedStatus('Not yet aired'), true);
  assert.equal(isUnreleasedStatus('coming soon'), true);
  assert.equal(isUnreleasedStatus('UPCOMING'), true);
  assert.equal(isUnreleasedStatus('FINISHED'), false);
  assert.equal(isUnreleasedStatus('RELEASING'), false);
  assert.equal(isUnreleasedStatus(undefined), false);
});

test('isLiveActionOrNonAnime filters drama/live-action entries without excluding real anime', () => {
  assert.equal(isLiveActionOrNonAnime({ format: 'LIVE_ACTION', title: '[Oshi no Ko]' }), true);
  assert.equal(isLiveActionOrNonAnime({ format: 'DRAMA', title: '[Oshi no Ko] Drama' }), true);
  assert.equal(isLiveActionOrNonAnime({ source: 'Live Action', title: '[Oshi no Ko]' }), true);
  assert.equal(isLiveActionOrNonAnime({ format: 'TV', title: '[Oshi no Ko] Live-Action' }), true);
  assert.equal(isLiveActionOrNonAnime({ format: 'MANGA', title: '[Oshi no Ko]' }), true);
  assert.equal(isLiveActionOrNonAnime({ format: 'TV', title: '[Oshi no Ko] Final Season' }), false);
  assert.equal(isLiveActionOrNonAnime({ format: 'TV', source: 'Manga', title: '[Oshi no Ko]' }), false);
});

test('Oshi no Ko Season 4 binds canonically to AniList 209827 / MAL 63794, clears tmdbId, and strips HTML', () => {
  const s1 = makeAnime({
    id: '150672',
    anilistId: 150672,
    malId: 52034,
    tmdbId: 203737,
    title: 'Oshi no Ko',
    rawFormat: 'TV',
    status: 'FINISHED',
    posterUrl: 'https://anilist.example/onk-s1-poster.jpg',
    bannerImage: 'https://anilist.example/onk-s1-banner.jpg',
  });
  const liveAction = makeAnime({
    id: '999999',
    title: 'Oshi no Ko Live Action',
    rawFormat: 'LIVE_ACTION',
    tmdbId: 255555,
  });
  const s4 = makeAnime({
    id: '209827',
    anilistId: 209827,
    malId: 63794,
    tmdbId: 255555,
    title: '[Oshi no Ko] Final Season',
    rawFormat: 'TV',
    status: 'NOT_YET_RELEASED',
    isUpcoming: true,
    synopsis: 'Aqua and Ruby face the <i>final</i> truth.<br/>Coming soon.',
    posterUrl: 'https://anilist.example/onk-s4-cover.jpg',
    anilistPoster: 'https://anilist.example/onk-s4-cover.jpg',
  });

  const seasons = mergeDetailSeasons({
    baseAnime: s1,
    aioSeasons: [],
    sequelChain: [s1, liveAction, s4],
  });

  assert.equal(seasons.some((season) => season.id === '999999'), false);
  const season4 = seasons.find((season) => season.seasonNumber === 4);
  assert.ok(season4);
  assert.equal(season4.anilistId, 209827);
  assert.equal(season4.malId, 63794);
  assert.equal(season4.tmdbId, undefined);
  assert.equal(season4.status, 'NOT_YET_RELEASED');
  assert.equal(season4.synopsis, 'Aqua and Ruby face the final truth. Coming soon.');
  assert.equal(season4.heroImageUrl, 'https://anilist.example/onk-s4-cover.jpg');

  const resolved = resolveActiveSeasonMedia({
    baseAnime: s1,
    currentSeason: season4,
    sequelChain: [s1, s4],
  });
  assert.equal(resolved.heroImageUrl, 'https://anilist.example/onk-s4-cover.jpg');
  assert.equal(resolved.description, 'Aqua and Ruby face the final truth. Coming soon.');
  assert.equal(resolved.status, 'NOT_YET_RELEASED');

  const bound = applyCanonicalSeasonBinding({
    id: 'wrong-id',
    animeId: 'wrong-id',
    tmdbId: 255555,
    seasonNumber: 4,
    label: 'Season 4',
    title: 'Oshi no Ko Season 4',
    episodes: [],
  }, s1);
  assert.equal(bound.anilistId, 209827);
  assert.equal(bound.malId, 63794);
  assert.equal(bound.tmdbId, undefined);
  assert.equal(bound.status, 'NOT_YET_RELEASED');
});

