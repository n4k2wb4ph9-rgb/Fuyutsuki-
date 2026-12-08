import {
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
} from './types.ts';

export const TORRENTIO_BASE_URL = 'https://torrentio.strem.fun';

function flag(name: string): boolean {
  const v = (process.env[name] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

export function isTorrentioEnabled(): boolean {
  return flag('TORRENTIO_ENABLED');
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

export function buildMagnetUri(infoHash: string, dn?: string, trackers?: string[]): string {
  let m = `magnet:?xt=urn:btih:${infoHash.trim().toLowerCase()}`;
  if (dn?.trim()) m += `&dn=${encodeURIComponent(dn.trim())}`;
  for (const tr of trackers ?? []) {
    if (tr.trim()) m += `&tr=${encodeURIComponent(tr.trim())}`;
  }
  return m;
}

function isVideo(name: string): boolean {
  return /\.(mp4|mkv|webm|m4v|avi|mov|ts)$/i.test(name);
}

function safeName(name: string): string {
  const base = name.split(/[/\\]/).pop() || 'video.mp4';
  return base.replace(/[^\w.\-()+ ]+/g, '_').slice(0, 180) || 'video.mp4';
}

type BPFile = { name?: string; path?: string; size?: number; length?: number; index?: number };

function pickFile(files: BPFile[], preferred?: number) {
  const norm = files.map((f, i) => {
    const name = String(f.name || f.path || `file-${i}`);
    const size = Number(f.size ?? f.length ?? 0) || 0;
    const index = typeof f.index === 'number' && f.index >= 0 ? f.index : i;
    return { name, size, index, video: isVideo(name) };
  });
  if (typeof preferred === 'number' && preferred >= 0 && preferred < norm.length && norm[preferred].video) {
    return norm[preferred];
  }
  const pool = norm.filter((f) => f.video);
  const list = pool.length ? pool : norm;
  list.sort((a, b) => b.size - a.size);
  return list[0] || null;
}

async function bitplayBridge(magnet: string, preferredIdx?: number, signal?: AbortSignal) {
  const base = getBitPlayBaseUrl();
  if (!base) {
    throw new StreamResolutionError({
      message: 'BITPLAY_URL is not configured',
      code: 'UNCONFIGURED',
      attemptedProviders: [],
      canRetrySkipFirst: false,
    });
  }

  const addRes = await fetch(`${base}/api/v1/torrent/add`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ magnet }),
    signal,
  });
  if (!addRes.ok) {
    throw new StreamResolutionError({
      message: `BitPlay add failed (HTTP ${addRes.status})`,
      code: 'UPSTREAM_ERROR',
      attemptedProviders: ['Torrentio'],
      canRetrySkipFirst: false,
    });
  }
  const addJson = (await addRes.json()) as { sessionId?: string };
  if (!addJson.sessionId) {
    throw new StreamResolutionError({
      message: 'BitPlay did not return sessionId',
      code: 'UPSTREAM_ERROR',
      attemptedProviders: ['Torrentio'],
      canRetrySkipFirst: false,
    });
  }
  const sessionId = addJson.sessionId;

  let files: BPFile[] = [];
  for (let i = 0; i < 8; i++) {
    const listRes = await fetch(`${base}/api/v1/torrent/${encodeURIComponent(sessionId)}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (listRes.status === 404) {
      throw new StreamResolutionError({
        message: 'BitPlay session expired or not found',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
        details: { status: '404' },
      });
    }
    if (listRes.ok) {
      const json = (await listRes.json()) as BPFile[] | { files?: BPFile[] };
      files = Array.isArray(json) ? json : Array.isArray(json?.files) ? json.files : [];
      if (files.length) break;
    }
    await new Promise((r) => setTimeout(r, 700));
  }

  const picked = pickFile(files, preferredIdx);
  if (!picked) {
    throw new StreamResolutionError({
      message: 'BitPlay session has no streamable video files yet',
      code: 'NO_HLS_STREAM',
      attemptedProviders: ['Torrentio'],
      canRetrySkipFirst: false,
    });
  }

  const streamUrl = `${base}/api/v1/torrent/${encodeURIComponent(sessionId)}/stream/${picked.index}/${encodeURIComponent(safeName(picked.name))}`;
  return { streamUrl, sessionId, fileIndex: picked.index, fileName: picked.name };
}

export class TorrentioProvider implements StreamProvider {
  readonly id = 'torrentio' as const;
  readonly name = 'Torrentio + BitPlay';

  isConfigured(): boolean {
    return isTorrentioEnabled() && Boolean(getBitPlayBaseUrl());
  }

  async warmup(): Promise<void> {}

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    if (!this.isConfigured()) {
      throw new StreamResolutionError({
        message: 'Set TORRENTIO_ENABLED=true and BITPLAY_URL to use Torrentio + BitPlay.',
        code: 'UNCONFIGURED',
        attemptedProviders: [],
        canRetrySkipFirst: false,
      });
    }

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
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 25_000);

    try {
      let magnet = params.pinnedUpstream?.trim() || '';
      let infoHash = '';
      let fileIdx: number | undefined;

      if (!magnet.startsWith('magnet:')) {
        const url = `${TORRENTIO_BASE_URL}/stream/series/kitsu:${kitsuId}:${episode}.json`;
        const res = await fetch(url, {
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
        const json = (await res.json()) as {
          streams?: Array<{
            infoHash?: string;
            fileIdx?: number;
            name?: string;
            title?: string;
            sources?: string[];
          }>;
        };
        const streams = (json.streams ?? []).filter((s) => {
          const h = (s.infoHash || '').trim();
          const ok =
            /^[a-fA-F0-9]{40}$/.test(h) || /^[a-zA-Z2-7]{32}$/.test(h);
          return ok && typeof s.fileIdx === 'number' && s.fileIdx >= 0;
        });
        if (!streams.length) {
          throw new StreamResolutionError({
            message: 'Torrentio returned no usable P2P streams (infoHash + fileIdx)',
            code: 'NO_HLS_STREAM',
            attemptedProviders: ['Torrentio'],
            canRetrySkipFirst: false,
          });
        }
        const scored = streams.map((s, i) => {
          const label = `${s.name ?? ''} ${s.title ?? ''}`.toLowerCase();
          let score = 0;
          if (/2160p|4k|uhd/.test(label)) score += 400;
          else if (/1080p/.test(label)) score += 300;
          else if (/720p/.test(label)) score += 200;
          return { s, i, score };
        });
        scored.sort((a, b) => b.score - a.score || a.i - b.i);
        const chosen = scored[0].s;
        infoHash = String(chosen.infoHash).trim();
        fileIdx = Math.floor(Number(chosen.fileIdx));
        magnet = buildMagnetUri(
          infoHash,
          chosen.title || chosen.name,
          chosen.sources
        );
      }

      const bridged = await bitplayBridge(magnet, fileIdx, controller.signal);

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
        infoHash: infoHash || undefined,
        fileIdx: bridged.fileIndex,
      };
    } catch (error) {
      if (error instanceof StreamResolutionError) throw error;
      const aborted = error instanceof Error && error.name === 'AbortError';
      throw new StreamResolutionError({
        message: aborted
          ? 'Torrentio/BitPlay timed out'
          : error instanceof Error
            ? error.message
            : 'Torrentio/BitPlay failed',
        code: aborted ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio'],
        canRetrySkipFirst: false,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
