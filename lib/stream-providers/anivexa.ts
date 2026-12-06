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
 * Defensive Anivexa-API (walterwhite-69/Anivexa-API) response shapes.
 * Anivexa accepts an AniList ID and aggregates multi-provider episodes/streams.
 * Some Anivexa providers return iframe embed URLs rather than HLS — we strictly
 * require isM3U8 === true (or verified .m3u8 manifest URLs) so embeds are filtered out.
 */
interface RawAnivexaEpisode {
  id?: string;
  episodeId?: string;
  number?: number;
  episode?: number;
}

interface RawAnivexaSource {
  url?: string;
  isM3U8?: boolean;
  type?: string;
  quality?: string;
  isEmbed?: boolean;
}

interface RawAnivexaStreamPayload {
  headers?: Record<string, string>;
  sources?: RawAnivexaSource[];
  subtitles?: Array<{ url?: string; file?: string; lang?: string; label?: string }>;
  tracks?: Array<{ url?: string; file?: string; lang?: string; label?: string; kind?: string }>;
  intro?: { start?: number; end?: number };
  provider?: string;
  episodes?:
    | RawAnivexaEpisode[]
    | { sub?: RawAnivexaEpisode[]; dub?: RawAnivexaEpisode[] };
  data?: RawAnivexaStreamPayload;
}

export function getAnivexaBaseUrl(): string | null {
  return normalizeProviderBaseUrl(
    process.env.ANIVEXA_API_BASE_URL || process.env.ANIVEXA_API_URL
  );
}

export function extractAnivexaEpisodeList(
  rawEpisodes: RawAnivexaStreamPayload['episodes'],
  preferDub: boolean
): RawAnivexaEpisode[] {
  if (Array.isArray(rawEpisodes)) return rawEpisodes;
  if (rawEpisodes && typeof rawEpisodes === 'object') {
    const primary = preferDub ? rawEpisodes.dub : rawEpisodes.sub;
    const secondary = preferDub ? rawEpisodes.sub : rawEpisodes.dub;
    if (Array.isArray(primary) && primary.length > 0) return primary;
    if (Array.isArray(secondary) && secondary.length > 0) return secondary;
  }
  return [];
}

export function parseAnivexaStreamResponse(rawJson: unknown): StreamResult {
  const root = (rawJson ?? {}) as RawAnivexaStreamPayload;
  const payload = root.data && typeof root.data === 'object' ? root.data : root;

  const sources = Array.isArray(payload.sources) ? payload.sources : [];

  // Critical filter: Anivexa may return HTML embed iframes alongside HLS streams.
  // Require isM3U8 === true (or explicit HLS type without isEmbed).
  const hlsSource = sources.find(
    (s) =>
      Boolean(s?.url) &&
      !s.isEmbed &&
      (s.isM3U8 === true || s.type?.toLowerCase() === 'hls')
  );

  if (!hlsSource?.url) {
    throw new StreamResolutionError({
      message: 'Anivexa returned no HLS stream (only embed or empty sources).',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Anivexa'],
    });
  }

  const headers: Record<string, string> = {};
  if (payload.headers && typeof payload.headers === 'object') {
    for (const [k, v] of Object.entries(payload.headers)) {
      if (typeof v === 'string' && v.trim()) {
        headers[k] = v.trim();
      }
    }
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
      return {
        lang,
        url: subUrl,
        format: inferSubtitleFormat(subUrl),
      };
    })
    .filter((s): s is StreamSubtitle => s !== null);

  return {
    m3u8Url: hlsSource.url,
    subtitles,
    headers,
    providerId: 'anivexa',
    providerName: payload.provider ? `Anivexa (${payload.provider})` : 'Anivexa',
    alreadyProxied: false,
    isHls: true,
    intro:
      typeof payload.intro?.start === 'number' &&
      typeof payload.intro?.end === 'number' &&
      payload.intro.end > payload.intro.start
        ? { start: payload.intro.start, end: payload.intro.end }
        : undefined,
  };
}

export class AnivexaProvider implements StreamProvider {
  readonly id = 'anivexa' as const;
  readonly name = 'Anivexa (AniList Aggregator)';

  isConfigured(): boolean {
    return getAnivexaBaseUrl() !== null;
  }

  async warmup(): Promise<void> {
    const baseUrl = getAnivexaBaseUrl();
    if (!baseUrl) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3_500);
    try {
      await fetch(`${baseUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      }).catch(() => fetch(baseUrl, { method: 'GET', signal: controller.signal }));
    } catch {
      // Best-effort cold-start wake-up ping
    } finally {
      clearTimeout(timer);
    }
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const baseUrl = getAnivexaBaseUrl();
    if (!baseUrl) {
      throw new StreamResolutionError({
        message: 'ANIVEXA_API_BASE_URL is not configured.',
        code: 'UNCONFIGURED',
        attemptedProviders: ['Anivexa'],
      });
    }

    if (!params.anilistId) {
      throw new StreamResolutionError({
        message: 'Numeric AniList ID is required for Anivexa lookup.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Anivexa'],
      });
    }

    const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const qs = new URLSearchParams({
        ep: String(params.episode),
        category: params.preferDub ? 'dub' : 'sub',
      });
      const preferredUpstream =
        params.pinnedUpstream?.trim() || process.env.ANIVEXA_PROVIDER?.trim();
      if (preferredUpstream) {
        qs.set('provider', preferredUpstream);
      }

      // Check documented /anime/anivexa/episodes/{anilistId} first, then /api/anime/{anilistId}/stream
      const candidateEndpoints = [
        `${baseUrl}/anime/anivexa/episodes/${params.anilistId}`,
        `${baseUrl}/api/anime/${params.anilistId}/stream?${qs.toString()}`,
      ];

      let lastStatus = 502;
      let lastDetail: string | null = null;
      for (const endpoint of candidateEndpoints) {
        const res = await fetch(endpoint, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        lastStatus = res.status;
        if (!res.ok) {
          lastDetail = await extractUpstreamErrorDetail(res);
          continue;
        }

        const json = (await res.json()) as RawAnivexaStreamPayload;
        const payload =
          json.data && typeof json.data === 'object' ? json.data : json;

        if (Array.isArray(payload.sources) && payload.sources.length > 0) {
          return parseAnivexaStreamResponse(json);
        }

        const episodes = extractAnivexaEpisodeList(payload.episodes, params.preferDub);
        if (episodes.length > 0) {
          const matchedEp =
            episodes.find((e) => (e.number ?? e.episode) === params.episode) ??
            episodes[0];
          const epId = matchedEp?.id || matchedEp?.episodeId;
          if (epId) {
            const watchUrls = [
              `${baseUrl}/anime/anivexa/watch/${encodeURIComponent(epId)}?${qs.toString()}`,
              `${baseUrl}/api/watch/${encodeURIComponent(epId)}?${qs.toString()}`,
            ];
            for (const watchUrl of watchUrls) {
              const watchRes = await fetch(watchUrl, {
                method: 'GET',
                headers: { Accept: 'application/json' },
                signal: controller.signal,
              });
              if (watchRes.ok) {
                const watchJson = (await watchRes.json()) as unknown;
                return parseAnivexaStreamResponse(watchJson);
              }
              lastStatus = watchRes.status;
              lastDetail = await extractUpstreamErrorDetail(watchRes);
            }
          }
        }
      }

      const message = lastDetail
        ? `Anivexa returned HTTP ${lastStatus}: ${lastDetail}`
        : `Anivexa returned HTTP ${lastStatus} for AniList ID ${params.anilistId}`;
      console.warn(`[AnivexaProvider] ${message}`);
      throw new StreamResolutionError({
        message,
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Anivexa'],
      });
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        throw error;
      }
      const isAbort = error instanceof Error && error.name === 'AbortError';
      const message = isAbort
        ? `Anivexa timed out after ${timeoutMs}ms`
        : error instanceof Error
        ? error.message
        : 'Anivexa request failed';
      console.warn(`[AnivexaProvider] failed: ${message}`);
      throw new StreamResolutionError({
        message,
        code: isAbort ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: ['Anivexa'],
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
