import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAiringSchedule } from './anilist';

const media = (id: number, title: string) => ({
  id,
  idMal: null,
  format: 'TV',
  averageScore: 80,
  title: { romaji: title, english: title, native: null },
  coverImage: { extraLarge: `https://img.example/${id}.jpg`, large: null, color: null },
  bannerImage: null,
  description: null,
  genres: ['Action'],
  episodes: 12,
  duration: 24,
  seasonYear: 2026,
  studios: { nodes: [{ name: 'Studio' }] },
});

test('fetchAiringSchedule uses real AniList airing timestamps and maps/sorts entries', async () => {
  const previousFetch = globalThis.fetch;
  const now = Math.floor(Date.now() / 1000);
  const calls: Array<{ query: string; variables: Record<string, number> }> = [];
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { query: string; variables: Record<string, number> };
    calls.push(body);
    return new Response(JSON.stringify({
      data: {
        Page: {
          airingSchedules: [
            { id: 2, airingAt: now + 7200, episode: 3, media: media(20, 'Later Anime') },
            { id: 1, airingAt: now + 3600, episode: 7, media: media(10, 'Soon Anime') },
          ],
        },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const entries = await fetchAiringSchedule(2.8);
    assert.deepEqual(entries.map((entry) => entry.airingAt), [now + 3600, now + 7200]);
    assert.deepEqual(entries.map((entry) => [entry.episode, entry.media.id, entry.media.title]), [
      [7, '10', 'Soon Anime'],
      [3, '20', 'Later Anime'],
    ]);
    assert.equal(calls.length, 1);
    assert.match(calls[0].query, /airingSchedules/);
    assert.match(calls[0].query, /sort: TIME/);
    assert.equal(calls[0].variables.airingAtLesser - calls[0].variables.airingAtGreater, 2 * 24 * 60 * 60 + 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('fetchAiringSchedule respects cancellation before requesting another page', async () => {
  const previousFetch = globalThis.fetch;
  const controller = new AbortController();
  controller.abort();
  globalThis.fetch = (async () => {
    throw new Error('Should not fetch after cancellation');
  }) as typeof fetch;
  try {
    assert.deepEqual(await fetchAiringSchedule(7, controller.signal), []);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
