#!/usr/bin/env python3
from pathlib import Path
import re

# ---- anilist.ts: lean trending query + retries ----
an = Path('src/api/anilist.ts')
t = an.read_text()

if 'TRENDING_LEAN_QUERY' not in t:
    insert = '''
/** Lean trending query — no relations (avoids complexity timeouts / empty heroes). */
const TRENDING_LEAN_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort]) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: $sort) {
        id
        idMal
        format
        averageScore
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        description(asHtml: false)
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

'''
    t = t.replace('const LIST_QUERY = `', insert + 'const LIST_QUERY = `', 1)

    # Rewrite fetchTrendingAnime to use lean query + popularity fallback
    old_fetch = '''export async function fetchTrendingAnime(
  perPage: number = 20,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  return fetchList({ page: 1, perPage, sort: ['TRENDING_DESC'] }, signal);
}'''
    new_fetch = '''export async function fetchTrendingAnime(
  perPage: number = 20,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const pageSize = Math.min(Math.max(perPage, 1), 50);
  const attempt = async (sort: string[]) => {
    const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
      TRENDING_LEAN_QUERY,
      { page: 1, perPage: pageSize, sort },
      signal
    );
    return (data.Page?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i));
  };

  try {
    const trending = await attempt(['TRENDING_DESC']);
    if (trending.length > 0) return trending;
  } catch {
    /* fall through */
  }
  try {
    const popular = await attempt(['POPULARITY_DESC']);
    if (popular.length > 0) return popular;
  } catch {
    /* fall through */
  }
  // Last resort: heavier LIST_QUERY path
  try {
    return await fetchList({ page: 1, perPage: pageSize, sort: ['SCORE_DESC'] }, signal);
  } catch {
    return [];
  }
}'''
    if old_fetch in t:
        t = t.replace(old_fetch, new_fetch, 1)
        print('fetchTrendingAnime resilient')
    else:
        print('WARN fetchTrendingAnime block not found')

# Client headers for AniList
if "'X-Client-Name': 'Anikura'" not in t:
    t = t.replace(
        "headers: {\n      'Content-Type': 'application/json',\n      Accept: 'application/json',\n    },",
        "headers: {\n      'Content-Type': 'application/json',\n      Accept: 'application/json',\n      'X-Client-Name': 'Anikura',\n    },",
        1,
    )
    print('client header')

an.write_text(t)

# ---- catalog filter: allow cover as banner fallback for hero ----
cat = Path('src/utils/catalog.ts')
ct = cat.read_text()
old_filter = None
m = re.search(r'export function filterHeroBannerItems[\s\S]*?\n\}', ct)
if m:
    block = m.group(0)
    if 'bannerImage ||' not in block and 'posterUrl' not in block:
        # Read exact function
        pass

# Soften filter to accept coverImage-like fields via bannerImage OR any image on entry
# Looking at signature: T extends { bannerImage?: string | null }
# Home uses AnimeEntry which has heroUrl posterUrl
if 'export function filterHeroBannerItems' in ct:
    ct2 = re.sub(
        r'export function filterHeroBannerItems<T extends \{ bannerImage\?: string \| null \}>\([\s\S]*?\n\}',
        '''export function filterHeroBannerItems<
  T extends {
    bannerImage?: string | null;
    heroUrl?: string | null;
    posterUrl?: string | null;
  }
>(items: T[], limit: number = 12): T[] {
  const withArt = items.filter(
    (item) => Boolean(item.bannerImage || item.heroUrl || item.posterUrl)
  );
  return withArt.slice(0, Math.max(1, limit));
}''',
        ct,
        count=1,
    )
    if ct2 != ct:
        cat.write_text(ct2)
        print('filterHeroBannerItems softened')
    else:
        print('filter not replaced - check manually')

# ---- AppStateContext: don't bail on empty; retry popularity already in fetch ----
# Also ensure if liveEntries empty we still set loading false (already does)

# ---- communityAccounts: live active AniList users ----
ca = Path('src/utils/communityAccounts.ts')
ctext = ca.read_text()

new_active = r'''
/** Live active AniList users from recent list activity (global feed). */
export async function fetchActiveAniListUsers(
  limit: number = 32,
  signal?: AbortSignal
): Promise<SimilarTasteItem[]> {
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        activities(type: ANIME_LIST, sort: ID_DESC) {
          ... on ListActivity {
            user {
              id
              name
              avatar { large medium }
              bannerImage
              statistics {
                anime {
                  count
                  meanScore
                }
              }
            }
          }
        }
      }
    }
  `;

  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Client-Name': 'Anikura',
      },
      body: JSON.stringify({
        query,
        variables: { page: 1, perPage: Math.min(Math.max(limit * 3, 30), 50) },
      }),
      signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: {
        Page?: {
          activities?: Array<{
            user?: {
              id?: number;
              name?: string;
              avatar?: { large?: string; medium?: string };
              bannerImage?: string | null;
              statistics?: { anime?: { count?: number; meanScore?: number } };
            } | null;
          } | null> | null;
        } | null;
      };
    };

    const seen = new Set<string>();
    const out: SimilarTasteItem[] = [];
    for (const act of json.data?.Page?.activities ?? []) {
      const u = act?.user;
      if (!u?.name || seen.has(u.name.toLowerCase())) continue;
      seen.add(u.name.toLowerCase());
      const count = u.statistics?.anime?.count;
      const mean = u.statistics?.anime?.meanScore;
      const parts: string[] = [];
      if (typeof count === 'number') parts.push(`${count} anime`);
      if (typeof mean === 'number' && mean > 0) parts.push(`★ ${Math.round(mean)}`);
      out.push({
        id: `al-${u.id ?? u.name}`,
        name: u.name,
        subtitle: parts.length ? parts.join(' · ') : 'Active on AniList',
        avatarUrl: u.avatar?.large || u.avatar?.medium,
        profileUrl: `/u/${encodeURIComponent(u.name)}`,
        provider: 'anilist',
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}
'''

if 'fetchActiveAniListUsers' not in ctext:
    ctext = ctext.replace(
        'export async function hydrateCommunityUsers(',
        new_active + '\nexport async function hydrateCommunityUsers(',
        1,
    )
    # buildSimilarTasteItems stays as offline seed; Profile will prefer live active feed
    ca.write_text(ctext)
    print('fetchActiveAniListUsers added')
else:
    print('fetchActive already present')

# ---- Profile: load active users instead of curated list ----
pp = Path('src/pages/Profile.tsx')
pt = pp.read_text()

if 'fetchActiveAniListUsers' not in pt:
    pt = pt.replace(
        "import {\n  buildSimilarTasteItems,\n  buildVideoEssays,\n  hydrateCommunityUsers,\n} from '../utils/communityAccounts';",
        "import {\n  buildSimilarTasteItems,\n  buildVideoEssays,\n  hydrateCommunityUsers,\n  fetchActiveAniListUsers,\n} from '../utils/communityAccounts';",
        1,
    )
    # fallback import style
    if 'fetchActiveAniListUsers' not in pt:
        pt = pt.replace(
            'hydrateCommunityUsers,',
            'hydrateCommunityUsers,\n  fetchActiveAniListUsers,',
            1,
        )

# Replace community users effect to prefer live active users
old_effect = '''  useEffect(() => {
    setCommunityUsers(similarTastesBase);
    const controller = new AbortController();
    hydrateCommunityUsers(similarTastesBase, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setCommunityUsers(rows);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [similarTastesBase]);'''

new_effect = '''  useEffect(() => {
    setCommunityUsers(similarTastesBase);
    const controller = new AbortController();
    (async () => {
      try {
        const live = await fetchActiveAniListUsers(40, controller.signal);
        if (controller.signal.aborted) return;
        if (live.length > 0) {
          setCommunityUsers(live);
          return;
        }
        const hydrated = await hydrateCommunityUsers(similarTastesBase, controller.signal);
        if (!controller.signal.aborted) setCommunityUsers(hydrated);
      } catch {
        /* keep seed */
      }
    })();
    return () => controller.abort();
  }, [similarTastesBase]);'''

if old_effect in pt:
    pt = pt.replace(old_effect, new_effect, 1)
    print('Profile active users effect')
else:
    # try looser match
    if 'hydrateCommunityUsers(similarTastesBase' in pt and 'fetchActiveAniListUsers' not in pt.split('hydrateCommunityUsers')[0][-200:]:
        pt = pt.replace(
            'hydrateCommunityUsers(similarTastesBase, controller.signal)',
            '''fetchActiveAniListUsers(40, controller.signal).then(async (live) => {
        if (live.length > 0) return live;
        return hydrateCommunityUsers(similarTastesBase, controller.signal);
      })''',
            1,
        )
        print('Profile effect loosely patched')
    else:
        print('WARN profile effect not patched')

pp.write_text(pt)

# mockData ensure
md = Path('src/data/mockData.ts')
if not md.exists():
    md.parent.mkdir(parents=True, exist_ok=True)
    md.write_text("export * from '../types/anime';\nexport { default } from '../types/anime';\n")

print('DONE')
