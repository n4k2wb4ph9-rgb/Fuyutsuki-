import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry } from '../types/anime';
import {
  mergeAnimeSearchResults,
  searchLocalAnime,
  shouldQueryTenraiForSearch,
} from './searchCatalog';
import { mapTenraiAnimeToEntry } from './tenrai';

test('searchLocalAnime returns title matches immediately and ranks title prefixes first', () => {
  const prefix = {
    ...createFallbackAnimeEntry('1'),
    title: 'Naruto',
  };
  const contained = {
    ...createFallbackAnimeEntry('2'),
    title: 'The Naruto Movie',
  };
  const unrelated = {
    ...createFallbackAnimeEntry('3'),
    title: 'Bleach',
    studio: 'Naruto Studios',
  };

  assert.deepEqual(
    searchLocalAnime([contained, unrelated, prefix], 'naruto').map((entry) => entry.id),
    ['1', '2', '3']
  );
});

test('searchLocalAnime matches native titles and ignores punctuation and accents', () => {
  const entry = {
    ...createFallbackAnimeEntry('1'),
    title: 'K-On!',
    nativeTitle: 'けいおん!',
  };
  const accented = {
    ...createFallbackAnimeEntry('2'),
    title: 'Café Terrace',
  };

  assert.deepEqual(searchLocalAnime([entry, accented], 'k-on').map((item) => item.id), ['1']);
  assert.deepEqual(searchLocalAnime([entry, accented], 'けいおん').map((item) => item.id), ['1']);
  assert.deepEqual(searchLocalAnime([entry, accented], 'cafe').map((item) => item.id), ['2']);
  assert.deepEqual(searchLocalAnime([entry, accented], '!!!'), []);
});

test('mergeAnimeSearchResults keeps the preferred result and adds unique local titles', () => {
  const remote = {
    ...createFallbackAnimeEntry('remote'),
    title: 'Frieren: Beyond Journey’s End',
  };
  const localDuplicate = {
    ...createFallbackAnimeEntry('local-duplicate'),
    title: 'Frieren Beyond Journeys End',
  };
  const localUnique = {
    ...createFallbackAnimeEntry('local-unique'),
    title: 'Fullmetal Alchemist',
  };

  assert.deepEqual(
    mergeAnimeSearchResults([remote], [localDuplicate, localUnique]).map((item) => item.id),
    ['remote', 'local-unique']
  );
});

test('merges Tenrai upcoming search entries against existing MAL-linked AniList results', () => {
  const tenrai = mapTenraiAnimeToEntry({
    mal_id: 123,
    title: 'Kagurabachi',
    title_english: 'Kagurabachi',
    episodes: null,
    status: 'Not yet aired',
    aired: { from: '2027-10' },
    synopsis: 'Tenrai synopsis',
    genres: [{ name: 'Action' }],
  });
  const anilist = {
    ...createFallbackAnimeEntry('456'),
    malId: 123,
    posterUrl: 'https://images.example/anilist-poster.jpg',
    bannerImage: 'https://images.example/anilist-banner.jpg',
  };

  const [merged] = mergeAnimeSearchResults([tenrai], [anilist]);
  assert.equal(merged.id, '456');
  assert.equal(merged.malId, 123);
  assert.equal(merged.isUpcoming, true);
  assert.equal(merged.upcoming?.releaseDateLabel, 'October 2027');
  assert.equal(merged.totalEpisodes, undefined);
  assert.equal(merged.posterUrl, 'https://images.example/anilist-poster.jpg');
  assert.equal(merged.bannerImage, 'https://images.example/anilist-banner.jpg');
});

test('shouldQueryTenraiForSearch skips Tenrai for airing/finished searches and allows unreleased/empty', () => {
  const onePiece = { ...createFallbackAnimeEntry('21'), title: 'ONE PIECE', status: 'RELEASING' };
  const onePieceRemake = { ...createFallbackAnimeEntry('171630'), title: 'THE ONE PIECE', status: 'NOT_YET_RELEASED' };
  const frieren = { ...createFallbackAnimeEntry('154587'), title: 'Frieren', status: 'FINISHED' };
  const frierenS3 = { ...createFallbackAnimeEntry('209939'), title: 'Sousou no Frieren 3rd Season', status: 'NOT_YET_RELEASED' };
  const kagurabachi = { ...createFallbackAnimeEntry('211496'), title: 'Kagurabachi', status: 'NOT_YET_RELEASED' };
  const oshiS4 = { ...createFallbackAnimeEntry('209827'), title: '[Oshi no Ko] Final Season', status: 'NOT_YET_RELEASED' };

  assert.equal(shouldQueryTenraiForSearch('One Piece', [onePiece, onePieceRemake]), false);
  assert.equal(shouldQueryTenraiForSearch('Frieren', [frieren, frierenS3]), false);
  assert.equal(shouldQueryTenraiForSearch('Kagurabachi', [kagurabachi]), true);
  assert.equal(shouldQueryTenraiForSearch('Oshi no Ko Final Season', [oshiS4]), true);
  assert.equal(shouldQueryTenraiForSearch('Unknown Upcoming', []), true);
});

test('mergeAnimeSearchResults never lets Tenrai upcoming data overwrite a released entry', () => {
  const released = {
    ...createFallbackAnimeEntry('150672'),
    malId: 52034,
    status: 'FINISHED',
    synopsis: 'Released AniList synopsis',
  };
  const upcoming = mapTenraiAnimeToEntry({
    mal_id: 52034,
    title: 'Oshi no Ko',
    status: 'Not yet aired',
    synopsis: 'Should not overwrite',
  });
  const [merged] = mergeAnimeSearchResults([released], [upcoming]);
  assert.equal(merged.status, 'FINISHED');
  assert.equal(merged.isUpcoming, undefined);
  assert.equal(merged.synopsis, 'Released AniList synopsis');
});

