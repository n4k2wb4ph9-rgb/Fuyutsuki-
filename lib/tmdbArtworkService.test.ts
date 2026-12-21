import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  buildMovieCacheKey,
  buildSeasonCacheKey,
  clearTmdbArtworkCache,
  fetchMovieArtwork,
  fetchSeasonArtwork,
  matchTmdbSeasonNumber,
  mergeAndSortYoutubeVideos,
  selectBestNoLangPoster,
  selectSeasonTitleLogo,
  resolveTmdbTarget,
} from './tmdbArtworkService.ts';

const originalFetch = globalThis.fetch;
const savedToken = process.env.TMDB_ACCESS_TOKEN;

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearTmdbArtworkCache();
  if (savedToken === undefined) delete process.env.TMDB_ACCESS_TOKEN;
  else process.env.TMDB_ACCESS_TOKEN = savedToken;
});

test('resolveTmdbTarget strips a numbered season suffix to find the parent TMDB series', async () => {
  process.env.TMDB_ACCESS_TOKEN = 'unit-test-secret';
  const requestedQueries: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname === '/3/search/tv') {
      requestedQueries.push(url.searchParams.get('query') || '');
      if (url.searchParams.get('query') === 'My Hero Academia') {
        return new Response(JSON.stringify({ results: [{ id: 13916, name: 'My Hero Academia' }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ results: [] }), { status: 200 });
  }) as typeof fetch;

  const result = await resolveTmdbTarget({
    title: 'My Hero Academia Season 5',
    format: 'TV',
    seasonNumber: 5,
  });
  assert.equal(result?.tmdbId, 13916);
  assert.equal(result?.seasonNumber, 5);
  assert.deepEqual(requestedQueries, ['My Hero Academia']);
});

test('selectBestNoLangPoster merges pools for Season 1 and prefers 2000x3000 No Language poster', () => {
  const picked = selectBestNoLangPoster({
    seasonNumber: 1,
    seasonPosters: [
      { file_path: '/s1-en.jpg', iso_639_1: 'en', width: 2000, height: 3000, vote_average: 9 },
      { file_path: '/s1-null-small.jpg', iso_639_1: null, width: 1000, height: 1500, vote_average: 9.5 },
    ],
    seriesPosters: [
      { file_path: '/series-null-max.jpg', iso_639_1: null, width: 2000, height: 3000, vote_average: 8.1, vote_count: 10 },
      { file_path: '/series-ja.jpg', iso_639_1: 'ja', width: 2000, height: 3000, vote_average: 10 },
    ],
  });
  assert.equal(picked.noLangCount, 2);
  assert.equal(picked.poster?.file_path, '/series-null-max.jpg');
  assert.equal(picked.posterUrl, 'https://image.tmdb.org/t/p/original/series-null-max.jpg');
});

test('selectBestNoLangPoster prefers season-level No Language poster for specific arcs/seasons', () => {
  const picked = selectBestNoLangPoster({
    seasonNumber: 5,
    seasonPosters: [
      { file_path: '/drum-island-null.jpg', iso_639_1: null, width: 1400, height: 2100 },
    ],
    seriesPosters: [
      { file_path: '/one-piece-default-null.jpg', iso_639_1: null, width: 2000, height: 3000 },
    ],
  });
  assert.equal(picked.poster?.file_path, '/drum-island-null.jpg');
});

test('selectBestNoLangPoster never pulls series posters for later seasons or Specials', () => {
  const seriesPosters = [
    { file_path: '/series-s1.jpg', iso_639_1: null, width: 2000, height: 3000 },
  ];
  for (const seasonNumber of [0, 2, 8]) {
    const picked = selectBestNoLangPoster({
      seasonNumber,
      seasonPosters: [],
      seriesPosters,
    });
    assert.equal(picked.posterUrl, null, `season ${seasonNumber} must not inherit S1 art`);
  }
});

test('selectBestNoLangPoster falls back ja -> en -> poster_path when no null poster exists', () => {
  assert.equal(
    selectBestNoLangPoster({
      seasonNumber: 2,
      seasonPosters: [
        { file_path: '/en.jpg', iso_639_1: 'en', width: 2000, height: 3000 },
        { file_path: '/ja.jpg', iso_639_1: 'ja', width: 1000, height: 1500 },
      ],
    }).poster?.file_path,
    '/ja.jpg',
  );
  assert.equal(
    selectBestNoLangPoster({
      seasonNumber: 2,
      seasonPosters: [{ file_path: '/en.jpg', iso_639_1: 'en', width: 2000, height: 3000 }],
    }).poster?.file_path,
    '/en.jpg',
  );
  assert.equal(
    selectBestNoLangPoster({
      seasonNumber: 2,
      seasonPosters: [],
      fallbackPosterPath: '/top-level.jpg',
    }).posterUrl,
    'https://image.tmdb.org/t/p/original/top-level.jpg',
  );
});

test('selectSeasonTitleLogo prefers English first preserving TMDB order', () => {
  const logo = selectSeasonTitleLogo([
    { file_path: '/ja-first.png', iso_639_1: 'ja' },
    { file_path: '/en-first.png', iso_639_1: 'en' },
    { file_path: '/en-second.png', iso_639_1: 'en' },
  ]);
  assert.equal(logo, 'https://image.tmdb.org/t/p/original/en-first.png');
});

test('mergeAndSortYoutubeVideos includes all YouTube video types, dedupes, and sorts properly', () => {
  const result = mergeAndSortYoutubeVideos(
    [
      { id: '1', key: 'clip1', site: 'YouTube', type: 'Clip', name: 'Unofficial Clip', official: false, published_at: '2024-01-01T00:00:00Z' },
      { id: '2', key: 'vimeo1', site: 'Vimeo', type: 'Trailer', name: 'Skip Vimeo', official: true },
      { id: '3', key: 'tr_old', site: 'YouTube', type: 'Trailer', name: 'Old Trailer', official: true, published_at: '2021-01-01T00:00:00Z' },
      { id: '4', key: 'ts_1', site: 'YouTube', type: 'Teaser', name: 'Teaser 1', official: true, published_at: '2023-05-01T00:00:00Z' },
      { id: '5', key: 'tr_new', site: 'YouTube', type: 'Trailer', name: 'New Trailer', official: true, published_at: '2024-06-01T00:00:00Z' },
    ],
    [
      { id: '5', key: 'tr_new', site: 'YouTube', type: 'Trailer', name: 'Dup Trailer', official: true },
      { id: '6', key: 'recap1', site: 'YouTube', type: 'Recap', name: 'Arc Recap', official: false, published_at: '2022-01-01T00:00:00Z' },
    ],
  );
  assert.deepEqual(
    result.map((v) => v.key),
    ['tr_new', 'tr_old', 'ts_1', 'clip1', 'recap1'],
  );
  assert.equal(result[0].thumbnailUrl, 'https://img.youtube.com/vi/tr_new/maxresdefault.jpg');
});

test('matchTmdbSeasonNumber maps arc titles, Specials, and episode ranges', () => {
  const seasons = [
    { season_number: 0, name: 'Specials', episode_count: 10 },
    { season_number: 1, name: 'East Blue', episode_count: 61 },
    { season_number: 2, name: 'Entering the Grand Line', episode_count: 16 },
    { season_number: 3, name: 'Introducing Chopper at the Winter Island (Drum Island)', episode_count: 14 },
  ];
  assert.equal(
    matchTmdbSeasonNumber({ seasons, seasonTitle: 'Drum Island' }),
    3,
  );
  assert.equal(
    matchTmdbSeasonNumber({ seasons, seasonTitle: 'Specials' }),
    0,
  );
  assert.equal(
    matchTmdbSeasonNumber({ seasons, episodeRangeStart: 79 }),
    3,
  );
});

test('cache keys are v7 and isolate media type, TMDB/AniList/MAL IDs, and season', () => {
  assert.equal(buildSeasonCacheKey(37854, 3, { anilistId: 123, malId: 456 }), 'tmdb_metadata_v7_tv_tmdb-37854_al-123_mal-456_s3');
  assert.equal(buildMovieCacheKey(372058, { anilistId: 321, malId: 654 }), 'tmdb_metadata_v7_movie_tmdb-372058_al-321_mal-654');
});

test('fetchSeasonArtwork and fetchMovieArtwork return required contract shape and cache results', async () => {
  process.env.TMDB_ACCESS_TOKEN = 'test-bearer-token';
  const calls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    assert.equal(
      (init?.headers as Record<string, string>)?.Authorization,
      'Bearer test-bearer-token',
    );
    if (url.includes('/tv/37854/season/3/images')) {
      return new Response(JSON.stringify({
        posters: [{ file_path: '/drum.jpg', iso_639_1: null, width: 2000, height: 3000 }],
        logos: [{ file_path: '/drum-logo-en.png', iso_639_1: 'en' }],
      }), { status: 200 });
    }
    if (url.includes('/tv/37854/images')) {
      return new Response(JSON.stringify({
        posters: [{ file_path: '/default.jpg', iso_639_1: null, width: 2000, height: 3000 }],
      }), { status: 200 });
    }
    if (url.includes('/tv/37854/season/3/videos')) {
      return new Response(JSON.stringify({
        results: [{ id: 'v1', key: 'abc123', site: 'YouTube', type: 'Trailer', name: 'Drum Trailer', official: true }],
      }), { status: 200 });
    }
    if (url.includes('/tv/37854/videos')) {
      return new Response(JSON.stringify({
        results: [{ id: 'v2', key: 'abc456', site: 'YouTube', type: 'Clip', name: 'Season 2 Part 2 Clip', official: true }],
      }), { status: 200 });
    }
    if (url.includes('/tv/37854/season/3')) {
      return new Response(JSON.stringify({
        name: 'Drum Island',
        overview: 'The crew reaches a winter island.',
        air_date: '2001-09-02',
        vote_average: 8.2,
        episode_count: 1,
        poster_path: '/drum.jpg',
        episodes: [{
          episode_number: 79,
          name: 'A Raid! The Tin Tyrant and Tin Plate Wapol!',
          overview: 'Wapol attacks Drum Island.',
          still_path: '/ep79.jpg',
          runtime: 24,
          air_date: '2001-09-02',
          vote_average: 7.4,
        }],
      }), { status: 200 });
    }
    if (url.includes('/movie/372058/images')) {
      return new Response(JSON.stringify({
        posters: [{ file_path: '/yourname-null.jpg', iso_639_1: null, width: 2000, height: 3000 }],
        backdrops: [{ file_path: '/yourname-bg.jpg', iso_639_1: null, width: 1920, height: 1080 }],
        logos: [{ file_path: '/yourname-en.png', iso_639_1: 'en' }],
      }), { status: 200 });
    }
    if (url.includes('/movie/372058/videos')) {
      return new Response(JSON.stringify({
        results: [{ id: 'm1', key: 'yn_tr', site: 'YouTube', type: 'Trailer', name: 'Official Trailer', official: true }],
      }), { status: 200 });
    }
    if (url.includes('/movie/372058')) {
      return new Response(JSON.stringify({
        title: 'Your Name.',
        overview: 'Two teenagers share a profound connection.',
        runtime: 107,
        release_date: '2016-08-26',
        vote_average: 8.5,
        poster_path: '/yourname-null.jpg',
      }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  const season = await fetchSeasonArtwork(37854, 3);
  const videoRequests = calls.filter((url) => url.includes('/videos'));
  assert.equal(videoRequests.length, 2);
  assert.ok(videoRequests.every((url) => new URL(url).searchParams.get('include_video_language') === 'en,ja,null'));
  assert.equal(season.ok, true);
  if (season.ok) {
    assert.equal(season.posterUrl, 'https://image.tmdb.org/t/p/original/drum.jpg');
    assert.equal(season.logoUrl, null, 'season image logos are ignored and series logos are not reused for S3');
    assert.equal(season.episodes[0].episode_number, 79);
    assert.equal(season.episodes[0].stillUrl, 'https://image.tmdb.org/t/p/w780/ep79.jpg');
    assert.equal(season.overview, 'The crew reaches a winter island.');
    assert.equal(season.nativeTitle, 'Drum Island');
    assert.equal(season.airDate, '2001-09-02');
    assert.equal(season.voteAverage, 8.2);
    assert.equal(season.videos.length, 2);
    assert.deepEqual(season.videos.map((video) => video.key), ['abc123', 'abc456']);
    assert.equal(season.episodeCount, 1);
    assert.equal(season.runtime, 24);
    assert.equal(season.cached, false);
  }
  const seasonCached = await fetchSeasonArtwork(37854, 3);
  assert.equal(seasonCached.ok && seasonCached.cached, true);
  assert.equal(calls.length, 6);

  const movie = await fetchMovieArtwork(372058);
  assert.equal(movie.ok, true);
  if (movie.ok) {
    assert.equal(movie.mediaType, 'movie');
    assert.equal(movie.posterUrl, 'https://image.tmdb.org/t/p/original/yourname-null.jpg');
    assert.equal(movie.episodes.length, 1);
    assert.equal(movie.episodes[0].runtime, 107);
    assert.equal(movie.episodes[0].stillUrl, 'https://image.tmdb.org/t/p/w780/yourname-bg.jpg');
    assert.equal(movie.videos[0].key, 'yn_tr');
  }
});

test('ERASED Season 1 merges season and series posters and uses the first series English logo', async () => {
  process.env.TMDB_ACCESS_TOKEN = 'test-bearer-token';
  const requests: URL[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.pathname === '/3/tv/65250/season/1/images') {
      return new Response(JSON.stringify({
        posters: [{ file_path: '/erased-season-950.jpg', iso_639_1: null, width: 950, height: 1425 }],
        logos: [{ file_path: '/wrong-season-logo.png', iso_639_1: 'en', width: 500, height: 300 }],
      }), { status: 200 });
    }
    if (url.pathname === '/3/tv/65250/images') {
      return new Response(JSON.stringify({
        posters: [
          { file_path: '/erased-red-2000.jpg', iso_639_1: null, width: 2000, height: 3000 },
          { file_path: '/erased-series-950.jpg', iso_639_1: null, width: 950, height: 1425 },
        ],
        logos: [
          { file_path: '/erased-en-first.png', iso_639_1: 'en', width: 1278, height: 135 },
          { file_path: '/erased-en-later.png', iso_639_1: 'en', width: 1600, height: 400 },
          { file_path: '/erased-ja.png', iso_639_1: 'ja', width: 1800, height: 600 },
        ],
      }), { status: 200 });
    }
    if (url.pathname === '/3/tv/65250/season/1') {
      return new Response(JSON.stringify({
        name: 'Season 1',
        poster_path: '/erased-top-level-small.jpg',
        episodes: [{ episode_number: 1, name: 'The Day It Began' }],
      }), { status: 200 });
    }
    if (url.pathname.endsWith('/videos')) {
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  const artwork = await fetchSeasonArtwork(65250, 1);
  assert.equal(artwork.ok, true);
  if (!artwork.ok) return;
  assert.equal(artwork.posterUrl, 'https://image.tmdb.org/t/p/original/erased-red-2000.jpg');
  assert.equal(artwork.logoUrl, 'https://image.tmdb.org/t/p/original/erased-en-first.png');
  const imageRequests = requests.filter((url) => url.pathname.endsWith('/images'));
  assert.deepEqual(imageRequests.map((url) => url.pathname).sort(), [
    '/3/tv/65250/images',
    '/3/tv/65250/season/1/images',
  ]);
  assert.ok(imageRequests.every((url) => url.searchParams.get('include_image_language') === 'ja,en,null'));
});
