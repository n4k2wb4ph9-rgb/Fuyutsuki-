import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAniListMediaList } from './anilistOAuth.ts';

test('fetchAniListMediaList requests favorites and every list with the OAuth token', async () => {
  const previousFetch = globalThis.fetch;
  const requests: Array<{
    query: string;
    variables: { userId?: number; userName?: string };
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
      variables: { userId?: number; userName?: string };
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
          lists: [
            {
              name: 'Planning',
              isCustomList: false,
              status: 'PLANNING',
              entries: [{ status: 'PLANNING', progress: 3, score: 0, media: media(2, 'Plan Anime') }],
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
    assert.match(requests[0].query, /favourites\s*\{/);
    assert.match(requests[0].query, /MediaListCollection/);
    assert.match(requests[0].query, /isCustomList/);
    assert.match(requests[0].query, /coverImage\s*\{\s*extraLarge/);
    assert.match(requests[0].query, /episodes\s+duration/);
    assert.match(requests[0].query, /studios\(isMain:\s*true\)/);

    assert.equal(result.user.name, 'RealAniListUser');
    assert.equal(result.user.favorites[0].coverImage, 'https://img.example/1-xl.jpg');
    assert.equal(result.user.favorites[0].episodes, 24);
    assert.equal(result.user.favorites[0].duration, 23);
    assert.equal(result.user.favorites[0].studio, 'Main Studio');
    assert.deepEqual(result.user.lists.map((list) => [list.name, list.isCustomList]), [
      ['Planning', false],
      ['Late Night Picks', true],
    ]);
    assert.equal(result.user.lists[1].entries[0].title, 'Custom Anime');
    assert.equal(result.user.lists[1].entries[0].progress, 7);
    assert.equal(result.user.lists[1].entries[0].coverImage, 'https://img.example/3-xl.jpg');
    assert.deepEqual(result.user.entries.map((entry) => entry.mediaId), [2, 3]);
    assert.equal(result.entries, result.user.entries);
    assert.equal(result.lists, result.user.lists);
    assert.equal(result.favorites, result.user.favorites);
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
  let variables: { userId?: number; userName?: string } | undefined;
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    variables = (JSON.parse(String(init?.body)) as { variables: typeof variables }).variables;
    return new Response(JSON.stringify({
      data: {
        User: { id: 7, name: 'UsernameLookup', favourites: { anime: { nodes: [] } } },
        MediaListCollection: { lists: [] },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const result = await fetchAniListMediaList('oauth-token', '  UsernameLookup  ');
    assert.equal(result.ok, true);
    assert.deepEqual(variables, { userName: 'UsernameLookup' });

    const idStringResult = await fetchAniListMediaList('oauth-token', '7');
    assert.equal(idStringResult.ok, true);
    assert.deepEqual(variables, { userId: 7 });
  } finally {
    globalThis.fetch = previousFetch;
  }
});
