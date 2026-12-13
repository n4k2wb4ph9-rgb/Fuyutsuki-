import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAniListMediaList } from './anilistOAuth.ts';

test('fetchAniListMediaList requests favorites and every list with the OAuth token', async () => {
  const previousFetch = globalThis.fetch;
  const requests: Array<{
    query: string;
    variables: {
      userId?: number;
      userName?: string;
      chunk: number;
      perChunk: number;
      includeFavorites: boolean;
    };
    authorization?: string;
  }> = [];
  const media = (id: number, title: string) => ({
    id,
    idMal: id + 1000,
    title: { userPreferred: title, english: title, romaji: `${title} R`, native: null },
    coverImage: {
      extraLarge: `https://img.example/${id}-xl.jpg`,
      large: `https://img.example/${id}-large.jpg`,
      medium: `https://img.example/${id}-medium.jpg`,
      color: '#123456',
    },
    bannerImage: `https://img.example/${id}-banner.jpg`,
    episodes: 24,
    duration: 23,
    format: 'TV',
    seasonYear: 2024,
    genres: ['Action'],
    averageScore: 86,
    studios: { nodes: [{ name: 'Main Studio' }, { name: 'Other Studio' }] },
  });

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as {
      query: string;
      variables: {
        userId?: number;
        userName?: string;
        chunk: number;
        perChunk: number;
        includeFavorites: boolean;
      };
    };
    requests.push({
      ...body,
      authorization: new Headers(init?.headers).get('Authorization') || undefined,
    });
    return new Response(JSON.stringify({
      data: {
        User: {
          id: 42,
          name: 'RealAniListUser',
          favourites: { anime: { nodes: [media(1, 'Favorite Anime')] } },
        },
        MediaListCollection: {
          hasNextChunk: false,
          lists: [
            {
              name: 'Watching',
              isCustomList: false,
              status: 'CURRENT',
              entries: [{ status: 'CURRENT', progress: 3, score: 0, media: media(2, 'Watching Anime') }],
            },
            {
              name: 'Completed',
              isCustomList: false,
              status: 'COMPLETED',
              entries: [{ status: 'COMPLETED', progress: 24, score: 8, media: media(4, 'Completed Anime') }],
            },
            {
              name: 'Planning',
              isCustomList: false,
              status: 'PLANNING',
              entries: [{ status: 'PLANNING', progress: 0, score: 0, media: media(5, 'Plan Anime') }],
            },
            {
              name: 'Paused',
              isCustomList: false,
              status: 'PAUSED',
              entries: [{ status: 'PAUSED', progress: 5, score: 0, media: media(6, 'Paused Anime') }],
            },
            {
              name: 'Dropped',
              isCustomList: false,
              status: 'DROPPED',
              entries: [],
            },
            {
              name: 'Late Night Picks',
              isCustomList: true,
              status: null,
              entries: [{ status: 'CURRENT', progress: 7, score: 9, media: media(3, 'Custom Anime') }],
            },
          ],
        },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const result = await fetchAniListMediaList('anilist-private-access-token', 42);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(requests.length, 1);
    assert.equal(requests[0].authorization, 'Bearer anilist-private-access-token');
    assert.equal(requests[0].variables.userId, 42);
    assert.equal(requests[0].variables.userName, undefined);
    assert.equal(requests[0].variables.chunk, 1);
    assert.equal(requests[0].variables.perChunk, 500);
    assert.equal(requests[0].variables.includeFavorites, true);
    assert.match(requests[0].query, /favourites\s*@include\(if:\s*\$includeFavorites\)/);
    assert.match(requests[0].query, /MediaListCollection/);
    assert.match(requests[0].query, /isCustomList/);
    assert.match(requests[0].query, /hasNextChunk/);
    assert.match(requests[0].query, /chunk:\s*\$chunk/);
    assert.match(requests[0].query, /perChunk:\s*\$perChunk/);
    assert.match(requests[0].query, /coverImage\s*\{\s*extraLarge/);
    assert.match(requests[0].query, /episodes\s+duration/);
    assert.match(requests[0].query, /studios\(isMain:\s*true\)/);

    assert.equal(result.user.name, 'RealAniListUser');
    assert.equal(result.user.favorites[0].coverImage, 'https://img.example/1-xl.jpg');
    assert.equal(result.user.favorites[0].episodes, 24);
    assert.equal(result.user.favorites[0].duration, 23);
    assert.equal(result.user.favorites[0].studio, 'Main Studio');
    assert.deepEqual(result.user.lists.map((list) => [list.name, list.isCustomList]), [
      ['Watching', false],
      ['Completed', false],
      ['Planning', false],
      ['Paused', false],
      ['Dropped', false],
      ['Late Night Picks', true],
    ]);
    assert.equal(result.user.lists[4].entries.length, 0);
    assert.equal(result.user.lists[5].entries[0].title, 'Custom Anime');
    assert.equal(result.user.lists[5].entries[0].progress, 7);
    assert.equal(result.user.lists[5].entries[0].coverImage, 'https://img.example/3-xl.jpg');
    assert.deepEqual(result.user.entries.map((entry) => entry.mediaId), [2, 4, 5, 6, 3]);
    assert.equal(result.entries, result.user.entries);
    assert.equal(result.lists, result.user.lists);
    assert.equal(result.favorites, result.user.favorites);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('fetchAniListMediaList paginates every list chunk and merges entries from repeated lists', async () => {
  const previousFetch = globalThis.fetch;
  const requests: Array<{ chunk: number; includeFavorites: boolean; query: string }> = [];
  const media = (id: number) => ({
    id,
    title: { userPreferred: `Anime ${id}`, english: `Anime ${id}` },
    coverImage: { extraLarge: `https://img.example/${id}.jpg` },
  });

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as {
      variables: { chunk: number; includeFavorites: boolean };
      query: string;
    };
    requests.push({ ...body.variables, query: body.query });
    const pageOne = body.variables.chunk === 1;
    return new Response(JSON.stringify({
      data: {
        User: {
          id: 9,
          name: 'ChunkedAniListUser',
          ...(body.variables.includeFavorites
            ? { favourites: { anime: { nodes: [media(99)] } } }
            : {}),
        },
        MediaListCollection: {
          hasNextChunk: pageOne,
          lists: pageOne
            ? [
                {
                  name: 'Completed',
                  isCustomList: false,
                  status: 'COMPLETED',
                  entries: [{ status: 'COMPLETED', progress: 12, score: 9, media: media(1) }],
                },
                {
                  name: 'My Picks',
                  isCustomList: true,
                  status: null,
                  entries: [{ status: 'CURRENT', progress: 2, score: 0, media: media(2) }],
                },
              ]
            : [
                {
                  name: 'Completed',
                  isCustomList: false,
                  status: 'COMPLETED',
                  entries: [{ status: 'COMPLETED', progress: 24, score: 8, media: media(3) }],
                },
                {
                  name: 'Dropped',
                  isCustomList: false,
                  status: 'DROPPED',
                  entries: [],
                },
              ],
        },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const result = await fetchAniListMediaList('oauth-token', 9);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.deepEqual(requests.map(({ chunk }) => chunk), [1, 2]);
    assert.deepEqual(requests.map(({ includeFavorites }) => includeFavorites), [true, false]);
    assert.equal(requests[0].query.includes('hasNextChunk'), true);
    const completed = result.user.lists.find((list) => list.name === 'Completed');
    assert.deepEqual(completed?.entries.map((entry) => entry.mediaId), [1, 3]);
    assert.equal(result.user.lists.find((list) => list.name === 'Dropped')?.entries.length, 0);
    assert.equal(result.user.lists.find((list) => list.name === 'My Picks')?.isCustomList, true);
    assert.deepEqual(result.user.favorites.map((entry) => entry.mediaId), [99]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('fetchAniListMediaList rejects partial GraphQL responses instead of treating missing favorites as empty', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({
      data: {
        User: { id: 7, name: 'AniListUser' },
        MediaListCollection: { lists: [] },
      },
      errors: [{ message: 'Favorites are unavailable.' }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

  try {
    const result = await fetchAniListMediaList('oauth-token', 7);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, 'Favorites are unavailable.');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('fetchAniListMediaList supports username lookup when a numeric ID is unavailable', async () => {
  const previousFetch = globalThis.fetch;
  let variables: Record<string, unknown> | undefined;
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    variables = (JSON.parse(String(init?.body)) as { variables: Record<string, unknown> }).variables;
    return new Response(JSON.stringify({
      data: {
        User: { id: 7, name: 'UsernameLookup', favourites: { anime: { nodes: [] } } },
        MediaListCollection: { lists: [], hasNextChunk: false },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const result = await fetchAniListMediaList('oauth-token', '  UsernameLookup  ');
    assert.equal(result.ok, true);
    assert.equal(variables?.userName, 'UsernameLookup');
    assert.equal(variables?.userId, undefined);
    assert.equal(variables?.chunk, 1);
    assert.equal(variables?.includeFavorites, true);

    const idStringResult = await fetchAniListMediaList('oauth-token', '7');
    assert.equal(idStringResult.ok, true);
    assert.equal(variables?.userId, 7);
    assert.equal(variables?.userName, undefined);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
