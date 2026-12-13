import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAniListPublicProfile } from './profileData';

test('fetchAniListPublicProfile maps profile identity, stats, favorites, and list statuses', async () => {
  const previousFetch = globalThis.fetch;
  const requests: Array<{ query: string; variables: { name?: string } }> = [];
  const media = (id: number, title: string) => ({
    id,
    idMal: id + 1000,
    format: 'TV',
    averageScore: 88,
    title: { romaji: title, english: title, native: null },
    coverImage: {
      large: `https://img.example/${id}.jpg`,
      extraLarge: null,
      color: '#123456',
    },
    bannerImage: `https://img.example/${id}-banner.jpg`,
    trailer: { id: `trailer_${id}`, site: 'youtube', thumbnail: `https://img.example/${id}-trailer.jpg` },
    genres: ['Fantasy'],
    episodes: 12,
    duration: 24,
    seasonYear: 2024,
    studios: { nodes: [{ name: 'Studio' }] },
  });

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body)) as (typeof requests)[number];
    requests.push(request);
    if (/mediaList\(/.test(request.query)) {
      const status = ['CURRENT', 'REPEATING', 'COMPLETED', 'PLANNING'].find(
        (candidate) => request.query.includes(`status: ${candidate}`)
      );
      const mediaByStatus: Record<string, ReturnType<typeof media>> = {
        CURRENT: media(2, 'Watching Anime'),
        REPEATING: media(5, 'Repeating Anime'),
        COMPLETED: media(3, 'Completed Anime'),
        PLANNING: media(4, 'Planned Anime'),
      };
      return new Response(
        JSON.stringify({
          data: {
            Page: {
              mediaList: [{ status, media: status ? mediaByStatus[status] : null }],
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (/favourites\s*\{/.test(request.query)) {
      return new Response(
        JSON.stringify({
          data: {
            User: {
              favourites: { anime: { nodes: [media(1, 'Favorite Anime')] } },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        data: {
          User: {
            id: 7,
            name: 'ExactName',
            about: 'Hello AniList',
            avatar: { large: 'https://img.example/avatar.jpg' },
            bannerImage: 'https://img.example/banner.jpg',
            statistics: {
              anime: {
                count: 40,
                meanScore: 82.4,
                minutesWatched: 5000,
                episodesWatched: 220,
                genres: [{ genre: 'Fantasy', count: 10 }],
                statuses: [
                  { status: 'COMPLETED', count: 15 },
                  { status: 'CURRENT', count: 3 },
                  { status: 'PLANNING', count: 20 },
                ],
              },
            },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const profile = await fetchAniListPublicProfile('ExactName');
    assert.ok(profile);
    assert.equal(profile.username, 'ExactName');
    assert.equal(profile.avatarUrl, 'https://img.example/avatar.jpg');
    assert.equal(profile.bannerUrl, 'https://img.example/banner.jpg');
    assert.equal(profile.about, 'Hello AniList');
    assert.equal(profile.stats.completedCount, 15);
    assert.equal(profile.favorites?.[0].trailers?.[0].url, 'https://www.youtube.com/watch?v=trailer_1');
    assert.equal(profile.favorites?.[0].bannerImage, 'https://img.example/1-banner.jpg');
    assert.ok(requests.filter(({ query }) => /favourites\s*\{|mediaList\(/.test(query)).every(({ query }) => query.includes('trailer { id site thumbnail }')));
    assert.equal(profile.stats.watchingCount, 3);
    assert.equal(profile.stats.planToWatchCount, 20);
    assert.deepEqual(profile.favorites?.map((entry) => [entry.id, entry.title]), [
      ['1', 'Favorite Anime'],
    ]);
    assert.deepEqual(profile.watching?.map((entry) => entry.id).sort(), ['2', '5']);
    assert.deepEqual(profile.completed?.map((entry) => entry.id), ['3']);
    assert.deepEqual(profile.planToWatch?.map((entry) => entry.id), ['4']);
    assert.deepEqual(profile.entries?.map((entry) => entry.id).sort(), ['1', '2', '3', '4', '5']);
    assert.equal(requests.length, 6);
    assert.equal(requests[0].variables.name, 'ExactName');
    assert.match(requests[0].query, /statistics\s*\{/);
    assert.doesNotMatch(requests[0].query, /favourites\s*\{/);
    assert.doesNotMatch(requests[0].query, /mediaListCollection/);
    assert.equal(requests.filter(({ query }) => /favourites\s*\{/.test(query)).length, 1);
    assert.deepEqual(
      requests
        .filter(({ query }) => /mediaList\(/.test(query))
        .map(({ query }) => ['CURRENT', 'REPEATING', 'COMPLETED', 'PLANNING'].find((status) =>
          query.includes(`status: ${status}`)
        ))
        .sort(),
      ['COMPLETED', 'CURRENT', 'PLANNING', 'REPEATING']
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('fetchAniListPublicProfile keeps the profile available when list queries fail', async () => {
  const previousFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    requests += 1;
    const { query } = JSON.parse(String(init?.body)) as { query: string };
    if (!/statistics\s*\{/.test(query)) return new Response('', { status: 503 });
    return new Response(
      JSON.stringify({
        data: {
          User: {
            id: 8,
            name: 'Fantie',
            avatar: { large: 'https://img.example/fantie.jpg' },
            bannerImage: null,
            statistics: { anime: { statuses: [] } },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const profile = await fetchAniListPublicProfile('Fantie');
    assert.ok(profile);
    assert.equal(profile.username, 'Fantie');
    assert.equal(profile.avatarUrl, 'https://img.example/fantie.jpg');
    assert.deepEqual(profile.entries, []);
    assert.equal(profile.publicDataIncomplete, true);
    assert.equal(requests, 6);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
