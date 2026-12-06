import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAcuAnimeStreamUrl,
  buildStremioStreamUrl,
  extractStremioSubtitles,
  getStremioBaseUrl,
  isThumbnailSubtitle,
  parseAcuAnimeStreamsResponse,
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
  assert.equal(subs[0].id, 'sub-en');
  assert.equal(subs[0].lang, 'English');
  assert.equal(subs[0].label, 'Sun · English (2)');
  assert.equal(subs[0].format, 'vtt');
  assert.equal(subs[1].id, 'sub-fr');
  assert.equal(subs[1].lang, 'French');
  assert.equal(
    isThumbnailSubtitle({
      lang: 'English',
      url: `https://pengu.uk/subs/anikoto/${base64ThumbPayload}/subs.vtt`,
    }),
    true
  );
});

test('filterEnglishSubtitles safely handles undefined, empty arrays, and filters only English tracks', async () => {
  const { filterEnglishSubtitles } = await import('../../src/components/VideoPlayer.tsx');
  assert.deepEqual(filterEnglishSubtitles(undefined), []);
  assert.deepEqual(filterEnglishSubtitles(null), []);
  assert.deepEqual(filterEnglishSubtitles([]), []);

  const filtered = filterEnglishSubtitles([
    { id: 'fr-1', lang: 'French', url: 'https://cdn.example/fr.vtt' },
    { id: 'en-1', lang: 'English', url: 'https://cdn.example/en.vtt' },
    { id: 'es-1', lang: 'Spanish', url: 'https://cdn.example/es.vtt' },
    { lang: 'English', url: '' },
    { lang: 'English', url: 'https://cdn.example/en-2.vtt' },
  ]);

  assert.equal(filtered.length, 2);
  assert.equal(filtered[0].id, 'en-1');
  assert.equal(filtered[0].lang, 'English');
  assert.equal(filtered[1].url, 'https://cdn.example/en-2.vtt');

  const { buildProxiedSubtitleUrl } = await import('../../src/api/stream.ts');
  assert.equal(
    buildProxiedSubtitleUrl('https://pengu.uk/subs/en.vtt'),
    '/api/subtitle-proxy?url=https%3A%2F%2Fpengu.uk%2Fsubs%2Fen.vtt'
  );
  assert.equal(
    buildProxiedSubtitleUrl(
      'https://acuanime.pages.dev/sub-proxy/sub.vtt?url=https%3A%2F%2Fcdn.example%2Feng.ass'
    ),
    'https://acuanime.pages.dev/sub-proxy/sub.vtt?url=https%3A%2F%2Fcdn.example%2Feng.ass'
  );
  assert.equal(
    buildProxiedSubtitleUrl('/api/subtitle-proxy?url=https%3A%2F%2Fpengu.uk%2Fsubs%2Fen.vtt'),
    '/api/subtitle-proxy?url=https%3A%2F%2Fpengu.uk%2Fsubs%2Fen.vtt'
  );
});

test('buildAcuAnimeStreamUrl and parseAcuAnimeStreamsResponse extract first valid video URL and direct VTT subtitles', () => {
  assert.equal(
    buildAcuAnimeStreamUrl(46231, 1),
    'https://acuanime.pages.dev/stream/series/kitsu:46231:1.json'
  );

  const parsed = parseAcuAnimeStreamsResponse(
    {
      streams: [
        { name: 'Notice without URL' },
        {
          name: 'AcuAnime • 1080p HD • S-SUB',
          url: 'https://acuanime.pages.dev/proxy/hls/master.m3u8?d=abc123',
          behaviorHints: { notWebReady: true },
          subtitles: [
            {
              id: 'reanimehd1-eng-0',
              url: 'https://acuanime.pages.dev/sub-proxy/sub.vtt?url=https%3A%2F%2Fcdn.example%2Feng_4.ass',
              lang: 'eng',
              label: 'English',
              format: 'vtt',
            },
            {
              id: 'reanimehd1-eng-2',
              url: 'https://acuanime.pages.dev/sub-proxy/sub.vtt?url=https%3A%2F%2Fcdn.example%2Fsubtitles.srt',
              lang: 'eng',
              label: 'English',
              format: 'vtt',
            },
          ],
          _meta: { provider: 'ReAnime (HD-1)', audio: 'sub' },
        },
      ],
    },
    false,
    { kitsuId: 46231, episode: 1 }
  );

  assert.equal(parsed.providerId, 'acuanime');
  assert.equal(parsed.alreadyProxied, true);
  assert.equal(
    parsed.m3u8Url,
    'https://acuanime.pages.dev/proxy/hls/master.m3u8?d=abc123'
  );
  assert.equal(parsed.subtitles.length, 2);
  assert.equal(parsed.subtitles[0].id, 'reanimehd1-eng-2');
  assert.equal(parsed.subtitles[0].lang, 'English');
  assert.equal(parsed.subtitles[0].format, 'vtt');
  assert.equal(
    parsed.subtitles[0].url,
    'https://acuanime.pages.dev/sub-proxy/sub.vtt?url=https%3A%2F%2Fcdn.example%2Fsubtitles.srt'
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

  assert.throws(
    () =>
      parseStremioStreamsResponse({
        streams: [
          {
            name: '⚠️ | hubcloud issues affecting addon',
            description: 'Servers down warning banner without url',
          },
        ],
      }),
    (err: unknown) =>
      err instanceof StreamResolutionError &&
      err.code === 'NO_HLS_STREAM' &&
      err.message ===
        'Stream providers are currently down. Please try again later or select a different episode.'
  );
});

test('hasValidStreamUrl validates .m3u8, /play/, and proxy URLs while rejecting empty or banner items', async () => {
  const { hasValidStreamUrl } = await import('../../src/api/stream.ts');
  assert.equal(hasValidStreamUrl('https://pengu.uk/play/abc123'), true);
  assert.equal(hasValidStreamUrl('https://cdn.example/master.m3u8'), true);
  assert.equal(hasValidStreamUrl('/api/proxy?url=https%3A%2F%2Fcdn.example%2Fa.m3u8'), true);
  assert.equal(hasValidStreamUrl('https://cdn.example/no-streams.mp4'), false);
  assert.equal(hasValidStreamUrl('https://pengu.uk/donate'), false);
  assert.equal(hasValidStreamUrl(undefined), false);
  assert.equal(hasValidStreamUrl(''), false);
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

  const failingAcuAnime: StreamProvider = {
    id: 'acuanime',
    name: 'AcuAnime',
    isConfigured: () => true,
    warmup: async () => {},
    resolve: async () => {
      throw new StreamResolutionError({
        message: 'AcuAnime empty',
        code: 'NO_HLS_STREAM',
        attemptedProviders: ['AcuAnime'],
      });
    },
  };

  const workingPengu: StreamProvider = {
    id: 'stremio',
    name: 'Stremio (PenguPlay)',
    isConfigured: () => true,
    warmup: async () => {},
    resolve: async () => ({
      m3u8Url: 'https://pengu.uk/play/fallback123',
      videoUrl: 'https://pengu.uk/play/fallback123',
      subtitles: [],
      headers: {},
      providerId: 'stremio',
      providerName: 'Stremio · PenguPlay',
      alreadyProxied: false,
      isHls: true,
    }),
  };

  const fellBack = await resolveStream(151807, 1, false, {
    providersOverride: [failingAcuAnime, workingPengu],
  });
  assert.equal(fellBack.providerId, 'stremio');
  assert.equal(fellBack.m3u8Url, 'https://pengu.uk/play/fallback123');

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
        providersOverride: [failingAcuAnime, failingStremio],
      }),
    (err: unknown) =>
      err instanceof StreamResolutionError &&
      err.code === 'TIMEOUT' &&
      err.attemptedProviders.includes('acuanime') &&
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
