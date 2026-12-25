import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry, type AnimeEntry } from '../types/anime';
import {
  buildCanonicalFranchiseFromEntries,
  OSHI_NO_KO_FINAL_SEASON_ANILIST_ID,
  OSHI_NO_KO_FINAL_SEASON_MAL_ID,
  OSHI_NO_KO_ROOT_ANILIST_ID,
} from './canonicalSeasonResolver';

function makeAnime(overrides: Partial<AnimeEntry> & { id: string; title: string }): AnimeEntry {
  return {
    ...createFallbackAnimeEntry(overrides.id),
    ...overrides,
  };
}

function buildOshiNoKoTestMap() {
  const s1 = makeAnime({
    id: '150672',
    anilistId: 150672,
    malId: 52034,
    tmdbId: 203737,
    title: 'OSHI NO KO',
    rawFormat: 'TV',
    status: 'FINISHED',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/150672-ISwoA0eS722H.jpg',
    anilistPoster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx150672-WqmmwZ4nMzAy.png',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx150672-WqmmwZ4nMzAy.png',
    relatedItems: [
      { id: '166531', anilistId: 166531, malId: 55791, title: 'OSHI NO KO Season 2', relationType: 'SEQUEL', format: 'TV' },
    ],
  });

  const s2 = makeAnime({
    id: '166531',
    anilistId: 166531,
    malId: 55791,
    title: 'OSHI NO KO Season 2',
    rawFormat: 'TV',
    status: 'FINISHED',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/166531-vUu7iDwUkC67.jpg',
    anilistPoster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx166531-dAL5MsqDHUkj.jpg',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx166531-dAL5MsqDHUkj.jpg',
    relatedItems: [
      { id: '150672', anilistId: 150672, malId: 52034, title: 'OSHI NO KO', relationType: 'PREQUEL', format: 'TV' },
      { id: '182587', anilistId: 182587, malId: 60058, title: 'OSHI NO KO Season 3', relationType: 'SEQUEL', format: 'TV' },
    ],
  });

  const s3 = makeAnime({
    id: '182587',
    anilistId: 182587,
    malId: 60058,
    title: 'OSHI NO KO Season 3',
    rawFormat: 'TV',
    status: 'FINISHED',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/182587-SLNmuinewbUF.jpg',
    anilistPoster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx182587-fsU8LOjmd7oj.jpg',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx182587-fsU8LOjmd7oj.jpg',
    relatedItems: [
      { id: '166531', anilistId: 166531, malId: 55791, title: 'OSHI NO KO Season 2', relationType: 'PREQUEL', format: 'TV' },
      { id: '209827', anilistId: 209827, malId: 63794, title: '[Oshi no Ko] Final Season', relationType: 'SEQUEL', format: 'TV' },
      { id: '999999', anilistId: 999999, title: 'Oshi no Ko Live Action: The Final Act', relationType: 'OTHER', format: 'LIVE_ACTION' },
    ],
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
    synopsis: 'Ruby and Aqua confront the <i>final</i> chapter.<br/>Coming soon.',
    anilistPoster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx209827-uHqVlWylCpTT.jpg',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx209827-uHqVlWylCpTT.jpg',
    relatedItems: [
      { id: '182587', anilistId: 182587, malId: 60058, title: 'OSHI NO KO Season 3', relationType: 'PREQUEL', format: 'TV' },
    ],
  });

  const map = new Map<number, AnimeEntry>([
    [150672, s1],
    [166531, s2],
    [182587, s3],
    [209827, s4],
  ]);

  return { s1, s2, s3, s4, map };
}

test('resolving from Oshi no Ko Season 1 builds Seasons 1-4 and excludes live-action', () => {
  const { s1, map } = buildOshiNoKoTestMap();
  const res = buildCanonicalFranchiseFromEntries({ targetEntry: s1, allEntriesById: map });

  assert.equal(res.rootAnilistId, OSHI_NO_KO_ROOT_ANILIST_ID);
  assert.equal(res.targetSeasonNumber, 1);
  assert.equal(res.shouldRedirectToRoot, false);
  assert.deepEqual(
    res.seasons.map((s) => ({ n: s.seasonNumber, id: s.anilistId, mal: s.malId, unreleased: s.isUnreleased })),
    [
      { n: 1, id: 150672, mal: 52034, unreleased: false },
      { n: 2, id: 166531, mal: 55791, unreleased: false },
      { n: 3, id: 182587, mal: 60058, unreleased: false },
      { n: 4, id: OSHI_NO_KO_FINAL_SEASON_ANILIST_ID, mal: OSHI_NO_KO_FINAL_SEASON_MAL_ID, unreleased: true },
    ]
  );
  assert.equal(res.seasons[3].tmdbId, undefined);
  assert.equal(res.seasons[1].bannerImage, 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/166531-vUu7iDwUkC67.jpg');
  assert.equal(res.seasons[2].bannerImage, 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/182587-SLNmuinewbUF.jpg');
});

test('resolving directly from Season 4 (Home Coming Soon) walks PREQUEL back to root 150672 at season 4', () => {
  const { s4, map } = buildOshiNoKoTestMap();
  const res = buildCanonicalFranchiseFromEntries({ targetEntry: s4, allEntriesById: map });

  assert.equal(res.rootAnilistId, OSHI_NO_KO_ROOT_ANILIST_ID);
  assert.equal(res.targetAnilistId, OSHI_NO_KO_FINAL_SEASON_ANILIST_ID);
  assert.equal(res.targetSeasonNumber, 4);
  assert.equal(res.shouldRedirectToRoot, true);
  assert.equal(res.seasons.length, 4);
  assert.equal(res.targetSeason?.anilistId, 209827);
  assert.equal(res.targetSeason?.malId, 63794);
  assert.equal(res.targetSeason?.tmdbId, undefined);
  assert.equal(res.chain[3].synopsis, 'Ruby and Aqua confront the final chapter. Coming soon.');
});

test('resolving directly from Season 2 or Season 3 unifies onto canonical root 150672 with full 4-season selector', () => {
  const { s2, s3, map } = buildOshiNoKoTestMap();
  const res2 = buildCanonicalFranchiseFromEntries({ targetEntry: s2, allEntriesById: map });
  const res3 = buildCanonicalFranchiseFromEntries({ targetEntry: s3, allEntriesById: map });

  assert.equal(res2.rootAnilistId, 150672);
  assert.equal(res2.targetSeasonNumber, 2);
  assert.equal(res2.shouldRedirectToRoot, true);
  assert.equal(res2.seasons.length, 4);

  assert.equal(res3.rootAnilistId, 150672);
  assert.equal(res3.targetSeasonNumber, 3);
  assert.equal(res3.shouldRedirectToRoot, true);
  assert.equal(res3.seasons.length, 4);
});

test('specials in the chain stay season 0 and never shift Final Season from 4 to 5', () => {
  const { s1, map } = buildOshiNoKoTestMap();
  const ova = makeAnime({
    id: '170000',
    anilistId: 170000,
    title: 'OSHI NO KO Special',
    rawFormat: 'SPECIAL',
    status: 'FINISHED',
  });
  const s1WithSpecial = {
    ...s1,
    relatedItems: [
      ...(s1.relatedItems ?? []),
      { id: '170000', anilistId: 170000, title: 'OSHI NO KO Special', relationType: 'SIDE_STORY', format: 'SPECIAL' },
    ],
  };
  map.set(150672, s1WithSpecial);
  map.set(170000, ova);

  const res = buildCanonicalFranchiseFromEntries({ targetEntry: s1WithSpecial, allEntriesById: map });
  const s4Desc = res.seasons.find((s) => s.anilistId === 209827);
  const ovaDesc = res.seasons.find((s) => s.anilistId === 170000);
  assert.equal(ovaDesc?.seasonNumber, 0);
  assert.equal(ovaDesc?.isSpecials, true);
  assert.equal(s4Desc?.seasonNumber, 4);
});

test('standalone movie stays standalone and does not redirect to TV parent', () => {
  const movie = makeAnime({
    id: '372058',
    anilistId: 372058,
    title: 'Demon Slayer: Mugen Train',
    rawFormat: 'MOVIE',
    mediaFormat: 'MOVIE',
    status: 'FINISHED',
    relatedItems: [
      { id: '101922', anilistId: 101922, title: 'Demon Slayer', relationType: 'PREQUEL', format: 'TV' },
    ],
  });
  const res = buildCanonicalFranchiseFromEntries({ targetEntry: movie, allEntriesById: new Map() });
  assert.equal(res.rootAnilistId, 372058);
  assert.equal(res.shouldRedirectToRoot, false);
  assert.equal(res.seasons.length, 1);
  assert.equal(res.seasons[0].label, 'Feature Film');
});

test('a sequel without its own TMDB mapping does not inherit the root show TMDB ID', () => {
  const sequel = makeAnime({
    id: '200',
    anilistId: 200,
    title: 'Example Season 2',
    rawFormat: 'TV',
    status: 'FINISHED',
  });
  const root = makeAnime({
    id: '100',
    anilistId: 100,
    tmdbId: 900,
    title: 'Example',
    rawFormat: 'TV',
    status: 'FINISHED',
    relatedItems: [
      { id: '200', anilistId: 200, title: 'Example Season 2', relationType: 'SEQUEL', format: 'TV' },
    ],
  });
  const result = buildCanonicalFranchiseFromEntries({
    targetEntry: root,
    allEntriesById: new Map([[100, root], [200, sequel]]),
  });
  assert.equal(result.seasons[0].tmdbId, 900);
  assert.equal(result.seasons[1].tmdbId, undefined);
});

test('TV series does not redirect backward along ONA prequel spin-off (One Piece -> MONSTERS)', () => {
  const monstersOna = makeAnime({
    id: '167404',
    anilistId: 167404,
    title: 'MONSTERS: 103 Mercies Dragon Damnation',
    rawFormat: 'ONA',
    status: 'FINISHED',
  });
  const onePiece = makeAnime({
    id: '21',
    anilistId: 21,
    title: 'ONE PIECE',
    rawFormat: 'TV',
    status: 'RELEASING',
    relatedItems: [
      {
        id: '167404',
        anilistId: 167404,
        title: 'MONSTERS: 103 Mercies Dragon Damnation',
        relationType: 'PREQUEL',
        format: 'ONA',
      },
    ],
  });
  const map = new Map([[21, onePiece], [167404, monstersOna]]);
  const res = buildCanonicalFranchiseFromEntries({ targetEntry: onePiece, allEntriesById: map });
  assert.equal(res.rootId, '21');
  assert.equal(res.rootAnilistId, 21);
  assert.equal(res.shouldRedirectToRoot, false);
});

