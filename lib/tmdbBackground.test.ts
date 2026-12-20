import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { getTmdbHealth, resolveTmdbHero } from './tmdbBackground.ts';

const originalFetch = globalThis.fetch;
const originalNow = Date.now;
const savedEnv = {
  access: process.env.TMDB_ACCESS_TOKEN,
  legacy: process.env.TMDB_READ_ACCESS_TOKEN,
  apiKey: process.env.TMDB_API_KEY,
};

afterEach(() => {
  globalThis.fetch = originalFetch;
  Date.now = originalNow;
  if (savedEnv.access === undefined) delete process.env.TMDB_ACCESS_TOKEN;
  else process.env.TMDB_ACCESS_TOKEN = savedEnv.access;
  if (savedEnv.legacy === undefined) delete process.env.TMDB_READ_ACCESS_TOKEN;
  else process.env.TMDB_READ_ACCESS_TOKEN = savedEnv.legacy;
  if (savedEnv.apiKey === undefined) delete process.env.TMDB_API_KEY;
  else process.env.TMDB_API_KEY = savedEnv.apiKey;
});

function configureToken() {
  process.env.TMDB_ACCESS_TOKEN = 'unit-test-secret';
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  delete process.env.TMDB_API_KEY;
}

test('ERASED selects the highest-rated maximum-width language-neutral poster with original URL', async () => {
  configureToken();
  let requestUrl = '';
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requestUrl = String(input);
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer unit-test-secret');
    return new Response(JSON.stringify({
      id: 65249,
      poster_path: '/tagged-poster.jpg',
      images: { posters: [
        { file_path: '/english-3000.jpg', iso_639_1: 'en', width: 3000, height: 4500, vote_average: 10, vote_count: 99 },
        { file_path: '/neutral-1500.jpg', iso_639_1: null, width: 1500, height: 2250, vote_average: 9.9, vote_count: 90 },
        { file_path: '/neutral-2000-lower.jpg', iso_639_1: null, width: 2000, height: 3000, vote_average: 8.9, vote_count: 70 },
        { file_path: '/neutral-2000-winner.jpg', iso_639_1: null, width: 2000, height: 3000, vote_average: 9.5, vote_count: 30 },
      ] },
    }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 65249, mediaType: 'tv', title: 'ERASED' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(requestUrl, /\/tv\/65249\?/);
  const query = new URL(requestUrl).searchParams;
  assert.equal(query.get('append_to_response'), 'images');
  assert.equal(query.get('include_image_language'), 'en,null');
  assert.equal(result.posterPath, '/neutral-2000-winner.jpg');
  assert.equal(result.heroUrl, 'https://image.tmdb.org/t/p/original/neutral-2000-winner.jpg');
  assert.equal(result.width, 2000);
  assert.equal(result.height, 3000);
  assert.equal(result.iso_639_1, null);
});

test('when no high-resolution neutral poster exists, choose the highest-resolution poster then top-level poster_path', async () => {
  configureToken();
  const responses = [
    { images: { posters: [
      { file_path: '/neutral-small.jpg', iso_639_1: null, width: 900, height: 1350 },
      { file_path: '/english-largest.jpg', iso_639_1: 'en', width: 1800, height: 2700, vote_average: 8 },
    ] } },
    { poster_path: '/top-level-poster.jpg', images: { posters: [] } },
  ];
  globalThis.fetch = (async () => new Response(JSON.stringify(responses.shift()), { status: 200 })) as typeof fetch;

  const first = await resolveTmdbHero({ tmdbId: 30001, mediaType: 'tv' });
  assert.equal(first.ok, true);
  if (first.ok) assert.equal(first.posterPath, '/english-largest.jpg');
  const second = await resolveTmdbHero({ tmdbId: 30002, mediaType: 'movie' });
  assert.equal(second.ok, true);
  if (second.ok) assert.equal(second.posterPath, '/top-level-poster.jpg');
});

test('movie anime uses the TMDB movie details endpoint', async () => {
  configureToken();
  const urls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    urls.push(url);
    assert.match(url, /\/movie\/372058\?/);
    return new Response(JSON.stringify({
      images: { posters: [{ file_path: '/your-name.jpg', iso_639_1: null, width: 2000, height: 3000 }] },
    }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 372058, mediaType: 'movie', format: 'MOVIE' });
  assert.equal(result.ok, true);
  assert.equal(urls.length, 1);
  assert.ok(urls[0].includes('/movie/372058?'));
});

test('an empty TMDB search returns no_tmdb_id', async () => {
  configureToken();
  let requestCount = 0;
  globalThis.fetch = (async () => {
    requestCount += 1;
    return new Response(JSON.stringify({ results: [] }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({ title: 'No Such Anime', year: 2001, format: 'TV' });
  assert.deepEqual(result, { ok: false, reason: 'no_tmdb_id' });
  assert.equal(requestCount, 1);
});

test('successful posters are cached for 24 hours', async () => {
  configureToken();
  let now = 1_000_000;
  Date.now = () => now;
  let requestCount = 0;
  globalThis.fetch = (async () => {
    requestCount += 1;
    return new Response(JSON.stringify({
      images: { posters: [{ file_path: '/cached-poster.jpg', iso_639_1: null, width: 2000, height: 3000 }] },
    }), { status: 200 });
  }) as typeof fetch;

  const input = { tmdbId: 7722, mediaType: 'tv' as const };
  const first = await resolveTmdbHero(input);
  now += 23 * 60 * 60_000;
  const cached = await resolveTmdbHero(input);
  assert.equal(first.ok, true);
  assert.equal(cached.ok, true);
  assert.equal(cached.cached, true);
  assert.equal(requestCount, 1);
  now += 2 * 60 * 60_000;
  await resolveTmdbHero(input);
  assert.equal(requestCount, 2);
});

test('failures are cached for 5 minutes and missing credentials report unconfigured', async () => {
  configureToken();
  let now = 2_000_000;
  Date.now = () => now;
  let requestCount = 0;
  globalThis.fetch = (async () => {
    requestCount += 1;
    return new Response(JSON.stringify({ results: [] }), { status: 200 });
  }) as typeof fetch;
  const missing = { title: 'Missing', year: 2000, format: 'TV' };
  await resolveTmdbHero(missing);
  now += 4 * 60_000;
  const cachedFailure = await resolveTmdbHero(missing);
  assert.equal(cachedFailure.ok, false);
  assert.equal(cachedFailure.cached, true);
  assert.equal(requestCount, 1);
  now += 2 * 60_000;
  await resolveTmdbHero(missing);
  assert.equal(requestCount, 2);

  delete process.env.TMDB_ACCESS_TOKEN;
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  delete process.env.TMDB_API_KEY;
  assert.deepEqual(getTmdbHealth(), { ok: true, configured: false, authMode: null });
  assert.deepEqual(await resolveTmdbHero({ tmdbId: 1, mediaType: 'tv' }), {
    ok: false,
    reason: 'not_configured',
    error: 'TMDB is not configured on the server.',
  });
});
