import { validateUpstreamUrl } from '../stream/proxyUtils.ts';
import {
  StreamResolutionError,
  extractUpstreamErrorDetail,
  normalizeProviderBaseUrl,
} from './types.ts';

export const DEFAULT_WEBTOR_API_URL = 'https://api.webtor.io/api/v1';

const VIDEO_EXTENSION_RE = /\.(m3u8|mp4|webm|mkv|mov|avi|m4v|ts)$/i;
const IGNORED_FILE_EXTENSION_RE =
  /\.(torrent|txt|nfo|jpg|jpeg|png|webp|gif|srt|ass|ssa|vtt|sub|idx|zip|rar|7z|exe)$/i;
const IGNORED_EXPORT_URL_RE =
  /\.(torrent|txt|nfo|srt|ass|ssa|vtt|zip|tar|gz)(\?|$)/i;

export interface WebtorListItem {
  id?: string;
  content_id?: string;
  contentId?: string;
  name?: string;
  path?: string;
  pathStr?: string;
  type?: string;
  size?: number;
  index?: number;
  fileIdx?: number;
  media_format?: string;
  mediaFormat?: string;
  mime_type?: string;
  mimeType?: string;
  items?: WebtorListItem[];
  files?: WebtorListItem[];
  children?: WebtorListItem[];
}

export interface WebtorBridgeResult {
  resourceId: string;
  contentId: string;
  streamUrl: string;
  isHls: boolean;
  filename?: string;
}

export function getWebtorApiKey(): string | null {
  const key = process.env.WEBTOR_API_KEY?.trim();
  return key ? key : null;
}

export function getWebtorApiSecret(): string | null {
  const secret = process.env.WEBTOR_API_SECRET?.trim();
  return secret ? secret : null;
}

export function getWebtorBaseUrl(rawOverride?: string | null): string | null {
  const raw = rawOverride ?? process.env.WEBTOR_API_URL;
  if (!raw || !raw.trim()) {
    return DEFAULT_WEBTOR_API_URL;
  }
  const normalized = normalizeProviderBaseUrl(raw);
  if (!normalized) return null;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return normalized;
  } catch {
    return null;
  }
}

export function isWebtorConfigured(): boolean {
  return Boolean(getWebtorApiKey() || process.env.WEBTOR_API_URL?.trim());
}

export function buildWebtorHeaders(
  baseUrl: string,
  apiKey: string | null = getWebtorApiKey(),
  apiSecret: string | null = getWebtorApiSecret()
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Mozilla/5.0 (compatible; StreamBridge/1.0)',
  };

  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
    headers['X-API-Key'] = apiKey;
    try {
      const parsed = new URL(baseUrl);
      if (parsed.hostname.toLowerCase().includes('rapidapi.com')) {
        headers['X-RapidAPI-Key'] = apiKey;
        headers['X-RapidAPI-Host'] = parsed.host;
      }
    } catch {
      // Ignore host parse fallback
    }
  }

  if (apiSecret) {
    headers['X-API-Secret'] = apiSecret;
  }

  return headers;
}

export function extractInfoHashFromMagnet(magnetUri?: string | null): string | null {
  if (!magnetUri || typeof magnetUri !== 'string') return null;
  const match = magnetUri.match(/xt=urn:btih:([A-Za-z0-9]+)/i);
  return match?.[1]?.trim().toLowerCase() ?? null;
}

export function buildMagnetUri(input: {
  infoHash?: string | null;
  magnetUri?: string | null;
  url?: string | null;
  filename?: string | null;
  title?: string | null;
  sources?: string[] | null;
}): string | null {
  const directMagnet = [input.magnetUri, input.url].find(
    (candidate) =>
      typeof candidate === 'string' && candidate.trim().toLowerCase().startsWith('magnet:?')
  );
  if (directMagnet) {
    return directMagnet.trim();
  }

  const cleanHash = input.infoHash?.trim();
  if (!cleanHash || !/^[A-Za-z0-9]{16,64}$/.test(cleanHash)) {
    return null;
  }

  const parts = [`magnet:?xt=urn:btih:${cleanHash.toLowerCase()}`];

  const rawName =
    input.filename?.trim() ||
    input.title
      ?.split(/\r?\n/)[0]
      ?.replace(/[👤💾⚙️].*$/, '')
      .trim();
  if (rawName) {
    parts.push(`dn=${encodeURIComponent(rawName)}`);
  }

  const seenTrackers = new Set<string>();
  for (const rawSource of input.sources ?? []) {
    if (typeof rawSource !== 'string') continue;
    const cleaned = rawSource.replace(/^tracker:/i, '').trim();
    if (!/^(udp|https?|wss?):\/\//i.test(cleaned)) continue;
    if (seenTrackers.has(cleaned)) continue;
    seenTrackers.add(cleaned);
    parts.push(`tr=${encodeURIComponent(cleaned)}`);
    if (seenTrackers.size >= 15) break;
  }

  return parts.join('&');
}

export function validateWebtorStreamUrl(
  rawUrl: unknown,
  allowedOrigin?: string
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || /no-streams/i.test(trimmed)) return null;

  const publicUrl = validateUpstreamUrl(trimmed);
  if (publicUrl) {
    return publicUrl.toString();
  }

  if (allowedOrigin) {
    try {
      const parsed = new URL(trimmed);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        parsed.origin === allowedOrigin
      ) {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }

  return null;
}

function flattenWebtorListItems(payload: unknown): WebtorListItem[] {
  const rootNodes: unknown[] = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
    ? (() => {
        const obj = payload as Record<string, unknown>;
        if (Array.isArray(obj.items)) return obj.items;
        if (Array.isArray(obj.files)) return obj.files;
        if (Array.isArray(obj.children)) return obj.children;
        if (obj.data && typeof obj.data === 'object') {
          const nested = obj.data as Record<string, unknown>;
          if (Array.isArray(nested.items)) return nested.items;
          if (Array.isArray(nested.files)) return nested.files;
        }
        return [];
      })()
    : [];

  const flattened: WebtorListItem[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const item = node as WebtorListItem;
    const childArrays = [item.items, item.files, item.children].filter(Array.isArray);
    if (childArrays.length > 0) {
      for (const arr of childArrays) {
        for (const child of arr!) {
          visit(child);
        }
      }
    }
    const itemType = item.type?.toLowerCase() ?? '';
    const isDir = itemType === 'directory' || itemType === 'dir' || itemType === 'folder';
    const contentId = item.content_id ?? item.contentId ?? item.id;
    if (!isDir && typeof contentId === 'string' && contentId.trim()) {
      flattened.push(item);
    }
  };

  for (const node of rootNodes) {
    visit(node);
  }
  return flattened;
}

export function selectWebtorContentId(
  listPayload: unknown,
  options?: { fileIdx?: number; filename?: string }
): { contentId: string; filename?: string } | null {
  const files = flattenWebtorListItems(listPayload);
  if (files.length === 0) return null;

  const targetFilename = options?.filename?.trim().toLowerCase();
  const targetBasename = targetFilename?.split('/').pop();

  if (targetFilename) {
    const exactMatch = files.find((item) => {
      const candidate = (item.path ?? item.pathStr ?? item.name ?? '').trim().toLowerCase();
      const base = candidate.split('/').pop();
      return (
        candidate === targetFilename ||
        (Boolean(targetBasename) && (base === targetBasename || candidate.endsWith(`/${targetBasename}`)))
      );
    });
    if (exactMatch) {
      const id = (exactMatch.content_id ?? exactMatch.contentId ?? exactMatch.id)!.trim();
      return {
        contentId: id,
        filename: exactMatch.name ?? exactMatch.path ?? exactMatch.pathStr,
      };
    }
  }

  if (typeof options?.fileIdx === 'number' && options.fileIdx >= 0) {
    const explicitIdxMatch = files.find(
      (item) => item.fileIdx === options.fileIdx || item.index === options.fileIdx
    );
    if (explicitIdxMatch) {
      const id = (
        explicitIdxMatch.content_id ??
        explicitIdxMatch.contentId ??
        explicitIdxMatch.id
      )!.trim();
      return {
        contentId: id,
        filename:
          explicitIdxMatch.name ?? explicitIdxMatch.path ?? explicitIdxMatch.pathStr,
      };
    }

    const positional = files[options.fileIdx];
    if (positional) {
      const candidateName = (
        positional.name ??
        positional.path ??
        positional.pathStr ??
        ''
      ).toLowerCase();
      if (!IGNORED_FILE_EXTENSION_RE.test(candidateName)) {
        const id = (positional.content_id ?? positional.contentId ?? positional.id)!.trim();
        return {
          contentId: id,
          filename: positional.name ?? positional.path ?? positional.pathStr,
        };
      }
    }
  }

  const ranked = files
    .map((item) => {
      const label = (item.name ?? item.path ?? item.pathStr ?? '').trim();
      const lower = label.toLowerCase();
      const mime = (item.mime_type ?? item.mimeType ?? '').toLowerCase();
      const mediaFmt = (item.media_format ?? item.mediaFormat ?? '').toLowerCase();
      let score = 0;

      if (IGNORED_FILE_EXTENSION_RE.test(lower)) score -= 50_000;
      if (VIDEO_EXTENSION_RE.test(lower) || mime.startsWith('video/') || mediaFmt === 'video') {
        score += 10_000;
      }
      if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.m3u8')) {
        score += 2_000;
      }
      if (typeof item.size === 'number' && Number.isFinite(item.size) && item.size > 0) {
        score += Math.min(Math.round(item.size / (1024 * 1024)), 5_000);
      }

      return { item, label, score };
    })
    .sort((a, b) => b.score - a.score);

  const chosen = ranked[0];
  if (!chosen) return null;
  const contentId = (
    chosen.item.content_id ??
    chosen.item.contentId ??
    chosen.item.id
  )!.trim();
  return {
    contentId,
    filename: chosen.label || undefined,
  };
}

interface ExportUrlCandidate {
  url: string;
  isHls: boolean;
  exportType: string;
  score: number;
}

function inferExportIsHls(url: string, hintText: string): boolean {
  const lowerUrl = url.toLowerCase();
  const cleanPath = lowerUrl.split('?')[0];
  if (cleanPath.endsWith('.mp4') || cleanPath.endsWith('.webm') || cleanPath.endsWith('.mkv')) {
    return false;
  }
  return (
    cleanPath.endsWith('.m3u8') ||
    lowerUrl.includes('.m3u8') ||
    lowerUrl.includes('/hls/') ||
    /\b(hls|m3u8|mpegurl)\b/i.test(hintText)
  );
}

function scoreExportCandidate(
  url: string,
  hintText: string,
  isHls: boolean
): number {
  const lowerUrl = url.toLowerCase();
  const cleanPath = lowerUrl.split('?')[0];
  if (IGNORED_EXPORT_URL_RE.test(lowerUrl) || /\bsubtitle\b/i.test(hintText)) {
    return -10_000;
  }

  let score = 0;
  if (isHls) {
    score += 10_000;
  } else if (cleanPath.endsWith('.mp4') || cleanPath.endsWith('.webm')) {
    score += 7_000;
  } else if (/\bstream\b/i.test(hintText)) {
    score += 6_000;
  } else if (/\bdownload\b/i.test(hintText)) {
    score += 4_000;
  } else {
    score += 2_000;
  }

  if (cleanPath.endsWith('.mkv') || cleanPath.endsWith('.avi')) {
    score -= 2_500;
  }

  return score;
}

export function extractWebtorExportStream(
  exportPayload: unknown,
  allowedOrigin?: string
): { url: string; isHls: boolean; exportType: string } | null {
  const candidates: ExportUrlCandidate[] = [];

  const addCandidate = (rawUrl: unknown, hint: string) => {
    const validated = validateWebtorStreamUrl(rawUrl, allowedOrigin);
    if (!validated) return;
    const isHls = inferExportIsHls(validated, hint);
    const score = scoreExportCandidate(validated, hint, isHls);
    if (score <= 0) return;
    candidates.push({
      url: validated,
      isHls,
      exportType: hint || (isHls ? 'hls' : 'stream'),
      score,
    });
  };

  const inspectNode = (node: unknown, pathHint: string) => {
    if (!node) return;
    if (typeof node === 'string') {
      addCandidate(node, pathHint);
      return;
    }
    if (Array.isArray(node)) {
      for (const entry of node) {
        inspectNode(entry, pathHint);
      }
      return;
    }
    if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      const ownHint = [
        pathHint,
        typeof obj.type === 'string' ? obj.type : '',
        typeof obj.tag === 'string' ? obj.tag : '',
        typeof obj.format === 'string' ? obj.format : '',
        typeof obj.name === 'string' ? obj.name : '',
        typeof obj.mime_type === 'string' ? obj.mime_type : '',
        typeof obj.mimeType === 'string' ? obj.mimeType : '',
      ]
        .filter(Boolean)
        .join(' ');

      if (typeof obj.url === 'string') {
        addCandidate(obj.url, ownHint);
      }
      if (typeof obj.hlsUrl === 'string') {
        addCandidate(obj.hlsUrl, `${ownHint} hls`.trim());
      }
      if (typeof obj.streamUrl === 'string') {
        addCandidate(obj.streamUrl, `${ownHint} stream`.trim());
      }
      if (typeof obj.downloadUrl === 'string') {
        addCandidate(obj.downloadUrl, `${ownHint} download`.trim());
      }

      for (const [key, val] of Object.entries(obj)) {
        if (
          key === 'url' ||
          key === 'hlsUrl' ||
          key === 'streamUrl' ||
          key === 'downloadUrl'
        ) {
          continue;
        }
        if (val && (typeof val === 'object' || typeof val === 'string')) {
          const nextHint =
            key === 'exportItems' || key === 'items' || key === 'exports' || key === 'data'
              ? pathHint
              : [pathHint, key].filter(Boolean).join(' ');
          inspectNode(val, nextHint);
        }
      }
    }
  };

  inspectNode(exportPayload, '');
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  return {
    url: best.url,
    isHls: best.isHls,
    exportType: best.exportType,
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Aborted'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function bridgeMagnetWithWebtor(params: {
  magnetUri: string;
  infoHash?: string;
  fileIdx?: number;
  filename?: string;
  timeoutMs?: number;
  baseUrl?: string;
  apiKey?: string | null;
  apiSecret?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<WebtorBridgeResult> {
  const baseUrl = getWebtorBaseUrl(params.baseUrl);
  if (!baseUrl) {
    throw new StreamResolutionError({
      message: 'WEBTOR_API_URL is invalid.',
      code: 'UNCONFIGURED',
      attemptedProviders: ['Torrentio (Webtor)'],
      canRetrySkipFirst: false,
    });
  }

  let allowedOrigin: string | undefined;
  try {
    allowedOrigin = new URL(baseUrl).origin;
  } catch {
    allowedOrigin = undefined;
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const headers = buildWebtorHeaders(
    baseUrl,
    params.apiKey !== undefined ? params.apiKey : getWebtorApiKey(),
    params.apiSecret !== undefined ? params.apiSecret : getWebtorApiSecret()
  );

  const timeoutMs = Math.min(params.timeoutMs ?? 24_000, 30_000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Step 1: Create Webtor resource from magnet URI
    const createRes = await fetchFn(`${baseUrl}/resource`, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ magnet: params.magnetUri }),
      signal: controller.signal,
    });

    if (!createRes.ok) {
      const detail = await extractUpstreamErrorDetail(createRes);
      throw new StreamResolutionError({
        message: detail
          ? `Webtor resource creation failed (HTTP ${createRes.status}): ${detail}`
          : `Webtor resource creation failed (HTTP ${createRes.status}).`,
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio (Webtor)'],
        canRetrySkipFirst: false,
      });
    }

    const createJson = (await createRes.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const nestedData =
      createJson.data && typeof createJson.data === 'object'
        ? (createJson.data as Record<string, unknown>)
        : undefined;
    const rawResourceId =
      createJson.id ??
      createJson.resource_id ??
      createJson.resourceId ??
      createJson.infoHash ??
      nestedData?.id ??
      nestedData?.resource_id ??
      params.infoHash ??
      extractInfoHashFromMagnet(params.magnetUri);

    const resourceId = typeof rawResourceId === 'string' ? rawResourceId.trim() : '';
    if (!resourceId) {
      throw new StreamResolutionError({
        message: 'Webtor did not return a valid resource ID.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio (Webtor)'],
        canRetrySkipFirst: false,
      });
    }

    // Step 2: List files inside the resource to resolve content_id (short retry while metadata initializes)
    const hasInlineList =
      Array.isArray(createJson.items) ||
      Array.isArray(createJson.files) ||
      (nestedData &&
        (Array.isArray(nestedData.items) || Array.isArray(nestedData.files)));
    let selectedFile = hasInlineList
      ? selectWebtorContentId(createJson, {
          fileIdx: params.fileIdx,
          filename: params.filename,
        })
      : null;

    if (!selectedFile) {
      const listUrl = `${baseUrl}/resource/${encodeURIComponent(resourceId)}/list`;
      let lastListStatus = 0;

      for (let attempt = 0; attempt < 3; attempt++) {
        const listRes = await fetchFn(listUrl, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });

        lastListStatus = listRes.status;
        if (listRes.ok) {
          const listJson = await listRes.json().catch(() => null);
          selectedFile = selectWebtorContentId(listJson, {
            fileIdx: params.fileIdx,
            filename: params.filename,
          });
          if (selectedFile) break;
        } else if (listRes.status !== 202 && listRes.status !== 404) {
          const detail = await extractUpstreamErrorDetail(listRes);
          throw new StreamResolutionError({
            message: detail
              ? `Webtor file listing failed (HTTP ${listRes.status}): ${detail}`
              : `Webtor file listing failed (HTTP ${listRes.status}).`,
            code: 'UPSTREAM_ERROR',
            attemptedProviders: ['Torrentio (Webtor)'],
            canRetrySkipFirst: false,
          });
        }

        if (attempt < 2) {
          await sleep(750, controller.signal);
        }
      }

      if (!selectedFile) {
        throw new StreamResolutionError({
          message:
            lastListStatus >= 400
              ? `Webtor file listing failed (HTTP ${lastListStatus}).`
              : 'Webtor found no playable video files inside this torrent.',
          code: 'NO_HLS_STREAM',
          attemptedProviders: ['Torrentio (Webtor)'],
          canRetrySkipFirst: false,
        });
      }
    }

    // Step 3: Export direct HTTP / HLS stream URL for the selected content_id
    const exportUrl = `${baseUrl}/resource/${encodeURIComponent(
      resourceId
    )}/export/${encodeURIComponent(selectedFile.contentId)}`;

    const exportRes = await fetchFn(exportUrl, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    if (!exportRes.ok) {
      const detail = await extractUpstreamErrorDetail(exportRes);
      throw new StreamResolutionError({
        message: detail
          ? `Webtor export failed (HTTP ${exportRes.status}): ${detail}`
          : `Webtor export failed (HTTP ${exportRes.status}).`,
        code: 'UPSTREAM_ERROR',
        attemptedProviders: ['Torrentio (Webtor)'],
        canRetrySkipFirst: false,
      });
    }

    const exportJson = await exportRes.json().catch(() => null);
    const exported = extractWebtorExportStream(exportJson, allowedOrigin);

    if (!exported) {
      throw new StreamResolutionError({
        message: 'Webtor export did not return a playable HTTP stream URL.',
        code: 'NO_HLS_STREAM',
        attemptedProviders: ['Torrentio (Webtor)'],
        canRetrySkipFirst: false,
      });
    }

    return {
      resourceId,
      contentId: selectedFile.contentId,
      streamUrl: exported.url,
      isHls: exported.isHls,
      filename: selectedFile.filename ?? params.filename,
    };
  } catch (error) {
    if (error instanceof StreamResolutionError) {
      throw error;
    }
    const isTimeout =
      error instanceof Error &&
      (error.name === 'AbortError' || error.message.toLowerCase().includes('abort'));
    throw new StreamResolutionError({
      message: isTimeout
        ? `Webtor stream bridge timed out after ${Math.round(timeoutMs / 1000)}s.`
        : error instanceof Error
        ? error.message
        : 'Failed to bridge magnet stream via Webtor.',
      code: isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR',
      attemptedProviders: ['Torrentio (Webtor)'],
      canRetrySkipFirst: false,
    });
  } finally {
    clearTimeout(timer);
  }
}
