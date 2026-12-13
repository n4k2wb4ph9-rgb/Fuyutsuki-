import test from 'node:test';
import assert from 'node:assert/strict';
import type { AniListListsSuccess } from '../api/authClient';
import {
  ANILIST_CACHE_PREFIX,
  ANILIST_LIST_CACHE_TTL_MS,
  clearAniListListsCache,
  getAniListListsCacheKey,
  isAniListListsCacheFresh,
  readAniListListsCache,
  readAniListListsCacheSnapshot,
  writeAniListListsCache,
  type AniListCacheStorage,
} from './anilistCache.ts';

class MemoryStorage implements AniListCacheStorage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  key(index: number): string | null {
    return Array.from(this.values.keys())[index] ?? null;
  }
}

const sampleData: AniListListsSuccess = {
  ok: true,
  count: 1,
  entries: [
    {
      animeId: '21',
      title: 'Bleach',
      status: 'watching',
      progress: 63,
      score: 0,
      coverImage: 'https://img.example/bleach.jpg',
      episodes: 366,
      studio: 'Studio Pierrot',
    },
  ],
  lists: [
    {
      id: 'anilist-list-watching-1',
      name: 'Watching',
      isCustomList: false,
      status: 'CURRENT',
      entries: [
        {
          animeId: '21',
          title: 'Bleach',
          status: 'CURRENT',
          progress: 63,
          score: 0,
          coverImage: 'https://img.example/bleach.jpg',
          episodes: 366,
          studio: 'Studio Pierrot',
        },
      ],
    },
  ],
  favorites: [],
  username: 'Desukkar',
  userId: 123,
};

test('AniList collection cache keys are user-specific and normalized', () => {
  assert.equal(getAniListListsCacheKey('Desukkar'), 'anilist_cache_desukkar_lists');
  assert.equal(getAniListListsCacheKey('  DESUKKAR  '), 'anilist_cache_desukkar_lists');
  assert.equal(getAniListListsCacheKey(123), 'anilist_cache_123_lists');
  assert.equal(getAniListListsCacheKey(''), null);
});

test('AniList collection cache round-trips complete lists, favorites, and metadata', () => {
  const storage = new MemoryStorage();
  assert.equal(writeAniListListsCache('Desukkar', sampleData, storage), true);
  assert.deepEqual(readAniListListsCache('Desukkar', storage), sampleData);
  assert.equal(storage.getItem('anilist_cache_desukkar_lists')?.includes('Studio Pierrot'), true);
});

test('AniList collection cache is fresh for 24 hours and still exposes stale data for background refresh', () => {
  const storage = new MemoryStorage();
  assert.equal(writeAniListListsCache('Desukkar', sampleData, storage), true);
  const snapshot = readAniListListsCacheSnapshot('Desukkar', storage);
  assert.ok(snapshot);
  if (!snapshot) return;

  assert.equal(snapshot.payload.lists.length, 1);
  assert.equal(isAniListListsCacheFresh(snapshot.cachedAt, snapshot.cachedAt), true);
  assert.equal(
    isAniListListsCacheFresh(snapshot.cachedAt, snapshot.cachedAt + ANILIST_LIST_CACHE_TTL_MS - 1),
    true
  );
  assert.equal(
    isAniListListsCacheFresh(snapshot.cachedAt, snapshot.cachedAt + ANILIST_LIST_CACHE_TTL_MS),
    false
  );
  assert.deepEqual(readAniListListsCache('Desukkar', storage), sampleData);
});

test('AniList collection cache ignores invalid envelopes and clears all user keys on logout', () => {
  const storage = new MemoryStorage();
  storage.setItem('anilist_cache_bad_lists', '{not-json');
  storage.setItem('anilist_cache_other_lists', JSON.stringify({ version: 2, payload: sampleData }));
  storage.setItem('unrelated_setting', 'keep');

  assert.equal(readAniListListsCache('bad', storage), null);
  assert.equal(readAniListListsCache('other', storage), null);
  storage.setItem(`${ANILIST_CACHE_PREFIX}desukkar_lists`, JSON.stringify({
    version: 1,
    cachedAt: Date.now(),
    payload: sampleData,
  }));

  clearAniListListsCache(storage);
  assert.equal(storage.length, 1);
  assert.equal(storage.getItem('unrelated_setting'), 'keep');
});
