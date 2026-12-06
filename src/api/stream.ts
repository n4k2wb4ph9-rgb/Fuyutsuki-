export type StreamProviderId = 'auto' | 'stremio' | 'fallback';

export interface ProviderStatusItem {
  id: Exclude<StreamProviderId, 'auto'>;
  name: string;
  configured: boolean;
}

export interface SubtitleTrack {
  url: string;
  lang: string;
  label?: string;
  format?: 'vtt' | 'ass' | 'ssa' | 'srt';
}

export interface ClientStreamResult {
  m3u8Url: string;
  videoUrl?: string;
  playUrl?: string;
  upstreamUrl?: string;
  kitsuId?: number;
  episode?: number;
  subtitles: SubtitleTrack[];
  headers: Record<string, string>;
  providerName: string;
  providerId: Exclude<StreamProviderId, 'auto'>;
  alreadyProxied?: boolean;
  useLocalProxy?: boolean;
  isHls?: boolean;
  intro?: { start: number; end: number };
  providers?: ProviderStatusItem[];
}

export interface StreamResolutionErrorPayload {
  name: string;
  code: string;
  message: string;
  attemptedProviders: string[];
  canRetrySkipFirst: boolean;
  details: Record<string, string>;
}

export type ResolveStreamClientResponse =
  | {
      ok: true;
      stream: ClientStreamResult;
    }
  | {
      ok: false;
      error: StreamResolutionErrorPayload;
      providers: ProviderStatusItem[];
    };

export const STREAM_PROVIDER_OPTIONS: Array<{
  id: StreamProviderId;
  label: string;
}> = [
  { id: 'auto', label: 'Auto (Stremio)' },
  { id: 'stremio', label: 'Stremio (PenguPlay)' },
  { id: 'fallback', label: 'Fallback HLS' },
];

export function sanitizeEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function pickHeader(headers: Record<string, string>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower && v.trim()) {
      return v.trim();
    }
  }
  return undefined;
}

export function isPenguPlayUrl(rawUrl: string): boolean {
  return /\/play\/[A-Za-z0-9_-]+/i.test(rawUrl);
}

export function isHlsStream(
  stream: Pick<ClientStreamResult, 'm3u8Url' | 'videoUrl' | 'isHls'>
): boolean {
  if (typeof stream.isHls === 'boolean') return stream.isHls;
  const raw = stream.m3u8Url || stream.videoUrl || '';
  if (raw.startsWith('/api/proxy') || raw.startsWith('/api/stream/playlist')) {
    return true;
  }
  const target = raw.toLowerCase();
  const cleanTarget = target.split('?')[0];
  if (cleanTarget.endsWith('.mp4') || cleanTarget.endsWith('.webm')) {
    return false;
  }
  return (
    target.includes('.m3u8') ||
    target.includes('/hls/') ||
    isPenguPlayUrl(target)
  );
}

export function buildProxiedPlaylistUrl(stream: ClientStreamResult): string {
  if (!isHlsStream(stream)) {
    return stream.m3u8Url;
  }
  if (stream.alreadyProxied || stream.useLocalProxy === false) {
    return stream.m3u8Url;
  }
  if (stream.m3u8Url.startsWith('/api/stream/') || stream.m3u8Url.startsWith('/api/proxy')) {
    return stream.m3u8Url;
  }

  const qs = new URLSearchParams({ url: stream.m3u8Url });
  const ref = pickHeader(stream.headers, 'referer');
  const ua = pickHeader(stream.headers, 'user-agent');
  if (ref) qs.set('ref', ref);
  if (ua) qs.set('ua', ua);
  return `/api/proxy?${qs.toString()}`;
}

export function buildProxiedSubtitleUrl(
  trackUrl: string,
  headers: Record<string, string>,
  useLocalProxy: boolean = true
): string {
  if (
    !trackUrl ||
    !useLocalProxy ||
    trackUrl.startsWith('/api/stream/') ||
    trackUrl.startsWith('/api/proxy') ||
    trackUrl.startsWith('blob:')
  ) {
    return trackUrl;
  }
  const qs = new URLSearchParams({ url: trackUrl });
  const ref = pickHeader(headers, 'referer');
  const ua = pickHeader(headers, 'user-agent');
  if (ref) qs.set('ref', ref);
  if (ua) qs.set('ua', ua);
  return `/api/proxy?${qs.toString()}`;
}

export interface PlaybackPlan {
  mode: 'native' | 'hlsjs';
  src: string;
  fallbackSrc?: string;
  useCrossOriginAnonymous: boolean;
}

/**
 * Prefers native Safari <video> playback directly on PenguPlay /play/ URLs
 * (skipping hls.js and proxy), while using hls.js + /api/proxy on Chrome/Firefox/Edge
 * (which may report canPlayType('application/vnd.apple.mpegurl') === 'maybe' yet require MSE).
 */
export function choosePlaybackPlan(
  stream: ClientStreamResult,
  capabilities: {
    canPlayNativeHls: boolean;
    hlsJsSupported: boolean;
    isSafari?: boolean;
  }
): PlaybackPlan {
  const useHls = isHlsStream(stream);
  const directPlayUrl =
    stream.playUrl || stream.upstreamUrl || stream.videoUrl || stream.m3u8Url;
  const proxiedUrl = buildProxiedPlaylistUrl(stream);

  const shouldUseSafariNative =
    useHls &&
    capabilities.canPlayNativeHls &&
    (capabilities.isSafari === true || !capabilities.hlsJsSupported);

  if (shouldUseSafariNative) {
    return {
      mode: 'native',
      src: directPlayUrl,
      fallbackSrc: proxiedUrl !== directPlayUrl ? proxiedUrl : undefined,
      useCrossOriginAnonymous: false,
    };
  }

  if (useHls && capabilities.hlsJsSupported) {
    return {
      mode: 'hlsjs',
      src: proxiedUrl,
      fallbackSrc: directPlayUrl !== proxiedUrl ? directPlayUrl : undefined,
      useCrossOriginAnonymous: true,
    };
  }

  return {
    mode: 'native',
    src: directPlayUrl,
    fallbackSrc: proxiedUrl !== directPlayUrl ? proxiedUrl : undefined,
    useCrossOriginAnonymous: false,
  };
}

let warmupTriggered = false;
export function warmupStreamProvidersOnce(): void {
  if (warmupTriggered) return;
  warmupTriggered = true;
  fetch('/api/stream/warmup', { method: 'POST' }).catch(() => {
    // Non-blocking best-effort cold-start wake-up
  });
}

export async function resolveStreamClient(
  params: {
    kitsuId?: number;
    anilistId?: number | string;
    tmdbId?: number;
    title?: string;
    episode: number;
    preferDub: boolean;
    provider?: StreamProviderId;
    skipFirst?: boolean;
    pinnedUpstream?: string;
  },
  signal?: AbortSignal
): Promise<ResolveStreamClientResponse> {
  const qs = new URLSearchParams();
  if (params.kitsuId) {
    qs.set('kitsuId', String(params.kitsuId));
  }
  if (params.anilistId !== undefined && params.anilistId !== '') {
    qs.set('anilistId', String(params.anilistId));
  }
  if (params.tmdbId) qs.set('tmdbId', String(params.tmdbId));
  if (params.title) qs.set('title', params.title);
  qs.set('ep', String(params.episode));
  qs.set('audio', params.preferDub ? 'dub' : 'sub');
  if (params.provider) qs.set('provider', params.provider);
  if (params.skipFirst) qs.set('skipFirst', 'true');
  if (params.pinnedUpstream) qs.set('pinned', params.pinnedUpstream);

  // If explicit Kitsu ID is provided in Stremio mode, hit the dedicated /api/stremio/stream endpoint directly
  const endpoint =
    params.kitsuId && (!params.provider || params.provider === 'stremio')
      ? `/api/stremio/stream?${qs.toString()}`
      : `/api/stream/resolve?${qs.toString()}`;

  try {
    const res = await fetch(endpoint, {
      signal,
      headers: { Accept: 'application/json' },
    });

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      resolutionError?: StreamResolutionErrorPayload;
      providers?: ProviderStatusItem[];
    } & Partial<ClientStreamResult>;

    const resolvedUrl = data.m3u8Url || data.videoUrl;
    if (!res.ok || data.ok === false || !resolvedUrl) {
      return {
        ok: false,
        error: data.resolutionError ?? {
          name: 'StreamResolutionError',
          code: 'ALL_FAILED',
          message: data.error || 'Stream unavailable — try another source',
          attemptedProviders: [],
          canRetrySkipFirst: !params.skipFirst,
          details: {},
        },
        providers: data.providers ?? [],
      };
    }

    return {
      ok: true,
      stream: {
        ...(data as ClientStreamResult),
        m3u8Url: resolvedUrl,
        videoUrl: data.videoUrl ?? resolvedUrl,
      },
    };
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    return {
      ok: false,
      error: {
        name: 'StreamResolutionError',
        code: 'UPSTREAM_ERROR',
        message: 'Stream unavailable — try another source',
        attemptedProviders: [],
        canRetrySkipFirst: !params.skipFirst,
        details: {},
      },
      providers: [],
    };
  }
}
