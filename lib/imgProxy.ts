import {
  fetchPublicUpstream,
  readResponseBytesLimited,
  validateUpstreamUrl,
} from './stream/proxyUtils.ts';

export const ALLOWED_IMAGE_HOSTS: ReadonlySet<string> = new Set([
  'image.tmdb.org',
  's4.anilist.co',
  'cdn.anilist.co',
  'media.kitsu.io',
  'media.kitsu.app',
  'cdn.myanimelist.net',
  'anikura.club',
  'www.anikura.club',
  'artworks.thetvdb.com',
]);

export const MAX_IMAGE_PROXY_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMAGE_REDIRECTS = 4;

export function isAllowedImageHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return ALLOWED_IMAGE_HOSTS.has(normalized);
}

export function validateImgProxyUrl(rawUrl: string | null | undefined): URL | null {
  const parsed = validateUpstreamUrl(rawUrl);
  if (!parsed) return null;
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') return null;
  if (!isAllowedImageHost(parsed.hostname)) return null;
  return parsed;
}

export function isAllowedImageContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false;
  const mediaType = contentType.split(';', 1)[0].trim().toLowerCase();
  if (!mediaType.startsWith('image/')) return false;
  // Reject SVG to prevent embedded script payloads from being proxied inline.
  if (mediaType === 'image/svg+xml') return false;
  return true;
}

export interface ProxiedImageResult {
  bytes: Uint8Array;
  contentType: string;
  finalUrl: string;
}

export async function fetchAllowlistedImage(
  rawUrl: string,
  opts: {
    signal?: AbortSignal;
    fetchUpstream?: typeof fetchPublicUpstream;
    maxBytes?: number;
    maxRedirects?: number;
  } = {}
): Promise<ProxiedImageResult> {
  const fetchUpstream = opts.fetchUpstream ?? fetchPublicUpstream;
  const maxBytes = opts.maxBytes ?? MAX_IMAGE_PROXY_BYTES;
  const maxRedirects = opts.maxRedirects ?? MAX_IMAGE_REDIRECTS;

  let current = validateImgProxyUrl(rawUrl);
  if (!current) {
    throw new ImgProxyError('Image host is not allowed', 400);
  }

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const response = await fetchUpstream(
      current,
      {
        method: 'GET',
        headers: {
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5',
          'User-Agent':
            'Mozilla/5.0 (compatible; FuyutsukiImageProxy/1.0)',
        },
        signal: opts.signal,
      },
      0
    );

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!location) {
        throw new ImgProxyError('Upstream redirect missing location', 502);
      }
      if (hop === maxRedirects) {
        throw new ImgProxyError('Too many image redirects', 502);
      }
      let resolved: string;
      try {
        resolved = new URL(location, current).toString();
      } catch {
        throw new ImgProxyError('Invalid image redirect URL', 502);
      }
      const nextUrl = validateImgProxyUrl(resolved);
      if (!nextUrl) {
        throw new ImgProxyError('Image redirect target is not allowed', 403);
      }
      current = nextUrl;
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      const status = response.status === 404 ? 404 : response.status === 403 ? 403 : 502;
      throw new ImgProxyError(`Upstream image returned HTTP ${response.status}`, status);
    }

    const contentType = response.headers.get('content-type');
    if (!isAllowedImageContentType(contentType)) {
      await response.body?.cancel().catch(() => {});
      throw new ImgProxyError('Upstream response is not a supported image', 415);
    }

    const bytes = await readResponseBytesLimited(response, maxBytes);
    const normalizedType = (contentType || 'image/jpeg').split(';', 1)[0].trim().toLowerCase();
    return {
      bytes,
      contentType: normalizedType,
      finalUrl: current.toString(),
    };
  }

  throw new ImgProxyError('Too many image redirects', 502);
}

export class ImgProxyError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = 'ImgProxyError';
    this.status = status;
  }
}
