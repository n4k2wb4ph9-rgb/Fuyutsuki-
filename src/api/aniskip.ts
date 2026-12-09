/**
 * AniSkip client — OP / ED / recap timestamps by MyAnimeList ID + episode.
 * Docs: https://api.aniskip.com
 */

export type AniSkipType = 'op' | 'ed' | 'mixed-op' | 'mixed-ed' | 'recap';

export interface AniSkipInterval {
  type: AniSkipType;
  start: number;
  end: number;
  episodeLength?: number;
}

interface AniSkipApiResult {
  interval?: { startTime?: number; endTime?: number };
  skipType?: string;
  episodeLength?: number;
}

interface AniSkipApiResponse {
  found?: boolean;
  results?: AniSkipApiResult[];
}

const ANISKIP_BASE = 'https://api.aniskip.com/v2/skip-times';
const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const SKIP_TYPES: AniSkipType[] = ['op', 'ed', 'mixed-op', 'mixed-ed', 'recap'];

const cache = new Map<string, AniSkipInterval[]>();

function normalizeType(raw?: string): AniSkipType | null {
  const t = (raw || '').toLowerCase().trim();
  if (t === 'op' || t === 'ed' || t === 'recap' || t === 'mixed-op' || t === 'mixed-ed') {
    return t;
  }
  return null;
}

export function isIntroType(type: AniSkipType): boolean {
  return type === 'op' || type === 'mixed-op';
}

export function isOutroType(type: AniSkipType): boolean {
  return type === 'ed' || type === 'mixed-ed';
}

export function labelForSkipType(type: AniSkipType): string {
  if (type === 'op' || type === 'mixed-op') return 'Skip Intro';
  if (type === 'ed' || type === 'mixed-ed') return 'Skip Outro';
  if (type === 'recap') return 'Skip Recap';
  return 'Skip';
}

/**
 * Resolve MyAnimeList ID from an AniList media ID via GraphQL.
 */
export async function resolveMalIdFromAniList(
  anilistId: number | string,
  signal?: AbortSignal
): Promise<number | undefined> {
  const numeric =
    typeof anilistId === 'number'
      ? anilistId
      : /^\d{1,10}$/.test(String(anilistId).trim())
        ? Number(String(anilistId).trim())
        : undefined;
  if (!numeric || numeric <= 0) return undefined;

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: `query ($id: Int) { Media(id: $id, type: ANIME) { idMal } }`,
        variables: { id: numeric },
      }),
      signal,
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as {
      data?: { Media?: { idMal?: number | null } };
    };
    const mal = json.data?.Media?.idMal;
    return typeof mal === 'number' && mal > 0 ? mal : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Fetch skip intervals for a MAL title + episode.
 * Returns [] when nothing is found or the request fails (non-fatal).
 */
export async function fetchAniSkipTimes(
  malId: number,
  episode: number,
  options?: { episodeLength?: number; signal?: AbortSignal }
): Promise<AniSkipInterval[]> {
  if (!Number.isInteger(malId) || malId <= 0) return [];
  if (!Number.isInteger(episode) || episode <= 0) return [];

  const cacheKey = `${malId}:${episode}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams();
  for (const t of SKIP_TYPES) qs.append('types', t);
  // AniSkip rejects NaN/0; default to a typical 24-min episode (1440s)
  const episodeLength =
    typeof options?.episodeLength === 'number' &&
    Number.isFinite(options.episodeLength) &&
    options.episodeLength > 30
      ? Math.round(options.episodeLength)
      : 1440;
  qs.set('episodeLength', String(episodeLength));

  try {
    const res = await fetch(`${ANISKIP_BASE}/${malId}/${episode}?${qs}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: options?.signal,
    });
    if (!res.ok) {
      cache.set(cacheKey, []);
      return [];
    }

    const json = (await res.json()) as AniSkipApiResponse;
    if (!json.found || !Array.isArray(json.results)) {
      cache.set(cacheKey, []);
      return [];
    }

    const intervals: AniSkipInterval[] = [];
    for (const row of json.results) {
      const type = normalizeType(row.skipType);
      const start = Number(row.interval?.startTime);
      const end = Number(row.interval?.endTime);
      if (!type || !Number.isFinite(start) || !Number.isFinite(end)) continue;
      if (end <= start) continue;
      if (end - start < 3) continue;
      intervals.push({
        type,
        start,
        end,
        episodeLength:
          typeof row.episodeLength === 'number' && row.episodeLength > 0
            ? row.episodeLength
            : undefined,
      });
    }

    intervals.sort((a, b) => a.start - b.start);
    cache.set(cacheKey, intervals);
    return intervals;
  } catch {
    if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return [];
  }
}

/**
 * Resolve MAL ID (direct or via AniList) then load skip times.
 */
export async function loadSkipTimesForEpisode(params: {
  malId?: number;
  anilistId?: number | string;
  episode: number;
  episodeLength?: number;
  signal?: AbortSignal;
}): Promise<AniSkipInterval[]> {
  let malId =
    typeof params.malId === 'number' && params.malId > 0 ? params.malId : undefined;

  if (!malId && params.anilistId != null && params.anilistId !== '') {
    malId = await resolveMalIdFromAniList(params.anilistId, params.signal);
  }

  if (!malId) return [];

  return fetchAniSkipTimes(malId, params.episode, {
    episodeLength: params.episodeLength,
    signal: params.signal,
  });
}

/**
 * Active skip window at the given playback time (if any).
 */
export function findActiveSkip(
  intervals: AniSkipInterval[],
  currentTime: number,
  alreadySkipped: Set<string>
): AniSkipInterval | null {
  if (!intervals.length || !Number.isFinite(currentTime)) return null;

  for (const interval of intervals) {
    const key = `${interval.type}:${interval.start}:${interval.end}`;
    if (alreadySkipped.has(key)) continue;
    if (currentTime >= interval.start - 0.25 && currentTime < interval.end - 0.5) {
      return interval;
    }
  }
  return null;
}
