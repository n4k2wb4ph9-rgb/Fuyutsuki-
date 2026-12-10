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

test('buildTorrentioStreamUrl and parseTorrentioStreamsResponse filter for infoHash + fileIdx (including fileIdx 0)', async () => {
  const {
    buildTorrentioStreamUrl,
    isValidTorrentioP2PEntry,
    parseTorrentioStreamsResponse,
  } = await import('./torrentio.ts');

  assert.equal(
    buildTorrentioStreamUrl(46231, 3),
    'https://torrentio.strem.fun/stream/series/kitsu:46231:3.json'
  );

  assert.equal(isValidTorrentioP2PEntry({ infoHash: 'abc123', fileIdx: 0 }), true);
  assert.equal(isValidTorrentioP2PEntry({ infoHash: 'abc123' }), false);
  assert.equal(isValidTorrentioP2PEntry({ fileIdx: 0 }), false);
  assert.equal(isValidTorrentioP2PEntry({ infoHash: '', fileIdx: 0 }), false);
  assert.equal(isValidTorrentioP2PEntry({ infoHash: 'abc123', fileIdx: -1 }), false);

  const parsed = parseTorrentioStreamsResponse(
    {
      streams: [
        { name: 'Invalid missing fileIdx', infoHash: 'deadbeef' },
        { name: 'Invalid missing infoHash', fileIdx: 0 },
        {
          name: 'Torrentio\n1080p',
          title: 'Solo.Leveling.S01E03.1080p.mkv\n👤 420 💾 1.4 GB',
          infoHash: '0123456789abcdef0123456789abcdef01234567',
          fileIdx: 0,
        },
        {
          name: 'Torrentio\n720p',
          title: 'Solo.Leveling.S01E03.720p.mkv\n👤 50 💾 700 MB',
          infoHash: 'fedcba9876543210fedcba9876543210fedcba98',
          fileIdx: 2,
        },
      ],
    },
    false,
    { kitsuId: 46231, episode: 3 }
  );

  assert.equal(parsed.providerId, 'torrentio');
  assert.equal(parsed.isP2P, true);
  assert.equal(parsed.isHls, false);
  assert.equal(parsed.m3u8Url, '');
  assert.equal(parsed.infoHash, '0123456789abcdef0123456789abcdef01234567');
  assert.equal(parsed.fileIdx, 0);

  assert.throws(
    () =>
      parseTorrentioStreamsResponse({
        streams: [{ name: 'No fileIdx', infoHash: 'abc123' }],
      }),
    (err: unknown) => err instanceof StreamResolutionError && err.code === 'NO_HLS_STREAM'
  );
});

test('TorrentioProvider only enables when TORRENTIO_ENABLED=true or Webtor is configured', async () => {
  const { TorrentioProvider, isTorrentioEnabled } = await import('./torrentio.ts');
  const prev = process.env.TORRENTIO_ENABLED;
  const prevWebtorKey = process.env.WEBTOR_API_KEY;
  const prevWebtorUrl = process.env.WEBTOR_API_URL;
  try {
    delete process.env.TORRENTIO_ENABLED;
    delete process.env.WEBTOR_API_KEY;
    delete process.env.WEBTOR_API_URL;
    assert.equal(isTorrentioEnabled(), false);
    assert.equal(new TorrentioProvider().isConfigured(), false);

    process.env.TORRENTIO_ENABLED = 'true';
    assert.equal(isTorrentioEnabled(), true);
    assert.equal(new TorrentioProvider().isConfigured(), true);
  } finally {
    if (prev === undefined) delete process.env.TORRENTIO_ENABLED;
    else process.env.TORRENTIO_ENABLED = prev;
    if (prevWebtorKey === undefined) delete process.env.WEBTOR_API_KEY;
    else process.env.WEBTOR_API_KEY = prevWebtorKey;
    if (prevWebtorUrl === undefined) delete process.env.WEBTOR_API_URL;
    else process.env.WEBTOR_API_URL = prevWebtorUrl;
  }
});

test('isP2PStream identifies P2P streams with infoHash and no direct URL', async () => {
  const { isP2PStream, P2P_STREAM_UNSUPPORTED_MESSAGE } = await import('../../src/api/stream.ts');
  assert.equal(
    P2P_STREAM_UNSUPPORTED_MESSAGE,
    'P2P stream detected. Torrentio requires a Debrid service or TorrServer for playback.'
  );
  assert.equal(
    isP2PStream({ infoHash: '0123456789abcdef0123456789abcdef01234567', m3u8Url: '' }),
    true
  );
  assert.equal(
    isP2PStream({
      infoHash: '0123456789abcdef0123456789abcdef01234567',
      m3u8Url: 'https://debrid.example/stream/video.mp4',
    }),
    false
  );
  assert.equal(
    isP2PStream({ m3u8Url: 'https://acuanime.pages.dev/proxy/hls/master.m3u8' }),
    false
  );
});

test('getAnimeeBaseUrl strips /manifest.json and parseAnimeeStreamsResponse handles MP4/HLS, dub/sub, headers, and subtitles', async () => {
  const {
    DEFAULT_ANIMEE_MANIFEST_URL,
    buildAnimeeStreamUrl,
    getAnimeeBaseUrl,
    parseAnimeeStreamsResponse,
  } = await import('./animee.ts');

  assert.equal(DEFAULT_ANIMEE_MANIFEST_URL, 'https://animee.stravo.site/local/manifest.json');
  assert.equal(
    getAnimeeBaseUrl('https://animee.stravo.site/local/manifest.json'),
    'https://animee.stravo.site/local'
  );
  assert.equal(
    getAnimeeBaseUrl('https://animee.stravo.site/manifest.json'),
    'https://animee.stravo.site'
  );
  assert.equal(
    buildAnimeeStreamUrl(getAnimeeBaseUrl('https://animee.stravo.site/local/manifest.json')!, 46231, 2),
    'https://animee.stravo.site/local/stream/series/kitsu:46231:2.json'
  );

  const samplePayload = {
    streams: [
      {
        name: null as unknown as string,
        title: '🔒 🇯🇵 1080P • Original Audio • Local',
        externalUrl: 'https://payments.stravo.site/packages/5PFjNfVlfXsU/',
      },
      {
        name: 'Animee',
        title: '🇯🇵 1080P • Original Audio • Local',
        url: 'https://bcdnxw.hakunaymatata.com/bt/sub1080.mp4?sign=abc&t=123',
        behaviorHints: {
          proxyHeaders: {
            request: {
              Referer: 'https://mzfi.me/',
              'User-Agent': 'Mozilla/5.0',
            },
          },
        },
        subtitles: [
          {
            id: 'en-1',
            lang: 'en',
            url: 'https://cacdn.hakunaymatata.com/subtitle/eng.srt?Policy=xyz',
          },
          {
            id: 'ru-1',
            lang: 'ru',
            url: 'https://cacdn.hakunaymatata.com/subtitle/rus.srt?Policy=xyz',
          },
        ],
      },
      {
        name: 'Animee',
        title: '🇺🇸 1080P • English Dub • HLS',
        url: 'https://cdn.stravo.site/hls/dub1080/master.m3u8',
      },
    ],
  };

  const subResult = parseAnimeeStreamsResponse(samplePayload, false, { kitsuId: 46231, episode: 2 });
  assert.equal(subResult.providerId, 'animee');
  assert.equal(subResult.m3u8Url, 'https://bcdnxw.hakunaymatata.com/bt/sub1080.mp4?sign=abc&t=123');
  assert.equal(subResult.isHls, false);
  assert.equal(subResult.headers['Referer'], 'https://mzfi.me/');
  assert.equal(subResult.subtitles.length, 2);
  assert.equal(subResult.subtitles[0].lang, 'English');
  assert.equal(subResult.subtitles[0].format, 'srt');

  const dubResult = parseAnimeeStreamsResponse(samplePayload, true, { kitsuId: 46231, episode: 2 });
  assert.equal(dubResult.m3u8Url, 'https://cdn.stravo.site/hls/dub1080/master.m3u8');
  assert.equal(dubResult.isHls, true);
  assert.equal(dubResult.subtitles.length, 2);

  assert.throws(
    () =>
      parseAnimeeStreamsResponse({
        streams: [
          {
            title: '🔒 Go Premium',
            externalUrl: 'https://payments.stravo.site/packages/abc/',
          },
        ],
      }),
    (err: unknown) => err instanceof StreamResolutionError && err.code === 'NO_HLS_STREAM'
  );
});

test('resolveStream follows Animee -> AcuAnime -> PenguPlay -> Torrentio fallback priority', async () => {
  const makeFailing = (id: 'animee' | 'acuanime' | 'stremio', trace: string[]): StreamProvider => ({
    id,
    name: id,
    isConfigured: () => true,
    warmup: async () => {},
    resolve: async () => {
      trace.push(id);
      throw new StreamResolutionError({
        message: `${id} failed`,
        code: 'NO_HLS_STREAM',
        attemptedProviders: [id],
      });
    },
  });

  const trace: string[] = [];
  const torrentioStub: StreamProvider = {
    id: 'torrentio',
    name: 'Torrentio (P2P)',
    isConfigured: () => true,
    warmup: async () => {},
    resolve: async () => {
      trace.push('torrentio');
      return {
        m3u8Url: '',
        videoUrl: '',
        infoHash: '0123456789abcdef0123456789abcdef01234567',
        fileIdx: 0,
        isP2P: true,
        subtitles: [],
        headers: {},
        providerId: 'torrentio',
        providerName: 'Torrentio (P2P)',
        alreadyProxied: false,
        isHls: false,
      };
    },
  };

  const result = await resolveStream(151807, 1, false, {
    providersOverride: [
      makeFailing('animee', trace),
      makeFailing('acuanime', trace),
      makeFailing('stremio', trace),
      torrentioStub,
    ],
  });

  assert.deepEqual(trace, ['animee', 'acuanime', 'stremio', 'torrentio']);
  assert.equal(result.providerId, 'torrentio');
  assert.equal(result.isP2P, true);
});

test('buildMagnetUri, selectWebtorContentId, and extractWebtorExportStream handle magnets, file trees, HLS/MP4 preference, and unsafe URL rejection', async () => {
  const {
    buildMagnetUri,
    extractWebtorExportStream,
    selectWebtorContentId,
  } = await import('./webtor.ts');

  const magnet = buildMagnetUri({
    infoHash: '0123456789ABCDEF0123456789ABCDEF01234567',
    filename: 'Solo Leveling - 01.mkv',
    sources: [
      'tracker:udp://tracker.opentrackr.org:1337/announce',
      'tracker:http://nyaa.tracker.wf:7777/announce',
    ],
  });
  assert.ok(magnet?.startsWith('magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567'));
  assert.ok(magnet?.includes('dn=Solo%20Leveling%20-%2001.mkv'));
  assert.ok(magnet?.includes('tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce'));

  const directMagnet = buildMagnetUri({
    url: 'magnet:?xt=urn:btih:abcdefabcdefabcdefabcdefabcdefabcdefabcd&dn=Custom',
  });
  assert.equal(
    directMagnet,
    'magnet:?xt=urn:btih:abcdefabcdefabcdefabcdefabcdefabcdefabcd&dn=Custom'
  );

  const selectedByName = selectWebtorContentId(
    {
      items: [
        { id: 'dir-1', type: 'directory', name: 'Season 1', items: [
          { id: 'c-sub', type: 'file', name: 'subs.srt', size: 50_000 },
          { id: 'c-ep1', type: 'file', name: 'Solo.Leveling.S01E01.mkv', size: 1_200_000_000 },
          { id: 'c-ep2', type: 'file', name: 'Solo.Leveling.S01E02.mkv', size: 1_300_000_000 },
        ] },
      ],
    },
    { fileIdx: 0, filename: 'Solo.Leveling.S01E01.mkv' }
  );
  assert.equal(selectedByName?.contentId, 'c-ep1');

  const exportedHls = extractWebtorExportStream({
    exportItems: {
      download: { url: 'https://cdn.webtor.example/dl/ep1.mkv?token=abc' },
      stream: { type: 'hls', url: 'https://cdn.webtor.example/hls/ep1/index.m3u8?token=xyz' },
    },
  });
  assert.equal(exportedHls?.url, 'https://cdn.webtor.example/hls/ep1/index.m3u8?token=xyz');
  assert.equal(exportedHls?.isHls, true);

  const exportedMp4 = extractWebtorExportStream({
    items: [
      { type: 'download', url: 'https://cdn.webtor.example/stream/ep1.mp4?token=123' },
    ],
  });
  assert.equal(exportedMp4?.url, 'https://cdn.webtor.example/stream/ep1.mp4?token=123');
  assert.equal(exportedMp4?.isHls, false);

  assert.equal(
    extractWebtorExportStream({
      exportItems: {
        stream: { url: 'http://127.0.0.1:8080/internal/stream.m3u8' },
      },
    }),
    null
  );
});

test('TorrentioProvider bridges Torrentio magnet through Webtor REST API into direct HLS and native HTTP playback', async () => {
  const { TorrentioProvider } = await import('./torrentio.ts');
  const { choosePlaybackPlan, hasValidStreamUrl, isP2PStream } = await import(
    '../../src/api/stream.ts'
  );

  const calls: Array<{
    url: string;
    method: string;
    apiKey: string | null;
    auth: string | null;
    body?: string;
  }> = [];
  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init?.method ?? 'GET';
    const hdrs = new Headers(init?.headers);
    calls.push({
      url,
      method,
      apiKey: hdrs.get('X-API-Key'),
      auth: hdrs.get('Authorization'),
      body: typeof init?.body === 'string' ? init.body : undefined,
    });

    if (url.includes('torrentio.strem.fun')) {
      return new Response(
        JSON.stringify({
          streams: [
            {
              name: 'Torrentio\n1080p',
              title: 'Solo.Leveling.S01E01.1080p.mkv\n👤 350 💾 1.2 GB',
              infoHash: '0123456789abcdef0123456789abcdef01234567',
              fileIdx: 0,
              sources: ['tracker:udp://tracker.opentrackr.org:1337/announce'],
              behaviorHints: { filename: 'Solo.Leveling.S01E01.1080p.mkv' },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url === 'https://webtor.example/resource' && method === 'POST') {
      return new Response(
        JSON.stringify({ id: 'res-0123456789abcdef' }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url === 'https://webtor.example/resource/res-0123456789abcdef/list') {
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 'content-ep1',
              type: 'file',
              name: 'Solo.Leveling.S01E01.1080p.mkv',
              size: 1_200_000_000,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url === 'https://webtor.example/resource/res-0123456789abcdef/export/content-ep1') {
      return new Response(
        JSON.stringify({
          exportItems: {
            stream: {
              type: 'hls',
              url: 'https://edge.webtor.example/hls/master.m3u8?token=jwt-token',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('Not found', { status: 404 });
  };

  const provider = new TorrentioProvider({
    fetchImpl: mockFetch,
    webtorBaseUrl: 'https://webtor.example',
    webtorApiKey: 'test-secret-key',
  });

  const resolved = await provider.resolve({
    kitsuId: 46231,
    episode: 1,
    preferDub: false,
  });

  assert.equal(resolved.providerId, 'torrentio');
  assert.equal(resolved.providerName, 'Torrentio (Webtor)');
  assert.equal(resolved.isP2P, false);
  assert.equal(resolved.isHls, true);
  assert.equal(resolved.m3u8Url, 'https://edge.webtor.example/hls/master.m3u8?token=jwt-token');
  assert.equal(resolved.webtorResourceId, 'res-0123456789abcdef');
  assert.ok(resolved.magnetUri?.startsWith('magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567'));

  assert.equal(calls[1].url, 'https://webtor.example/resource');
  assert.equal(calls[1].method, 'POST');
  assert.equal(calls[1].apiKey, 'test-secret-key');
  assert.equal(calls[1].auth, 'Bearer test-secret-key');
  assert.ok(calls[1].body?.includes('magnet:?xt=urn:btih:'));

  // Frontend should bypass P2P warning and play HLS cleanly via hls.js/native
  assert.equal(isP2PStream(resolved), false);
  assert.equal(hasValidStreamUrl(resolved.m3u8Url, { allowAnyHttp: true }), true);
  const plan = choosePlaybackPlan(resolved, {
    canPlayNativeHls: false,
    hlsJsSupported: true,
    isSafari: false,
  });
  assert.equal(plan.mode, 'hlsjs');
  assert.ok(plan.src.startsWith('/api/proxy?url='));
});

test('buildAnikotoSlugCandidates includes both exact seasonal slug and base franchise slug fallback', async () => {
  const { buildAnikotoSlugCandidates } = await import('./anikoto.ts');
  assert.deepEqual(
    buildAnikotoSlugCandidates('The Ramparts of Ice Season 2'),
    ['the-ramparts-of-ice-season-2', 'the-ramparts-of-ice']
  );
  assert.deepEqual(
    buildAnikotoSlugCandidates('Jujutsu Kaisen 2nd Season'),
    ['jujutsu-kaisen-2nd-season', 'jujutsu-kaisen']
  );
  assert.deepEqual(buildAnikotoSlugCandidates('Solo Leveling'), ['solo-leveling']);
});



