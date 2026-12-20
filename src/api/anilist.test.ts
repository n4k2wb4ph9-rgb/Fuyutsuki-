import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { createFallbackAnimeEntry } from '../types/anime';
import { fetchSequelChain } from './anilist';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function media(id: number, title: string, format: string, idMal: number) {
  return {
    data: {
      Media: {
        id,
        idMal,
        type: 'ANIME',
        format,
        title: { english: title, romaji: title, native: title },
        coverImage: { extraLarge: `https://art.example/${id}-cover.jpg`, large: `https://art.example/${id}-cover-small.jpg` },
        bannerImage: `https://art.example/${id}-banner.jpg`,
        description: `${title} synopsis`,
        genres: ['Action'],
        episodes: 12,
        duration: 24,
        seasonYear: 2025,
        relations: { edges: [] },
      },
    },
  };
}

test('fetchSequelChain traverses every sequel branch and retains each entry IDs, titles, MAL IDs, and formats', async () => {
  const requested: number[] = [];
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { variables: { id: number } };
    requested.push(body.variables.id);
    const records: Record<number, unknown> = {
      81002: media(81002, 'Series Season 2', 'TV', 90002),
      81003: media(81003, 'Series 3rd Season', 'TV_SHORT', 90003),
      81004: media(81004, 'Series OVA', 'OVA', 90004),
    };
    return new Response(JSON.stringify(records[body.variables.id]), { status: 200 });
  }) as typeof fetch;

  const start = {
    ...createFallbackAnimeEntry('81001'),
    title: 'Series',
    relatedItems: [
      { id: '81002', relationType: 'SEQUEL', title: 'Series Season 2', format: 'TV', anilistId: 81002, malId: 90002 },
      { id: '81003', relationType: 'SEQUEL', title: 'Series 3rd Season', format: 'TV_SHORT', anilistId: 81003, malId: 90003 },
      { id: '81004', relationType: 'SIDE_STORY', title: 'Series OVA', format: 'OVA', anilistId: 81004, malId: 90004 },
      { id: '81005', relationType: 'SEQUEL', title: 'Series Movie', format: 'MOVIE', anilistId: 81005, malId: 90005 },
    ],
  };

  const chain = await fetchSequelChain(start);
  assert.deepEqual(chain.map((entry) => entry.id), ['81001', '81002', '81003', '81004']);
  assert.deepEqual(requested.sort(), [81002, 81003, 81004]);
  assert.deepEqual(chain.slice(1).map((entry) => [entry.anilistId, entry.malId, entry.title, entry.rawFormat]), [
    [81002, 90002, 'Series Season 2', 'TV'],
    [81003, 90003, 'Series 3rd Season', 'TV_SHORT'],
    [81004, 90004, 'Series OVA', 'OVA'],
  ]);
  assert.equal(chain[3].isSpecials, true);
});
