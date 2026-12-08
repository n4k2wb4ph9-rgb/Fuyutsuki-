import { resolveKitsuId } from './kitsuMap.ts';
import {
  extractStremioSubtitles,
  getStremioBaseUrl,
  type StremioStreamEntry,
  type StremioStreamsResponse,
  type StremioSubtitleItem,
} from './stremio.ts';
import {
  StreamResolutionError,
  extractUpstreamErrorDetail,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
} from './types.ts';

export const DEFAULT_ANIMEE_MANIFEST_URL =
  'https://animee.stravo.site/local/manifest.json';

export interface AnimeeStreamEntry extends StremioStreamEntry {
  type?: string;
}

export interface AnimeeStreamsResponse extends StremioStreamsResponse {
  streams?: AnimeeStreamEntry[];
  subtitles?: StremioSubtitleItem[];
}

export function getAnimeeBaseUrl(rawOverride?: string | null): string | null {
  const raw = (
    rawOverride ??
    process.env.ANIMEE_MANIFEST_URL ??
    DEFAULT_ANIMEE_MANIFEST_URL
  )?.trim();
  if (!raw) return null;
  return getStremioBaseUrl(raw);
}

export function buildAnimeeStreamUrl(
  baseUrl: string,
  kitsuId: number,
  episode: number
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `${cleanBase}/stream/series/kitsu:${Math.trunc(kitsuId)}:${Math.trunc(episode)}.json`;
}

export function isValidAnimeeVideoUrl(rawUrl?: string | null): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed) || /no-streams/i.test(trimmed)) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  const cleanPath = lower.split('?')[0];
  if (cleanPath.endsWith('.mkv')) return false;
  return (
    cleanPath.endsWith('.m3u8') ||
    cleanPath.endsWith('.mp4') ||
    lower.includes('.m3u8') ||
    lower.includes('/hls/')
  );
}

function parseResolutionScore(text: string): number {
  if (/\b(4k|2160p?)\b/i.test(text)) return 2160;
  if (/\b1440p?\b/i.test(text)) return 1440;
  if (/\b1080p?\b/i.test(text)) return 1080;
  if (/\b720p?\b/i.test(text)) return 720;
  if (/\b480p?\b/i.test(text)) return 480;
  if (/\b360p?\b/i.test(text)) return 360;
  return 700;
}

function collectRequestHeaders(entry: AnimeeStreamEntry): Record<string, string> {
  const headers: Record<string, string> = {};
  const reqHeaders = entry.behaviorHints?.proxyHeaders?.request;
  if (reqHeaders && typeof reqHeaders === 'object') {
    for (const [k, v] of Object.entries(reqHeaders)) {
      if (typeof v === 'string' && v.trim()) {
        headers[k] = v.trim();
      }
    }
  }
  return headers;
}

export function parseAnimeeStreamsResponse(
  rawJson: AnimeeStreamsResponse,
  preferDub: boolean = false,
  options?: { kitsuId?: number; episode?: number }
): StreamResult {
  const streams = Array.isArray(rawJson?.streams) ? rawJson.streams : [];
  const validEntries = streams.filter((entry) => isValidAnimeeVideoUrl(entry?.url));

  if (validEntries.length === 0) {
    throw new StreamResolutionError({
      message:
        'Stream providers are currently down. Please try again later or select a different episode.',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Animee'],
      canRetrySkipFirst: false,
    });
  }

  const ranked = validEntries
    .map((entry) => {
      const url = entry.url!.trim();
      const lower = url.toLowerCase();
      const cleanPath = lower.split('?')[0];
      const metaText = [
        entry.name ?? '',
        entry.title ?? '',
        entry.description ?? '',
        entry.behaviorHints?.filename ?? '',
        entry.behaviorHints?.bingeGroup ?? '',
      ].join(' ');

      const isHls =
        !cleanPath.endsWith('.mp4') &&
        (cleanPath.endsWith('.m3u8') ||
          lower.includes('.m3u8') ||
          lower.includes('/hls/') ||
          /\bHLS\b/i.test(metaText));

      const isDub =
        /\b(hard\s+dub|english\s+dub|dubbed|dub)\b/i.test(metaText) ||
        /Audio:\s*English/i.test(metaText);

      const resolution = parseResolutionScore(metaText);
      const entrySubs = extractStremioSubtitles(entry.subtitles);

      let score = 0;
      if (isDub === preferDub) score += 100_000;
      if (isHls) score += 10_000;
      else score += 2_000;
      if (entrySubs.length > 0) score += 2_000;
      score += resolution;

      return {
        entry,
        url,
        isHls,
        headers: collectRequestHeaders(entry),
        subtitles: entrySubs,
        score,
      };
    })
    .sort((a, b) => b.score - a.score);

  const chosen = ranked[0];

  const mergedRawSubtitles: StremioSubtitleItem[] = [
    ...(chosen.entry.subtitles ?? []),
    ...(Array.isArray(rawJson?.subtitles) ? rawJson.subtitles : []),
    ...validEntries.flatMap((e) => e.subtitles ?? []),
  ];
  const subtitles =
    chosen.subtitles.length > 0
      ? chosen.subtitles
      : extractStremioSubtitles(mergedRawSubtitles);

  return {
    m3u8Url: chosen.url,
    videoUrl: chosen.url,
    playUrl: chosen.url,
    upstreamUrl: chosen.url,
    kitsuId: options?.kitsuId,
    episode: options?.episode,
    subtitles,
    headers: chosen.headers,
    providerId: 'animee',
    providerName: 'Animee',
    alreadyProxied: false,
    isHls: chosen.isHls,
  };
}

export class AnimeeProvider implements StreamProvider {
  readonly id = 'animee' as const;
  readonly name = 'Animee';

  isConfigured(): boolean {
    return Boolean(getAnimeeBaseUrl());
  }

  async warmup(): Promise<void> {
    // Public Cloudflare-backed addon.
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const baseUrl = getAnimeeBaseUrl();
    if (!baseUrl) {
      throw new StreamResolutionError({
        message: 'ANIMEE_MANIFEST_URL is invalid.',
        code: 'UNCONFIGURED',
        attemptedProviders: [this.name],
        canRetrySkipFirst: false,
      });
    }

    const kitsuId = await resolveKitsuId({
      kitsuId: params.kitsuId,
      anilistId: params.anilistId,
      title: params.title,
    });

    if (!kitsuId) {
      throw new StreamResolutionError({
        message: 'Could not map this anime to a Kitsu ID for Animee.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: [this.name],
        canRetrySkipFirst: false,
      });
    }

    const endpoint = buildAnimeeStreamUrl(baseUrl, kitsuId, params.episode);
    const timeoutMs = Math.min(params.timeoutMs ?? 10_000, 10_000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; StremioClient/1.0)',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await extractUpstreamErrorDetail(response);
        throw new StreamResolutionError({
          message: detail
            ? `Animee returned HTTP ${response.status}: ${detail}`
            : `Animee returned HTTP ${response.status}`,
          code: 'UPSTREAM_ERROR',
          attemptedProviders: [this.name],
          canRetrySkipFirst: false,
        });
      }

      const json = (await response.json()) as AnimeeStreamsResponse;
      return parseAnimeeStreamsResponse(json, params.preferDub, {
        kitsuId,
        episode: params.episode,
      });
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        throw error;
      }
      const isTimeout =
        error instanceof Error &&
        (error.name === 'AbortError' || error.message.toLowerCase().includes('abort'));
      throw new StreamResolutionError({
        message: isTimeout
          ? `Animee timed out after ${Math.round(timeoutMs / 1000)}s.`
          : error instanceof Error
          ? error.message
          : 'Failed to reach Animee.',
        code: isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: [this.name],
        canRetrySkipFirst: false,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
