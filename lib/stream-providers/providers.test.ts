import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExternalEmbedUrl,
  extractAnivexaEpisodeList,
  parseAnipyStreamResponse,
  parseAnivexaStreamResponse,
  parseKuhiResponse,
  pickAnipySearchMatch,
  pickBestSdkStream,
  resolveNumericAniListId,
  resolveStream,
  StreamResolutionError,
  type StreamProvider,
} from './index.ts';
import { shouldUseLocalProxy } from '../stream/proxyUtils.ts';

test('parseKuhiResponse detects built-in Kuhi proxy URLs and extracts subtitles', () => {
  const result = parseKuhiResponse(
    {
      provider: 'anineko',
      sources: [
        {
          url: 'https://kuhi.example.com/hls-proxy?url=https%3A%2F%2Fcdn.example%2Fep1.m3u8',
          isM3U8: true,
        },
      ],
      subtitles: [
        { url: 'https://cdn.example/en.vtt', lang: 'English' },
        { url: 'https://cdn.example/style.ass', lang: 'English (Styled)' },
        { url: 'https://cdn.example/thumbs.vtt', lang: 'thumbnails' },
      ],
      headers: { Referer: 'https://anineko.example/' },
    },
    'https://kuhi.example.com'
  );

  assert.equal(result.providerId, 'kuhi');
  assert.equal(result.providerName, 'Kuhi (anineko)');
  assert.equal(result.alreadyProxied, true);
  assert.equal(result.subtitles.length, 2);
  assert.equal(result.subtitles[1].format, 'ass');
  assert.equal(result.headers['Referer'], 'https://anineko.example/');
});

test('parseAnivexaStreamResponse filters strictly for isM3U8 === true and rejects embeds', () => {
  assert.throws(
    () =>
      parseAnivexaStreamResponse({
        sources: [
          { url: 'https://megaplay.example/embed/123', isM3U8: false, isEmbed: true },
        ],
      }),
    (err: unknown) =>
      err instanceof StreamResolutionError && err.code === 'NO_HLS_STREAM'
  );

  const valid = parseAnivexaStreamResponse({
    provider: 'hd-2',
    headers: { Referer: 'https://anivexa.cdn/' },
    sources: [
      { url: 'https://embed.only/frame', isM3U8: false },
      { url: 'https://cdn.anivexa.net/ep1/master.m3u8', isM3U8: true },
    ],
  });

  assert.equal(valid.providerId, 'anivexa');
  assert.equal(valid.alreadyProxied, false);
  assert.equal(valid.m3u8Url, 'https://cdn.anivexa.net/ep1/master.m3u8');
  assert.equal(valid.headers['Referer'], 'https://anivexa.cdn/');
});

test('extractAnivexaEpisodeList handles episodes.sub and episodes.dub objects', () => {
  const episodes = {
    sub: [{ id: 'sub-1', number: 1 }],
    dub: [{ id: 'dub-1', number: 1 }],
  };
  assert.equal(extractAnivexaEpisodeList(episodes, false)[0].id, 'sub-1');
  assert.equal(extractAnivexaEpisodeList(episodes, true)[0].id, 'dub-1');
});

test('Anipy search matching and stream parser pick highest quality and preserve headers', () => {
  const match = pickAnipySearchMatch(
    {
      results: [
        { id: 'op-movie', title: 'One Piece Film Red' },
        { id: 'op-tv', title: 'One Piece' },
      ],
    },
    'One Piece'
  );
  assert.equal(match?.id, 'op-tv');

  const stream = parseAnipyStreamResponse(
    {
      streams: [
        { url: 'https://pahe.cdn/360.m3u8', quality: 360, audio: 'sub', referer: 'https://kwik.cx/' },
        { url: 'https://pahe.cdn/1080.m3u8', quality: 1080, audio: 'sub', referer: 'https://kwik.cx/' },
      ],
    },
    false
  );
  assert.equal(stream.providerId, 'anipy');
  assert.equal(stream.m3u8Url, 'https://pahe.cdn/1080.m3u8');
  assert.equal(stream.headers['Referer'], 'https://kwik.cx/');
});

test('resolveStream cascades across providers and supports external iframe fallback', async () => {
  const calls: string[] = [];

  const failingKuhi: StreamProvider = {
    id: 'kuhi',
    name: 'Kuhi',
    isConfigured: () => true,
    warmup: async () => {},
    resolve: async () => {
      calls.push('kuhi');
      throw new StreamResolutionError({
        message: 'Kuhi timed out',
        code: 'TIMEOUT',
        attemptedProviders: ['Kuhi'],
      });
    },
  };

  const workingAnipy: StreamProvider = {
    id: 'anipy',
    name: 'Anipy',
    isConfigured: () => true,
    warmup: async () => {},
    resolve: async () => {
      calls.push('anipy');
      return {
        m3u8Url: 'https://cdn.anipy.net/ep1.m3u8',
        subtitles: [],
        headers: { Referer: 'https://kwik.cx/' },
        providerId: 'anipy',
        providerName: 'Anipy (AnimePahe)',
        alreadyProxied: false,
        isHls: true,
      };
    },
  };

  const cascaded = await resolveStream(151807, 1, false, {
    providersOverride: [failingKuhi, workingAnipy],
  });
  assert.equal(cascaded.providerId, 'anipy');
  assert.deepEqual(calls, ['kuhi', 'anipy']);

  calls.length = 0;
  const skipped = await resolveStream(151807, 1, false, {
    skipFirst: true,
    providersOverride: [failingKuhi, workingAnipy],
  });
  assert.equal(skipped.providerId, 'anipy');
  assert.deepEqual(calls, ['anipy']);

  const external = await resolveStream(151807, 1, false, {
    title: 'Solo Leveling',
    provider: 'external',
    skipEmbedProbe: true,
  });
  assert.equal(external.providerId, 'external');
  assert.equal(external.isEmbed, true);
  assert.equal(external.embedReachable, true);
  assert.equal(external.providerName, 'MegaPlay (iFrame)');
  assert.equal(
    external.m3u8Url,
    'https://megaplay.buzz/stream/ani/151807/1/sub'
  );
  assert.equal(
    buildExternalEmbedUrl({ anilistId: 21, episode: 5, preferDub: true }),
    'https://megaplay.buzz/stream/ani/21/5/dub'
  );

  const prevEmbed = process.env.EXTERNAL_EMBED_BASE_URL;
  try {
    process.env.EXTERNAL_EMBED_BASE_URL =
      'https://embed.example/anime/{anilistId}/{episode}/{subOrDub}';
    assert.equal(
      buildExternalEmbedUrl({
        title: 'Solo Leveling',
        anilistId: 151807,
        episode: 3,
        preferDub: true,
      }),
      'https://embed.example/anime/151807/3/dub'
    );
  } finally {
    if (prevEmbed === undefined) {
      delete process.env.EXTERNAL_EMBED_BASE_URL;
    } else {
      process.env.EXTERNAL_EMBED_BASE_URL = prevEmbed;
    }
  }
});

test('resolveStream throws typed StreamResolutionError when all providers fail', async () => {
  const deadProvider = (id: 'kuhi' | 'anivexa'): StreamProvider => ({
    id,
    name: id,
    isConfigured: () => true,
    warmup: async () => {},
    resolve: async () => {
      throw new StreamResolutionError({
        message: `${id} unavailable`,
        code: 'UPSTREAM_ERROR',
        attemptedProviders: [id],
      });
    },
  });

  await assert.rejects(
    () =>
      resolveStream(151807, 1, false, {
        providersOverride: [deadProvider('kuhi'), deadProvider('anivexa')],
      }),
    (err: unknown) =>
      err instanceof StreamResolutionError &&
      err.attemptedProviders.length === 2 &&
      err.canRetrySkipFirst === true
  );
});

test('resolveNumericAniListId maps catalog slugs and numeric IDs', async () => {
  assert.equal(await resolveNumericAniListId({ anilistId: 'solo-leveling' }), 151807);
  assert.equal(await resolveNumericAniListId({ anilistId: '154587' }), 154587);
});

test('shouldUseLocalProxy skips local proxy when alreadyProxied or USE_LOCAL_PROXY=false', () => {
  const prev = process.env.USE_LOCAL_PROXY;
  try {
    process.env.USE_LOCAL_PROXY = 'true';
    assert.equal(shouldUseLocalProxy({ alreadyProxied: true, isHls: true }), false);
    assert.equal(shouldUseLocalProxy({ alreadyProxied: false, isHls: true }), true);

    process.env.USE_LOCAL_PROXY = 'false';
    assert.equal(shouldUseLocalProxy({ alreadyProxied: false, isHls: true }), false);
  } finally {
    if (prev === undefined) {
      delete process.env.USE_LOCAL_PROXY;
    } else {
      process.env.USE_LOCAL_PROXY = prev;
    }
  }
});

test('normalizeProviderBaseUrl rewrites localhost to 127.0.0.1 to avoid IPv6 ::1 failures', async () => {
  const { normalizeProviderBaseUrl } = await import('./types.ts');
  assert.equal(normalizeProviderBaseUrl('http://localhost:8000/'), 'http://127.0.0.1:8000');
  assert.equal(normalizeProviderBaseUrl('http://127.0.0.1:8000///'), 'http://127.0.0.1:8000');
  assert.equal(normalizeProviderBaseUrl('https://kuhi.example.com/api/'), 'https://kuhi.example.com/api');
  assert.equal(normalizeProviderBaseUrl('   '), null);
});

test('loadServerEnv loads .env.local overrides', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { loadServerEnv } = await import('../loadEnv.ts');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-test-'));
  const prevVal = process.env.TEST_LOCAL_ENV_PROBE;
  try {
    fs.writeFileSync(path.join(tmpDir, '.env'), 'TEST_LOCAL_ENV_PROBE=from_env\n');
    fs.writeFileSync(path.join(tmpDir, '.env.local'), 'TEST_LOCAL_ENV_PROBE=from_env_local\n');
    delete process.env.TEST_LOCAL_ENV_PROBE;
    loadServerEnv(tmpDir);
    assert.equal(process.env.TEST_LOCAL_ENV_PROBE, 'from_env_local');
  } finally {
    if (prevVal === undefined) {
      delete process.env.TEST_LOCAL_ENV_PROBE;
    } else {
      process.env.TEST_LOCAL_ENV_PROBE = prevVal;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('pickBestSdkStream prefers HLS streams matching audio mode and highest resolution', () => {
  const bestSub = pickBestSdkStream(
    [
      { sourceUrl: 'https://cdn.example/480.mp4', isHLS: false, quality: '480p', language: 'sub' },
      { sourceUrl: 'https://cdn.example/720.m3u8', isHLS: true, quality: '720p', language: 'sub' },
      { sourceUrl: 'https://cdn.example/master.m3u8', isHLS: true, quality: 'auto', language: 'sub' },
      { sourceUrl: 'https://cdn.example/1080-dub.m3u8', isHLS: true, quality: '1080p', language: 'dub' },
    ],
    false
  );
  assert.equal(bestSub?.sourceUrl, 'https://cdn.example/master.m3u8');

  const bestDub = pickBestSdkStream(
    [
      { sourceUrl: 'https://cdn.example/master.m3u8', isHLS: true, quality: 'auto', language: 'sub' },
      { sourceUrl: 'https://cdn.example/1080-dub.m3u8', isHLS: true, quality: '1080p', language: 'dub' },
    ],
    true
  );
  assert.equal(bestDub?.sourceUrl, 'https://cdn.example/1080-dub.m3u8');
});

test('sanitizeEmbedUrl permits http/https URLs and rejects unsafe schemes', async () => {
  const { sanitizeEmbedUrl } = await import('../../src/api/stream.ts');
  assert.equal(
    sanitizeEmbedUrl('https://aniwatchtv.ro/jujutsu-kaisen-2nd-season-episode-1/'),
    'https://aniwatchtv.ro/jujutsu-kaisen-2nd-season-episode-1/'
  );
  assert.equal(sanitizeEmbedUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeEmbedUrl('data:text/html,<h1>x</h1>'), null);
  assert.equal(sanitizeEmbedUrl('   '), null);
});



