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

/** Enabled if TORRENTIO_ENABLED=true, or if BITPLAY_URL is set (unless explicitly disabled). */
export function isTorrentioEnabled(): boolean {
  if (envFlag('TORRENTIO_ENABLED')) return true;
  const ex = (process.env.TORRENTIO_ENABLED ?? '').trim().toLowerCase();
  if (ex === '0' || ex === 'false' || ex === 'no' || ex === 'off') return false;
  return Boolean(getBitPlayBaseUrl());
}

/** Always build magnet ourselves — never trust a raw magnet from Torrentio. */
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
  // Render free tier: first request after sleep can 404/502 — retry a few times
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
          /* ignore wake errors */
        }
      }
      console.log(`[BitPlay] POST ${base}/api/v1/torrent/add (attempt ${attempt}/${maxAttempts})`);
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
        console.error('[BitPlay]', lastMsg);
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
        console.error('[BitPlay] could not add torrent:', lastMsg);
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
      console.error('[BitPlay] add network error:', lastMsg);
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
  console.log('[BitPlay] add', magnet.slice(0, 90));
  const sessionId = await bitplayAdd(base, magnet, signal);
  console.log('[BitPlay] sessionId', sessionId);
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
  console.log('[BitPlay] stream', streamUrl, picked.name);
  return { streamUrl, sessionId, fileIndex: picked.index, fileName: picked.name };
}

export class TorrentioProvider implements StreamProvider {
  readonly id = 'torrentio' as const;
  readonly name = 'Torrentio + BitPlay';

  isConfigured(): boolean {
    return isTorrentioEnabled() && Boolean(getBitPlayBaseUrl());
  }

  async warmup(): Promise<void> {
    const base = getBitPlayBaseUrl();
    if (!base) return;
    try {
      // Wake Render free-tier sleep (can take 30–60s on first hit)
      await fetch(base + '/', { method: 'GET', signal: AbortSignal.timeout(55_000) });
      console.log('[BitPlay] warmup ping ok', base);
    } catch (e) {
      console.warn('[BitPlay] warmup ping failed (will retry on play)', e);
    }
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    if (!this.isConfigured()) {
      throw new StreamResolutionError({
        message: 'Torrentio/BitPlay not configured (need BITPLAY_URL).',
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
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 90_000);

    try {
      let magnet = params.pinnedUpstream?.trim() || '';
      let infoHash = '';
      let fileIdx: number | null = null;

      if (!magnet.startsWith('magnet:')) {
        const url = `${TORRENTIO_BASE_URL}/stream/series/kitsu:${kitsuId}:${episode}.json`;
        console.log('[Torrentio] fetch', url);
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
            fileIdx?: number | null;
            name?: string;
            title?: string;
            sources?: string[];
            behaviorHints?: { filename?: string };
          }>;
        };
        const streams = (json.streams ?? []).filter((s) => {
          const h = (s.infoHash || '').trim();
          return /^[a-fA-F0-9]{40}$/.test(h) || /^[a-zA-Z2-7]{32}$/.test(h);
        });
        if (!streams.length) {
          throw new StreamResolutionError({
            message: 'Torrentio returned no streams with a valid infoHash',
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
        fileIdx =
          typeof chosen.fileIdx === 'number' && chosen.fileIdx >= 0
            ? Math.floor(chosen.fileIdx)
            : null;
        const releaseName =
          chosen.behaviorHints?.filename || chosen.title || chosen.name || infoHash;
        magnet = buildMagnetUri(infoHash, releaseName, chosen.sources);
        console.log('[Torrentio] magnet', magnet.slice(0, 100), 'fileIdx', fileIdx);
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
        infoHash: infoHash || undefined,
        fileIdx: bridged.fileIndex,
      };
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        console.error('[Torrentio/BitPlay]', error.message, error.details);
        throw error;
      }
      const aborted = error instanceof Error && error.name === 'AbortError';
      const message = aborted
        ? 'Torrentio/BitPlay timed out'
        : error instanceof Error
          ? error.message
          : 'Torrentio/BitPlay failed';
      console.error('[Torrentio/BitPlay]', message);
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
