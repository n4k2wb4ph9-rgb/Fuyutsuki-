import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStremioStreamUrl,
  extractStremioSubtitles,
  getStremioBaseUrl,
  isThumbnailSubtitle,
  parseStremioStreamsResponse,
  rankStremioStreams,
  resolveKitsuId,
  resolveNumericAniListId,
  resolveStream,
  StreamResolutionError,
  type StreamProvider,
} from './index.ts';
import { shouldUseLocalProxy } from '../stream/proxyUtils.ts';

test('getStremioBaseUrl strips /manifest.json and preserves encoded auth token path', () => {
  const manifest =
    'https://pengu.uk/%7B%22auth_token%22%3A%22sample_token_123%22%7D/manifest.json';
  const base = getStremioBaseUrl(manifest);
  assert.equal(base, 'https://pengu.uk/%7B%22auth_token%22%3A%22sample_token_123%22%7D');
  assert.equal(
    buildStremioStreamUrl(base!, 46231, 1),
    'https://pengu.uk/%7B%22auth_token%22%3A%22sample_token_123%22%7D/stream/series/kitsu:46231:1.json'
  );
  assert.equal(getStremioBaseUrl('not-a-url'), null);
});

test('extractStremioSubtitles drops thumbnail VTTs (including base64 preview/thumbnails.vtt) and prioritizes English VTT', () => {
  const base64ThumbPayload = Buffer.from(
    JSON.stringify({ url: 'https://cdn.example/anime/123/preview/thumbnails.vtt' })
  ).toString('base64url');

  const subs = extractStremioSubtitles([
    {
      id: 'anikoto-thumb',
      lang: 'English',
      url: `https://pengu.uk/subs/anikoto/${base64ThumbPayload}/subs.vtt`,
    },
    {
      id: 'plain-thumb',
      lang: 'thumbnails',
      url: 'https://cdn.example/thumbs.vtt',
    },
    {
      id: 'sub-fr',
      lang: 'French',
      label: 'Sun',
      url: 'https://pengu.uk/subs/miruro/fr/subs.vtt',
    },
    {
      id: 'sub-en',
      lang: 'English',
      label: 'Sun · English (2)',
      url: 'https://pengu.uk/subs/miruro/en/subs.vtt',
    },
  ]);

  assert.equal(subs.length, 2);
  assert.equal(subs[0].lang, 'Sun · English (2)');
  assert.equal(subs[0].format, 'vtt');
  assert.equal(subs[1].lang, 'French · Sun');
  assert.equal(
    isThumbnailSubtitle({
      lang: 'English',
      url: `https://pengu.uk/subs/anikoto/${base64ThumbPayload}/subs.vtt`,
    }),
    true
  );
});

test('rankStremioStreams and parseStremioStreamsResponse skip notice banners & MKVs, rank Sub/Dub & HLS/MP4, and preserve proxyHeaders', () => {
  const samplePayload = {
    streams: [
      {
        name: '⚠️ | hubcloud issues affecting addon',
        description: 'Notice banner',
        externalUrl: 'https://pengu.uk/donate',
      },
      {
        name: '🐧 PenguPlay 🧊 1080p • 2Peckle',
        description: '1080p • MKV',
        url: 'https://pengu.uk/play/mkv-item',
        behaviorHints: { filename: 'ep01.1080p.mkv' },
      },
      {
        name: '🐧 PenguPlay 🧊 720p • MP4 Mirror',
        description: '720p • MP4 • Sub',
        url: 'https://pengu.uk/play/mp4-sub.mp4',
      },
      {
        name: '🐧 PenguPlay 🧊 1080p • Ani.pm · Dub',
        description: '1080p • HLS • Dub',
        url: 'https://pengu.uk/play/anipm-dub',
        behaviorHints: {
          filename: '1080pHLS.pad-Ani.pm',
          proxyHeaders: { request: { 'User-Agent': 'PenguPlay/1.0' } },
        },
        subtitles: [
          {
            lang: 'English',
            url: 'https://pengu.uk/subs/anipm/en/subs.vtt',
          },
        ],
      },
      {
        name: '🐧 PenguPlay 🧊 1080p • Miruro · Soft Sub',
        description: '1080p • HLS • Soft Sub',
        url: 'https://pengu.uk/play/miruro-soft-sub',
        behaviorHints: { filename: '1080pHLSSoftSub.pad-Miruro' },
        subtitles: [
          {
            lang: 'English',
            label: 'Sun',
            url: 'https://pengu.uk/subs/miruro/en/subs.vtt',
          },
        ],
      },
    ],
  };

  const subRanked = rankStremioStreams(samplePayload, false);
  assert.equal(subRanked.length, 3);
  assert.equal(subRanked[0].url, 'https://pengu.uk/play/miruro-soft-sub');
  assert.equal(subRanked[0].isHls, true);

  const subResult = parseStremioStreamsResponse(samplePayload, false, {
    kitsuId: 46231,
    episode: 1,
  });
  assert.equal(subResult.providerId, 'stremio');
  assert.equal(subResult.m3u8Url, 'https://pengu.uk/play/miruro-soft-sub');
  assert.equal(subResult.subtitles.length, 1);
  assert.equal(subResult.isHls, true);

  const dubResult = parseStremioStreamsResponse(samplePayload, true);
  assert.equal(dubResult.m3u8Url, 'https://pengu.uk/play/anipm-dub');
  assert.equal(dubResult.headers['User-Agent'], 'PenguPlay/1.0');
});

test('accepts PenguPlay /play/ URLs without .m3u8 extension or HLS label and skips banners without url', async () => {
  const { isHlsStream } = await import('../../src/api/stream.ts');
  const payload = {
    streams: [
      {
        name: '⚠️ | hubcloud issues affecting addon',
        description: 'Notice banner without url',
      },
      {
        name: '🐧 PenguPlay 🧊 1080p • Anikoto · Sub',
        description: 'Episode 1',
        url: 'https://pengu.uk/play/abc123XYZ_token',
        subtitles: [
          {
            lang: 'English',
            label: 'English',
            url: 'https://cdn.example/subs/eng.vtt',
          },
        ],
      },
    ],
  };

  const parsed = parseStremioStreamsResponse(payload, false, { kitsuId: 46474, episode: 1 });
  assert.equal(parsed.m3u8Url, 'https://pengu.uk/play/abc123XYZ_token');
  assert.equal(parsed.videoUrl, 'https://pengu.uk/play/abc123XYZ_token');
  assert.equal(parsed.playUrl, 'https://pengu.uk/play/abc123XYZ_token');
  assert.equal(parsed.isHls, true);
  assert.equal(parsed.subtitles.length, 1);
  assert.equal(parsed.subtitles[0].url, 'https://cdn.example/subs/eng.vtt');
  assert.equal(isHlsStream({ m3u8Url: 'https://pengu.uk/play/abc123XYZ_token' }), true);
  assert.equal(isHlsStream({ m3u8Url: 'https://cdn.example/video.mp4' }), false);

  const { choosePlaybackPlan } = await import('../../src/api/stream.ts');
  const sampleStream = {
    m3u8Url: '/api/proxy?url=https%3A%2F%2Fpengu.uk%2Fhls%2Findex.m3u8',
    videoUrl: '/api/proxy?url=https%3A%2F%2Fpengu.uk%2Fhls%2Findex.m3u8',
    playUrl: 'https://pengu.uk/play/abc123XYZ_token',
    upstreamUrl: 'https://pengu.uk/hls/index.m3u8',
    subtitles: [],
    headers: {},
    providerName: 'Stremio · PenguPlay',
    providerId: 'stremio' as const,
    alreadyProxied: true,
    useLocalProxy: true,
    isHls: true,
  };

  // Safari: native <video> directly on /play/ link, skipping hls.js and CORS attribute
  const safariPlan = choosePlaybackPlan(sampleStream, {
    canPlayNativeHls: true,
    hlsJsSupported: true,
    isSafari: true,
  });
  assert.equal(safariPlan.mode, 'native');
  assert.equal(safariPlan.src, 'https://pengu.uk/play/abc123XYZ_token');
  assert.equal(safariPlan.useCrossOriginAnonymous, false);

  // Chrome/Firefox: hls.js via /api/proxy even if canPlayType returns 'maybe'
  const chromePlan = choosePlaybackPlan(sampleStream, {
    canPlayNativeHls: true,
    hlsJsSupported: true,
    isSafari: false,
  });
  assert.equal(chromePlan.mode, 'hlsjs');
  assert.equal(chromePlan.src, '/api/proxy?url=https%3A%2F%2Fpengu.uk%2Fhls%2Findex.m3u8');
  assert.equal(chromePlan.fallbackSrc, 'https://pengu.uk/play/abc123XYZ_token');
});

test('resolveKitsuId and resolveNumericAniListId map catalog slugs and IDs', async () => {
  assert.equal(await resolveKitsuId({ anilistId: 'solo-leveling' }), 46231);
  assert.equal(await resolveKitsuId({ anilistId: 154587 }), 46474);
  assert.equal(await resolveKitsuId({ kitsuId: 'kitsu:42765' }), 42765);
  assert.equal(await resolveNumericAniListId({ anilistId: 'solo-leveling' }), 151807);
});

test('resolveStream returns fallback HLS cleanly and surfaces Stremio errors', async () => {
  const fallback = await resolveStream(151807, 1, false, { provider: 'fallback' });
  assert.equal(fallback.providerId, 'fallback');
  assert.equal(fallback.isHls, true);

  const failingStremio: StreamProvider = {
    id: 'stremio',
    name: 'Stremio (PenguPlay)',
    isConfigured: () => true,
    warmup: async () => {},
    resolve: async () => {
      throw new StreamResolutionError({
        message: 'Stremio timed out',
        code: 'TIMEOUT',
        attemptedProviders: ['Stremio (PenguPlay)'],
      });
    },
  };

  await assert.rejects(
    () =>
      resolveStream(151807, 1, false, {
        providersOverride: [failingStremio],
      }),
    (err: unknown) =>
      err instanceof StreamResolutionError &&
      err.code === 'TIMEOUT' &&
      err.attemptedProviders.includes('stremio')
  );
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
