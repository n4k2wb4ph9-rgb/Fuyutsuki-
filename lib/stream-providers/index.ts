import { validateUpstreamUrl } from '../stream/proxyUtils.ts';
import { AnimeSdkProvider } from './animeSdk.ts';
import { AnipyProvider, getAnipyBaseUrl } from './anipy.ts';
import { resolveNumericAniListId } from './aniListMap.ts';
import { AnivexaProvider, getAnivexaBaseUrl } from './anivexa.ts';
import {
  getKuhiBaseUrl,
  getKuhiProvidersStatus,
  KuhiProvider,
} from './kuhi.ts';
import {
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamProviderId,
  type StreamResult,
} from './types.ts';

export * from './types.ts';
export { AnimeSdkProvider, pickBestSdkStream } from './animeSdk.ts';
export {
  KuhiProvider,
  getKuhiBaseUrl,
  getKuhiProvidersStatus,
  parseKuhiResponse,
} from './kuhi.ts';
export {
  AnivexaProvider,
  getAnivexaBaseUrl,
  extractAnivexaEpisodeList,
  parseAnivexaStreamResponse,
} from './anivexa.ts';
export {
  AnipyProvider,
  getAnipyBaseUrl,
  pickAnipySearchMatch,
  parseAnipyStreamResponse,
} from './anipy.ts';
export { resolveNumericAniListId } from './aniListMap.ts';

export const FALLBACK_HLS_URL = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

export interface ResolveStreamOptions {
  title?: string;
  tmdbId?: number;
  provider?: StreamProviderId;
  skipFirst?: boolean;
  pinnedUpstream?: string;
  timeoutMs?: number;
  providersOverride?: StreamProvider[];
  skipEmbedProbe?: boolean;
  allowEmbedFallback?: boolean;
}

export function getFallbackStream(): StreamResult {
  return {
    m3u8Url: FALLBACK_HLS_URL,
    subtitles: [],
    headers: {},
    providerId: 'fallback',
    providerName: 'Fallback HLS',
    alreadyProxied: false,
    isHls: true,
    intro: { start: 30, end: 115 },
  };
}

export function buildExternalEmbedUrl(params: {
  title?: string;
  anilistId?: number;
  tmdbId?: number;
  episode: number;
  preferDub: boolean;
}): string {
  const slug = (params.title || String(params.anilistId || 'anime'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const dubSuffix = params.preferDub ? '-dub' : '';
  const subOrDub = params.preferDub ? 'dub' : 'sub';

  const configured = process.env.EXTERNAL_EMBED_BASE_URL?.trim();
  if (configured) {
    if (
      configured.includes('{slug}') ||
      configured.includes('{anilistId}') ||
      configured.includes('{tmdbId}') ||
      configured.includes('{episode}')
    ) {
      return configured
        .replace(/\{slug\}/g, encodeURIComponent(slug))
        .replace(/\{anilistId\}/g, encodeURIComponent(String(params.anilistId ?? '')))
        .replace(/\{tmdbId\}/g, encodeURIComponent(String(params.tmdbId ?? '')))
        .replace(/\{episode\}/g, encodeURIComponent(String(params.episode)))
        .replace(/\{subOrDub\}/g, subOrDub)
        .replace(/\{dubSuffix\}/g, dubSuffix);
    }
    return `${configured.replace(/\/+$/, '')}/${slug}${dubSuffix}-episode-${params.episode}`;
  }

  if (params.anilistId) {
    return `https://megaplay.buzz/stream/ani/${params.anilistId}/${params.episode}/${subOrDub}`;
  }

  return `https://2anime.xyz/embed/${slug}${dubSuffix}-episode-${params.episode}`;
}

export function getExternalEmbedStream(params: {
  title?: string;
  anilistId?: number;
  tmdbId?: number;
  episode: number;
  preferDub: boolean;
  embedReachable?: boolean;
  embedBlockedReason?: string;
}): StreamResult {
  const embedUrl = buildExternalEmbedUrl(params);
  const isMegaPlay = embedUrl.includes('megaplay.buzz');
  return {
    m3u8Url: embedUrl,
    subtitles: [],
    headers: {},
    providerId: 'external',
    providerName: isMegaPlay ? 'MegaPlay (iFrame)' : 'External Player (iFrame)',
    alreadyProxied: true,
    isHls: false,
    isEmbed: true,
    embedReachable: params.embedReachable ?? true,
    embedBlockedReason: params.embedBlockedReason,
  };
}

export async function probeExternalEmbed(
  embedUrl: string,
  timeoutMs = 3_000
): Promise<{ reachable: boolean; reason?: string }> {
  const validated = validateUpstreamUrl(embedUrl);
  if (!validated) {
    return { reachable: false, reason: 'Invalid or disallowed embed URL.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(validated.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    });

    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return {
        reachable: false,
        reason: `External embed host returned HTTP ${res.status} and blocked inline framing.`,
      };
    }

    const xfo = res.headers.get('x-frame-options')?.toLowerCase() ?? '';
    if (xfo.includes('deny') || xfo.includes('sameorigin')) {
      void res.body?.cancel().catch(() => {});
      return {
        reachable: false,
        reason: 'External embed host forbids inline framing via X-Frame-Options.',
      };
    }

    const csp = res.headers.get('content-security-policy')?.toLowerCase() ?? '';
    if (/frame-ancestors\s+('none'|'self')/.test(csp)) {
      void res.body?.cancel().catch(() => {});
      return {
        reachable: false,
        reason: 'External embed host forbids inline framing via Content-Security-Policy.',
      };
    }

    // Read a small prefix of HTML to detect soft 410/404 error screens (e.g. MegaPlay "Error Code: 410")
    const html = (await res.text()).slice(0, 8_192);
    if (
      /<title>\s*Error\s*[-|]/i.test(html) ||
      /Error Code:\s*<span>\s*(404|410|5\d\d)/i.test(html) ||
      /We can't find the file you are looking for/i.test(html)
    ) {
      return {
        reachable: false,
        reason: 'MegaPlay reported Error 410 (episode removed or unavailable on embed host).',
      };
    }

    return { reachable: true };
  } catch {
    return {
      reachable: false,
      reason: 'External embed host did not respond in time or blocked direct server checks.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function getProviderStatuses() {
  const animeSdk = new AnimeSdkProvider();
  const kuhi = new KuhiProvider();
  const anivexa = new AnivexaProvider();
  const anipy = new AnipyProvider();
  return [
    { id: animeSdk.id, name: animeSdk.name, configured: animeSdk.isConfigured() },
    { id: kuhi.id, name: kuhi.name, configured: kuhi.isConfigured() },
    { id: anivexa.id, name: anivexa.name, configured: anivexa.isConfigured() },
    { id: anipy.id, name: anipy.name, configured: anipy.isConfigured() },
    { id: 'external' as const, name: 'MegaPlay (iFrame)', configured: true },
    { id: 'fallback' as const, name: 'Fallback HLS', configured: true },
  ];
}

export async function warmupProviders(): Promise<void> {
  const kuhi = new KuhiProvider();
  const anivexa = new AnivexaProvider();
  const anipy = new AnipyProvider();
  await Promise.allSettled([kuhi.warmup(), anivexa.warmup(), anipy.warmup()]);
}

async function pingEndpoint(url: string, timeoutMs = 3_000): Promise<{
  reachable: boolean;
  statusCode?: number;
  error?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    return { reachable: true, statusCode: res.status };
  } catch (err) {
    return {
      reachable: false,
      error: err instanceof Error ? err.message : 'Connection failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runProviderDiagnostics(options?: {
  includeExtractProbe?: boolean;
}) {
  const kuhi = new KuhiProvider();
  const anivexa = new AnivexaProvider();
  const anipy = new AnipyProvider();

  const kuhiBase = getKuhiBaseUrl();
  const anivexaBase = getAnivexaBaseUrl();
  const anipyBase = getAnipyBaseUrl();

  const [kuhiStatus, anivexaPing, anipyPing] = await Promise.all([
    getKuhiProvidersStatus(),
    anivexaBase
      ? pingEndpoint(`${anivexaBase}/health`)
      : Promise.resolve({ reachable: false, error: 'ANIVEXA_API_BASE_URL is not set.' }),
    anipyBase
      ? pingEndpoint(`${anipyBase}/anime/search?q=one+piece`)
      : Promise.resolve({ reachable: false, error: 'ANIPY_API_BASE_URL is not set.' }),
  ]);

  let extractProbes:
    | Record<string, { ok: boolean; isHls?: boolean; error?: string }>
    | undefined;

  if (options?.includeExtractProbe) {
    extractProbes = {};
    for (const p of [kuhi, anivexa, anipy]) {
      if (!p.isConfigured()) {
        extractProbes[p.id] = { ok: false, error: 'Not configured' };
        continue;
      }
      try {
        const res = await p.resolve({
          anilistId: 21,
          title: 'One Piece',
          episode: 1,
          preferDub: false,
          timeoutMs: 6_000,
        });
        extractProbes[p.id] = {
          ok: Boolean(res.m3u8Url),
          isHls: res.m3u8Url.toLowerCase().includes('.m3u8'),
        };
      } catch (err) {
        extractProbes[p.id] = {
          ok: false,
          error: err instanceof Error ? err.message : 'Extraction failed',
        };
      }
    }
  }

  return {
    kuhi: kuhiStatus,
    anivexa: {
      configured: Boolean(anivexaBase),
      ...anivexaPing,
    },
    anipy: {
      configured: Boolean(anipyBase),
      ...anipyPing,
    },
    ...(extractProbes ? { extractProbes } : {}),
  };
}

export async function resolveStream(
  anilistIdOrSlug: number | string | undefined,
  episode: number = 1,
  preferDub: boolean = false,
  options: ResolveStreamOptions = {}
): Promise<StreamResult> {
  const numericAniListId = await resolveNumericAniListId({
    anilistId: anilistIdOrSlug,
    tmdbId: options.tmdbId,
    title: options.title,
  });

  if (options.provider === 'fallback') {
    return getFallbackStream();
  }

  if (options.provider === 'external') {
    const embedUrl = buildExternalEmbedUrl({
      title: options.title,
      anilistId: numericAniListId,
      tmdbId: options.tmdbId,
      episode,
      preferDub,
    });
    const probe = options.skipEmbedProbe
      ? { reachable: true }
      : await probeExternalEmbed(embedUrl);

    return getExternalEmbedStream({
      title: options.title,
      anilistId: numericAniListId,
      tmdbId: options.tmdbId,
      episode,
      preferDub,
      embedReachable: probe.reachable,
      embedBlockedReason: probe.reason,
    });
  }

  const defaultProviders: StreamProvider[] = [
    new KuhiProvider(),
    new AnivexaProvider(),
    new AnipyProvider(),
    new AnimeSdkProvider(),
  ];

  const allProviders: StreamProvider[] = options.providersOverride ?? defaultProviders;

  let candidates: StreamProvider[];
  if (options.provider && options.provider !== 'auto') {
    candidates = allProviders.filter((p) => p.id === options.provider);
  } else {
    // In Auto mode, skip unconfigured self-hosted providers unless overrides were passed in tests
    const activePool = options.providersOverride
      ? allProviders
      : allProviders.filter((p) => p.isConfigured());
    candidates = options.skipFirst ? activePool.slice(1) : activePool;
  }

  if (candidates.length === 0) {
    throw new StreamResolutionError({
      message: 'Stream unavailable — no matching provider available.',
      code: 'UNCONFIGURED',
      attemptedProviders: [],
      canRetrySkipFirst: false,
    });
  }

  const params: ResolveStreamParams = {
    anilistId: numericAniListId,
    tmdbId: options.tmdbId,
    title: options.title,
    episode,
    preferDub,
    pinnedUpstream: options.pinnedUpstream,
    timeoutMs: options.timeoutMs,
  };

  const attemptedProviders: string[] = [];
  const details: Record<string, string> = {};
  let sawConfiguredProvider = false;
  let lastCode: StreamResolutionError['code'] = 'ALL_FAILED';

  for (const provider of candidates) {
    attemptedProviders.push(provider.id);
    if (provider.isConfigured()) {
      sawConfiguredProvider = true;
    }

    try {
      return await provider.resolve(params);
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        details[provider.id] = error.message;
        lastCode = error.code;
      } else {
        details[provider.id] =
          error instanceof Error ? error.message : 'Provider resolution failed';
      }
    }
  }

  // Option 1 safety net in Auto mode: if all direct HLS extractors fail and we have
  // an AniList ID, cascade to MegaPlay's direct AniList iframe if reachable.
  const shouldCascadeMegaPlay =
    (!options.provider || options.provider === 'auto') &&
    !options.providersOverride &&
    options.allowEmbedFallback !== false &&
    Boolean(numericAniListId);

  if (shouldCascadeMegaPlay) {
    const embedUrl = buildExternalEmbedUrl({
      title: options.title,
      anilistId: numericAniListId,
      tmdbId: options.tmdbId,
      episode,
      preferDub,
    });
    const probe = options.skipEmbedProbe
      ? { reachable: true }
      : await probeExternalEmbed(embedUrl);
    if (probe.reachable) {
      return getExternalEmbedStream({
        title: options.title,
        anilistId: numericAniListId,
        tmdbId: options.tmdbId,
        episode,
        preferDub,
        embedReachable: true,
      });
    }
  }

  const detailSummary = candidates
    .filter((p) => p.isConfigured() && details[p.id])
    .map((p) => details[p.id])
    .slice(0, 2)
    .join(' · ');

  throw new StreamResolutionError({
    message: sawConfiguredProvider
      ? detailSummary || 'Stream unavailable — try another source or open MegaPlay / Fallback HLS.'
      : 'Stream unavailable — configure KUHI_API_BASE_URL, ANIVEXA_API_BASE_URL, or ANIPY_API_BASE_URL in .env.local/.env, or use Fallback HLS / MegaPlay.',
    code: sawConfiguredProvider ? lastCode : 'UNCONFIGURED',
    attemptedProviders,
    canRetrySkipFirst: !options.skipFirst && candidates.length > 1,
    details,
  });
}
