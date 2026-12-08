import { resolveKitsuId } from './kitsuMap.ts';
import {
  extractStremioSubtitles,
  type StremioStreamEntry,
  type StremioStreamsResponse,
} from './stremio.ts';
import {
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
} from './types.ts';

export const ACUANIME_BASE_URL = 'https://acuanime.pages.dev';

export interface AcuAnimeStreamEntry extends StremioStreamEntry {
  _meta?: {
    provider?: string;
    audio?: string;
    quality?: string;
    bandwidth?: number;
  };
}

export interface AcuAnimeStreamsResponse extends StremioStreamsResponse {
  streams?: AcuAnimeStreamEntry[];
}

export function buildAcuAnimeStreamUrl(kitsuId: number, episode: number): string {
  return `${ACUANIME_BASE_URL}/stream/series/kitsu:${kitsuId}:${episode}.json`;
}

export function isValidAcuAnimeVideoUrl(rawUrl?: string | null): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed) || /no-streams/i.test(trimmed)) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  const cleanPath = lower.split('?')[0];
  if (cleanPath.endsWith('.mkv')) return false;
  return (
    lower.includes('.m3u8') ||
    lower.includes('/hls/') ||
    lower.includes('/proxy/') ||
    lower.includes('/play/') ||
    cleanPath.endsWith('.mp4') ||
    cleanPath.endsWith('.webm')
  );
}

export function parseAcuAnimeStreamsResponse(
  rawJson: AcuAnimeStreamsResponse,
  preferDub: boolean = false,
  options?: { kitsuId?: number; episode?: number }
): StreamResult {
  const streams = Array.isArray(rawJson?.streams) ? rawJson.streams : [];
  const validEntries = streams.filter((entry) => isValidAcuAnimeVideoUrl(entry?.url));

  if (validEntries.length === 0) {
    console.warn('[AcuAnime] no playable streams', {
      total: streams.length,
      kitsuId: options?.kitsuId,
      episode: options?.episode,
    });
    throw new StreamResolutionError({
      message: 'AcuAnime returned no playable video streams for this episode.',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['AcuAnime'],
      canRetrySkipFirst: true,
    });
  }

  let chosen = validEntries[0];
  if (preferDub) {
    const dubMatch = validEntries.find((entry) => {
      const audioMeta = entry._meta?.audio?.toLowerCase();
      const labelText = `${entry.name ?? ''} ${entry.title ?? ''}`;
      return audioMeta === 'dub' || /\bdub\b/i.test(labelText);
    });
    if (dubMatch) {
      chosen = dubMatch;
    }
  }

  const streamUrl = chosen.url!.trim();
  const cleanPath = streamUrl.split('?')[0].toLowerCase();
  const isMp4 = cleanPath.endsWith('.mp4') || cleanPath.endsWith('.webm');
  const subtitles = extractStremioSubtitles(chosen.subtitles);
  const providerMeta = chosen._meta?.provider?.trim();

  return {
    m3u8Url: streamUrl,
    videoUrl: streamUrl,
    playUrl: streamUrl,
    upstreamUrl: streamUrl,
    kitsuId: options?.kitsuId,
    episode: options?.episode,
    subtitles,
    headers: {},
    providerId: 'acuanime',
    providerName: providerMeta ? `AcuAnime · ${providerMeta}` : 'AcuAnime',
    alreadyProxied: true,
    isHls: !isMp4,
  };
}

export class AcuAnimeProvider implements StreamProvider {
  readonly id = 'acuanime' as const;
  readonly name = 'AcuAnime';

  isConfigured(): boolean {
    return true;
  }

  async warmup(): Promise<void> {
    // Cloudflare Pages edge endpoint does not require warmup.
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const kitsuId = await resolveKitsuId({
      kitsuId: params.kitsuId,
      anilistId: params.anilistId,
      title: params.title,
    });

    if (!kitsuId) {
      throw new StreamResolutionError({
        message: 'Could not map this anime to a Kitsu ID for AcuAnime.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: [this.name],
        canRetrySkipFirst: false,
      });
    }

    const endpoint = buildAcuAnimeStreamUrl(kitsuId, params.episode);
    const timeoutMs = Math.min(params.timeoutMs ?? 20_000, 25_000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; StremioClient/1.0)',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new StreamResolutionError({
          message: `AcuAnime returned HTTP ${response.status}`,
          code: 'UPSTREAM_ERROR',
          attemptedProviders: [this.name],
          canRetrySkipFirst: false,
        });
      }

      const json = (await response.json()) as AcuAnimeStreamsResponse;
      console.log('[AcuAnime] ok', endpoint, 'streams', Array.isArray(json.streams) ? json.streams.length : 0);
      return parseAcuAnimeStreamsResponse(json, params.preferDub, {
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
          ? `AcuAnime timed out after ${Math.round(timeoutMs / 1000)}s.`
          : error instanceof Error
          ? error.message
          : 'Failed to reach AcuAnime.',
        code: isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: [this.name],
        canRetrySkipFirst: false,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
