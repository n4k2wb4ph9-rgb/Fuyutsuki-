import {
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
} from './types.ts';

export const TORRENTIO_BASE_URL = 'https://torrentio.strem.fun';

export interface TorrentioStreamEntry {
  name?: string;
  title?: string;
  description?: string;
  infoHash?: string;
  fileIdx?: number;
  sources?: string[];
  url?: string;
}

export interface TorrentioStreamsResponse {
  streams?: TorrentioStreamEntry[];
}

export function isTorrentioEnabled(): boolean {
  const raw = (process.env.TORRENTIO_ENABLED ?? '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

export function buildTorrentioStreamUrl(kitsuId: number, episode: number): string {
  return `${TORRENTIO_BASE_URL}/stream/series/kitsu:${kitsuId}:${episode}.json`;
}

/** Build a magnet URI from an info hash (and optional trackers/name). */
export function buildMagnetUri(
  infoHash: string,
  options?: { displayName?: string; trackers?: string[] }
): string {
  const hash = infoHash.trim().toLowerCase();
  let magnet = `magnet:?xt=urn:btih:${hash}`;
  if (options?.displayName?.trim()) {
    magnet += `&dn=${encodeURIComponent(options.displayName.trim())}`;
  }
  for (const tr of options?.trackers ?? []) {
    const t = tr.trim();
    if (t) magnet += `&tr=${encodeURIComponent(t)}`;
  }
  return magnet;
}

export function isValidTorrentioP2PEntry(entry?: TorrentioStreamEntry | null): boolean {
  if (!entry || typeof entry !== 'object') return false;
  const hash = typeof entry.infoHash === 'string' ? entry.infoHash.trim() : '';
  // Require infoHash (40-char hex SHA-1 or 32-char base32) AND fileIdx
  const validHash =
    /^[a-fA-F0-9]{40}$/.test(hash) || /^[a-zA-Z2-7]{32}$/.test(hash);
  if (!validHash) return false;
  return typeof entry.fileIdx === 'number' && Number.isFinite(entry.fileIdx) && entry.fileIdx >= 0;
}

export function parseTorrentioStreamsResponse(
  rawJson: TorrentioStreamsResponse,
  options?: { kitsuId?: number; episode?: number }
): StreamResult {
  const streams = Array.isArray(rawJson?.streams) ? rawJson.streams : [];
  const p2pEntries = streams.filter(isValidTorrentioP2PEntry);

  if (p2pEntries.length === 0) {
    throw new StreamResolutionError({
      message: 'Torrentio returned no usable P2P streams (infoHash + fileIdx).',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Torrentio'],
      canRetrySkipFirst: false,
    });
  }

  const scored = p2pEntries.map((entry, index) => {
    const label = `${entry.name ?? ''} ${entry.title ?? ''}`.toLowerCase();
    let score = 0;
    if (/\b2160p\b|4k|uhd/.test(label)) score += 400;
    else if (/\b1080p\b/.test(label)) score += 300;
    else if (/\b720p\b/.test(label)) score += 200;
    else if (/\b480p\b/.test(label)) score += 100;
    if (/\bhevc\b|\bh\.?265\b|x265/.test(label)) score += 20;
    if (/\bbluray\b|\bremux\b/.test(label)) score += 15;
    return { entry, index, score };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const chosen = scored[0].entry;

  const infoHash = String(chosen.infoHash).trim();
  const fileIdx = Math.floor(Number(chosen.fileIdx));
  const trackers = Array.isArray(chosen.sources)
    ? chosen.sources.filter((s) => typeof s === 'string' && s.trim().length > 0)
    : [];
  const displayName = (chosen.title || chosen.name || 'anime').toString();
  const magnetUrl = buildMagnetUri(infoHash, { displayName, trackers });

  return {
    m3u8Url: magnetUrl,
    videoUrl: magnetUrl,
    playUrl: magnetUrl,
    upstreamUrl: magnetUrl,
    kitsuId: options?.kitsuId,
    episode: options?.episode,
    subtitles: [],
    headers: {},
    providerName: 'Torrentio (P2P)',
    providerId: 'torrentio',
    alreadyProxied: false,
    isHls: false,
    isP2P: true,
    magnetUrl,
    infoHash,
    fileIdx,
  };
}

export class TorrentioProvider implements StreamProvider {
  readonly id = 'torrentio' as const;
  readonly name = 'Torrentio (P2P)';

  isConfigured(): boolean {
    return isTorrentioEnabled();
  }

  async warmup(): Promise<void> {
    // no-op
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    if (!this.isConfigured()) {
      throw new StreamResolutionError({
        message: 'Torrentio is disabled. Set TORRENTIO_ENABLED=true to enable P2P fallback.',
        code: 'UNCONFIGURED',
        attemptedProviders: [],
        canRetrySkipFirst: false,
      });
    }

    const kitsuId = params.kitsuId;
    if (!kitsuId || !Number.isFinite(kitsuId) || kitsuId <= 0) {
      throw new StreamResolutionError({
        message: 'Torrentio requires a valid Kitsu ID for stream lookup.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
      });
    }

    const episode = Math.max(1, Math.floor(params.episode || 1));
    const url = buildTorrentioStreamUrl(kitsuId, episode);
    const timeoutMs = params.timeoutMs ?? 12_000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new StreamResolutionError({
          message: `Torrentio upstream returned HTTP ${res.status}`,
          code: 'UPSTREAM_ERROR',
          attemptedProviders: ['Torrentio'],
          canRetrySkipFirst: false,
          details: { status: String(res.status) },
        });
      }
      const json = (await res.json()) as TorrentioStreamsResponse;
      return parseTorrentioStreamsResponse(json, { kitsuId, episode });
    } catch (error) {
      if (error instanceof StreamResolutionError) throw error;
      const aborted = error instanceof Error && error.name === 'AbortError';
      throw new StreamResolutionError({
        message: aborted
          ? 'Torrentio request timed out'
          : error instanceof Error
            ? error.message
            : 'Torrentio request failed',
        code: aborted ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
