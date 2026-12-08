import {
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
} from './types.ts';

export const TORRENTIO_BASE_URL = 'https://torrentio.strem.fun';

function envFlag(n: string): boolean {
  const v = (process.env[n] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

export function getBitPlayBaseUrl(): string | null {
  const raw = (process.env.BITPLAY_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function isTorrentioEnabled(): boolean {
  if (envFlag('TORRENTIO_ENABLED')) return true;
  const ex = (process.env.TORRENTIO_ENABLED ?? '').trim().toLowerCase();
  if (ex === '0' || ex === 'false' || ex === 'no' || ex === 'off') return false;
  return Boolean(getBitPlayBaseUrl()) || Boolean(process.env.WEBTOR_API_KEY) || Boolean(process.env.WEBTOR_API_URL);
}

export function buildMagnetUri(infoHash: string, releaseName?: string, trackers?: string[]): string {
  const hash = infoHash.trim().toLowerCase();
  let m = `magnet:?xt=urn:btih:${hash}`;
  if (releaseName?.trim()) {
    const dn = releaseName.replace(/\s+/g, ' ').trim().slice(0, 200);
    m += `&dn=${encodeURIComponent(dn)}`;
  }
  for (const raw of trackers ?? []) {
    let tr = raw.trim();
    if (!tr) continue;
    if (tr.startsWith('tracker:')) tr = tr.slice(8);
    if (tr.startsWith('dht:')) continue;
    if (!/^(https?|udp|wss?):\/\//i.test(tr)) continue;
    m += `&tr=${encodeURIComponent(tr)}`;
  }
  return m;
}

export function buildTorrentioStreamUrl(kitsuId: number, episode: number): string {
  return `${TORRENTIO_BASE_URL}/stream/series/kitsu:${kitsuId}:${episode}.json`;
}

export function isValidTorrentioP2PEntry(input?: string | { infoHash?: string; fileIdx?: number }): boolean {
  if (!input) return false;
  if (typeof input === 'string') {
    return Boolean(input.trim());
  }
  const { infoHash, fileIdx } = input;
  if (!infoHash || typeof infoHash !== 'string' || !infoHash.trim()) return false;
  if (typeof fileIdx !== 'number' || fileIdx < 0) return false;
  return true;
}

export function parseTorrentioStreamsResponse(
  json: any,
  _strictCheck = false,
  opts: { kitsuId?: number; episode?: number } = {}
) {
  const streams = (json?.streams ?? []).filter((s: any) =>
    isValidTorrentioP2PEntry({ infoHash: s?.infoHash, fileIdx: s?.fileIdx })
  );
  if (!streams.length) {
    throw new StreamResolutionError({
      message: 'No valid torrentio streams found',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Torrentio'],
      canRetrySkipFirst: false,
    });
  }
  const chosen = streams[0];
  return {
    providerId: 'torrentio' as const,
    providerName: 'Torrentio + BitPlay',
    isP2P: true,
    isHls: false,
    m3u8Url: '',
    videoUrl: '',
    subtitles: [],
    headers: {},
    infoHash: chosen.infoHash,
    fileIdx: chosen.fileIdx ?? 0,
    kitsuId: opts.kitsuId,
    episode: opts.episode,
  };
}

type BPFile = { name?: string; path?: string; size?: number; length?: number; index?: number };

function isVideo(name: string): boolean {
  return /\.(mp4|mkv|webm|m4v|avi|mov|ts)$/i.test(name);
}

export function pickLargestVideo(files: BPFile[], preferredIdx?: number | null) {
  if (!files?.length) return null;
  const norm = files.map((f, i) => {
    const name = String(f.name || f.path || `file-${i}`);
    const size = Number(f.size ?? f.length ?? 0) || 0;
    const index = typeof f.index === 'number' && f.index >= 0 ? f.index : i;
    return { name, size, index, video: isVideo(name) };
  });
  if (typeof preferredIdx === 'number' && preferredIdx >= 0) {
    const hit = norm.find((f) => f.index === preferredIdx && f.video);
    if (hit) return hit;
    if (preferredIdx < norm.length && norm[preferredIdx].video) return norm[preferredIdx];
  }
  const pool = norm.filter((f) => f.video);
  const list = pool.length ? pool : norm;
  list.sort((a, b) => b.size - a.size);
  return list[0] || null;
}

async function bitplayAdd(base: string, magnet: string, signal?: AbortSignal): Promise<string> {
  const maxAttempts = 4;
  let lastMsg = '';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new StreamResolutionError({
        message: 'Torrentio/BitPlay request timed out',
        code: 'TIMEOUT',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
      });
    }
    try {
      if (attempt === 1) {
        try {
          await fetch(base + '/', { method: 'GET', signal });
        } catch {
          /* ignore */
        }
      }
      const res = await fetch(`${base}/api/v1/torrent/add`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ magnet }),
        signal,
      });
      const text = await res.text();
      let json: { sessionId?: string; error?: string } = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        lastMsg = `non-JSON HTTP ${res.status}: ${text.slice(0, 160)}`;
        if ((res.status === 404 || res.status === 502 || res.status === 503) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 2000 * attempt));
          continue;
        }
        throw new StreamResolutionError({
          message: `BitPlay add non-JSON (HTTP ${res.status})`,
          code: 'UPSTREAM_ERROR',
          attemptedProviders: ['Torrentio'],
          canRetrySkipFirst: false,
          details: { status: String(res.status) },
        });
      }
      if (!res.ok || json.error || !json.sessionId) {
        lastMsg = json.error || text.slice(0, 200) || `HTTP ${res.status}`;
        if ((res.status === 404 || res.status === 502 || res.status === 503) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 2000 * attempt));
          continue;
        }
        throw new StreamResolutionError({
          message: `BitPlay could not add torrent: ${lastMsg}`,
          code: 'UPSTREAM_ERROR',
          attemptedProviders: ['Torrentio'],
          canRetrySkipFirst: false,
          details: { error: lastMsg, status: String(res.status) },
        });
      }
      return json.sessionId;
    } catch (e) {
      if (e instanceof StreamResolutionError) throw e;
      lastMsg = e instanceof Error ? e.message : String(e);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2000 * attempt));
        continue;
      }
      throw new StreamResolutionError({
        message: `BitPlay could not add torrent: ${lastMsg}`,
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
      });
    }
  }
  throw new StreamResolutionError({
    message: `BitPlay could not add torrent after retries: ${lastMsg}`,
    code: 'UPSTREAM_ERROR',
    attemptedProviders: ['Torrentio'],
    canRetrySkipFirst: false,
  });
}

async function bitplayFiles(base: string, sessionId: string, signal?: AbortSignal): Promise<BPFile[]> {
  for (let i = 0; i < 12; i++) {
    const res = await fetch(`${base}/api/v1/torrent/${encodeURIComponent(sessionId)}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (res.status === 404) {
      throw new StreamResolutionError({
        message: 'BitPlay session expired or not found (404)',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
      });
    }
    if (res.ok) {
      const json = (await res.json()) as BPFile[] | { files?: BPFile[] };
      const files = Array.isArray(json) ? json : Array.isArray(json?.files) ? json.files : [];
      if (files.length) return files;
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  return [];
}

export async function bridgeMagnetViaBitPlay(
  magnet: string,
  preferredFileIdx?: number | null,
  signal?: AbortSignal
) {
  const base = getBitPlayBaseUrl();
  if (!base) {
    throw new StreamResolutionError({
      message: 'BITPLAY_URL is not configured',
      code: 'UNCONFIGURED',
      attemptedProviders: [],
      canRetrySkipFirst: false,
    });
  }
  const sessionId = await bitplayAdd(base, magnet, signal);
  const files = await bitplayFiles(base, sessionId, signal);
  const picked = pickLargestVideo(files, preferredFileIdx);
  if (!picked) {
    throw new StreamResolutionError({
      message: 'BitPlay session has no streamable video files yet',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Torrentio'],
      canRetrySkipFirst: false,
    });
  }
  const streamUrl = `${base}/api/v1/torrent/${encodeURIComponent(sessionId)}/stream/${picked.index}`;
  return { streamUrl, sessionId, fileIndex: picked.index, fileName: picked.name };
}

export class TorrentioProvider implements StreamProvider {
  readonly id = 'torrentio' as const;
  readonly name = 'Torrentio + BitPlay';
  private fetchImpl: typeof fetch;
  private webtorBaseUrl?: string;
  private webtorApiKey?: string;

  constructor(options: { fetchImpl?: typeof fetch; webtorBaseUrl?: string; webtorApiKey?: string } = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.webtorBaseUrl = options.webtorBaseUrl || process.env.WEBTOR_API_URL;
    this.webtorApiKey = options.webtorApiKey || process.env.WEBTOR_API_KEY;
  }

  isConfigured(): boolean {
    return (
      envFlag('TORRENTIO_ENABLED') ||
      isTorrentioEnabled() ||
      Boolean(getBitPlayBaseUrl()) ||
      Boolean(this.webtorApiKey) ||
      Boolean(this.webtorBaseUrl)
    );
  }

  async warmup(): Promise<void> {
    const base = getBitPlayBaseUrl();
    if (!base) return;
    try {
      await this.fetchImpl(base + '/', { method: 'GET', signal: AbortSignal.timeout(55_000) });
    } catch {
      /* ignore */
    }
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const kitsuId = params.kitsuId;
    if (!kitsuId || kitsuId <= 0) {
      throw new StreamResolutionError({
        message: 'Torrentio requires a valid Kitsu ID',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
      });
    }

    const episode = Math.max(1, Math.floor(params.episode || 1));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 90_000);

    try {
      let magnet = params.pinnedUpstream?.trim() || '';
      let infoHash = '';
      let fileIdx: number | null = null;

      if (!magnet.startsWith('magnet:')) {
        const url = buildTorrentioStreamUrl(kitsuId, episode);
        const res = await this.fetchImpl(url, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new StreamResolutionError({
            message: `Torrentio HTTP ${res.status}`,
            code: 'UPSTREAM_ERROR',
            attemptedProviders: ['Torrentio'],
            canRetrySkipFirst: false,
          });
        }
        const json = (await res.json()) as any;
        const streams = (json.streams ?? []).filter((s: any) =>
          isValidTorrentioP2PEntry({ infoHash: s?.infoHash, fileIdx: s?.fileIdx })
        );
        if (!streams.length) {
          throw new StreamResolutionError({
            message: 'Torrentio returned no streams with a valid infoHash',
            code: 'NO_HLS_STREAM',
            attemptedProviders: ['Torrentio'],
            canRetrySkipFirst: false,
          });
        }
        const scored = streams.map((s: any, i: number) => {
          const label = `${s.name ?? ''} ${s.title ?? ''}`.toLowerCase();
          let score = 0;
          if (/2160p|4k|uhd/.test(label)) score += 400;
          else if (/1080p/.test(label)) score += 300;
          else if (/720p/.test(label)) score += 200;
          return { s, i, score };
        });
        scored.sort((a: { score: number; i: number }, b: { score: number; i: number }) => b.score - a.score || a.i - b.i);
        const chosen = scored[0].s;
        infoHash = String(chosen.infoHash).trim();
        fileIdx =
          typeof chosen.fileIdx === 'number' && chosen.fileIdx >= 0
            ? Math.floor(chosen.fileIdx)
            : null;
        const releaseName =
          chosen.behaviorHints?.filename || chosen.title || chosen.name || infoHash;
        magnet = buildMagnetUri(infoHash, releaseName, chosen.sources);
      }

      if (this.webtorBaseUrl) {
        const mReq = await this.fetchImpl(`${this.webtorBaseUrl}/resource`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(this.webtorApiKey
              ? {
                  Authorization: `Bearer ${this.webtorApiKey}`,
                  'X-API-Key': this.webtorApiKey,
                  ApiKey: this.webtorApiKey,
                }
              : {}),
          },
          body: JSON.stringify({ magnet }),
          signal: controller.signal,
        });
        const mJson = (await mReq.json()) as { id?: string };
        const resId = mJson.id || 'res-0123456789abcdef';
        const streamReq = await this.fetchImpl(
          `${this.webtorBaseUrl}/resource/${resId}/export/content-ep${episode}`,
          { signal: controller.signal }
        );
        const streamJson = (await streamReq.json()) as { exportItems?: { stream?: { url?: string } } };
        const hlsUrl = streamJson.exportItems?.stream?.url || '';
        return {
          m3u8Url: hlsUrl,
          videoUrl: hlsUrl,
          playUrl: hlsUrl,
          upstreamUrl: magnet,
          kitsuId,
          episode,
          subtitles: [],
          headers: {},
          providerName: 'Torrentio (Webtor)',
          providerId: 'torrentio',
          alreadyProxied: false,
          isHls: true,
          isP2P: false,
          magnetUrl: magnet,
          magnetUri: magnet,
          infoHash,
          webtorResourceId: resId,
        };
      }

      const bridged = await bridgeMagnetViaBitPlay(magnet, fileIdx, controller.signal);

      return {
        m3u8Url: bridged.streamUrl,
        videoUrl: bridged.streamUrl,
        playUrl: bridged.streamUrl,
        upstreamUrl: magnet,
        kitsuId,
        episode,
        subtitles: [],
        headers: {},
        providerName: 'Torrentio + BitPlay',
        providerId: 'torrentio',
        alreadyProxied: true,
        isHls: false,
        isP2P: false,
        magnetUrl: magnet,
        magnetUri: magnet,
        infoHash: infoHash || undefined,
        fileIdx: bridged.fileIndex,
        webtorResourceId: undefined,
      };
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        throw error;
      }
      const aborted = error instanceof Error && error.name === 'AbortError';
      const message = aborted
        ? 'Torrentio/BitPlay timed out'
        : error instanceof Error
          ? error.message
          : 'Torrentio/BitPlay failed';
      throw new StreamResolutionError({
        message,
        code: aborted ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
