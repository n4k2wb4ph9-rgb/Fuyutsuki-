import net from 'node:net';

export const DEFAULT_PROXY_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, Origin, X-Requested-With, Content-Type',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Content-Type',
};

interface CacheEntry {
  body: string;
  expiresAt: number;
}

export class PlaylistLruCache {
  private readonly store = new Map<string, CacheEntry>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = 200, ttlMs = 30_000) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string, nowMs: number = Date.now()): string | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (nowMs > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.body;
  }

  set(key: string, body: string, nowMs: number = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      body,
      expiresAt: nowMs + this.ttlMs,
    });
  }

  clear(): void {
    this.store.clear();
  }
}

export const playlistCache = new PlaylistLruCache(250, 30_000);

function isPrivateOrLoopbackIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    clean === '::1' ||
    clean === '::' ||
    clean.startsWith('fe80:') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd')
  ) {
    return true;
  }

  const mappedMatch = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const ipv4 = mappedMatch ? mappedMatch[1] : clean;
  if (net.isIPv4(ipv4)) {
    const [a, b] = ipv4.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function validateUpstreamUrl(rawUrl: string | null | undefined): URL | null {
  if (!rawUrl || rawUrl.length > 16_384) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      isPrivateOrLoopbackIp(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isLocalProxyEnabled(): boolean {
  const flag = process.env.USE_LOCAL_PROXY?.trim().toLowerCase();
  return flag !== 'false' && flag !== '0' && flag !== 'off';
}

export function shouldUseLocalProxy(stream: {
  alreadyProxied?: boolean;
  isHls?: boolean;
}): boolean {
  if (!isLocalProxyEnabled()) return false;
  if (stream.alreadyProxied) return false;
  if (stream.isHls === false) return false;
  return true;
}

export function buildUpstreamHeaders(
  refererParam: string | null | undefined,
  userAgentParam?: string | null
): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': userAgentParam?.trim() || DEFAULT_PROXY_UA,
    Accept: '*/*',
  };

  if (refererParam) {
    const refUrl = validateUpstreamUrl(refererParam);
    if (refUrl) {
      headers['Referer'] = refererParam;
      headers['Origin'] = refUrl.origin;
    }
  }

  return headers;
}

function pickHeaderCaseInsensitive(
  headers: Record<string, string> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower && v.trim()) {
      return v.trim();
    }
  }
  return undefined;
}

function buildProxyTarget(
  kind: 'unified' | 'playlist' | 'segment',
  resolvedUrl: string,
  referer: string | null | undefined,
  userAgent: string | null | undefined
): string {
  const qs = new URLSearchParams({ url: resolvedUrl });
  if (referer) qs.set('ref', referer);
  if (userAgent) qs.set('ua', userAgent);
  if (kind === 'unified') {
    return `/api/proxy?${qs.toString()}`;
  }
  return `/api/stream/${kind}?${qs.toString()}`;
}

export function buildUnifiedProxyUrl(
  resolvedUrl: string,
  headers?: Record<string, string>
): string {
  const referer = pickHeaderCaseInsensitive(headers, 'referer');
  const userAgent = pickHeaderCaseInsensitive(headers, 'user-agent');
  return buildProxyTarget('unified', resolvedUrl, referer, userAgent);
}

export function buildSubtitleProxyUrl(
  resolvedUrl: string,
  headers?: Record<string, string>
): string {
  const qs = new URLSearchParams({ url: resolvedUrl });
  const referer = pickHeaderCaseInsensitive(headers, 'referer');
  const userAgent = pickHeaderCaseInsensitive(headers, 'user-agent');
  if (referer) qs.set('ref', referer);
  if (userAgent) qs.set('ua', userAgent);
  return `/api/subtitle-proxy?${qs.toString()}`;
}

export function classifyProxyResponseKind(
  finalUrl: string,
  contentType: string | null | undefined
): 'manifest' | 'binary' | 'inspect' {
  const ct = (contentType || '').toLowerCase();
  const cleanPath = finalUrl.split('?')[0].toLowerCase();

  if (ct.includes('mpegurl') || cleanPath.endsWith('.m3u8')) {
    return 'manifest';
  }

  if (
    ct.startsWith('video/') ||
    ct.startsWith('audio/') ||
    ct.startsWith('image/') ||
    ct.startsWith('font/') ||
    cleanPath.endsWith('.ts') ||
    cleanPath.endsWith('.m4s') ||
    cleanPath.endsWith('.mp4') ||
    cleanPath.endsWith('.webm') ||
    cleanPath.endsWith('.aac') ||
    cleanPath.endsWith('.key') ||
    cleanPath.endsWith('.vtt') ||
    cleanPath.endsWith('.ass') ||
    cleanPath.endsWith('.ssa') ||
    cleanPath.endsWith('.srt')
  ) {
    return 'binary';
  }

  return 'inspect';
}

export function rewriteM3u8Playlist(
  manifestText: string,
  upstreamManifestUrl: string,
  referer?: string | null,
  userAgent?: string | null,
  proxyMode: 'split' | 'unified' = 'split'
): string {
  const lines = manifestText.split(/\r?\n/);
  const output: string[] = [];
  let expectVariantPlaylist = false;

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      output.push(line);
      continue;
    }

    if (trimmed.startsWith('#')) {
      if (trimmed.startsWith('#EXT-X-STREAM-INF')) {
        expectVariantPlaylist = true;
      }

      if (trimmed.includes('URI="')) {
        const isNestedPlaylistTag = trimmed.startsWith('#EXT-X-MEDIA');
        const rewrittenTag = trimmed.replace(
          /URI="([^"]+)"/g,
          (_match, rawUri: string) => {
            try {
              const abs = new URL(rawUri, upstreamManifestUrl).toString();
              const cleanAbs = abs.split('?')[0].toLowerCase();
              const isM3u8 = cleanAbs.endsWith('.m3u8') || cleanAbs.includes('/playlist/');
              const kind =
                proxyMode === 'unified'
                  ? 'unified'
                  : isNestedPlaylistTag && isM3u8
                  ? 'playlist'
                  : 'segment';
              return `URI="${buildProxyTarget(kind, abs, referer, userAgent)}"`;
            } catch {
              return `URI="${rawUri}"`;
            }
          }
        );
        output.push(rewrittenTag);
        continue;
      }

      output.push(line);
      continue;
    }

    try {
      const absoluteUri = new URL(trimmed, upstreamManifestUrl).toString();
      const pathOnly = absoluteUri.split('?')[0].toLowerCase();
      const isNestedPlaylist = expectVariantPlaylist || pathOnly.endsWith('.m3u8');
      expectVariantPlaylist = false;

      const kind =
        proxyMode === 'unified' ? 'unified' : isNestedPlaylist ? 'playlist' : 'segment';

      output.push(buildProxyTarget(kind, absoluteUri, referer, userAgent));
    } catch {
      expectVariantPlaylist = false;
      output.push(line);
    }
  }

  return output.join('\n');
}

export function inferSegmentContentType(
  url: URL,
  upstreamType: string | null | undefined
): string {
  const pathname = url.pathname.toLowerCase();
  if (pathname.endsWith('.vtt')) return 'text/vtt; charset=utf-8';
  if (pathname.endsWith('.m3u8')) return 'application/vnd.apple.mpegurl';
  if (upstreamType && !upstreamType.includes('text/plain')) {
    return upstreamType;
  }
  if (pathname.endsWith('.ts')) return 'video/mp2t';
  if (pathname.endsWith('.m4s') || pathname.endsWith('.mp4')) return 'video/mp4';
  if (pathname.endsWith('.aac')) return 'audio/aac';
  if (pathname.endsWith('.ass') || pathname.endsWith('.ssa')) {
    return 'text/plain; charset=utf-8';
  }
  if (pathname.endsWith('.key')) return 'application/octet-stream';
  return 'video/mp2t';
}
