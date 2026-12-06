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
 * Defensive Anipy-Server (`pip install anipy-server`, `anipy` on port 8000) parser.
 * Searches by title via GET /anime/search?q=... (bypassing AniList ID mapping)
 * and fetches streams via GET /anime/{id}/{episode}. Uses AnimePahe upstream.
 */
interface RawAnipySearchItem {
  id?: string | number;
  slug?: string;
  title?: string;
  name?: string;
}

interface RawAnipyStreamEntry {
  url?: string;
  stream_url?: string;
  m3u8?: string;
  quality?: string | number;
  resolution?: string | number;
  audio?: string;
  type?: string;
  isM3U8?: boolean;
  referer?: string;
  headers?: Record<string, string>;
}

interface RawAnipyStreamPayload {
  url?: string;
  stream_url?: string;
  m3u8Url?: string;
  referer?: string;
  headers?: Record<string, string>;
  streams?: RawAnipyStreamEntry[];
  sources?: RawAnipyStreamEntry[];
  subtitles?: Array<{ url?: string; file?: string; lang?: string; label?: string }>;
  data?: RawAnipyStreamPayload;
}

export function getAnipyBaseUrl(): string | null {
  return normalizeProviderBaseUrl(
    process.env.ANIPY_API_BASE_URL || process.env.ANIPY_API_URL
  );
}

export function pickAnipySearchMatch(
  rawJson: unknown,
  title: string
): { id: string; title: string } | null {
  const list: RawAnipySearchItem[] = Array.isArray(rawJson)
    ? rawJson
    : Array.isArray((rawJson as { results?: RawAnipySearchItem[] })?.results)
    ? (rawJson as { results: RawAnipySearchItem[] }).results
    : Array.isArray((rawJson as { data?: RawAnipySearchItem[] })?.data)
    ? (rawJson as { data: RawAnipySearchItem[] }).data
    : [];

  const valid = list
    .map((item) => ({
      id: String(item.id ?? item.slug ?? '').trim(),
      title: (item.title || item.name || '').trim(),
    }))
    .filter((item) => Boolean(item.id));

  if (valid.length === 0) return null;
  const target = title.trim().toLowerCase();
  const exact = valid.find((v) => v.title.toLowerCase() === target);
  if (exact) return exact;
  const partial = valid.find(
    (v) =>
      v.title.toLowerCase().includes(target) ||
      target.includes(v.title.toLowerCase())
  );
  return partial ?? valid[0];
}

export function parseAnipyStreamResponse(
  rawJson: unknown,
  preferDub: boolean
): StreamResult {
  const root = (rawJson ?? {}) as RawAnipyStreamPayload;
  const payload = root.data && typeof root.data === 'object' ? root.data : root;

  const list: RawAnipyStreamEntry[] = [
    ...(Array.isArray(payload.streams) ? payload.streams : []),
    ...(Array.isArray(payload.sources) ? payload.sources : []),
  ];

  const direct = payload.m3u8Url || payload.stream_url || payload.url;
  if (direct && list.length === 0) {
    list.push({
      url: direct,
      referer: payload.referer,
      headers: payload.headers,
      isM3U8: true,
    });
  }

  const wantedAudio = preferDub ? 'dub' : 'sub';
  const audioMatched = list.filter(
    (item) =>
      Boolean(item.url || item.stream_url || item.m3u8) &&
      (!item.audio || item.audio.toLowerCase().includes(wantedAudio))
  );
  const pool = audioMatched.length > 0 ? audioMatched : list;

  // Prefer highest resolution .m3u8
  const sorted = [...pool].sort((a, b) => {
    const qa = parseInt(String(a.quality || a.resolution || '0'), 10) || 0;
    const qb = parseInt(String(b.quality || b.resolution || '0'), 10) || 0;
    return qb - qa;
  });

  const chosen = sorted.find((s) => Boolean(s.url || s.stream_url || s.m3u8));
  const resolvedUrl = chosen?.url || chosen?.stream_url || chosen?.m3u8;

  if (!resolvedUrl) {
    throw new StreamResolutionError({
      message: 'Anipy Server returned no playable .m3u8 stream.',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Anipy'],
    });
  }

  const headers: Record<string, string> = {};
  const rawHeaders = {
    ...(payload.headers ?? {}),
    ...(chosen?.headers ?? {}),
  };
  for (const [k, v] of Object.entries(rawHeaders)) {
    if (typeof v === 'string' && v.trim()) {
      headers[k] = v.trim();
    }
  }
  const ref = chosen?.referer || payload.referer;
  if (ref && !headers['Referer'] && !headers['referer']) {
    headers['Referer'] = ref.trim();
  }

  const subtitles: StreamSubtitle[] = (
    Array.isArray(payload.subtitles) ? payload.subtitles : []
  )
    .map((sub): StreamSubtitle | null => {
      const subUrl = sub.url || sub.file;
      if (!subUrl) return null;
      return {
        lang: sub.lang || sub.label || 'English',
        url: subUrl,
        format: inferSubtitleFormat(subUrl),
      };
    })
    .filter((s): s is StreamSubtitle => s !== null);

  return {
    m3u8Url: resolvedUrl,
    subtitles,
    headers,
    providerId: 'anipy',
    providerName: 'Anipy (AnimePahe)',
    alreadyProxied: false,
    isHls: true,
  };
}

export class AnipyProvider implements StreamProvider {
  readonly id = 'anipy' as const;
  readonly name = 'Anipy Server (AnimePahe)';

  isConfigured(): boolean {
    return getAnipyBaseUrl() !== null;
  }

  async warmup(): Promise<void> {
    const baseUrl = getAnipyBaseUrl();
    if (!baseUrl) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3_000);
    try {
      await fetch(`${baseUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      }).catch(() => fetch(baseUrl, { method: 'GET', signal: controller.signal }));
    } catch {
      // Best-effort ping
    } finally {
      clearTimeout(timer);
    }
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const baseUrl = getAnipyBaseUrl();
    if (!baseUrl) {
      throw new StreamResolutionError({
        message: 'ANIPY_API_BASE_URL is not configured.',
        code: 'UNCONFIGURED',
        attemptedProviders: ['Anipy'],
      });
    }

    const searchTitle = params.title?.trim();
    if (!searchTitle) {
      throw new StreamResolutionError({
        message: 'Title query is required for Anipy Server search.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Anipy'],
      });
    }

    const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const searchRes = await fetch(
        `${baseUrl}/anime/search?q=${encodeURIComponent(searchTitle)}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        }
      );

      if (!searchRes.ok) {
        const detail = await extractUpstreamErrorDetail(searchRes);
        const message = detail
          ? `Anipy search returned HTTP ${searchRes.status}: ${detail}`
          : `Anipy search returned HTTP ${searchRes.status}`;
        console.warn(`[AnipyProvider] ${message}`);
        throw new StreamResolutionError({
          message,
          code: 'UPSTREAM_ERROR',
          attemptedProviders: ['Anipy'],
        });
      }

      const searchJson = (await searchRes.json()) as unknown;
      const match = pickAnipySearchMatch(searchJson, searchTitle);
      if (!match) {
        throw new StreamResolutionError({
          message: `No Anipy match found for "${searchTitle}"`,
          code: 'NO_HLS_STREAM',
          attemptedProviders: ['Anipy'],
        });
      }

      const streamRes = await fetch(
        `${baseUrl}/anime/${encodeURIComponent(match.id)}/${params.episode}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        }
      );

      if (!streamRes.ok) {
        const detail = await extractUpstreamErrorDetail(streamRes);
        const message = detail
          ? `Anipy stream returned HTTP ${streamRes.status}: ${detail}`
          : `Anipy stream returned HTTP ${streamRes.status}`;
        console.warn(`[AnipyProvider] ${message}`);
        throw new StreamResolutionError({
          message,
          code: 'UPSTREAM_ERROR',
          attemptedProviders: ['Anipy'],
        });
      }

      const streamJson = (await streamRes.json()) as unknown;
      return parseAnipyStreamResponse(streamJson, params.preferDub);
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        throw error;
      }
      const isAbort = error instanceof Error && error.name === 'AbortError';
      const message = isAbort
        ? `Anipy timed out after ${timeoutMs}ms`
        : error instanceof Error
        ? error.message
        : 'Anipy request failed';
      console.warn(`[AnipyProvider] failed: ${message}`);
      throw new StreamResolutionError({
        message,
        code: isAbort ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: ['Anipy'],
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
