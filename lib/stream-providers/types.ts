export type StreamProviderId =
  | 'auto'
  | 'anikoto'
  | 'animee'
  | 'acuanime'
  | 'stremio'
  | 'torrentio'
  | 'fallback';

export interface StreamSubtitle {
  id?: string;
  lang: string;
  url: string;
  label?: string;
  format?: 'vtt' | 'ass' | 'ssa' | 'srt';
}

export interface StreamResult {
  m3u8Url: string;
  videoUrl?: string;
  playUrl?: string;
  upstreamUrl?: string;
  kitsuId?: number;
  episode?: number;
  subtitles: StreamSubtitle[];
  headers: Record<string, string>;
  providerName: string;
  providerId: Exclude<StreamProviderId, 'auto'>;
  alreadyProxied?: boolean;
  isHls?: boolean;
  intro?: { start: number; end: number };
  isP2P?: boolean;
  magnetUrl?: string;
  infoHash?: string;
  fileIdx?: number;
  webtorResourceId?: string;
}

export interface ResolveStreamParams {
  kitsuId?: number;
  anilistId?: number;
  tmdbId?: number;
  title?: string;
  episode: number;
  preferDub: boolean;
  skipFirst?: boolean;
  pinnedUpstream?: string;
  timeoutMs?: number;
}

export interface StreamProvider {
  readonly id: Exclude<StreamProviderId, 'auto' | 'fallback'>;
  readonly name: string;
  isConfigured(): boolean;
  warmup(): Promise<void>;
  resolve(params: ResolveStreamParams): Promise<StreamResult>;
}

export type StreamErrorCode =
  | 'UNCONFIGURED'
  | 'TIMEOUT'
  | 'NO_HLS_STREAM'
  | 'UPSTREAM_ERROR'
  | 'ALL_FAILED';

export class StreamResolutionError extends Error {
  readonly code: StreamErrorCode;
  readonly attemptedProviders: string[];
  readonly canRetrySkipFirst: boolean;
  readonly details: Record<string, string>;

  constructor(options: {
    message: string;
    code: StreamErrorCode;
    attemptedProviders: string[];
    canRetrySkipFirst?: boolean;
    details?: Record<string, string>;
  }) {
    super(options.message);
    this.name = 'StreamResolutionError';
    this.code = options.code;
    this.attemptedProviders = options.attemptedProviders;
    this.canRetrySkipFirst = options.canRetrySkipFirst ?? true;
    this.details = options.details ?? {};
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      attemptedProviders: this.attemptedProviders,
      canRetrySkipFirst: this.canRetrySkipFirst,
      details: this.details,
    };
  }
}

export function inferSubtitleFormat(url: string): StreamSubtitle['format'] {
  const lower = url.toLowerCase().split('?')[0];
  if (lower.endsWith('.vtt')) return 'vtt';
  if (lower.endsWith('.ass')) return 'ass';
  if (lower.endsWith('.ssa')) return 'ssa';
  if (lower.endsWith('.srt')) return 'srt';
  return undefined;
}

export function normalizeProviderBaseUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.hostname.toLowerCase() === 'localhost') {
      parsed.hostname = '127.0.0.1';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

export async function extractUpstreamErrorDetail(
  response: Response
): Promise<string | null> {
  try {
    const text = (await response.text()).trim();
    if (!text) return null;
    if (text.startsWith('<') || /<!doctype html/i.test(text)) {
      return null;
    }
    try {
      const json = JSON.parse(text) as {
        detail?: unknown;
        error?: unknown;
        message?: unknown;
      };
      const candidate = json.detail ?? json.error ?? json.message;
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim().slice(0, 220);
      }
    } catch {
      // Plain text error body
    }
    return text.slice(0, 220);
  } catch {
    return null;
  }
}
