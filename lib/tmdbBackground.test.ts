import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  buildTmdbArtworkCacheKey,
  getTmdbHealth,
  resolveTmdbHero,
  selectBestPoster,
  selectMovieBackdrop,
  selectTitleLogo,
} from './tmdbBackground.ts';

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

test('ERASED selects the high-resolution language-neutral 2:3 poster and requests images', async () => {
  configureToken();
  const requestUrls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requestUrls.push(String(input));
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer unit-test-secret');
    return new Response(JSON.stringify({
      id: 65249,
      poster_path: '/tagged-poster.jpg',
      images: {
        logos: [
          { file_path: '/erased-ja-logo.png', iso_639_1: 'ja', width: 1500, height: 300 },
          { file_path: '/erased-en-logo.png', iso_639_1: 'en', width: 1200, height: 140 },
          { file_path: '/erased-en-logo-later.png', iso_639_1: 'en', width: 600, height: 100 },
        ],
        posters: [
          { file_path: '/english-3000.jpg', iso_639_1: 'en', width: 3000, height: 4500, vote_average: 10, vote_count: 99 },
          { file_path: '/neutral-1500.jpg', iso_639_1: null, width: 1500, height: 2250, vote_average: 9.9, vote_count: 90 },
          { file_path: '/neutral-2000-lower.jpg', iso_639_1: null, width: 2000, height: 3000, vote_average: 8.9, vote_count: 70 },
          { file_path: '/neutral-2000-winner.jpg', iso_639_1: null, width: 2000, height: 3000, vote_average: 9.5, vote_count: 30 },
          { file_path: '/neutral-landscape.jpg', iso_639_1: null, width: 1920, height: 1080, vote_average: 10, vote_count: 5000 },
        ],
      },
    }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 65249, mediaType: 'tv', title: 'ERASED' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.ok(requestUrls.some((url) => new URL(url).pathname === '/3/tv/65249'));
  const detailsUrl = requestUrls.find((url) => new URL(url).pathname === '/3/tv/65249');
  assert.ok(detailsUrl);
  assert.equal(new URL(detailsUrl).searchParams.get('append_to_response'), 'images');
  assert.equal(new URL(detailsUrl).searchParams.get('include_image_language'), 'ja,en,null');
  assert.equal(result.logoPath, '/erased-en-logo.png');
  assert.equal(result.posterPath, '/neutral-2000-winner.jpg');
  assert.equal(result.heroUrl, 'https://image.tmdb.org/t/p/original/neutral-2000-winner.jpg');
  assert.equal(result.width, 2000);
  assert.equal(result.height, 3000);
  assert.equal(result.iso_639_1, null);
});

test('selects English TMDB logos before lower-language logos', async () => {
  configureToken();
  globalThis.fetch = (async () => new Response(JSON.stringify({
    poster_path: '/poster.jpg',
    images: {
      posters: [{ file_path: '/poster.jpg', iso_639_1: null, width: 1000, height: 1500 }],
      logos: [
        { file_path: '/neutral-title-logo-716x301.png', iso_639_1: null, width: 1432, height: 602 },
        { file_path: '/ja-title-logo-716x301.png', iso_639_1: 'ja', width: 1432, height: 602 },
        { file_path: '/neutral-16x9-logo.png', iso_639_1: null, width: 1920, height: 1080 },
        { file_path: '/english-title-logo.png', iso_639_1: 'en', width: 1432, height: 602 },
      ],
    },
  }), { status: 200 })) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 76544, mediaType: 'tv' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.logoPath, '/english-title-logo.png');
    assert.equal(result.logoUrl, 'https://image.tmdb.org/t/p/original/english-title-logo.png');
    assert.equal(result.logoWidth, 1432);
    assert.equal(result.logoHeight, 602);
    assert.equal(result.logoLanguage, 'en');
    assert.equal(result.posterUrl, 'https://image.tmdb.org/t/p/original/poster.jpg');
  }
});

test('resolves a TMDB title logo even when the record has no poster artwork', async () => {
  configureToken();
  globalThis.fetch = (async () => new Response(JSON.stringify({
    images: { logos: [
      { file_path: '/title-lockup.png', iso_639_1: null, width: 1432, height: 602 },
    ] },
  }), { status: 200 })) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 76545, mediaType: 'tv' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.posterUrl, undefined);
    assert.equal(result.heroUrl, undefined);
    assert.equal(result.logoUrl, 'https://image.tmdb.org/t/p/original/title-lockup.png');
  }
});

test('falls back to Japanese 2000x3000 poster when no language-neutral poster exists', async () => {
  configureToken();
  globalThis.fetch = (async () => new Response(JSON.stringify({
    images: { posters: [
      { file_path: '/japanese-lower-score.jpg', iso_639_1: 'ja', width: 2000, height: 3000, vote_average: 10, vote_count: 20 },
      { file_path: '/japanese-popular.jpg', iso_639_1: 'ja', width: 1500, height: 2250, vote_average: 9, vote_count: 100 },
    ] },
  }), { status: 200 })) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 8765, mediaType: 'tv' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.posterPath, '/japanese-lower-score.jpg');
    assert.equal(result.iso_639_1, 'ja');
    assert.equal(result.width, 2000);
    assert.equal(result.height, 3000);
  }
});

test('language-neutral movie posters take priority over Japanese and top-level primary art', async () => {
  configureToken();
  globalThis.fetch = (async () => new Response(JSON.stringify({
    poster_path: '/primary-original.jpg',
    images: { posters: [
      { file_path: '/japanese-alt.jpg', iso_639_1: 'ja', width: 3000, height: 4500, vote_average: 10, vote_count: 1000 },
      { file_path: '/textless-alt.jpg', iso_639_1: null, width: 3000, height: 4500, vote_average: 10, vote_count: 2000 },
    ] },
  }), { status: 200 })) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 20001, mediaType: 'movie' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.posterPath, '/textless-alt.jpg');
    assert.equal(result.iso_639_1, null);
  }
});

test('movie falls back to Japanese poster before top-level poster_path when no null poster exists', async () => {
  configureToken();
  globalThis.fetch = (async () => new Response(JSON.stringify({
    poster_path: '/primary-original.jpg',
    images: { posters: [
      { file_path: '/japanese-alt.jpg', iso_639_1: 'ja', width: 2000, height: 3000, vote_average: 9, vote_count: 100 },
    ] },
  }), { status: 200 })) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 20002, mediaType: 'movie' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.posterPath, '/japanese-alt.jpg');
    assert.equal(result.iso_639_1, 'ja');
  }
});

test('falls back to English poster and then top-level poster_path when null and ja are absent', async () => {
  configureToken();
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname === '/3/tv/30001') return new Response(JSON.stringify({
      images: { posters: [
        { file_path: '/english-smaller.jpg', iso_639_1: 'en', width: 900, height: 1350 },
        { file_path: '/english-largest.jpg', iso_639_1: 'en', width: 1800, height: 2700, vote_average: 8 },
      ] },
    }), { status: 200 });
    if (url.pathname === '/3/movie/30002') return new Response(JSON.stringify({
      poster_path: '/top-level-poster.jpg', images: { posters: [] },
    }), { status: 200 });
    return new Response(JSON.stringify({}), { status: 404 });
  }) as typeof fetch;

  const first = await resolveTmdbHero({ tmdbId: 30001, mediaType: 'tv' });
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.posterPath, '/english-largest.jpg');
    assert.equal(first.iso_639_1, 'en');
  }
  const second = await resolveTmdbHero({ tmdbId: 30002, mediaType: 'movie' });
  assert.equal(second.ok, true);
  if (second.ok) {
    assert.equal(second.posterPath, '/top-level-poster.jpg');
  }
});

test('movie anime uses the TMDB movie details endpoint', async () => {
  configureToken();
  const urls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    urls.push(url);
    const parsed = new URL(url);
    assert.equal(parsed.pathname, '/3/movie/372058');
    assert.equal(parsed.searchParams.get('append_to_response'), 'images');
    assert.equal(parsed.searchParams.get('include_image_language'), 'ja,en,null');
    return new Response(JSON.stringify({
      poster_path: '/top-level-your-name.jpg',
      images: { posters: [
        { file_path: '/your-name.jpg', iso_639_1: null, width: 2000, height: 3000 },
      ] },
    }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 372058, mediaType: 'movie', format: 'MOVIE' });
  assert.equal(result.ok, true);
  assert.equal(urls.length, 1);
  assert.ok(urls.some((url) => {
    const parsed = new URL(url);
    return parsed.pathname === '/3/movie/372058' && parsed.searchParams.get('append_to_response') === 'images';
  }));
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
  assert.equal(requestCount, 2);
});

test('A Silent Voice resolves the Japanese movie entry and selects its language-neutral poster', async () => {
  configureToken();
  const requested: URL[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    requested.push(url);
    if (url.pathname === '/3/search/movie' && url.searchParams.get('query') === 'A Silent Voice') {
      return new Response(JSON.stringify({ results: [
        { id: 111, title: 'A Silent Voice', original_language: 'en', release_date: '2014-01-01' },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/search/movie' && url.searchParams.get('query') === '聲の形') {
      return new Response(JSON.stringify({ results: [
        { id: 112, title: 'Koe no Katachi', original_title: '聲の形', original_language: 'ja', release_date: '2013-09-17' },
        { id: 262195, title: 'A Silent Voice: The Movie', original_title: '聲の形', original_language: 'ja', release_date: '2016-09-17' },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/movie/262195') {
      return new Response(JSON.stringify({
        poster_path: '/top-level-a-silent-voice.jpg',
        images: { posters: [
          { file_path: '/textless-gray-hands.jpg', iso_639_1: null, width: 3000, height: 4500, vote_average: 9.8, vote_count: 500 },
          { file_path: '/japanese-theatrical-key-visual.jpg', iso_639_1: 'ja', width: 2000, height: 3000, vote_average: 9.1, vote_count: 300 },
        ] },
      }), { status: 200 });
    }
    if (url.pathname === '/3/movie/262195/images') {
      return new Response(JSON.stringify({ posters: [
        { file_path: '/textless-gray-hands.jpg', iso_639_1: null, width: 3000, height: 4500, vote_average: 9.8, vote_count: 500 },
        { file_path: '/japanese-theatrical-key-visual.jpg', iso_639_1: 'ja', width: 2000, height: 3000, vote_average: 9.1, vote_count: 300 },
      ] }), { status: 200 });
    }
    return new Response(JSON.stringify({ results: [] }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({
    title: 'A Silent Voice',
    nativeTitle: '聲の形',
    year: 2016,
    format: 'MOVIE',
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.tmdbId, 262195);
    assert.equal(result.mediaType, 'movie');
    assert.equal(result.posterPath, '/textless-gray-hands.jpg');
    assert.equal(result.iso_639_1, null);
  }
  assert.deepEqual(requested.slice(0, 4).map((url) => [url.pathname, url.searchParams.get('query')]), [
    ['/3/search/movie', 'A Silent Voice'],
    ['/3/search/tv', 'A Silent Voice'],
    ['/3/search/movie', '聲の形'],
    ['/3/search/tv', '聲の形'],
  ]);
});

test('MHA season titles resolve through the parent-series TMDB search title', async () => {
  configureToken();
  const searchQueries: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.startsWith('/3/search/')) {
      const query = url.searchParams.get('query') || '';
      searchQueries.push(query);
      if (url.pathname === '/3/search/tv' && query === 'My Hero Academia') {
        return new Response(JSON.stringify({ results: [
          { id: 13916, name: 'My Hero Academia', original_name: 'Boku no Hero Academia', original_language: 'ja', first_air_date: '2016-04-03' },
        ] }), { status: 200 });
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }
    if (url.pathname === '/3/tv/13916') {
      return new Response(JSON.stringify({ seasons: [
        { season_number: 5, name: 'Season 5' },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/tv/13916/season/5') {
      return new Response(JSON.stringify({
        name: 'Season 5',
        poster_path: '/mha-season-5.jpg',
        images: { posters: [{ file_path: '/mha-season-5.jpg', iso_639_1: null, width: 2000, height: 3000 }] },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({
    title: 'My Hero Academia Season 5',
    year: 2021,
    format: 'TV',
    mediaType: 'tv',
    seasonNumber: 5,
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.tmdbId, 13916);
    assert.equal(result.resolvedSeasonNumber, 5);
    assert.equal(result.posterPath, '/mha-season-5.jpg');
  }
  assert.ok(searchQueries.includes('My Hero Academia'));
});

test('subtitle-stripped title is the final TMDB search fallback', async () => {
  configureToken();
  const queries: Array<[string, string | null]> = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.startsWith('/3/search/')) {
      queries.push([url.pathname, url.searchParams.get('query')]);
      if (url.pathname === '/3/search/movie' && url.searchParams.get('query') === 'A Silent Voice') {
        return new Response(JSON.stringify({ results: [
          { id: 262195, title: 'A Silent Voice: The Movie', original_language: 'ja', release_date: '2016-09-17' },
        ] }), { status: 200 });
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ images: { posters: [
      { file_path: '/primary-neutral.jpg', iso_639_1: null, width: 2000, height: 3000 },
    ] } }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({ title: 'A Silent Voice: The Movie', year: 2016, format: 'MOVIE' });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.tmdbId, 262195);
  assert.deepEqual(queries.slice(0, 6), [
    ['/3/search/movie', 'A Silent Voice: The Movie'],
    ['/3/search/tv', 'A Silent Voice: The Movie'],
    ['/3/search/movie', 'A Silent Voice'],
    ['/3/search/tv', 'A Silent Voice'],
  ]);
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
  assert.equal(requestCount, 2);
  now += 2 * 60_000;
  await resolveTmdbHero(missing);
  assert.equal(requestCount, 4);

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

test('ERASED Season 1 merges series/season posters and falls back to the original series logo', async () => {
  configureToken();
  const requested: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    requested.push(`${url.pathname}${url.search}`);
    if (url.pathname === '/3/tv/65250') {
      return new Response(JSON.stringify({
        poster_path: '/erased-top-level-low.jpg',
        seasons: [{ season_number: 1, name: 'Season 1', poster_path: '/erased-season-one.jpg' }],
        images: {
          posters: [
            { file_path: '/erased-red-2000.jpg', iso_639_1: null, width: 2000, height: 3000 },
            { file_path: '/erased-series-950.jpg', iso_639_1: null, width: 950, height: 1425 },
          ],
          logos: [
            { file_path: '/erased-ja-series.png', iso_639_1: 'ja', width: 1200, height: 180 },
            { file_path: '/erased-en-series.png', iso_639_1: 'en', width: 1200, height: 180 },
          ],
        },
      }), { status: 200 });
    }
    if (url.pathname === '/3/tv/65250/season/1/images') {
      return new Response(JSON.stringify({ posters: [
        { file_path: '/erased-season-950.jpg', iso_639_1: null, width: 950, height: 1425 },
        { file_path: '/erased-red-2000.jpg', iso_639_1: null, width: 2000, height: 3000 },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/tv/65250/images') {
      return new Response(JSON.stringify({
        posters: [
          { file_path: '/erased-red-2000.jpg', iso_639_1: null, width: 2000, height: 3000 },
          { file_path: '/erased-series-950.jpg', iso_639_1: null, width: 950, height: 1425 },
        ],
        logos: [
          { file_path: '/erased-ja-series.png', iso_639_1: 'ja', width: 1200, height: 180 },
          { file_path: '/erased-en-series.png', iso_639_1: 'en', width: 1200, height: 180 },
        ],
      }), { status: 200 });
    }
    if (url.pathname === '/3/tv/65250/season/1') {
      return new Response(JSON.stringify({
        poster_path: '/erased-season-one.jpg',
        episodes: [{ episode_number: 1, name: 'The Day It Began' }],
      }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  }) as typeof fetch;

  const result = await resolveTmdbHero({
    tmdbId: 65250,
    mediaType: 'tv',
    seasonNumber: 1,
    title: 'ERASED',
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.posterPath, '/erased-red-2000.jpg');
  assert.equal(result.heroUrl, 'https://image.tmdb.org/t/p/original/erased-red-2000.jpg');
  assert.equal(result.logoPath, '/erased-en-series.png');
  assert.ok(requested.some((request) => request.startsWith('/3/tv/65250/images?include_image_language=ja%2Cen%2Cnull')));
  assert.ok(requested.some((request) => request.startsWith('/3/tv/65250/season/1/images?include_image_language=ja%2Cen%2Cnull')));
});

test('uses the matched TMDB season image, resolves AniList/TMDB numbering mismatches, and caches by season', async () => {
  configureToken();
  const requested: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    requested.push(url.pathname);
    if (url.pathname === '/3/tv/99001') {
      return new Response(JSON.stringify({ seasons: [
        { season_number: 0, name: 'Specials' },
        { season_number: 1, name: 'Season 1' },
        { season_number: 5, name: 'My Hero Academia Season 6' },
        { season_number: 8, name: 'Season 8' },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/tv/99001/season/0/images') {
      return new Response(JSON.stringify({ posters: [
        { file_path: '/mha-special-tmdb.jpg', iso_639_1: null, width: 2000, height: 3000 },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/tv/99001/season/5/images') {
      return new Response(JSON.stringify({ posters: [
        { file_path: '/mha-s6-tmdb.jpg', iso_639_1: null, width: 2000, height: 3000 },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/tv/99001/season/8/images') {
      return new Response(JSON.stringify({ posters: [
        { file_path: '/mha-s8-tmdb.jpg', iso_639_1: null, width: 2000, height: 3000 },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/tv/99001/images') {
      return new Response(JSON.stringify({ posters: [
        { file_path: '/mha-series-warm.jpg', iso_639_1: null, width: 2000, height: 3000 },
      ] }), { status: 200 });
    }
    if (url.pathname === '/3/tv/99001/season/0') {
      return new Response(JSON.stringify({
        poster_path: '/mha-special-tmdb.jpg',
        images: { posters: [
          { file_path: '/mha-special-tmdb.jpg', iso_639_1: null, width: 2000, height: 3000 },
        ] },
      }), { status: 200 });
    }
    if (url.pathname === '/3/tv/99001/season/5') {
      return new Response(JSON.stringify({
        poster_path: '/mha-s6-tmdb.jpg',
        images: { posters: [
          { file_path: '/mha-s6-tmdb.jpg', iso_639_1: null, width: 2000, height: 3000 },
        ] },
      }), { status: 200 });
    }
    if (url.pathname === '/3/tv/99001/season/8') {
      return new Response(JSON.stringify({
        poster_path: '/mha-s8-tmdb.jpg',
        images: { posters: [
          { file_path: '/mha-s8-tmdb.jpg', iso_639_1: null, width: 2000, height: 3000 },
        ] },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  }) as typeof fetch;

  const s6 = await resolveTmdbHero({
    tmdbId: 99001, mediaType: 'tv', seasonNumber: 6, title: 'My Hero Academia Season 6',
  });
  const s8 = await resolveTmdbHero({
    tmdbId: 99001, mediaType: 'tv', seasonNumber: 8, title: 'My Hero Academia Season 8',
  });
  const specials = await resolveTmdbHero({
    tmdbId: 99001, mediaType: 'tv', seasonNumber: 0, title: 'My Hero Academia Specials',
  });
  assert.equal(s6.ok, true);
  assert.equal(s6.resolvedSeasonNumber, 5);
  assert.equal(s6.posterPath, '/mha-s6-tmdb.jpg');
  assert.equal(s6.heroUrl, 'https://image.tmdb.org/t/p/original/mha-s6-tmdb.jpg');
  assert.equal(s6.logoPath, undefined);
  assert.equal(s8.ok, true);
  assert.equal(s8.resolvedSeasonNumber, 8);
  assert.equal(s8.posterPath, '/mha-s8-tmdb.jpg');
  assert.equal(specials.ok, true);
  assert.equal(specials.resolvedSeasonNumber, 0);
  assert.equal(specials.posterPath, '/mha-special-tmdb.jpg');
  assert.equal(specials.logoPath, undefined);
  assert.deepEqual(requested.filter((path) => path.includes('/season/') && !path.includes('/images')), [
    '/3/tv/99001/season/5', '/3/tv/99001/season/8', '/3/tv/99001/season/0',
  ]);
  assert.deepEqual(requested.filter((path) => path.includes('/season/') && path.includes('/images')), [
    '/3/tv/99001/season/5/images', '/3/tv/99001/season/8/images', '/3/tv/99001/season/0/images',
  ]);
  assert.equal(requested.filter((path) => path === '/3/tv/99001').length, 6);
});

test('movie title logos prefer English over language-neutral candidates', async () => {
  configureToken();
  globalThis.fetch = (async () => new Response(JSON.stringify({
    images: { logos: [
      { file_path: '/show-wordmark.png', iso_639_1: null, width: 1432, height: 602 },
      { file_path: '/movie-wordmark.png', iso_639_1: 'en', width: 1270, height: 269 },
    ] },
  }), { status: 200 })) as typeof fetch;

  const result = await resolveTmdbHero({ tmdbId: 76546, mediaType: 'movie' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.logoPath, '/movie-wordmark.png');
    assert.equal(result.logoWidth, 1270);
    assert.equal(result.logoHeight, 269);
  }
});

test('selectBestPoster enforces language tiers, ranks resolution and area, then preserves order on ties', () => {
  const withNull = selectBestPoster([
    { file_path: '/en-big.jpg', iso_639_1: 'en', width: 2000, height: 3000, vote_average: 10, vote_count: 100 },
    { file_path: '/null-small.jpg', iso_639_1: null, width: 1000, height: 1500, vote_average: 9, vote_count: 50 },
    { file_path: '/null-2000.jpg', iso_639_1: null, width: 2000, height: 3000, vote_average: 7, vote_count: 10 },
  ], '/top.jpg');
  assert.equal(withNull.source, 'null');
  assert.equal(withNull.poster?.file_path, '/null-2000.jpg');

  const erasedPoster = selectBestPoster([
    { file_path: '/erased-950.jpg', iso_639_1: null, width: 950, height: 1425, vote_average: 10, vote_count: 500 },
    { file_path: '/erased-2000.jpg', iso_639_1: null, width: 2000, height: 3000, vote_average: 7, vote_count: 20 },
  ]);
  assert.equal(erasedPoster.poster?.file_path, '/erased-2000.jpg');

  const withJa = selectBestPoster([
    { file_path: '/en.jpg', iso_639_1: 'en', width: 2000, height: 3000 },
    { file_path: '/ja.jpg', iso_639_1: 'ja', width: 2000, height: 3000 },
  ], '/top.jpg');
  assert.equal(withJa.source, 'ja');
  assert.equal(withJa.poster?.file_path, '/ja.jpg');

  const withEn = selectBestPoster([
    { file_path: '/en.jpg', iso_639_1: 'en', width: 2000, height: 3000 },
  ], '/top.jpg');
  assert.equal(withEn.source, 'en');
  assert.equal(withEn.poster?.file_path, '/en.jpg');

  const withFallback = selectBestPoster([], '/top.jpg');
  assert.equal(withFallback.source, 'poster_path');
  assert.equal(withFallback.poster?.file_path, '/top.jpg');
});

test('selectTitleLogo keeps TMDB order within the strict English > Japanese > null tiers', () => {
  const tvLogo = selectTitleLogo([
    { file_path: '/null.png', iso_639_1: null, width: 716, height: 301, vote_average: 10, vote_count: 50 },
    { file_path: '/ja.png', iso_639_1: 'ja', width: 716, height: 301, vote_average: 10, vote_count: 50 },
    { file_path: '/en-oversized.png', iso_639_1: 'en', width: 1432, height: 602, vote_average: 10, vote_count: 500 },
    { file_path: '/en-low.png', iso_639_1: 'en', width: 716, height: 301, vote_average: 5, vote_count: 5 },
    { file_path: '/en-high.png', iso_639_1: 'en', width: 716, height: 301, vote_average: 9, vote_count: 40 },
  ], 'tv');
  assert.equal(tvLogo?.file_path, '/en-oversized.png');

  // Your Name: use the first English result, not the Japanese or later English logo.
  const yourNameLogo = selectTitleLogo([
    { file_path: '/your-name-ja.png', iso_639_1: 'ja', width: 1270, height: 269 },
    { file_path: '/your-name-en-first.png', iso_639_1: 'en', width: 1278, height: 135 },
    { file_path: '/your-name-en-later.png', iso_639_1: 'en', width: 800, height: 310 },
  ], 'movie');
  assert.equal(yourNameLogo?.file_path, '/your-name-en-first.png');

  const spiritedAwayLogo = selectTitleLogo([
    { file_path: '/spirited-ja.png', iso_639_1: 'ja', width: 1500, height: 200 },
    { file_path: '/spirited-en-first.png', iso_639_1: 'en', width: 1687, height: 176 },
    { file_path: '/spirited-en-later.png', iso_639_1: 'en', width: 900, height: 250 },
  ], 'movie');
  assert.equal(spiritedAwayLogo?.file_path, '/spirited-en-first.png');

  // I Want to Eat Your Pancreas: the first English entry is the 800x310 PNG.
  const pancreasLogo = selectTitleLogo([
    { file_path: '/pancreas-ja.png', iso_639_1: 'ja', width: 1270, height: 269 },
    { file_path: '/pancreas-en.png', iso_639_1: 'en', width: 800, height: 310 },
    { file_path: '/pancreas-en-later.png', iso_639_1: 'en', width: 501, height: 147 },
  ], 'movie');
  assert.equal(pancreasLogo?.file_path, '/pancreas-en.png');

  const firstSmallEnglishStillWins = selectTitleLogo([
    { file_path: '/small-en-first.png', iso_639_1: 'en', width: 501, height: 147 },
    { file_path: '/large-ja.png', iso_639_1: 'ja', width: 1270, height: 269 },
    { file_path: '/large-en-later.png', iso_639_1: 'en', width: 1278, height: 135 },
  ], 'movie');
  assert.equal(firstSmallEnglishStillWins?.file_path, '/small-en-first.png');
});

test('buildTmdbArtworkCacheKey includes v4 prefix, mediaType, tmdbId, seasonNumber, and artworkType', () => {
  assert.equal(
    buildTmdbArtworkCacheKey({ mediaType: 'tv', tmdbId: 65930, seasonNumber: 6, artworkType: 'hero' }),
    'v4_tv_65930_s6_hero'
  );
  assert.equal(
    buildTmdbArtworkCacheKey({ mediaType: 'tv', tmdbId: 65930, seasonNumber: 0, artworkType: 'logo' }),
    'v4_tv_65930_s0_logo'
  );
  assert.equal(
    buildTmdbArtworkCacheKey({ mediaType: 'movie', tmdbId: 378064, seasonNumber: null, artworkType: 'poster' }),
    'v4_movie_378064_show_poster'
  );
});

test('selectMovieBackdrop prefers clean 16:9 language-neutral backdrops and falls back to backdrop_path', () => {
  const picked = selectMovieBackdrop(
    [
      { file_path: '/en-wide.jpg', iso_639_1: 'en', width: 1920, height: 1080, vote_average: 9.5, vote_count: 50 },
      { file_path: '/null-square.jpg', iso_639_1: null, width: 1000, height: 1000, vote_average: 9.9, vote_count: 90 },
      { file_path: '/null-16x9.jpg', iso_639_1: null, width: 1920, height: 1080, vote_average: 8.2, vote_count: 30 },
    ],
    '/fallback.jpg',
  );
  assert.equal(picked?.file_path, '/null-16x9.jpg');

  const fallback = selectMovieBackdrop([], '/fallback-backdrop.jpg');
  assert.equal(fallback?.file_path, '/fallback-backdrop.jpg');
});
