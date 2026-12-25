import assert from 'node:assert/strict';
import test from 'node:test';
import { buildClientSeasonCacheKey } from './tmdbArtwork';

test('TMDB detail metadata cache uses AniList entry ID and selected season', () => {
  const seasonOne = buildClientSeasonCacheKey('tv', 'tmdb-123', 1, { anilistId: 10, malId: 20 });
  const seasonTwo = buildClientSeasonCacheKey('tv', 'tmdb-123', 2, { anilistId: 10, malId: 20 });
  const otherAnime = buildClientSeasonCacheKey('tv', 'tmdb-123', 2, { anilistId: 11, malId: 21 });
  const movie = buildClientSeasonCacheKey('movie', 'tmdb-123', null, { anilistId: 10, malId: 20 });
  assert.match(seasonOne, /^tmdb_metadata_v7_tv_/);
  assert.notEqual(seasonOne, seasonTwo);
  assert.notEqual(seasonTwo, otherAnime);
  assert.match(seasonTwo, /al-10_s2$/);
  assert.match(movie, /^tmdb_metadata_v7_movie_/);
});
