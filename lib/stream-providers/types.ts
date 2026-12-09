export type StreamProviderId = 'auto' | 'animee' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';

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

export function extractUpstreamErrorDetail(res: Response): Promise<string | null> {
  return res
    .text()
    .then((text) => {
      const trimmed = text.trim();
      if (!trimmed) return null;
      try {
        const json = JSON.parse(trimmed) as { error?: string; message?: string; detail?: string };
        return json.error || json.message || json.detail || trimmed.slice(0, 200);
      } catch {
        return trimmed.slice(0, 200);
      }
    })
    .catch(() => null);
}

export function inferSubtitleFormat(url: string): 'vtt' | 'ass' | 'ssa' | 'srt' | undefined {
  const lower = url.toLowerCase().split('?')[0];
  if (lower.endsWith('.vtt')) return 'vtt';
  if (lower.endsWith('.ass')) return 'ass';
  if (lower.endsWith('.ssa')) return 'ssa';
  if (lower.endsWith('.srt')) return 'srt';
  return undefined;
}
