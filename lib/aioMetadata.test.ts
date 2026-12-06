import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAioMetaUrl,
  DEFAULT_AIO_METADATA_BASE_URL,
  fetchAioMeta,
  parseAioMetaResponse,
} from './aioMetadata.ts';

test('buildAioMetaUrl constructs clean Stremio Kitsu metadata endpoint without trailing wildcards', () => {
  const url = buildAioMetaUrl(46231, 'series', `${DEFAULT_AIO_METADATA_BASE_URL}*`);
  assert.equal(
    url,
    `${DEFAULT_AIO_METADATA_BASE_URL}/meta/series/kitsu:46231.json`
  );

  const prefixed = buildAioMetaUrl('kitsu:46474', 'series');
  assert.equal(
    prefixed,
    `${DEFAULT_AIO_METADATA_BASE_URL}/meta/series/kitsu:46474.json`
  );
});

test('parseAioMetaResponse extracts name, description, poster, background, logo, and real episode videos', () => {
  const parsed = parseAioMetaResponse({
    meta: {
      id: 'tt21209876',
      name: 'Solo Leveling',
      description: 'World weakest hunter Sung Jinwoo awakens the System.',
      poster: 'https://artworks.thetvdb.com/poster.jpg',
      background: 'https://images.metahub.space/background/medium/tt21209876/img',
      logo: 'https://images.metahub.space/logo/medium/tt21209876/img',
      year: '2024',
      genres: ['Action', 'Fantasy'],
      runtime: '24min',
      status: 'Continuing',
      videos: [
        {
          id: 'kitsu:46231:1',
          title: "I'm Used to It",
          season: 1,
          episode: 1,
          thumbnail: 'https://artworks.thetvdb.com/ep1.jpg',
          overview: 'Jinwoo enters a low-rank gate.',
          released: '2024-01-06T15:00:00.000Z',
          runtime: '24min',
        },
        {
          id: 'kitsu:46231:2',
          title: 'If I Had One More Chance',
          season: 1,
          episode: 2,
          thumbnail: 'https://artworks.thetvdb.com/ep2.jpg',
          overview: 'Inside the double dungeon.',
          released: '2024-01-13T15:00:00.000Z',
          runtime: '23min',
        },
      ],
    },
  });

  assert.ok(parsed);
  assert.equal(parsed.name, 'Solo Leveling');
  assert.equal(parsed.description, 'World weakest hunter Sung Jinwoo awakens the System.');
  assert.equal(parsed.poster, 'https://artworks.thetvdb.com/poster.jpg');
  assert.equal(parsed.background, 'https://images.metahub.space/background/medium/tt21209876/img');
  assert.equal(parsed.logo, 'https://images.metahub.space/logo/medium/tt21209876/img');
  assert.equal(parsed.videos.length, 2);
  assert.equal(parsed.videos[0].title, "I'm Used to It");
  assert.equal(parsed.videos[1].title, 'If I Had One More Chance');
});

test('parseAioMetaResponse returns null logo/background cleanly when missing', () => {
  const parsed = parseAioMetaResponse({
    meta: {
      id: 'kitsu:999',
      name: 'Fallback Show',
      poster: 'https://example.com/poster.jpg',
      videos: [],
    },
  });

  assert.ok(parsed);
  assert.equal(parsed.logo, null);
  assert.equal(parsed.background, null);
  assert.equal(parsed.poster, 'https://example.com/poster.jpg');
});

test('fetchAioMeta resolves catalog slugs and AniList IDs to Kitsu and parses response', async () => {
  const requestedUrls: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL) => {
    requestedUrls.push(String(input));
    return new Response(
      JSON.stringify({
        meta: {
          id: 'kitsu:46231',
          name: 'Solo Leveling',
          description: 'Real synopsis',
          poster: 'https://example.com/p.jpg',
          background: 'https://example.com/bg.jpg',
          logo: 'https://example.com/logo.png',
          videos: [
            { id: 'kitsu:46231:1', title: "I'm Used to It", season: 1, episode: 1 },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const result = await fetchAioMeta('solo-leveling', { fetchFn: mockFetch });
  assert.ok(result);
  assert.equal(result.kitsuId, 46231);
  assert.equal(result.meta.name, 'Solo Leveling');
  assert.match(requestedUrls[0], /\/meta\/series\/kitsu:46231\.json$/);
});
