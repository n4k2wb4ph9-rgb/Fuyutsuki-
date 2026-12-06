import {
  AllmangaProvider,
  AnikotoProvider,
  AnimeParadiseProvider,
  bestSimilarity,
  HttpClient,
  type BaseProvider,
  type IContentUnit,
  type IVideoPayload,
} from 'anime-sdk';
import {
  inferSubtitleFormat,
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
  type StreamSubtitle,
} from './types.ts';

const DEFAULT_TIMEOUT_MS = 14_000;
const UNIT_CACHE_TTL_MS = 15 * 60 * 1000;

interface CachedUnitsEntry {
  units: IContentUnit[];
  matchedTitle: string;
  expiresAt: number;
}

const unitCache = new Map<string, CachedUnitsEntry>();

function getSharedHttpClient(): HttpClient {
  return new HttpClient({ timeoutMs: 8_000 });
}

async function fetchTitleFromAniList(
  anilistId: number,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        query:
          'query ($id: Int) { Media(id: $id, type: ANIME) { title { english romaji } } }',
        variables: { id: anilistId },
      }),
      signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { Media?: { title?: { english?: string | null; romaji?: string | null } } };
    };
    const t = json.data?.Media?.title;
    return t?.english?.trim() || t?.romaji?.trim() || null;
  } catch {
    return null;
  }
}

export function pickBestSdkStream(
  streams: IVideoPayload[],
  preferDub: boolean
): IVideoPayload | null {
  if (!Array.isArray(streams) || streams.length === 0) return null;
  const wantedLang = preferDub ? 'dub' : 'sub';

  const hlsStreams = streams.filter(
    (s) =>
      Boolean(s.sourceUrl) &&
      (s.isHLS || s.sourceUrl.toLowerCase().includes('.m3u8'))
  );
  const pool = hlsStreams.length > 0 ? hlsStreams : streams.filter((s) => Boolean(s.sourceUrl));
  if (pool.length === 0) return null;

  const langMatched = pool.filter(
    (s) => !s.language || s.language.toLowerCase() === wantedLang
  );
  const candidates = langMatched.length > 0 ? langMatched : pool;

  const qualityWeight = (q: string) => {
    if (q === '1080p') return 1080;
    if (q === '720p') return 720;
    if (q === '480p') return 480;
    if (q === '360p') return 360;
    return 900; // 'auto' master playlist preferred over low SD
  };

  return [...candidates].sort(
    (a, b) => qualityWeight(b.quality) - qualityWeight(a.quality)
  )[0];
}

async function verifyStreamReachable(
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_500);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        ...headers,
        Range: 'bytes=0-1024',
      },
      signal: controller.signal,
    });
    // Cancel body immediately after checking status
    void res.body?.cancel().catch(() => {});
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export class AnimeSdkProvider implements StreamProvider {
  readonly id = 'animesdk' as const;
  readonly name = 'AnimeSDK (AnimeParadise / Anikoto)';

  isConfigured(): boolean {
    return true;
  }

  async warmup(): Promise<void> {
    // Runs directly in-process via anime-sdk; no external server wake-up needed.
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      let searchTitle = params.title?.trim();
      if (!searchTitle && params.anilistId) {
        searchTitle =
          (await fetchTitleFromAniList(params.anilistId, controller.signal)) ?? undefined;
      }

      if (!searchTitle) {
        throw new StreamResolutionError({
          message: 'Anime title is required for AnimeSDK stream resolution.',
          code: 'UPSTREAM_ERROR',
          attemptedProviders: ['AnimeSDK'],
        });
      }

      const http = getSharedHttpClient();
      const allSdkProviders: Array<{
        key: string;
        label: string;
        instance: BaseProvider;
      }> = [
        { key: 'animeparadise', label: 'AnimeParadise', instance: new AnimeParadiseProvider(http) },
        { key: 'anikoto', label: 'Anikoto', instance: new AnikotoProvider(http) },
        { key: 'allmanga', label: 'Allmanga', instance: new AllmangaProvider(http) },
      ];

      const pinned = params.pinnedUpstream?.trim().toLowerCase();
      const sdkProviders = pinned
        ? allSdkProviders.filter((p) => p.key === pinned)
        : allSdkProviders;

      const wantedLang = params.preferDub ? 'dub' : 'sub';
      const errors: string[] = [];

      for (const sdkProv of sdkProviders) {
        if (controller.signal.aborted) break;
        try {
          const cacheKey = `${sdkProv.key}:${searchTitle.toLowerCase()}`;
          let cached = unitCache.get(cacheKey);
          if (cached && cached.expiresAt <= Date.now()) {
            unitCache.delete(cacheKey);
            cached = undefined;
          }

          let units: IContentUnit[];
          if (cached) {
            units = cached.units;
          } else {
            const results = await sdkProv.instance.search(searchTitle, {
              signal: controller.signal,
            });
            if (!results || results.length === 0) {
              errors.push(`${sdkProv.label}: no search match`);
              continue;
            }

            const ranked = results
              .map((item) => ({
                item,
                score: bestSimilarity(searchTitle, [item.title]),
              }))
              .sort((a, b) => b.score - a.score);

            const best = ranked[0];
            if (!best || best.score < 0.35) {
              errors.push(`${sdkProv.label}: low title similarity`);
              continue;
            }

            units = await sdkProv.instance.fetchContentUnits(best.item.id, {
              signal: controller.signal,
            });
            if (!units || units.length === 0) {
              errors.push(`${sdkProv.label}: empty episode list`);
              continue;
            }

            unitCache.set(cacheKey, {
              units,
              matchedTitle: best.item.title,
              expiresAt: Date.now() + UNIT_CACHE_TTL_MS,
            });
          }

          const unit =
            units.find((u) => u.number === params.episode) ??
            units[params.episode - 1] ??
            units[0];

          if (!unit) {
            errors.push(`${sdkProv.label}: episode ${params.episode} missing`);
            continue;
          }

          const mediaStream = await sdkProv.instance.resolveStream(
            unit.id,
            wantedLang,
            { signal: controller.signal }
          );

          if (mediaStream.type !== 'video' || mediaStream.streams.length === 0) {
            errors.push(`${sdkProv.label}: no video streams`);
            continue;
          }

          const picked = pickBestSdkStream(mediaStream.streams, params.preferDub);
          if (!picked?.sourceUrl) {
            errors.push(`${sdkProv.label}: no playable stream URL`);
            continue;
          }

          const headers: Record<string, string> = {};
          if (picked.headers) {
            for (const [k, v] of Object.entries(picked.headers)) {
              if (typeof v === 'string' && v.trim()) {
                headers[k] = v.trim();
              }
            }
          }

          const isHls =
            picked.isHLS || picked.sourceUrl.toLowerCase().includes('.m3u8');

          // Confirm upstream manifest isn't a dead cached CDN URL (e.g. HTTP 404)
          const alive = await verifyStreamReachable(
            picked.sourceUrl,
            headers,
            controller.signal
          );
          if (!alive) {
            errors.push(`${sdkProv.label}: stream URL returned non-200 status`);
            continue;
          }

          const subtitles: StreamSubtitle[] = (picked.subtitles ?? [])
            .filter(
              (sub) =>
                Boolean(sub.url) &&
                (sub.label || sub.language || '').toLowerCase() !== 'thumbnails'
            )
            .map((sub) => ({
              lang: sub.label || sub.language || 'English',
              url: sub.url,
              format: sub.format ?? inferSubtitleFormat(sub.url),
            }));

          return {
            m3u8Url: picked.sourceUrl,
            subtitles,
            headers,
            providerId: 'animesdk',
            providerName: `AnimeSDK (${sdkProv.label})`,
            alreadyProxied: false,
            isHls,
          };
        } catch (err) {
          errors.push(
            `${sdkProv.label}: ${err instanceof Error ? err.message : 'failed'}`
          );
        }
      }

      throw new StreamResolutionError({
        message:
          errors.length > 0
            ? errors.join(' · ')
            : 'AnimeSDK providers returned no playable stream.',
        code: 'NO_HLS_STREAM',
        attemptedProviders: ['AnimeSDK'],
      });
    } catch (error) {
      if (error instanceof StreamResolutionError) {
        throw error;
      }
      const isAbort = error instanceof Error && error.name === 'AbortError';
      throw new StreamResolutionError({
        message: isAbort
          ? `AnimeSDK timed out after ${timeoutMs}ms`
          : error instanceof Error
          ? error.message
          : 'AnimeSDK resolution failed',
        code: isAbort ? 'TIMEOUT' : 'UPSTREAM_ERROR',
        attemptedProviders: ['AnimeSDK'],
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
