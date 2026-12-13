import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry } from '../data/mockData';
import { buildCommunityProfileSections } from './communityProfile';
import type { ExternalUserProfile } from './profileData';

const profile: ExternalUserProfile = {
  provider: 'anilist', username: 'Visitor',
  stats: { completedCount: 1, watchingCount: 1, planToWatchCount: 0, episodesWatched: 10, minutesWatched: 200 },
  favorites: [{ ...createFallbackAnimeEntry('fav'), title: 'Favorite', genres: ['Drama'] }],
  watching: [{ ...createFallbackAnimeEntry('watch'), title: 'Watching', mediaFormat: 'MOVIE', trailers: [{ id: 'pv', title: 'Trailer', url: 'https://www.youtube.com/watch?v=pv' }] }],
  completed: [{ ...createFallbackAnimeEntry('done'), title: 'Completed' }],
};

test('public sections use only the visited profile and omit empty lists', () => {
  const data = buildCommunityProfileSections(profile);
  assert.deepEqual(data.topAnime.map((a) => a.id), ['fav', 'watch', 'done']);
  assert.deepEqual(data.movies.map((a) => a.id), ['watch']);
  assert.deepEqual(data.trailers.map((a) => a.id), ['watch']);
  assert.deepEqual(data.lists.map((list) => list.id), ['favorites', 'watching']);
  assert.deepEqual(data.completed.map((a) => a.id), ['done']);
  const empty = buildCommunityProfileSections({ ...profile, favorites: [], watching: [], completed: [], entries: [] });
  assert.deepEqual(empty.pool, []);
  assert.deepEqual(empty.lists, []);
  assert.deepEqual(empty.movies, []);
});
