import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry } from '../data/mockData';
import {
  clearAnikuraMemoryCaches,
  fetchAnikuraCatalog,
  fetchAnikuraComments,
  fetchAnikuraSearch,
  fetchAnikuraTop,
  mapAnikuraMetadataToAnimeEntry,
  mergeAnikuraMetadataIntoAnimeEntry,
  normalizeAnikuraMetadata,
  resolveAnikuraIds,
} from './anikuraCatalog';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleCatalog = {
  id: 1384,
  mal_id: 1234,
  anilist_id: 5678,
  kitsu_id: 7890,
  tmdb_id: 4321,
  title: {
    english: 'Erased',
    romaji: 'Boku dake ga Inai Machi',
    native: '僕だけがいない街',
  },
  description: 'A mystery drama about a man who can travel back in time.',
  poster: 'https://www.anikura.club/media/anime/1384/poster.jpg',
  banner: 'https://www.anikura.club/media/anime/1384/background.jpg',
  year: 2016,
  status: 'FINISHED',
  score: 8.6,
  episode_count: 12,
  duration: 23,
  genres: ['Mystery', 'Thriller'],
  episodes: [
    { number: 2, title: 'Palm of the Hand', synopsis: 'Episode two.' },
    { number: 1, title: 'Flashing Before My Eyes', synopsis: 'Episode one.' },
  ],
  ratings: { MAL: '8.3', AniList: 86 },
};

test('normalizes Anikura IDs, localized titles, artwork, ratings, and ordered episode names', () => {
  const metadata = normalizeAnikuraMetadata(sampleCatalog);
  assert.ok(metadata);
  assert.equal(metadata.title, 'Erased');
  assert.equal(metadata.romajiTitle, 'Boku dake ga Inai Machi');
  assert.equal(metadata.nativeTitle, '僕だけがいない街');
  assert.equal(metadata.kitsuId, 7890);
  assert.equal(metadata.malId, 1234);
  assert.equal(metadata.anilistId, 5678);
  assert.equal(metadata.tmdbId, 4321);
  assert.equal(metadata.poster, 'https://www.anikura.club/media/anime/1384/poster.jpg');
  assert.equal(metadata.banner, 'https://www.anikura.club/media/anime/1384/background.jpg');
  assert.equal(metadata.score, 86);
  assert.equal(metadata.totalEpisodes, 12);
  assert.deepEqual(metadata.episodes.map((episode) => [episode.number, episode.title]), [
    [1, 'Flashing Before My Eyes'],
    [2, 'Palm of the Hand'],
  ]);
  assert.equal(metadata.ratings.length, 2);
});

test('normalization rejects foreign artwork and constructs the Anikura media CDN paths from catalog IDs', () => {
  const metadata = normalizeAnikuraMetadata({
    id: 1384,
    title: 'Erased',
    poster: 'https://s4.anilist.co/cover.jpg',
    banner: 'https://s4.anilist.co/banner.jpg',
  });
  assert.ok(metadata);
  assert.equal(metadata.poster, 'https://www.anikura.club/media/anime/1384/poster.jpg');
  assert.equal(metadata.banner, 'https://www.anikura.club/media/anime/1384/background.jpg');

  const noCatalogId = normalizeAnikuraMetadata({
    title: 'Artwork unavailable',
    banner: 'https://image.tmdb.org/backdrop.jpg',
  });
  assert.ok(noCatalogId);
  assert.equal(noCatalogId.banner, undefined);

  const anilistOnly = normalizeAnikuraMetadata({
    anilist_id: 21234,
    title: 'Erased',
    banner: 'https://s4.anilist.co/banner.jpg',
  });
  assert.ok(anilistOnly);
  assert.equal(anilistOnly.anikuraId, undefined);
  assert.equal(anilistOnly.banner, undefined, 'AniList ID must not be treated as an Anikura catalog ID');
});

test('catalog lookup retries directly against the public Anikura API by MAL and AniList IDs when the app proxy fails', async () => {
  clearAnikuraMemoryCaches();
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  const requestedUrls: string[] = [];
  console.warn = () => {};
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.startsWith('/api/metadata/anikura/catalog?')) {
      return mockJsonResponse({ ok: false, error: 'proxy unavailable' }, 502);
    }
    if (url.startsWith('https://anikura.club/api/v1/catalog?')) {
      return mockJsonResponse({ ok: true, data: sampleCatalog });
    }
    throw new Error(`Unexpected catalog request: ${url}`);
  }) as typeof fetch;

  try {
    const metadata = await fetchAnikuraCatalog({ malId: 31043, anilistId: 21234 }, { bypassCache: true });
    assert.ok(metadata);
    assert.equal(metadata.anikuraId, '1384');
    assert.equal(metadata.banner, 'https://www.anikura.club/media/anime/1384/background.jpg');
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[0], /mal=31043&anilist=21234/);
    assert.match(requestedUrls[1], /mal=31043&anilist=21234/);
  } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
    clearAnikuraMemoryCaches();
  }
});

test('maps normalized catalog data to app metadata and keeps Anikura artwork ahead of AIO', () => {
  const metadata = normalizeAnikuraMetadata(sampleCatalog);
  assert.ok(metadata);
  const base = createFallbackAnimeEntry('5678');
  const entry = mapAnikuraMetadataToAnimeEntry(metadata, 0, base);
  const merged = mergeAnikuraMetadataIntoAnimeEntry(entry, metadata, {
    id: '5678',
    name: 'AIO title',
    description: 'AIO summary',
    poster: 'https://aio.example/poster.jpg',
    background: 'https://aio.example/background.jpg',
    logo: 'https://aio.example/logo.png',
    year: null,
    genres: [],
    runtime: null,
    status: null,
    videos: [],
  });

  assert.equal(merged.id, '5678');
  assert.equal(merged.malId, 1234);
  assert.equal(merged.anilistId, 5678);
  assert.equal(merged.posterUrl, 'https://www.anikura.club/media/anime/1384/poster.jpg');
  assert.equal(merged.anikuraPoster, 'https://www.anikura.club/media/anime/1384/poster.jpg');
  assert.equal(merged.bannerImage, 'https://www.anikura.club/media/anime/1384/background.jpg');
  assert.equal(merged.anikuraBanner, 'https://www.anikura.club/media/anime/1384/background.jpg');
  assert.equal(merged.logoUrl, 'https://aio.example/logo.png');
  assert.equal(merged.anikuraEpisodes, true);
  assert.equal(merged.seasons?.[0]?.episodes[0]?.title, 'Flashing Before My Eyes');
});

test('Erased search results resolve to detail metadata with Anikura poster, banner, and episode names', async () => {
  clearAnikuraMemoryCaches();
  const originalFetch = globalThis.fetch;
  const requestedPaths: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedPaths.push(url);
    if (url.startsWith('/api/metadata/anikura/search?')) {
      return mockJsonResponse({ ok: true, data: [sampleCatalog] });
    }
    if (url.startsWith('/api/metadata/anikura/catalog?')) {
      return mockJsonResponse({ ok: true, data: sampleCatalog });
    }
    throw new Error(`Unexpected request in Erased search flow: ${url}`);
  }) as typeof fetch;

  try {
    const results = await fetchAnikuraSearch('Erased', { bypassCache: true });
    const searchResult = results.find((entry) => entry.title === 'Erased');
    assert.ok(searchResult);
    assert.equal(searchResult.id, '5678');

    const metadata = await fetchAnikuraCatalog(
      {
        anikuraId: searchResult.anikuraId,
        kitsuId: searchResult.kitsuId,
        malId: searchResult.malId,
        anilistId: searchResult.anilistId,
        tmdbId: searchResult.tmdbId,
        title: searchResult.title,
      },
      { bypassCache: true }
    );
    const detail = mergeAnikuraMetadataIntoAnimeEntry(searchResult, metadata, {
      id: '5678',
      name: 'AIO title',
      description: 'AIO summary',
      poster: 'https://aio.example/poster.jpg',
      background: 'https://aio.example/background.jpg',
      logo: 'https://aio.example/logo.png',
      year: null,
      genres: [],
      runtime: null,
      status: null,
      videos: [],
    });

    assert.equal(detail.posterUrl, 'https://www.anikura.club/media/anime/1384/poster.jpg');
    assert.equal(detail.bannerImage, 'https://www.anikura.club/media/anime/1384/background.jpg');
    assert.equal(detail.heroUrl, 'https://www.anikura.club/media/anime/1384/background.jpg');
    assert.equal(detail.logoUrl, 'https://aio.example/logo.png');
    assert.deepEqual(
      detail.seasons?.[0]?.episodes.map((episode) => [episode.number, episode.title]),
      [
        [1, 'Flashing Before My Eyes'],
        [2, 'Palm of the Hand'],
      ]
    );
    assert.ok(requestedPaths.some((url) => url.startsWith('/api/metadata/anikura/search?')));
    assert.ok(requestedPaths.some((url) => url.startsWith('/api/metadata/anikura/catalog?')));
  } finally {
    globalThis.fetch = originalFetch;
    clearAnikuraMemoryCaches();
  }
});

test('Anikura top feed sends filter/page/limit and caches normalized results', async () => {
  clearAnikuraMemoryCaches();
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  let requestUrl = '';
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestCount += 1;
    requestUrl = String(input);
    return mockJsonResponse({ ok: true, data: [sampleCatalog] });
  }) as typeof fetch;

  try {
    const first = await fetchAnikuraTop('airing', { page: 2, limit: 24 });
    const second = await fetchAnikuraTop('airing', { page: 2, limit: 24 });
    assert.equal(requestCount, 1);
    assert.match(requestUrl, /\/top\?filter=airing&page=2&limit=24$/);
    assert.equal(first[0]?.title, 'Erased');
    assert.equal(second[0]?.anikuraPoster, 'https://www.anikura.club/media/anime/1384/poster.jpg');
  } finally {
    globalThis.fetch = originalFetch;
    clearAnikuraMemoryCaches();
  }
});

test('Anikura response caches survive a page-level memory reset in localStorage and expire on TTL', async () => {
  clearAnikuraMemoryCaches();
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map<string, string>();
  let now = 2_000_000;
  let requestCount = 0;
  Date.now = () => now;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return values.size;
      },
      key: (index: number) => Array.from(values.keys())[index] ?? null,
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  globalThis.fetch = (async () => {
    requestCount += 1;
    return mockJsonResponse({ ok: true, data: [sampleCatalog] });
  }) as typeof fetch;

  try {
    const first = await fetchAnikuraTop('popular', { page: 1, limit: 20 });
    assert.equal(requestCount, 1);
    assert.equal(first[0]?.title, 'Erased');
    assert.ok(
      [...values.keys()].some((key) => key.startsWith('anikura.response-cache.v8:discovery:')),
      'normalized feed response should be persisted'
    );

    clearAnikuraMemoryCaches();
    const restored = await fetchAnikuraTop('popular', { page: 1, limit: 20 });
    assert.equal(requestCount, 1, 'persistent response should avoid another fetch after memory reset');
    assert.equal(restored[0]?.anikuraPoster, 'https://www.anikura.club/media/anime/1384/poster.jpg');

    now += 5 * 60 * 1_000 + 1;
    await fetchAnikuraTop('popular', { page: 1, limit: 20 });
    assert.equal(requestCount, 2, 'expired persistent responses should be fetched again');
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
    if (previousStorage) {
      Object.defineProperty(globalThis, 'localStorage', previousStorage);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
    clearAnikuraMemoryCaches();
  }
});

test('comments normalize user identity and cache by MAL ID plus episode for four minutes', async () => {
  clearAnikuraMemoryCaches();
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let now = 1_000_000;
  let requestCount = 0;
  Date.now = () => now;
  globalThis.fetch = (async () => {
    requestCount += 1;
    return mockJsonResponse({
      ok: true,
      data: {
        count: 1,
        comments: [
          {
            id: 'c1',
            body: 'The reveal in this episode is incredible.',
            user: { username: 'viewer', avatar: 'https://images.example/avatar.png' },
            created_at: '2025-02-03T12:00:00Z',
          },
        ],
      },
    });
  }) as typeof fetch;

  try {
    const first = await fetchAnikuraComments(1234, 2);
    const cached = await fetchAnikuraComments(1234, 2);
    assert.equal(requestCount, 1);
    assert.equal(first.comments[0]?.username, 'viewer');
    assert.equal(first.comments[0]?.avatar, 'https://images.example/avatar.png');
    assert.equal(first.comments[0]?.body, 'The reveal in this episode is incredible.');
    assert.equal(cached.count, 1);

    now += 4 * 60 * 1_000 + 1;
    await fetchAnikuraComments(1234, 2);
    assert.equal(requestCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
    clearAnikuraMemoryCaches();
  }
});

test('permanent localStorage Kitsu mappings resolve MAL without a network request', async () => {
  clearAnikuraMemoryCaches();
  const originalFetch = globalThis.fetch;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map<string, string>([
    [
      'anikura.kitsu-mappings.v1',
      JSON.stringify({
        'kitsu:7890': { kitsuId: 7890, malId: 1234, anilistId: 5678 },
      }),
    ],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  globalThis.fetch = (async () => {
    throw new Error('A persisted Kitsu mapping should avoid the network.');
  }) as typeof fetch;

  try {
    const ids = await resolveAnikuraIds({ kitsuId: 7890 }, undefined, { require: 'mal' });
    assert.deepEqual(ids, { kitsuId: 7890, malId: 1234, anilistId: 5678, tmdbId: undefined });
    assert.ok(values.has('anikura.kitsu-mappings.v1'));
  } finally {
    globalThis.fetch = originalFetch;
    if (previousStorage) {
      Object.defineProperty(globalThis, 'localStorage', previousStorage);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
    clearAnikuraMemoryCaches();
  }
});


test('Anikura API error envelopes are rejected rather than treated as empty metadata', async () => {
  clearAnikuraMemoryCaches();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => mockJsonResponse({ ok: false, error: 'upstream unavailable' })) as typeof fetch;
  try {
    await assert.rejects(fetchAnikuraTop('popular'), /upstream unavailable/);
  } finally {
    globalThis.fetch = originalFetch;
    clearAnikuraMemoryCaches();
  }
});
