import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry } from '../types/anime';
import {
  __resetTenraiStateForTests,
  fetchTenraiUpcoming,
  fetchUpcomingOnly,
  formatTenraiReleaseDate,
  mapTenraiAnimeToEntry,
  mergeTenraiWithExistingEntries,
  TENRAI_UPCOMING_CACHE_KEY,
  type TenraiAnime,
} from './tenrai';

test('formats exact and partial Tenrai dates without adding precision', () => {
  assert.equal(formatTenraiReleaseDate('2027-04-12'), 'April 12, 2027');
  assert.equal(formatTenraiReleaseDate('2027-04'), 'April 2027');
  assert.equal(formatTenraiReleaseDate('2027'), '2027');
  assert.equal(formatTenraiReleaseDate(null), 'Release date TBA');
  assert.equal(formatTenraiReleaseDate('not-a-date'), 'Release date TBA');
});

test('maps an upcoming entry honestly and reuses matched AniList artwork', () => {
  const existing = {
    ...createFallbackAnimeEntry('456'),
    malId: 123,
    posterUrl: 'https://images.example/anilist-poster.jpg',
    bannerImage: 'https://images.example/anilist-banner.jpg',
    anilistPoster: 'https://images.example/anilist-poster.jpg',
  };
  const row: TenraiAnime = {
    mal_id: 123,
    title: 'Kagurabachi',
    title_english: 'Kagurabachi',
    title_japanese: 'カグラバチ',
    type: 'TV',
    episodes: null,
    status: 'Not yet aired',
    aired: { from: '2027-10' },
    score: null,
    synopsis: null,
    studios: [],
    genres: [{ name: 'Action' }],
    themes: [{ name: 'Revenge' }],
    demographics: [],
    approved: false,
    images: { jpg: { large_image_url: 'https://images.example/mal-poster.jpg' } },
  };
  const [mapped] = mergeTenraiWithExistingEntries([row], [existing]);

  assert.equal(mapped.id, '456');
  assert.equal(mapped.malId, 123);
  assert.equal(mapped.anilistId, 456);
  assert.equal(mapped.isUpcoming, true);
  assert.equal(mapped.status, 'Not yet aired');
  assert.equal(mapped.totalEpisodes, undefined);
  assert.equal(mapped.upcoming?.episodes, undefined);
  assert.equal(mapped.upcoming?.releaseDateLabel, 'October 2027');
  assert.equal(mapped.upcoming?.approved, false);
  assert.deepEqual(mapped.genres, ['Action', 'Revenge']);
  assert.equal(mapped.posterUrl, 'https://images.example/anilist-poster.jpg');
  assert.equal(mapped.bannerImage, 'https://images.example/anilist-banner.jpg');
  assert.equal(mapped.synopsis, '');
  assert.equal(mapped.nativeTitle, 'カグラバチ');
});

test('uses the MAL id when no AniList cross-reference exists and never fabricates details', () => {
  const mapped = mapTenraiAnimeToEntry({
    mal_id: 987654,
    title: 'Unannounced Series',
    episodes: null,
    aired: { from: null },
    studios: [],
    genres: [],
    themes: [],
    demographics: [],
  });
  assert.equal(mapped.id, 'mal-987654');
  assert.equal(mapped.upcoming?.releaseDateLabel, 'Release date TBA');
  assert.equal(mapped.totalEpisodes, undefined);
  assert.equal(mapped.studio, 'Unknown');
  assert.equal(mapped.synopsis, '');
});

test('uses the requested Tenrai upcoming query and respects Retry-After before retrying once', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let stored = '';
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => key === TENRAI_UPCOMING_CACHE_KEY ? stored || null : null,
      setItem: (key: string, value: string) => { if (key === TENRAI_UPCOMING_CACHE_KEY) stored = value; },
    },
  });
  let calls = 0;
  const requestUrls: string[] = [];
  globalThis.fetch = async (input) => {
    requestUrls.push(String(input));
    calls += 1;
    if (calls === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '0.05' } });
    return Response.json({ data: [{ mal_id: 42, title: 'Test anime' }] });
  };
  try {
    __resetTenraiStateForTests();
    const started = Date.now();
    const rows = await fetchTenraiUpcoming(undefined, true);
    assert.equal(rows[0]?.mal_id, 42);
    assert.equal(calls, 2);
    assert.ok(Date.now() - started >= 50);
    assert.match(requestUrls[0], /\/seasons\/upcoming\?/);
    const query = new URL(requestUrls[0]).searchParams;
    assert.equal(query.get('sfw'), 'true');
    assert.equal(query.get('sfw-strict'), 'true');
    assert.equal(query.get('unapproved'), 'true');
    assert.equal(query.get('limit'), '20');
    assert.equal(query.get('order_by'), 'members');
    assert.ok(stored.includes('Test anime'));
  } finally {
    globalThis.fetch = previousFetch;
    __resetTenraiStateForTests();
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('strips raw HTML tags and entities from Tenrai synopsis fields', () => {
  const mapped = mapTenraiAnimeToEntry({
    mal_id: 63794,
    title: '[Oshi no Ko] Final Season',
    synopsis: 'The <i>final</i> chapter of Aqua &amp; Ruby.<br><br>No <b>secrets</b> remain.',
    status: 'Not yet aired',
    studios: [{ name: 'Doga Kobo' }],
    genres: [{ name: 'Drama' }],
    themes: [],
    demographics: [],
  });

  assert.equal(mapped.synopsis, 'The final chapter of Aqua & Ruby. No secrets remain.');
  assert.equal(mapped.synopsis.includes('<'), false);
  assert.equal(mapped.synopsis.includes('>'), false);
});

test('fetchUpcomingOnly blocks released and airing anime without calling Tenrai', async () => {
  const previousFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('Tenrai should not be called for released or airing anime');
  };
  try {
    const finished = await fetchUpcomingOnly({ malId: 52034, status: 'FINISHED' });
    const releasing = await fetchUpcomingOnly({ malId: 21, status: 'RELEASING' });
    const finishedMal = await fetchUpcomingOnly({ malId: 52991, status: 'Finished Airing' });
    assert.equal(finished, null);
    assert.equal(releasing, null);
    assert.equal(finishedMal, null);
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('fetchUpcomingOnly checks AniList status when unknown and only calls Tenrai for unreleased entries', async () => {
  const previousFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    calledUrls.push(url);
    if (url.includes('graphql.anilist.co')) {
      return Response.json({
        data: { Media: { id: 150672, idMal: 52034, status: 'FINISHED' } },
      });
    }
    return Response.json({
      data: { mal_id: 63794, status: 'Not yet aired', title: '[Oshi no Ko] Final Season', synopsis: '<i>Final</i> arc' },
    });
  };
  try {
    __resetTenraiStateForTests();
    const blocked = await fetchUpcomingOnly({ anilistId: 150672 });
    assert.equal(blocked, null);
    assert.equal(calledUrls.some((url) => url.includes('api.tenrai.org')), false);

    const allowed = await fetchUpcomingOnly({ malId: 63794, status: 'NOT_YET_RELEASED' });
    assert.ok(allowed);
    assert.equal(allowed.malId, 63794);
    assert.equal(allowed.synopsis, 'Final arc');
    assert.equal(calledUrls.some((url) => url.includes('api.tenrai.org/v1/anime/63794/full')), true);
  } finally {
    globalThis.fetch = previousFetch;
    __resetTenraiStateForTests();
  }
});

test('mergeTenraiWithExistingEntries refuses to overwrite released or airing existing entries', () => {
  const released = {
    ...createFallbackAnimeEntry('150672'),
    malId: 52034,
    status: 'FINISHED',
    synopsis: 'Original released synopsis',
  };
  const tenraiRow: TenraiAnime = {
    mal_id: 52034,
    title: 'Oshi no Ko',
    status: 'Not yet aired',
    synopsis: 'Wrong upcoming overwrite',
  };
  const merged = mergeTenraiWithExistingEntries([tenraiRow], [released]);
  assert.equal(merged.length, 0);
});


