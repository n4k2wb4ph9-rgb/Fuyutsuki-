import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAniListPublicProfile } from './profileData';

test('fetchAniListPublicProfile maps profile identity, stats, favorites, and list statuses', async () => {
  const previousFetch = globalThis.fetch;
  let requestBody = '';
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
    genres: ['Fantasy'],
    episodes: 12,
    duration: 24,
    seasonYear: 2024,
    studios: { nodes: [{ name: 'Studio' }] },
  });

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    requestBody = String(init?.body);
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
            favourites: { anime: { nodes: [media(1, 'Favorite Anime')] } },
            mediaListCollection: {
              lists: [
                {
                  status: 'CURRENT',
                  entries: [{ status: 'CURRENT', media: media(2, 'Watching Anime') }],
                },
                {
                  status: 'COMPLETED',
                  entries: [{ status: 'COMPLETED', media: media(3, 'Completed Anime') }],
                },
                {
                  status: 'PLANNING',
                  entries: [{ status: 'PLANNING', media: media(4, 'Planned Anime') }],
                },
              ],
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
    assert.equal(profile.stats.watchingCount, 3);
    assert.equal(profile.stats.planToWatchCount, 20);
    assert.deepEqual(profile.favorites?.map((entry) => [entry.id, entry.title]), [
      ['1', 'Favorite Anime'],
    ]);
    assert.deepEqual(profile.watching?.map((entry) => entry.id), ['2']);
    assert.deepEqual(profile.completed?.map((entry) => entry.id), ['3']);
    assert.deepEqual(profile.planToWatch?.map((entry) => entry.id), ['4']);
    assert.deepEqual(profile.entries?.map((entry) => entry.id), ['1', '2', '3', '4']);

    const body = JSON.parse(requestBody) as { query: string; variables: { name: string } };
    assert.match(body.query, /favourites\s*\{/);
    assert.match(body.query, /mediaListCollection/);
    assert.equal(body.variables.name, 'ExactName');
  } finally {
    globalThis.fetch = previousFetch;
  }
});
