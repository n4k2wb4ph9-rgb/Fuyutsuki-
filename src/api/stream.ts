export type StreamProviderId = 'auto' | 'anikoto' | 'animee' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';

export interface ProviderStatusItem {
  id: Exclude<StreamProviderId, 'auto'>;
  name: string;
  configured: boolean;
}

export interface SubtitleTrack {
  id?: string;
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
  isP2P?: boolean;
  magnetUrl?: string;
  infoHash?: string;
  fileIdx?: number;
  webtorResourceId?: string;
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
  { id: 'auto', label: 'Auto (PenguPlay → Anikoto → Animee → AcuAnime → Torrentio when configured)' },
  { id: 'anikoto', label: 'Anikoto' },
  { id: 'animee', label: 'Animee' },
  { id: 'acuanime', label: 'AcuAnime' },
  { id: 'stremio', label: 'PenguPlay (Fallback)' },
  { id: 'torrentio', label: 'Torrentio + BitPlay' },
  { id: 'fallback', label: 'Fallback HLS' },
];

export const STREAM_PROVIDERS_DOWN_MESSAGE =
  'Stream providers are currently down. Please try again later or select a different episode.';

export const P2P_STREAM_UNSUPPORTED_MESSAGE =
  'This episode only has a P2P torrent link. Switch source (AcuAnime / PenguPlay) or enable BitPlay.';

/** True when the stream is a raw magnet / unplayable P2P payload (not a BitPlay HTTP bridge). */
export function isP2PStream(
  stream: Pick<
    ClientStreamResult,
    'isP2P' | 'infoHash' | 'm3u8Url' | 'videoUrl' | 'playUrl' | 'magnetUrl'
  >
): boolean {
  const url = (stream.m3u8Url || stream.videoUrl || stream.playUrl || '').trim();
  // Bridged progressive HTTP (BitPlay etc.) is playable even if isP2P was set earlier
  if (/^https?:\/\//i.test(url) && !url.startsWith('magnet:')) {
    return false;
  }
  if (stream.isP2P === true || (Boolean(stream.infoHash) && !url)) return true;
  if (url.startsWith('magnet:?')) return true;
  if ((stream.magnetUrl || '').startsWith('magnet:?') && !url) return true;
  return false;
}

export function hasValidStreamUrl(
  rawUrl?: string | null,
  options?: { allowAnyHttp?: boolean }
): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /no-streams/i.test(trimmed)) return false;
  if (trimmed.startsWith('magnet:?')) return true;
  if (trimmed.startsWith('/api/proxy') || trimmed.startsWith('/api/stream/')) {
    return true;
  }
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (options?.allowAnyHttp) return true;
  const lower = trimmed.toLowerCase();
  const cleanPath = lower.split('?')[0];
  return (
    lower.includes('.m3u8') ||
    lower.includes('/play/') ||
    lower.includes('/hls/') ||
    (lower.includes('/torrent/') && lower.includes('/stream/')) ||
    cleanPath.endsWith('.mp4') ||
    cleanPath.endsWith('.webm') ||
    cleanPath.endsWith('.m4v')
  );
}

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
  if (
    cleanTarget.endsWith('.mp4') ||
    cleanTarget.endsWith('.webm') ||
    cleanTarget.endsWith('.m4v') ||
    (target.includes('/torrent/') && target.includes('/stream/'))
  ) {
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
  headers: Record<string, string> = {},
  useLocalProxy: boolean = true
): string {
  if (
    !trackUrl ||
    !useLocalProxy ||
    trackUrl.includes('acuanime.pages.dev') ||
    trackUrl.includes('/sub-proxy/') ||
    trackUrl.startsWith('/api/subtitle-proxy') ||
    trackUrl.startsWith('/api/stream/') ||
    trackUrl.startsWith('/api/proxy') ||
    trackUrl.startsWith('/') ||
    trackUrl.startsWith('blob:')
  ) {
    return trackUrl;
  }
  const qs = new URLSearchParams({ url: trackUrl });
  const ref = pickHeader(headers, 'referer');
  const ua = pickHeader(headers, 'user-agent');
  if (ref) qs.set('ref', ref);
  if (ua) qs.set('ua', ua);
  return `/api/subtitle-proxy?${qs.toString()}`;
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
      useCrossOriginAnonymous: false,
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

  const endpoint = `/api/stream?${qs.toString()}`;

  try {
    const res = await fetch(endpoint, {
      signal,
      headers: { Accept: 'application/json' },
    });

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      streams?: Array<{ url?: string }>;
      resolutionError?: StreamResolutionErrorPayload;
      providers?: ProviderStatusItem[];
    } & Partial<ClientStreamResult>;

    const resolvedUrl = data.m3u8Url || data.videoUrl;
    const streamListHasNoValidUrl =
      Array.isArray(data.streams) &&
      !data.streams.some((entry) => hasValidStreamUrl(entry?.url));
    const hasPlayableUrl = hasValidStreamUrl(resolvedUrl);

    if (!res.ok || data.ok === false || streamListHasNoValidUrl || !hasPlayableUrl) {
      const code =
        data.resolutionError?.code ??
        (streamListHasNoValidUrl || !hasPlayableUrl ? 'NO_HLS_STREAM' : 'ALL_FAILED');
      const isNoValidStream =
        code === 'NO_HLS_STREAM' || streamListHasNoValidUrl || !hasPlayableUrl;

      return {
        ok: false,
        error: {
          name: data.resolutionError?.name ?? 'StreamResolutionError',
          code,
          message: isNoValidStream
            ? STREAM_PROVIDERS_DOWN_MESSAGE
            : data.resolutionError?.message ||
              data.error ||
              STREAM_PROVIDERS_DOWN_MESSAGE,
          attemptedProviders: data.resolutionError?.attemptedProviders ?? [],
          canRetrySkipFirst:
            data.resolutionError?.canRetrySkipFirst ?? !params.skipFirst,
          details: data.resolutionError?.details ?? {},
        },
        providers: data.providers ?? [],
      };
    }

    return {
      ok: true,
      stream: {
        ...(data as ClientStreamResult),
        m3u8Url: resolvedUrl!,
        videoUrl: data.videoUrl ?? resolvedUrl!,
        subtitles: Array.isArray(data.subtitles) ? data.subtitles : [],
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
