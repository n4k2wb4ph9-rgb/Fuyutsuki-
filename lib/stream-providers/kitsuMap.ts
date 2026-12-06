/**
 * Resolves a numeric Kitsu anime ID from a direct Kitsu ID, catalog slug,
 * numeric AniList ID (via fast verified map or Kitsu Edge mappings API),
 * or title lookup via Kitsu Edge search API.
 */

const SLUG_TO_KITSU_ID: Record<string, number> = {
  'solo-leveling': 46231,
  frieren: 46474,
  'kaiju-no-8': 46300,
  overlord: 9965,
  'jujutsu-kaisen': 42765,
  'demon-slayer': 41370,
  'chainsaw-man': 43806,
  dandadan: 48269,
  'blue-lock': 44973,
  'attack-on-titan': 7442,
  'one-piece': 12,
  'spy-x-family': 45398,
  'vinland-saga': 41084,
};

const ANILIST_TO_KITSU_ID: Record<number, number> = {
  151807: 46231, // Solo Leveling
  154587: 46474, // Frieren: Beyond Journey's End
  153288: 46300, // Kaiju No. 8
  113415: 42765, // Jujutsu Kaisen
  101922: 41370, // Demon Slayer
  127230: 43806, // Chainsaw Man
  171018: 48269, // DAN DA DAN
  16498: 7442, // Attack on Titan
  21: 12, // One Piece
  140960: 45398, // Spy x Family
  101348: 41084, // Vinland Saga
};

const anilistToKitsuCache = new Map<number, number>();
const titleToKitsuCache = new Map<string, number>();

export async function resolveKitsuId(params: {
  kitsuId?: number | string;
  anilistId?: number | string;
  title?: string;
  signal?: AbortSignal;
}): Promise<number | undefined> {
  if (
    typeof params.kitsuId === 'number' &&
    Number.isInteger(params.kitsuId) &&
    params.kitsuId > 0
  ) {
    return params.kitsuId;
  }

  if (typeof params.kitsuId === 'string') {
    const clean = params.kitsuId.trim().replace(/^kitsu:/i, '');
    if (/^\d{1,10}$/.test(clean)) {
      return Number(clean);
    }
  }

  if (typeof params.anilistId === 'string') {
    const trimmed = params.anilistId.trim();
    if (/^kitsu:\d{1,10}$/i.test(trimmed)) {
      return Number(trimmed.replace(/^kitsu:/i, ''));
    }
    const slugMatch = SLUG_TO_KITSU_ID[trimmed.toLowerCase()];
    if (slugMatch) {
      return slugMatch;
    }
    if (/^\d{1,10}$/.test(trimmed)) {
      const numericAl = Number(trimmed);
      const mapped = ANILIST_TO_KITSU_ID[numericAl] ?? anilistToKitsuCache.get(numericAl);
      if (mapped) return mapped;
    }
  }

  const numericAniListId =
    typeof params.anilistId === 'number' && Number.isInteger(params.anilistId) && params.anilistId > 0
      ? params.anilistId
      : typeof params.anilistId === 'string' && /^\d{1,10}$/.test(params.anilistId.trim())
      ? Number(params.anilistId.trim())
      : undefined;

  if (numericAniListId) {
    const mapped =
      ANILIST_TO_KITSU_ID[numericAniListId] ?? anilistToKitsuCache.get(numericAniListId);
    if (mapped) return mapped;

    try {
      const res = await fetch(
        `https://kitsu.io/api/edge/mappings?filter[externalSite]=anilist/anime&filter[externalId]=${numericAniListId}&include=item`,
        {
          headers: { Accept: 'application/vnd.api+json' },
          signal: params.signal,
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            relationships?: { item?: { data?: { id?: string } } };
          }>;
        };
        const rawId = json.data?.[0]?.relationships?.item?.data?.id;
        if (rawId && /^\d+$/.test(rawId)) {
          const parsed = Number(rawId);
          anilistToKitsuCache.set(numericAniListId, parsed);
          return parsed;
        }
      }
    } catch {
      // Fall through to title search
    }
  }

  const cleanTitle = params.title?.trim();
  if (!cleanTitle) return undefined;

  const titleKey = cleanTitle.toLowerCase();
  const cachedTitle = titleToKitsuCache.get(titleKey);
  if (cachedTitle) return cachedTitle;

  try {
    const res = await fetch(
      `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(cleanTitle)}&page[limit]=1`,
      {
        headers: { Accept: 'application/vnd.api+json' },
        signal: params.signal,
      }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{ id?: string }>;
      };
      const rawId = json.data?.[0]?.id;
      if (rawId && /^\d+$/.test(rawId)) {
        const parsed = Number(rawId);
        titleToKitsuCache.set(titleKey, parsed);
        return parsed;
      }
    }
  } catch {
    // Non-fatal
  }

  return undefined;
}
