import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry } from '../types/anime';
import {
  mergeAnimeSearchResults,
  searchLocalAnime,
  shouldQueryTenraiForSearch,
} from './searchCatalog';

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

test('mergeAnimeSearchResults prefers AniList entry over upcoming-only duplicate', () => {
  const anilist = {
    ...createFallbackAnimeEntry('anilist'),
    malId: 21,
    title: 'One Piece',
    status: 'RELEASING',
    isUpcoming: false,
  };
  const upcoming = {
    ...createFallbackAnimeEntry('upcoming'),
    malId: 21,
    title: 'One Piece',
    status: 'NOT_YET_RELEASED',
    isUpcoming: true,
    synopsis: 'Upcoming synopsis',
  };
  const [merged] = mergeAnimeSearchResults([upcoming], [anilist]);
  assert.equal(merged.id, 'anilist');
  assert.equal(merged.isUpcoming, false);
});


test('shouldQueryTenraiForSearch is limited to upcoming-only search cases', () => {
  assert.equal(shouldQueryTenraiForSearch('One Piece', []), true);
  assert.equal(shouldQueryTenraiForSearch('Frieren', [
    { ...createFallbackAnimeEntry('1'), status: 'FINISHED' },
  ]), false);
  assert.equal(shouldQueryTenraiForSearch('Dandadan', [
    { ...createFallbackAnimeEntry('2'), isUpcoming: true, status: 'NOT_YET_RELEASED' },
  ]), true);
  assert.equal(shouldQueryTenraiForSearch('x', []), false);
});


test('mergeAnimeSearchResults never lets upcoming data overwrite a released entry', () => {
  const released = {
    ...createFallbackAnimeEntry('released'),
    malId: 1,
    title: 'Released Show',
    status: 'FINISHED',
    isUpcoming: false,
  };
  const upcoming = {
    ...createFallbackAnimeEntry('upcoming'),
    malId: 1,
    title: 'Released Show',
    status: 'NOT_YET_RELEASED',
    isUpcoming: true,
  };
  const [merged] = mergeAnimeSearchResults([upcoming], [released]);
  assert.equal(merged.id, 'released');
  assert.equal(merged.isUpcoming, false);
});


