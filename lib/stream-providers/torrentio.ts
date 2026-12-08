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
    console.error('[BitPlay] non-JSON add response', res.status, text.slice(0, 200));
    throw new StreamResolutionError({
      message: `BitPlay add non-JSON (HTTP ${res.status})`,
      code: 'UPSTREAM_ERROR',
      attemptedProviders: ['Torrentio'],
      canRetrySkipFirst: false,
    });
  }
  if (!res.ok || json.error || !json.sessionId) {
    const msg = json.error || text.slice(0, 200) || `HTTP ${res.status}`;
    console.error('[BitPlay] could not add torrent:', msg);
    throw new StreamResolutionError({
      message: `BitPlay could not add torrent: ${msg}`,
      code: 'UPSTREAM_ERROR',
      attemptedProviders: ['Torrentio'],
      canRetrySkipFirst: false,
      details: { error: msg },
    });
  }
  return json.sessionId;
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
