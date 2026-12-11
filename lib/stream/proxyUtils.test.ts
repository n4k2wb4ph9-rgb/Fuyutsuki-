import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PlaylistLruCache,
  buildUpstreamHeaders,
  inferSegmentContentType,
  rewriteM3u8Playlist,
  validateUpstreamUrl,
} from './proxyUtils.ts';

test('validateUpstreamUrl blocks SSRF targets and non-HTTP protocols', () => {
  const blocked = [
    'http://localhost:3000/test.m3u8',
    'http://127.0.0.1/secret.m3u8',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.5/internal.ts',
    'http://172.16.4.2/internal.ts',
    'http://192.168.1.10/internal.ts',
    'http://100.64.0.1/cgnat.ts',
    'http://[::1]/loopback.m3u8',
    'http://service.internal/manifest.m3u8',
    'http://printer.local/manifest.m3u8',
    'ftp://cdn.example.com/stream.m3u8',
    'javascript:alert(1)',
    '',
  ];

  for (const url of blocked) {
    assert.equal(validateUpstreamUrl(url), null, `Expected blocked: ${url}`);
  }

  const allowed = validateUpstreamUrl('https://cdn.example.com/hls/master.m3u8');
  assert.ok(allowed instanceof URL);
  assert.equal(allowed?.hostname, 'cdn.example.com');

  const longUrl = `https://pengu.uk/hls/miruro/playlist/${'a'.repeat(5000)}/index.m3u8`;
  assert.ok(validateUpstreamUrl(longUrl) instanceof URL);
});

test('buildUpstreamHeaders forwards valid referer/origin/UA and drops local referer', () => {
  const valid = buildUpstreamHeaders('https://megacloud.tv/embed/123', 'CustomAgent/1.0');
  assert.equal(valid['Referer'], 'https://megacloud.tv/embed/123');
  assert.equal(valid['Origin'], 'https://megacloud.tv');
  assert.equal(valid['User-Agent'], 'CustomAgent/1.0');

  const stripped = buildUpstreamHeaders('http://127.0.0.1:8080/evil');
  assert.equal(stripped['Referer'], undefined);
  assert.equal(stripped['Origin'], undefined);
});

test('rewriteM3u8Playlist rewrites master variants, media playlists, keys, and segments', () => {
  const manifest = [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Japanese",URI="audio/jpn.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1920x1080',
    '1080p/video.m3u8?token=abc',
    '#EXT-X-KEY:METHOD=AES-128,URI="keys/enc.key"',
    '#EXT-X-MAP:URI="init.mp4"',
    '#EXTINF:6.000,',
    'seg001.ts',
    '#EXTINF:6.000,',
    'https://edge.cdn.example/video/seg002.m4s?sig=xyz',
  ].join('\n');

  const rewritten = rewriteM3u8Playlist(
    manifest,
    'https://cdn.example.com/anime/ep1/master.m3u8',
    'https://player.example.com/',
    'TestUA/2.0'
  );

  const lines = rewritten.split('\n');
  assert.match(
    lines[1],
    /URI="\/api\/stream\/playlist\?url=https%3A%2F%2Fcdn\.example\.com%2Fanime%2Fep1%2Faudio%2Fjpn\.m3u8&ref=https%3A%2F%2Fplayer\.example\.com%2F&ua=TestUA%2F2\.0"/
  );
  assert.equal(
    lines[3],
    '/api/stream/playlist?url=https%3A%2F%2Fcdn.example.com%2Fanime%2Fep1%2F1080p%2Fvideo.m3u8%3Ftoken%3Dabc&ref=https%3A%2F%2Fplayer.example.com%2F&ua=TestUA%2F2.0'
  );
  assert.match(
    lines[4],
    /URI="\/api\/stream\/segment\?url=https%3A%2F%2Fcdn\.example\.com%2Fanime%2Fep1%2Fkeys%2Fenc\.key/
  );
  assert.match(
    lines[5],
    /URI="\/api\/stream\/segment\?url=https%3A%2F%2Fcdn\.example\.com%2Fanime%2Fep1%2Finit\.mp4/
  );
  assert.equal(
    lines[7],
    '/api/stream/segment?url=https%3A%2F%2Fcdn.example.com%2Fanime%2Fep1%2Fseg001.ts&ref=https%3A%2F%2Fplayer.example.com%2F&ua=TestUA%2F2.0'
  );
  assert.equal(
    lines[9],
    '/api/stream/segment?url=https%3A%2F%2Fedge.cdn.example%2Fvideo%2Fseg002.m4s%3Fsig%3Dxyz&ref=https%3A%2F%2Fplayer.example.com%2F&ua=TestUA%2F2.0'
  );

  const unified = rewriteM3u8Playlist(
    manifest,
    'https://cdn.example.com/anime/ep1/master.m3u8',
    'https://player.example.com/',
    'TestUA/2.0',
    'unified'
  );
  const unifiedLines = unified.split('\n');
  assert.match(unifiedLines[1], /URI="\/api\/proxy\?url=/);
  assert.ok(unifiedLines[3].startsWith('/api/proxy?url='));
  assert.match(unifiedLines[4], /URI="\/api\/proxy\?url=/);
  assert.match(unifiedLines[5], /URI="\/api\/proxy\?url=/);
  assert.ok(unifiedLines[7].startsWith('/api/proxy?url='));
  assert.ok(unifiedLines[9].startsWith('/api/proxy?url='));
});

test('PlaylistLruCache enforces TTL expiration and LRU eviction', () => {
  const cache = new PlaylistLruCache(2, 1000);
  cache.set('k1', 'body1', 100);
  cache.set('k2', 'body2', 100);

  // Touch k1 so k2 becomes least-recently used
  assert.equal(cache.get('k1', 200), 'body1');
  cache.set('k3', 'body3', 300);

  assert.equal(cache.get('k2', 400), null);
  assert.equal(cache.get('k1', 400), 'body1');
  assert.equal(cache.get('k1', 1200), null);
});

test('inferSegmentContentType chooses proper MIME types for media and subtitles', () => {
  assert.equal(
    inferSegmentContentType(new URL('https://cdn.example.com/seg.ts'), 'text/plain'),
    'video/mp2t'
  );
  assert.equal(
    inferSegmentContentType(new URL('https://cdn.example.com/chunk.m4s'), null),
    'video/mp4'
  );
  assert.equal(
    inferSegmentContentType(new URL('https://cdn.example.com/sub.vtt'), null),
    'text/vtt; charset=utf-8'
  );
  assert.equal(
    inferSegmentContentType(new URL('https://cdn.example.com/key.key'), null),
    'application/octet-stream'
  );
  assert.equal(
    inferSegmentContentType(
      new URL('https://cdn.example.com/seg.bin'),
      'video/mp2t'
    ),
    'video/mp2t'
  );
});

test('buildSubtitleProxyUrl encodes VTT URLs to /api/subtitle-proxy', async () => {
  const { buildSubtitleProxyUrl } = await import('./proxyUtils.ts');
  const url = buildSubtitleProxyUrl('https://pengu.uk/subs/miruro/en/subs.vtt', {
    Referer: 'https://pengu.uk/',
  });
  assert.equal(
    url,
    '/api/subtitle-proxy?url=https%3A%2F%2Fpengu.uk%2Fsubs%2Fmiruro%2Fen%2Fsubs.vtt&ref=https%3A%2F%2Fpengu.uk%2F'
  );
});

test('IP validation rejects reserved and IPv4-mapped private destinations', async () => {
  const { isBlockedIpAddress, validateResolvedUpstreamUrl } = await import('./proxyUtils.ts');
  for (const address of [
    '0.0.0.0', '127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.1.2',
    '224.0.0.1', '255.255.255.255', '::', '::1', 'fc00::1', 'fe80::1',
    '::ffff:127.0.0.1',
  ]) assert.equal(isBlockedIpAddress(address), true, address);
  assert.equal(isBlockedIpAddress('8.8.8.8'), false);
  await assert.rejects(validateResolvedUpstreamUrl('http://127.0.0.1/'), /disallowed/i);
  await assert.rejects(validateResolvedUpstreamUrl('http://[::1]/'), /disallowed/i);
});

test('limited response reader rejects oversized bodies even without Content-Length', async () => {
  const { readResponseTextLimited } = await import('./proxyUtils.ts');
  const response = new Response('0123456789');
  await assert.rejects(readResponseTextLimited(response, 5), /exceeds the allowed size/);
});

test('safe upstream fetch blocks redirects to private addresses before following them', async () => {
  const { fetchPublicUpstream } = await import('./proxyUtils.ts');
  const resolvePublic = (async () => [{ address: '93.184.216.34', family: 4 }]) as unknown as typeof import('node:dns/promises').lookup;
  let fetchCalls = 0;
  const redirectToPrivate = (async () => {
    fetchCalls += 1;
    return new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/admin' } });
  }) as typeof fetch;
  await assert.rejects(
    fetchPublicUpstream('https://cdn.example.test/start', {}, 5, resolvePublic, redirectToPrivate),
    /disallowed|non-public/i
  );
  assert.equal(fetchCalls, 1);
});
