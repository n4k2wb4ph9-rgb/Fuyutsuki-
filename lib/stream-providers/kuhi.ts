import {
  extractUpstreamErrorDetail,
  inferSubtitleFormat,
  normalizeProviderBaseUrl,
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
  type StreamSubtitle,
} from './types.ts';

const DEFAULT_TIMEOUT_MS = 8_000;

/**
 * Defensive Kuhi API response shapes.
 * Kuhi (aryaniiil/anime-api) races 10 native providers concurrently (anineko,
 * anizone, anikoto, reanime, etc.) and returns the fastest working HLS stream,
 * often already wrapped with Kuhi's built-in CORS & segment proxy.
 */
interface RawKuhiSource {
  url?: string;
  m3u8Url?: string;
  file?: string;
  isM3U8?: boolean;
  type?: string;
  quality?: string;
  isProxied?: boolean;
  proxied?: boolean;
}

interface RawKuhiSubtitle {
  url?: string;
  file?: string;
  lang?: string;
  label?: string;
  kind?: string;
}

interface RawKuhiPayload {
  url?: string;
  streamUrl?: string;
  m3u8Url?: string;
  hls?: string;
  provider?: string;
  source?: string;
  proxied?: boolean;
  isProxied?: boolean;
  headers?: Record<string, string>;
  referer?: string;
  sources?: RawKuhiSource[];
  streams?: RawKuhiSource[];
  subtitles?: RawKuhiSubtitle[];
  tracks?: RawKuhiSubtitle[];
  intro?: { start?: number; end?: number };
  data?: RawKuhiPayload;
}

export function getKuhiBaseUrl(): string | null {
  return normalizeProviderBaseUrl(
    process.env.KUHI_API_BASE_URL || process.env.KUHI_API_URL
  );
}

export async function getKuhiProvidersStatus(
  timeoutMs = 3_500
): Promise<{
  configured: boolean;
  reachable: boolean;
  statusCode?: number;
  defaultProvider?: string;
  providers?: unknown;
  error?: string;
}> {
  const baseUrl = getKuhiBaseUrl();
  if (!baseUrl) {
    return { configured: false, reachable: false, error: 'KUHI_API_BASE_URL is not set.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/anime/providers/status`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await extractUpstreamErrorDetail(res);
      return {
        configured: true,
        reachable: true,
        statusCode: res.status,
        error: detail ? `HTTP ${res.status}: ${detail}` : `HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as {
      default?: string;
      defaultProvider?: string;
      providers?: unknown;
    };
    return {
      configured: true,
      reachable: true,
      statusCode: res.status,
      defaultProvider: json.defaultProvider || json.default,
      providers: json.providers ?? json,
    };
  } catch (err) {
    return {
      configured: true,
      reachable: false,
      error: err instanceof Error ? err.message : 'Connection failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function isProxiedStreamUrl(url: string, kuhiBaseUrl: string | null): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (
    lower.includes('/proxy?') ||
    lower.includes('/hls-proxy') ||
    lower.includes('/api/proxy') ||
    lower.includes('m3u8-proxy')
  ) {
    return true;
  }
  if (kuhiBaseUrl) {
    try {
      const targetOrigin = new URL(url).origin;
      const kuhiOrigin = new URL(kuhiBaseUrl).origin;
      if (targetOrigin === kuhiOrigin) return true;
    } catch {
      // Relative proxy URL on Kuhi host
      if (url.startsWith('/')) return true;
    }
  }
  return false;
}

export function parseKuhiResponse(
  rawJson: unknown,
  kuhiBaseUrl: string | null,
  pinnedUpstream?: string
): StreamResult {
  const root = (rawJson ?? {}) as RawKuhiPayload;
  const payload = root.data && typeof root.data === 'object' ? root.data : root;

  const candidateSources: RawKuhiSource[] = [
    ...(Array.isArray(payload.sources) ? payload.sources : []),
    ...(Array.isArray(payload.streams) ? payload.streams : []),
  ];

  const directUrl =
    payload.m3u8Url || payload.streamUrl || payload.hls || payload.url;
  if (directUrl && candidateSources.length === 0) {
    candidateSources.push({
      url: directUrl,
      isM3U8: true,
      proxied: payload.proxied ?? payload.isProxied,
    });
  }

  // Prefer explicit HLS / .m3u8 streams and ignore bare HTML embed links
  const chosen =
    candidateSources.find((s) => {
      const u = s?.m3u8Url || s?.url || s?.file;
      if (!u) return false;
      return (
        s.isM3U8 === true ||
        s.type?.toLowerCase() === 'hls' ||
        u.toLowerCase().includes('.m3u8') ||
        u.toLowerCase().includes('proxy')
      );
    }) ||
    (directUrl
      ? { url: directUrl, isM3U8: true, proxied: payload.proxied ?? payload.isProxied }
      : undefined);

  const resolvedUrl = chosen?.m3u8Url || chosen?.url || chosen?.file;
  if (!resolvedUrl) {
    throw new StreamResolutionError({
      message: 'Kuhi API returned no playable HLS stream.',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Kuhi'],
    });
  }

  const normalizedUrl =
    resolvedUrl.startsWith('/') && kuhiBaseUrl
      ? `${kuhiBaseUrl}${resolvedUrl}`
      : resolvedUrl;

  const headers: Record<string, string> = {};
  if (payload.headers && typeof payload.headers === 'object') {
    for (const [k, v] of Object.entries(payload.headers)) {
      if (typeof v === 'string' && v.trim()) {
        headers[k] = v.trim();
      }
    }
  }
  if (payload.referer && !headers['Referer'] && !headers['referer']) {
    headers['Referer'] = payload.referer.trim();
  }

  const rawSubs = [
    ...(Array.isArray(payload.subtitles) ? payload.subtitles : []),
    ...(Array.isArray(payload.tracks)
      ? payload.tracks.filter(
          (t) => !t.kind || t.kind === 'captions' || t.kind === 'subtitles'
        )
      : []),
  ];

  const subtitles: StreamSubtitle[] = rawSubs
    .map((sub): StreamSubtitle | null => {
      const subUrl = sub.url || sub.file;
      if (!subUrl) return null;
      const lang = sub.lang || sub.label || 'English';
      if (lang.toLowerCase() === 'thumbnails') return null;
      const absSubUrl =
        subUrl.startsWith('/') && kuhiBaseUrl ? `${kuhiBaseUrl}${subUrl}` : subUrl;
      return {
        lang,
        url: absSubUrl,
        format: inferSubtitleFormat(absSubUrl),
      };
    })
    .filter((s): s is StreamSubtitle => s !== null);

  const alreadyProxied = Boolean(
    chosen?.isProxied ||
      chosen?.proxied ||
      payload.isProxied ||
      payload.proxied ||
      isProxiedStreamUrl(normalizedUrl, kuhiBaseUrl)
  );

  const upstreamLabel = payload.provider || payload.source || pinnedUpstream;

  return {
    m3u8Url: normalizedUrl,
    subtitles,
    headers,
    providerId: 'kuhi',
    providerName: upstreamLabel ? `Kuhi (${upstreamLabel})` : 'Kuhi',
    alreadyProxied,
    isHls: true,
    intro:
      typeof payload.intro?.start === 'number' &&
      typeof payload.intro?.end === 'number' &&
      payload.intro.end > payload.intro.start
        ? { start: payload.intro.start, end: payload.intro.end }
        : undefined,
  };
}

export class KuhiProvider implements StreamProvider {
  readonly id = 'kuhi' as const;
  readonly name = 'Kuhi (10-Provider Race)';

  isConfigured(): boolean {
    return getKuhiBaseUrl() !== null;
  }

  async warmup(): Promise<void> {
    const baseUrl = getKuhiBaseUrl();
    if (!baseUrl) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3_500);
    try {
      await fetch(`${baseUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      }).catch(() => fetch(baseUrl, { method: 'GET', signal: controller.signal }));
    } catch {
      // Best-effort cold-start wake-up ping for Render/free-tier instances
    } finally {
      clearTimeout(timer);
    }
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const baseUrl = getKuhiBaseUrl();
    if (!baseUrl) {
      throw new StreamResolutionError({
        message: 'KUHI_API_BASE_URL is not configured.',
        code: 'UNCONFIGURED',
        attemptedProviders: ['Kuhi'],
      });
    }

    const identifier = params.anilistId
      ? String(params.anilistId)
      : params.title?.trim();

    if (!identifier) {
      throw new StreamResolutionError({
        message: 'AniList ID or anime title is required for Kuhi lookup.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Kuhi'],
      });
    }

    const qs = new URLSearchParams({
      e: String(params.episode),
      ep: String(params.episode),
      type: params.preferDub ? 'dub' : 'sub',
    });

    const pinned = params.pinnedUpstream?.trim() || process.env.KUHI_PINNED_PROVIDER?.trim();
    if (pinned) {
      qs.set('provider', pinned);
    }

    const endpoint = `${baseUrl}/anime/extract/${encodeURIComponent(
      identifier
    )}?${qs.toString()}`;

    const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await extractUpstreamErrorDetail(response);
        const message = detail
          ? `Kuhi returned HTTP ${response.status}: ${detail}`
          : `Kuhi returned HTTP ${response.status}`;
        console.warn(`[KuhiProvider] ${endpoint} -> ${message}`);
        throw new StreamResolutionError({
          message,
          code: 'UPSTREAM_ERROR',
          attemptedProviders: ['Kuhi'],
        });
      }

      const json = (await response.json()) as unknown;
      return parseKuhiResponse(json, baseUrl, pinned);
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        throw error;
      }
      const isAbort = error instanceof Error && error.name === 'AbortError';
      const message = isAbort
        ? `Kuhi timed out after ${timeoutMs}ms`
        : error instanceof Error
        ? error.message
        : 'Kuhi request failed';
      console.warn(`[KuhiProvider] ${endpoint} failed: ${message}`);
      throw new StreamResolutionError({
        message,
        code: isAbort ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: ['Kuhi'],
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
