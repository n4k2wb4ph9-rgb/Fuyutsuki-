import { resolveNumericAniListId } from './aniListMap.ts';
import { AnikotoProvider } from './anikoto.ts';
import { AcuAnimeProvider } from './acuanime.ts';
import { AnimeeProvider } from './animee.ts';
import { resolveKitsuId } from './kitsuMap.ts';
import {
  StremioProvider,
  getStremioBaseUrl,
} from './stremio.ts';
import { TorrentioProvider, isTorrentioEnabled } from './torrentio.ts';
import {
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamProviderId,
  type StreamResult,
} from './types.ts';

export * from './types.ts';
export * from './anikoto.ts';
export * from './acuanime.ts';
export * from './animee.ts';
export * from './stremio.ts';
export * from './torrentio.ts';
export {
  isWebtorConfigured,
  extractInfoHashFromMagnet,
} from './webtor.ts';
export { resolveNumericAniListId } from './aniListMap.ts';
export { resolveKitsuId } from './kitsuMap.ts';

export const FALLBACK_HLS_URL = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

export interface ResolveStreamOptions {
  kitsuId?: number;
  title?: string;
  tmdbId?: number;
  provider?: StreamProviderId;
  skipFirst?: boolean;
  pinnedUpstream?: string;
  timeoutMs?: number;
  providersOverride?: StreamProvider[];
}

export function getFallbackStream(): StreamResult {
  return {
    m3u8Url: FALLBACK_HLS_URL,
    videoUrl: FALLBACK_HLS_URL,
    subtitles: [],
    headers: {},
    providerId: 'fallback',
    providerName: 'Fallback HLS',
    alreadyProxied: false,
    isHls: true,
    intro: { start: 30, end: 115 },
  };
}

export function getProviderStatuses() {
  const anikoto = new AnikotoProvider();
  const animee = new AnimeeProvider();
  const acuanime = new AcuAnimeProvider();
  const stremio = new StremioProvider();
  const torrentio = new TorrentioProvider();
  return [
    { id: anikoto.id, name: anikoto.name, configured: anikoto.isConfigured() },
    { id: animee.id, name: animee.name, configured: animee.isConfigured() },
    { id: acuanime.id, name: acuanime.name, configured: acuanime.isConfigured() },
    { id: stremio.id, name: stremio.name, configured: stremio.isConfigured() },
    { id: torrentio.id, name: torrentio.name, configured: torrentio.isConfigured() },
    { id: 'fallback' as const, name: 'Fallback HLS', configured: true },
  ];
}

export async function warmupProviders(): Promise<void> {
  const anikoto = new AnikotoProvider();
  const animee = new AnimeeProvider();
  const acuanime = new AcuAnimeProvider();
  const stremio = new StremioProvider();
  const torrentio = new TorrentioProvider();
  await Promise.allSettled([
    anikoto.warmup(),
    animee.warmup(),
    acuanime.warmup(),
    stremio.warmup(),
    torrentio.warmup(),
  ]);
}

export async function runProviderDiagnostics() {
  const baseUrl = getStremioBaseUrl();
  let acuReachable = false;
  try {
    const acuRes = await fetch('https://acuanime.pages.dev/manifest.json', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5_000),
    });
    acuReachable = acuRes.ok;
  } catch {
    acuReachable = false;
  }

  if (!baseUrl) {
    return {
      acuanime: { configured: true, reachable: acuReachable },
      stremio: {
        configured: false,
        reachable: false,
        error: 'STREMIO_MANIFEST_URL is not set.',
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const res = await fetch(`${baseUrl}/manifest.json`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    return {
      acuanime: { configured: true, reachable: acuReachable },
      stremio: {
        configured: true,
        reachable: res.ok,
        statusCode: res.status,
      },
    };
  } catch (err) {
    return {
      acuanime: { configured: true, reachable: acuReachable },
      stremio: {
        configured: true,
        reachable: false,
        error: err instanceof Error ? err.message : 'Connection failed',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveStream(
  anilistIdOrSlug: number | string | undefined,
  episode: number = 1,
  preferDub: boolean = false,
  options: ResolveStreamOptions = {}
): Promise<StreamResult> {
  if (options.provider === 'fallback') {
    return getFallbackStream();
  }

  const numericAniListId = await resolveNumericAniListId({
    anilistId: anilistIdOrSlug,
    tmdbId: options.tmdbId,
    title: options.title,
  });

  const kitsuId = await resolveKitsuId({
    kitsuId: options.kitsuId,
    anilistId: numericAniListId ?? anilistIdOrSlug,
    title: options.title,
  });

  // Prefer providers that currently return playable HLS.
  // Live probes (2026-12): PenguPlay/Stremio works; Anikoto/Animee/AcuAnime often 404/empty;
  // Torrentio needs BitPlay/Webtor bridge for browser playback.
  const defaultProviders: StreamProvider[] = [
    new StremioProvider(),
    new AnikotoProvider(),
    new AnimeeProvider(),
    new AcuAnimeProvider(),
    ...(isTorrentioEnabled() ? [new TorrentioProvider()] : []),
  ];
  const allProviders = options.providersOverride ?? defaultProviders;

  const candidates =
    options.provider && options.provider !== 'auto'
      ? allProviders.filter((p) => p.id === options.provider)
      : allProviders.filter((p) => p.isConfigured() || Boolean(options.providersOverride));

  if (candidates.length === 0) {
    throw new StreamResolutionError({
      message: 'Stream unavailable — configure STREMIO_MANIFEST_URL in .env.local/.env.',
      code: 'UNCONFIGURED',
      attemptedProviders: [],
      canRetrySkipFirst: false,
    });
  }

  const params: ResolveStreamParams = {
    kitsuId,
    anilistId: numericAniListId,
    tmdbId: options.tmdbId,
    title: options.title,
    episode,
    preferDub,
    skipFirst: options.skipFirst,
    pinnedUpstream: options.pinnedUpstream,
    timeoutMs: options.timeoutMs,
  };

  const attemptedProviders: string[] = [];
  const details: Record<string, string> = {};
  let lastError: StreamResolutionError | null = null;

  const ordered =
    params.skipFirst && candidates.length > 1 ? candidates.slice(1) : candidates;

  // Keep total wait reasonable across the chain (Render free-tier cold starts).
  const chainBudgetMs = Math.min(params.timeoutMs ?? 45_000, 55_000);
  const startedAt = Date.now();
  const providerCount = Math.max(ordered.length, 1);

  for (const provider of ordered) {
    const elapsed = Date.now() - startedAt;
    const remaining = chainBudgetMs - elapsed;
    if (remaining < 2_500) {
      details[provider.id] = 'Skipped — chain time budget exhausted';
      break;
    }
    const perProviderTimeout = Math.min(
      Math.max(3_500, Math.floor(remaining / Math.max(providerCount - attemptedProviders.length, 1))),
      provider.id === 'stremio'
        ? 22_000
        : provider.id === 'torrentio'
          ? 25_000
          : provider.id === 'anikoto'
            ? 14_000
            : 7_000
    );
    attemptedProviders.push(provider.id);
    try {
      console.log('[resolveStream] trying', provider.id, provider.name, 'timeout', perProviderTimeout);
      const result = await provider.resolve({ ...params, timeoutMs: perProviderTimeout });
      console.log('[resolveStream] success', provider.id, result.providerName);
      return result;
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        lastError = error;
        details[provider.id] = error.message;
      } else {
        details[provider.id] =
          error instanceof Error ? error.message : 'Provider resolution failed';
        console.warn('[resolveStream] failed', provider.id, details[provider.id]);
      }
    }
  }

  // Auto mode: never leave the player empty — deliver demo HLS so UI still works.
  // Explicit provider selection still surfaces the error so the user can switch source.
  const tried = attemptedProviders.join(' → ') || 'none';
  const detailBits = Object.entries(details)
    .map(([id, msg]) => `${id}: ${msg}`)
    .join(' | ');

  if (!options.provider || options.provider === 'auto') {
    console.warn('[resolveStream] all providers failed; using fallback HLS', tried, detailBits);
    const fallback = getFallbackStream();
    return {
      ...fallback,
      providerName: `Fallback HLS (after ${tried})`,
    };
  }

  throw new StreamResolutionError({
    message:
      lastError?.message ||
      `Stream providers are currently down (tried ${tried}). Try another source.`,
    code: lastError?.code ?? 'ALL_FAILED',
    attemptedProviders,
    canRetrySkipFirst:
      lastError?.canRetrySkipFirst ??
      (attemptedProviders.length > 0 && !params.skipFirst),
    details: {
      ...details,
      chain: tried,
      summary: detailBits.slice(0, 500),
    },
  });
}
