import { resolveKitsuId } from './kitsuMap.ts';
import {
  StreamResolutionError,
  extractUpstreamErrorDetail,
  inferSubtitleFormat,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
  type StreamSubtitle,
} from './types.ts';

export interface StremioSubtitleItem {
  id?: string;
  lang?: string;
  language?: string;
  label?: string;
  url?: string;
  format?: 'vtt' | 'ass' | 'ssa' | 'srt';
}

export interface StremioBehaviorHints {
  notWebReady?: boolean;
  bingeGroup?: string;
  filename?: string;
  proxyHeaders?: {
    request?: Record<string, string>;
    response?: Record<string, string>;
  };
}

export interface StremioStreamEntry {
  name?: string;
  title?: string;
  description?: string;
  url?: string;
  externalUrl?: string;
  infoHash?: string;
  subtitles?: StremioSubtitleItem[];
  behaviorHints?: StremioBehaviorHints;
}

export interface StremioStreamsResponse {
  streams?: StremioStreamEntry[];
}

export interface RankedStremioCandidate {
  entry: StremioStreamEntry;
  url: string;
  providerLabel: string;
  headers: Record<string, string>;
  subtitles: StreamSubtitle[];
  isHls: boolean;
  isDub: boolean;
  resolution: number;
  score: number;
}

/**
 * Normalizes STREMIO_MANIFEST_URL by stripping `/manifest.json` while keeping
 * URL-encoded path segments (such as `{%22auth_token%22:...}`) intact.
 */
export function getStremioBaseUrl(rawOverride?: string | null): string | null {
  const raw = (rawOverride ?? process.env.STREMIO_MANIFEST_URL)?.trim();
  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.hostname.toLowerCase() === 'localhost') {
      parsed.hostname = '127.0.0.1';
    }
    parsed.search = '';
    parsed.hash = '';
    const cleanedPath = parsed.pathname
      .replace(/\/manifest\.json$/i, '')
      .replace(/\/+$/, '');
    parsed.pathname = cleanedPath || '/';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function buildStremioStreamUrl(
  baseUrl: string,
  kitsuId: number,
  episode: number
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `${cleanBase}/stream/series/kitsu:${kitsuId}:${episode}.json`;
}

function decodeBase64SubtitleHint(url: string): string {
  const match = url.match(/\/subs\/[^/]+\/([A-Za-z0-9_-]{16,})\//);
  if (!match) return '';
  try {
    const padded = match[1].replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

export function isThumbnailSubtitle(sub: StremioSubtitleItem): boolean {
  const fields = [sub.id, sub.lang, sub.label, sub.url].filter(Boolean).join(' ');
  if (/thumbnail|thumbnails\.vtt|sprite/i.test(fields)) {
    return true;
  }
  if (sub.url) {
    const decoded = decodeBase64SubtitleHint(sub.url);
    if (/thumbnail|thumbnails\.vtt|sprite/i.test(decoded)) {
      return true;
    }
  }
  return false;
}

function normalizeSubtitleLang(sub: StremioSubtitleItem): string {
  const rawLang = (sub.lang ?? sub.language)?.trim() || '';
  const rawLabel = sub.label?.trim() || '';
  if (
    /^(en|eng|en-us|en-gb|english)$/i.test(rawLang) ||
    /\benglish\b/i.test(rawLang) ||
    ((!rawLang || rawLang.toLowerCase() === 'unknown') && /\benglish\b/i.test(rawLabel))
  ) {
    return 'English';
  }
  if (rawLang && rawLang.toLowerCase() !== 'unknown') {
    return rawLang;
  }
  return rawLabel || 'Subtitles';
}

export function extractStremioSubtitles(
  rawSubs?: StremioSubtitleItem[]
): StreamSubtitle[] {
  if (!Array.isArray(rawSubs)) return [];

  const seenUrls = new Set<string>();
  const tracks: StreamSubtitle[] = [];

  for (let i = 0; i < rawSubs.length; i++) {
    const sub = rawSubs[i];
    const url = sub?.url?.trim();
    if (!url || !/^https?:\/\//i.test(url)) continue;
    if (seenUrls.has(url)) continue;
    if (isThumbnailSubtitle(sub)) continue;

    seenUrls.add(url);
    const cleanUrlPath = url.split('?')[0].toLowerCase();
    const isDirectVttProxy =
      sub.format === 'vtt' ||
      cleanUrlPath.endsWith('.vtt') ||
      cleanUrlPath.includes('/sub-proxy/');
    const decodedHint = isDirectVttProxy ? '' : decodeBase64SubtitleHint(url);
    let format: StreamSubtitle['format'] = isDirectVttProxy
      ? 'vtt'
      : sub.format ?? inferSubtitleFormat(url);
    if (decodedHint) {
      const hintFmt = inferSubtitleFormat(decodedHint);
      if (hintFmt !== 'vtt') {
        format = hintFmt;
      }
    }

    const normalizedLang = normalizeSubtitleLang(sub);
    tracks.push({
      id: sub.id?.trim() || `sub-${tracks.length}`,
      lang: normalizedLang,
      label: sub.label?.trim() || normalizedLang,
      url,
      format,
    });
  }

  // Sort real WebVTT / SRT-backed English tracks first ahead of ASS-backed proxy tracks
  tracks.sort((a, b) => {
    const score = (t: StreamSubtitle) => {
      let s = 0;
      let decodedUrl = t.url;
      try {
        decodedUrl = decodeURIComponent(t.url);
      } catch {
        // Keep raw URL
      }
      const hasEmbeddedAss = /\.(ass|ssa)\b/i.test(decodedUrl);
      if ((t.format === 'vtt' || !t.format) && !hasEmbeddedAss) s += 200;
      else if (t.format === 'vtt' || !t.format) s += 100;
      if (/^english\b/i.test(t.lang) || /\benglish\b/i.test(t.lang)) s += 50;
      if (/full\s*subtitles/i.test(t.lang)) s += 10;
      if (/signs\s*&\s*songs/i.test(t.lang)) s -= 15;
      return s;
    };
    return score(b) - score(a);
  });

  return tracks;
}

function parseResolutionScore(text: string): number {
  if (/\b(4k|2160p?)\b/i.test(text)) return 2160;
  if (/\b1440p?\b/i.test(text)) return 1440;
  if (/\b1080p?\b/i.test(text)) return 1080;
  if (/\b720p?\b/i.test(text)) return 720;
  if (/\b480p?\b/i.test(text)) return 480;
  if (/\b360p?\b/i.test(text)) return 360;
  if (/\bauto\b/i.test(text)) return 900;
  return 700;
}

function extractShortSourceName(entry: StremioStreamEntry): string {
  const raw = entry.name?.trim() || entry.title?.trim() || 'PenguPlay';
  const cleaned = raw
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0E\uFE0F]/gu, '')
    .replace(/\b[a-f0-9]{16,}-[a-z0-9-]+\b/gi, 'Cloudflare')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'PenguPlay';
}

function collectRequestHeaders(entry: StremioStreamEntry): Record<string, string> {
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

export function rankStremioStreams(
  rawJson: StremioStreamsResponse,
  preferDub: boolean = false
): RankedStremioCandidate[] {
  const streams = Array.isArray(rawJson?.streams) ? rawJson.streams : [];

  const buildCandidates = (allowMkvFallback: boolean): RankedStremioCandidate[] => {
    const candidates: RankedStremioCandidate[] = [];

    for (const entry of streams) {
      // 1. Ignore warning banners or notice items without a valid HTTP(S) url property
      const url = entry?.url?.trim();
      if (!url || !/^https?:\/\//i.test(url)) continue;

      const cleanPath = url.split('?')[0].toLowerCase();
      const isPlayWrapper = /\/play\//i.test(cleanPath);

      if (
        entry.infoHash &&
        !url.toLowerCase().includes('.m3u8') &&
        !cleanPath.endsWith('.mp4') &&
        !isPlayWrapper
      ) {
        continue;
      }

      const metaText = [
        entry.name ?? '',
        entry.title ?? '',
        entry.description ?? '',
        entry.behaviorHints?.filename ?? '',
        entry.behaviorHints?.bingeGroup ?? '',
      ].join(' ');

      const isMkv = /\bMKV\b/i.test(metaText) || /\.mkv(\?|$)/i.test(url);
      if (isMkv && !allowMkvFallback) continue;

      const explicitlyMp4 =
        cleanPath.endsWith('.mp4') ||
        (/\bMP4\b/i.test(metaText) &&
          !/\bHLS\b/i.test(metaText) &&
          !url.toLowerCase().includes('.m3u8'));

      // 2. Accept .m3u8, /hls/, HLS-labeled, and https://pengu.uk/play/... URLs as HLS sources
      const isHls =
        !explicitlyMp4 &&
        (url.toLowerCase().includes('.m3u8') ||
          url.toLowerCase().includes('/hls/') ||
          /\bHLS\b/i.test(metaText) ||
          isPlayWrapper);

      if (!isHls && !explicitlyMp4 && !isPlayWrapper) continue;

      const isDub =
        /\b(hard\s+dub|dub|english\s+dub)\b/i.test(metaText) ||
        /Audio:\s*English/i.test(entry.description ?? '');

      const subtitles = extractStremioSubtitles(entry.subtitles);
      const resolution = parseResolutionScore(metaText);
      const headers = collectRequestHeaders(entry);

      let score = 0;
      if (isDub === preferDub) score += 100_000;
      if (isHls) score += 10_000;
      else if (explicitlyMp4) score += 2_000;

      if (!preferDub && subtitles.length > 0) score += 2_500;
      else if (subtitles.length > 0) score += 400;

      if (!entry.behaviorHints?.notWebReady) score += 500;
      if (Object.keys(headers).length === 0) score += 200;

      score += Math.min(resolution, 2160);

      candidates.push({
        entry,
        url,
        providerLabel: extractShortSourceName(entry),
        headers,
        subtitles,
        isHls,
        isDub,
        resolution,
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates;
  };

  const primary = buildCandidates(false);
  return primary.length > 0 ? primary : buildCandidates(true);
}

export function parseStremioStreamsResponse(
  rawJson: StremioStreamsResponse,
  preferDub: boolean = false,
  options?: { kitsuId?: number; episode?: number }
): StreamResult {
  const candidates = rankStremioStreams(rawJson, preferDub);
  const best = candidates[0];
  if (!best) {
    throw new StreamResolutionError({
      message:
        'Stream providers are currently down. Please try again later or select a different episode.',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Stremio (PenguPlay)'],
      canRetrySkipFirst: false,
    });
  }

  return {
    m3u8Url: best.url,
    videoUrl: best.url,
    playUrl: best.url,
    kitsuId: options?.kitsuId,
    episode: options?.episode,
    subtitles: best.subtitles,
    headers: best.headers,
    providerId: 'stremio',
    providerName: `Stremio · ${best.providerLabel}`,
    alreadyProxied: false,
    isHls: best.isHls,
  };
}

/**
 * Resolves PenguPlay `/play/...` redirect URLs so we catch dead upstream mirrors
 * that 302-redirect to `no-streams.mp4` and return the final `.m3u8`/`.mp4` URL directly.
 */
async function verifyHlsManifestHealth(
  manifestUrl: string,
  headers: Record<string, string>,
  signal: AbortSignal
): Promise<'ok' | 'dead' | 'inconclusive'> {
  try {
    const res = await fetch(manifestUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.apple.mpegurl, application/x-mpegurl, */*',
        ...headers,
      },
      signal,
    });
    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return res.status === 429 ? 'inconclusive' : 'dead';
    }

    const body = await res.text();
    if (!/#EXTM3U/i.test(body)) {
      return 'dead';
    }

    // Media playlist already contains segments
    if (/#EXTINF:/i.test(body) && !/#EXT-X-STREAM-INF/i.test(body)) {
      return 'ok';
    }

    // Master playlist: verify first video variant and first audio rendition (if any)
    const lines = body.split(/\r?\n/).map((l) => l.trim());
    let firstVideoUri: string | null = null;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith('#EXT-X-STREAM-INF')) {
        for (let j = i + 1; j < lines.length; j++) {
          if (lines[j] && !lines[j].startsWith('#')) {
            firstVideoUri = lines[j];
            break;
          }
        }
        if (firstVideoUri) break;
      }
    }

    const audioMatch = body.match(/#EXT-X-MEDIA:TYPE=AUDIO[^\r\n]*URI="([^"]+)"/i);
    const childUrls = [firstVideoUri, audioMatch?.[1] ?? null]
      .filter((u): u is string => Boolean(u))
      .map((u) => new URL(u, manifestUrl).toString());

    if (childUrls.length === 0) {
      return 'ok';
    }

    const childStatuses = await Promise.all(
      childUrls.map(async (childUrl): Promise<'ok' | 'dead' | 'inconclusive'> => {
        try {
          const childRes = await fetch(childUrl, {
            method: 'GET',
            headers: {
              Accept: 'application/vnd.apple.mpegurl, application/x-mpegurl, */*',
              ...headers,
            },
            signal,
          });
          if (!childRes.ok) {
            void childRes.body?.cancel().catch(() => {});
            return childRes.status === 429 ? 'inconclusive' : 'dead';
          }
          const childText = await childRes.text();
          return /#EXTM3U/i.test(childText) ? 'ok' : 'dead';
        } catch {
          return 'inconclusive';
        }
      })
    );

    if (childStatuses.includes('dead')) return 'dead';
    if (childStatuses.includes('inconclusive')) return 'inconclusive';
    return 'ok';
  } catch {
    return 'inconclusive';
  }
}

type ProbeResult =
  | { status: 'ok'; finalUrl: string; isHls: boolean }
  | { status: 'fallback'; finalUrl: string; isHls: boolean }
  | { status: 'dead' };

/**
 * Resolves PenguPlay `/play/...` redirect URLs so we catch dead upstream mirrors
 * that 302-redirect to `no-streams.mp4` or serve 502 child HLS playlists.
 * Only keeps `/play/...` as `status: 'fallback'` on transient/inconclusive timeouts or 429s,
 * never on explicit 4xx/5xx dead mirror responses.
 */
async function probeAndResolvePlayUrl(
  candidate: RankedStremioCandidate,
  timeoutMs: number
): Promise<ProbeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 5_000));

  try {
    const res = await fetch(candidate.url, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        Accept: '*/*',
        ...candidate.headers,
      },
      signal: controller.signal,
    });

    let resolved: { finalUrl: string; isHls: boolean } | null = null;

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      void res.body?.cancel().catch(() => {});
      if (!location || /no-streams/i.test(location)) {
        return { status: 'dead' };
      }
      const absLocation = new URL(location, candidate.url).toString();
      const lowerLoc = absLocation.toLowerCase();
      const locIsMp4 = lowerLoc.split('?')[0].endsWith('.mp4');
      resolved = {
        finalUrl: absLocation,
        isHls: locIsMp4
          ? false
          : candidate.isHls || lowerLoc.includes('.m3u8') || lowerLoc.includes('/hls/'),
      };
    } else if (res.ok) {
      const finalUrl = res.url || candidate.url;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      void res.body?.cancel().catch(() => {});
      if (/no-streams/i.test(finalUrl)) {
        return { status: 'dead' };
      }
      const locIsMp4 =
        finalUrl.split('?')[0].toLowerCase().endsWith('.mp4') ||
        contentType.includes('video/mp4');
      resolved = {
        finalUrl,
        isHls: locIsMp4
          ? false
          : candidate.isHls ||
            finalUrl.toLowerCase().includes('.m3u8') ||
            finalUrl.toLowerCase().includes('/hls/') ||
            contentType.includes('mpegurl'),
      };
    } else {
      void res.body?.cancel().catch(() => {});
      if (res.status === 429 && /\/play\//i.test(candidate.url)) {
        return { status: 'fallback', finalUrl: candidate.url, isHls: candidate.isHls };
      }
      return { status: 'dead' };
    }

    if (resolved.isHls) {
      const health = await verifyHlsManifestHealth(
        resolved.finalUrl,
        candidate.headers,
        controller.signal
      );
      if (health === 'dead') {
        return { status: 'dead' };
      }
      if (health === 'inconclusive') {
        return /\/play\//i.test(candidate.url)
          ? { status: 'fallback', finalUrl: candidate.url, isHls: candidate.isHls }
          : { status: 'dead' };
      }
    }

    return { status: 'ok', finalUrl: resolved.finalUrl, isHls: resolved.isHls };
  } catch {
    return /\/play\//i.test(candidate.url)
      ? { status: 'fallback', finalUrl: candidate.url, isHls: candidate.isHls }
      : { status: 'dead' };
  } finally {
    clearTimeout(timer);
  }
}

const STREMIO_RESULT_CACHE_TTL_MS = 180_000;
const stremioResultCache = new Map<
  string,
  { result: StreamResult; expiresAt: number }
>();
const stremioInFlight = new Map<string, Promise<StreamResult>>();

async function fetchStremioStreamsWithRetry(
  endpoint: string,
  signal: AbortSignal,
  preferDub: boolean
): Promise<StremioStreamsResponse> {
  const maxAttempts = 3;
  let lastJson: StremioStreamsResponse = { streams: [] };

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; StremioClient/1.0)',
      },
      signal,
    });

    if (!response.ok) {
      const detail = await extractUpstreamErrorDetail(response);
      throw new StreamResolutionError({
        message: detail
          ? `Stremio addon returned HTTP ${response.status}: ${detail}`
          : `Stremio addon returned HTTP ${response.status}`,
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Stremio (PenguPlay)'],
        canRetrySkipFirst: false,
      });
    }

    lastJson = (await response.json()) as StremioStreamsResponse;
    if (rankStremioStreams(lastJson, preferDub).length > 0 || attempt === maxAttempts) {
      return lastJson;
    }

    await new Promise((resolve) => setTimeout(resolve, attempt * 800));
  }

  return lastJson;
}

export class StremioProvider implements StreamProvider {
  readonly id = 'stremio' as const;
  readonly name = 'Stremio (PenguPlay)';

  isConfigured(): boolean {
    return Boolean(getStremioBaseUrl());
  }

  async warmup(): Promise<void> {
    // PenguPlay is edge-hosted; avoid spending rate-limit budget on manifest warmup pings.
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const baseUrl = getStremioBaseUrl();
    if (!baseUrl) {
      throw new StreamResolutionError({
        message: 'STREMIO_MANIFEST_URL is not configured in .env.local/.env.',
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
        message: 'Could not map this anime to a Kitsu ID for the Stremio addon.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: [this.name],
        canRetrySkipFirst: false,
      });
    }

    const cacheKey = `${baseUrl}|${kitsuId}|${params.episode}|${params.preferDub ? 'dub' : 'sub'}|${params.skipFirst ? 'skip1' : 'first'}`;
    const cached = stremioResultCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }

    const existingFlight = stremioInFlight.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }

    const endpoint = buildStremioStreamUrl(baseUrl, kitsuId, params.episode);
    const timeoutMs = params.timeoutMs ?? 35_000;

    const task = (async (): Promise<StreamResult> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const json = await fetchStremioStreamsWithRetry(
          endpoint,
          controller.signal,
          params.preferDub
        );
        const candidates = rankStremioStreams(json, params.preferDub);
        if (candidates.length === 0) {
          throw new StreamResolutionError({
            message:
              'Stream providers are currently down. Please try again later or select a different episode.',
            code: 'NO_HLS_STREAM',
            attemptedProviders: [this.name],
            canRetrySkipFirst: false,
          });
        }

        const startIdx = params.skipFirst && candidates.length > 1 ? 1 : 0;
        const fallbackSubtitles =
          candidates.find((c) => c.isDub === params.preferDub && c.subtitles.length > 0)
            ?.subtitles ??
          candidates.find((c) => c.subtitles.length > 0)?.subtitles ??
          [];

        let playFallback: {
          candidate: RankedStremioCandidate;
          finalUrl: string;
          isHls: boolean;
        } | null = null;

        const probeSlice = candidates.slice(startIdx, startIdx + 10);
        for (const candidate of probeSlice) {
          if (controller.signal.aborted) break;
          const probed = await probeAndResolvePlayUrl(candidate, timeoutMs);
          if (probed.status === 'dead') continue;

          if (probed.status === 'fallback') {
            if (!playFallback) {
              playFallback = {
                candidate,
                finalUrl: probed.finalUrl,
                isHls: probed.isHls,
              };
            }
            continue;
          }

          const subtitles =
            candidate.subtitles.length > 0 ? candidate.subtitles : fallbackSubtitles;

          const result: StreamResult = {
            m3u8Url: probed.finalUrl,
            videoUrl: probed.finalUrl,
            playUrl: candidate.url,
            kitsuId,
            episode: params.episode,
            subtitles,
            headers: candidate.headers,
            providerId: 'stremio',
            providerName: `Stremio · ${candidate.providerLabel}`,
            alreadyProxied: false,
            isHls: probed.isHls,
          };

          stremioResultCache.set(cacheKey, {
            result,
            expiresAt: Date.now() + STREMIO_RESULT_CACHE_TTL_MS,
          });

          return result;
        }

        // Fallback to the top non-dead PenguPlay /play/ URL directly rather than rejecting it
        if (playFallback) {
          const { candidate, finalUrl, isHls } = playFallback;
          const subtitles =
            candidate.subtitles.length > 0 ? candidate.subtitles : fallbackSubtitles;
          const result: StreamResult = {
            m3u8Url: finalUrl,
            videoUrl: finalUrl,
            playUrl: candidate.url,
            kitsuId,
            episode: params.episode,
            subtitles,
            headers: candidate.headers,
            providerId: 'stremio',
            providerName: `Stremio · ${candidate.providerLabel}`,
            alreadyProxied: false,
            isHls,
          };

          stremioResultCache.set(cacheKey, {
            result,
            expiresAt: Date.now() + 60_000,
          });

          return result;
        }

        throw new StreamResolutionError({
          message:
            'Stream providers are currently down. Please try again later or select a different episode.',
          code: 'NO_HLS_STREAM',
          attemptedProviders: [this.name],
          canRetrySkipFirst: !params.skipFirst && candidates.length > 1,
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
            ? `Stremio addon timed out after ${Math.round(timeoutMs / 1000)}s.`
            : error instanceof Error
            ? error.message
            : 'Failed to reach Stremio addon.',
          code: isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR',
          attemptedProviders: [this.name],
          canRetrySkipFirst: false,
        });
      } finally {
        clearTimeout(timer);
      }
    })();

    stremioInFlight.set(cacheKey, task);
    try {
      return await task;
    } finally {
      stremioInFlight.delete(cacheKey);
    }
  }
}
