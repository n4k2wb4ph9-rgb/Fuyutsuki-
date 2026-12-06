export type StreamProviderId =
  | 'auto'
  | 'animesdk'
  | 'kuhi'
  | 'anivexa'
  | 'anipy'
  | 'fallback'
  | 'external';

export interface ProviderStatusItem {
  id: Exclude<StreamProviderId, 'auto'>;
  name: string;
  configured: boolean;
}

export interface SubtitleTrack {
  url: string;
  lang: string;
  format?: 'vtt' | 'ass' | 'ssa' | 'srt';
}

export interface ClientStreamResult {
  m3u8Url: string;
  subtitles: SubtitleTrack[];
  headers: Record<string, string>;
  providerName: string;
  providerId: Exclude<StreamProviderId, 'auto'>;
  alreadyProxied?: boolean;
  useLocalProxy?: boolean;
  isHls?: boolean;
  isEmbed?: boolean;
  embedReachable?: boolean;
  embedBlockedReason?: string;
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
  { id: 'auto', label: 'Auto (HLS → MegaPlay)' },
  { id: 'animesdk', label: 'AnimeSDK (Built-in HLS)' },
  { id: 'kuhi', label: 'Kuhi' },
  { id: 'anivexa', label: 'Anivexa' },
  { id: 'anipy', label: 'Anipy (AnimePahe)' },
  { id: 'external', label: 'MegaPlay (iFrame)' },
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

export function isHlsStream(
  stream: Pick<ClientStreamResult, 'm3u8Url' | 'isHls'>
): boolean {
  if (typeof stream.isHls === 'boolean') return stream.isHls;
  return stream.m3u8Url.toLowerCase().includes('.m3u8');
}

export function buildProxiedPlaylistUrl(stream: ClientStreamResult): string {
  if (!isHlsStream(stream)) {
    return stream.m3u8Url;
  }
  // Skip local proxy when provider already proxied the stream (e.g., Kuhi)
  // or when USE_LOCAL_PROXY=false on the server.
  if (stream.alreadyProxied || stream.useLocalProxy === false) {
    return stream.m3u8Url;
  }
  if (stream.m3u8Url.startsWith('/api/stream/')) {
    return stream.m3u8Url;
  }

  const qs = new URLSearchParams({ url: stream.m3u8Url });
  const ref = pickHeader(stream.headers, 'referer');
  const ua = pickHeader(stream.headers, 'user-agent');
  if (ref) qs.set('ref', ref);
  if (ua) qs.set('ua', ua);
  return `/api/stream/playlist?${qs.toString()}`;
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
    trackUrl.startsWith('blob:')
  ) {
    return trackUrl;
  }
  const qs = new URLSearchParams({ url: trackUrl });
  const ref = pickHeader(headers, 'referer');
  const ua = pickHeader(headers, 'user-agent');
  if (ref) qs.set('ref', ref);
  if (ua) qs.set('ua', ua);
  return `/api/stream/segment?${qs.toString()}`;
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

  try {
    const res = await fetch(`/api/stream/resolve?${qs.toString()}`, {
      signal,
      headers: { Accept: 'application/json' },
    });

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      resolutionError?: StreamResolutionErrorPayload;
      providers?: ProviderStatusItem[];
    } & Partial<ClientStreamResult>;

    if (!res.ok || data.ok === false || !data.m3u8Url) {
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
      stream: data as ClientStreamResult,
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
