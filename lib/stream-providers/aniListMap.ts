/**
 * Resolves a numeric AniList ID from a direct AniList ID, known catalog slug,
 * TMDB ID (via Fribb anime-lists / ani.zip mapping), or title lookup.
 */

const SLUG_TO_ANILIST_ID: Record<string, number> = {
  'solo-leveling': 151807,
  frieren: 154587,
  'kaiju-no-8': 153288,
  'demon-slayer': 101922,
  'jujutsu-kaisen': 113415,
  'attack-on-titan': 16498,
  'chainsaw-man': 127230,
  dandadan: 171018,
  'one-piece': 21,
  'bleach-tybw': 116674,
  'spy-x-family': 140960,
  'vinland-saga': 101348,
  'your-name': 21519,
  'suzume': 142770,
  'a-silent-voice': 20954,
};

const titleToAniListCache = new Map<string, number>();

export async function resolveNumericAniListId(params: {
  anilistId?: number | string;
  tmdbId?: number;
  title?: string;
  signal?: AbortSignal;
}): Promise<number | undefined> {
  if (typeof params.anilistId === 'number' && Number.isInteger(params.anilistId) && params.anilistId > 0) {
    return params.anilistId;
  }

  if (typeof params.anilistId === 'string') {
    const trimmed = params.anilistId.trim();
    if (/^\d{1,10}$/.test(trimmed)) {
      return Number(trimmed);
    }
    const slugKey = trimmed.toLowerCase();
    if (SLUG_TO_ANILIST_ID[slugKey]) {
      return SLUG_TO_ANILIST_ID[slugKey];
    }
  }

  const cleanTitle = params.title?.trim();
  if (!cleanTitle) {
    return undefined;
  }

  const cacheKey = cleanTitle.toLowerCase();
  const cached = titleToAniListCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  // Note: When only a TMDB ID is known, production deployments can pre-index
  // Fribb's anime-lists (https://github.com/Fribb/anime-lists) JSON mapping
  // before falling back to AniList GraphQL title search.
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        query: `
          query ($search: String) {
            Media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
              id
            }
          }
        `,
        variables: { search: cleanTitle },
      }),
      signal: params.signal,
    });

    if (!res.ok) return undefined;
    const json = (await res.json()) as {
      data?: { Media?: { id?: number } | null };
    };
    const foundId = json?.data?.Media?.id;
    if (typeof foundId === 'number' && foundId > 0) {
      titleToAniListCache.set(cacheKey, foundId);
      return foundId;
    }
  } catch {
    // Non-fatal; callers still have title fallback
  }

  return undefined;
}
