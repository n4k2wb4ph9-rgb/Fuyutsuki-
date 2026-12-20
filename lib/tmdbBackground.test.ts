import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { resolveTmdbBackground } from './tmdbBackground.ts';

const originalFetch = globalThis.fetch;
const savedEnv = {
  access: process.env.TMDB_ACCESS_TOKEN,
  legacy: process.env.TMDB_READ_ACCESS_TOKEN,
  apiKey: process.env.TMDB_API_KEY,
};

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (savedEnv.access === undefined) delete process.env.TMDB_ACCESS_TOKEN;
  else process.env.TMDB_ACCESS_TOKEN = savedEnv.access;
  if (savedEnv.legacy === undefined) delete process.env.TMDB_READ_ACCESS_TOKEN;
  else process.env.TMDB_READ_ACCESS_TOKEN = savedEnv.legacy;
  if (savedEnv.apiKey === undefined) delete process.env.TMDB_API_KEY;
  else process.env.TMDB_API_KEY = savedEnv.apiKey;
});

test('resolves an unknown TMDB media type by trying TV then movie and returns only backdrop artwork', async () => {
  process.env.TMDB_ACCESS_TOKEN = 'unit-test-secret';
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  delete process.env.TMDB_API_KEY;
  const requested: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    requested.push(url);
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer unit-test-secret');
    if (url.includes('/tv/65313?')) {
      return new Response(JSON.stringify({ id: 65313, backdrop_path: null, images: { backdrops: [] } }), { status: 200 });
    }
    assert.match(url, /\/movie\/65313\?/);
    return new Response(JSON.stringify({
      id: 65313,
      backdrop_path: '/movie-backdrop.jpg',
      poster_path: '/poster.jpg',
      images: { backdrops: [{ file_path: '/movie-backdrop.jpg', width: 1920, height: 1080 }] },
    }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbBackground({ tmdbId: 65313, title: 'Example Anime' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.mediaType, 'movie');
  assert.equal(result.backdropUrl, 'https://image.tmdb.org/t/p/original/movie-backdrop.jpg');
  assert.equal(result.posterUrl, 'https://image.tmdb.org/t/p/original/poster.jpg');
  assert.equal(result.width, 1920);
  assert.equal(requested.length, 2);
});

test('uses AniList title metadata to search TMDB when a legacy request only has a MAL ID', async () => {
  process.env.TMDB_ACCESS_TOKEN = 'unit-test-secret';
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  delete process.env.TMDB_API_KEY;
  const urls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    urls.push(url);
    if (url.startsWith('https://anikura.club/')) return new Response('{}', { status: 404 });
    if (url === 'https://graphql.anilist.co') {
      return new Response(JSON.stringify({ data: { Media: {
        format: 'TV',
        seasonYear: 2021,
        title: { english: 'MAL Example Series', romaji: 'MAL Example Series', native: null },
        externalLinks: [],
      } } }), { status: 200 });
    }
    if (url.includes('/search/multi?')) {
      const search = new URL(url);
      assert.equal(search.searchParams.get('query'), 'MAL Example Series');
      return new Response(JSON.stringify({ results: [{
        id: 456,
        media_type: 'tv',
        name: 'MAL Example Series',
        first_air_date: '2021-01-01',
        genre_ids: [16],
      }] }), { status: 200 });
    }
    assert.match(url, /\/tv\/456\?/);
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer unit-test-secret');
    return new Response(JSON.stringify({
      id: 456,
      backdrop_path: '/mal-example-backdrop.jpg',
      images: { backdrops: [] },
    }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbBackground({ malId: 999 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.tmdbId, 456);
  assert.equal(result.mediaType, 'tv');
  assert.equal(result.backdropUrl, 'https://image.tmdb.org/t/p/original/mal-example-backdrop.jpg');
  assert.ok(urls.some((url) => url.includes('/search/multi?')));
});

test('uses TMDB search media type when app format incorrectly labels a movie as TV', async () => {
  process.env.TMDB_ACCESS_TOKEN = 'unit-test-secret';
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  delete process.env.TMDB_API_KEY;
  const requested: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    requested.push(url);
    if (url.includes('/search/multi?')) {
      return new Response(JSON.stringify({ results: [{
        id: 372058,
        media_type: 'movie',
        title: 'Your Name.',
        release_date: '2016-08-26',
        genre_ids: [16, 18],
      }] }), { status: 200 });
    }
    assert.match(url, /\/movie\/372058\?/);
    return new Response(JSON.stringify({
      id: 372058,
      backdrop_path: '/your-name-backdrop.jpg',
      images: { backdrops: [] },
    }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbBackground({
    title: 'Your Name.',
    year: 2016,
    format: 'TV',
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.tmdbId, 372058);
  assert.equal(result.mediaType, 'movie');
  assert.equal(result.backdropUrl, 'https://image.tmdb.org/t/p/original/your-name-backdrop.jpg');
  assert.ok(requested.some((url) => url.includes('/movie/372058?')));
});

test('returns a structured configuration failure without contacting upstream services', async () => {
  delete process.env.TMDB_ACCESS_TOKEN;
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  delete process.env.TMDB_API_KEY;
  globalThis.fetch = (async () => {
    throw new Error('Unexpected upstream request');
  }) as typeof fetch;

  assert.deepEqual(await resolveTmdbBackground({ tmdbId: 1 }), {
    ok: false,
    reason: 'not_configured',
    error: 'TMDB is not configured on the server.',
  });
});
