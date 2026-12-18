import type { ExternalIds } from './types';

const CACHE_PREFIX = 'id_map_';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

interface CachedMap extends ExternalIds {
  cachedAt: number;
}

function cacheKey(seed: string): string {
  return `${CACHE_PREFIX}${seed}`;
}

function readCache(seed: string): ExternalIds | null {
  try {
    const raw = localStorage.getItem(cacheKey(seed));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedMap;
    if (!parsed || typeof parsed.cachedAt !== 'number') return null;
    if (Date.now() - parsed.cachedAt > CACHE_TTL_MS) return null;
    return {
      kitsuId: parsed.kitsuId,
      malId: parsed.malId,
      anilistId: parsed.anilistId,
    };
  } catch {
    return null;
  }
}

function writeCache(seed: string, ids: ExternalIds): void {
  try {
    const payload: CachedMap = { ...ids, cachedAt: Date.now() };
    localStorage.setItem(cacheKey(seed), JSON.stringify(payload));
  } catch {
    // ignore quota
  }
}

async function kitsuMappings(kitsuId: number, signal?: AbortSignal): Promise<ExternalIds> {
  const res = await fetch(`https://kitsu.io/api/edge/anime/${kitsuId}/mappings`, {
    headers: { Accept: 'application/vnd.api+json' },
    signal,
  });
  if (!res.ok) return { kitsuId };
  const json = (await res.json()) as {
    data?: Array<{ attributes?: { externalSite?: string; externalId?: string } }>;
  };
  let malId: number | undefined;
  let anilistId: number | undefined;
  for (const row of json.data || []) {
    const site = row.attributes?.externalSite || '';
    const ext = Number(row.attributes?.externalId);
    if (!Number.isFinite(ext) || ext <= 0) continue;
    if (site === 'myanimelist/anime') malId = ext;
    if (site === 'anilist' || site === 'anilist/anime') anilistId = ext;
  }
  return { kitsuId, malId, anilistId };
}

async function anilistIdFromMal(malId: number, signal?: AbortSignal): Promise<number | undefined> {
  const query = `
    query ($idMal: Int) {
      Media(idMal: $idMal, type: ANIME) { id }
    }
  `;
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Client-Name': 'Fuyu',
      },
      body: JSON.stringify({ query, variables: { idMal: malId } }),
      signal,
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { data?: { Media?: { id?: number } } };
    const id = json.data?.Media?.id;
    return typeof id === 'number' && id > 0 ? id : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Resolve cross-provider IDs. Uses localStorage cache keyed by the strongest available seed.
 */
export async function resolveExternalIds(
  input: ExternalIds,
  signal?: AbortSignal
): Promise<ExternalIds> {
  const seed =
    input.kitsuId != null
      ? `kitsu:${input.kitsuId}`
      : input.malId != null
        ? `mal:${input.malId}`
        : input.anilistId != null
          ? `anilist:${input.anilistId}`
          : null;

  if (seed) {
    const cached = readCache(seed);
    if (cached) {
      return {
        kitsuId: input.kitsuId ?? cached.kitsuId,
        malId: input.malId ?? cached.malId,
        anilistId: input.anilistId ?? cached.anilistId,
      };
    }
  }

  let { kitsuId, malId, anilistId } = input;

  if (kitsuId && (!malId || !anilistId)) {
    const mapped = await kitsuMappings(kitsuId, signal);
    malId = malId ?? mapped.malId;
    anilistId = anilistId ?? mapped.anilistId;
  }

  if (malId && !anilistId) {
    anilistId = await anilistIdFromMal(malId, signal);
  }

  const resolved: ExternalIds = { kitsuId, malId, anilistId };
  if (seed) writeCache(seed, resolved);
  // Also cache under each resolved id for future lookups
  if (kitsuId) writeCache(`kitsu:${kitsuId}`, resolved);
  if (malId) writeCache(`mal:${malId}`, resolved);
  if (anilistId) writeCache(`anilist:${anilistId}`, resolved);
  return resolved;
}
