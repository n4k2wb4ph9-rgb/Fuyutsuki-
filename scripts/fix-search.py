#!/usr/bin/env python3
"""Improve anime search to surface full AniList matches."""
from pathlib import Path
import re

# ---- anilist.ts: dedicated search without isAdult block + multi-page ----
p = Path('src/api/anilist.ts')
t = p.read_text()

if 'SEARCH_LIST_QUERY' not in t:
    search_block = r'''
// Search-specific list query: do NOT force isAdult:false so obscure / 18+ titles still resolve.
const SEARCH_LIST_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $search: String) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, sort: $sort, search: $search) {
        id
        idMal
        format
        averageScore
        isAdult
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        description
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
        relations {
          edges {
            relationType
            node {
              id
              type
              format
              title { romaji english native }
              coverImage { extraLarge large }
              bannerImage
              genres
              episodes
              duration
              seasonYear
            }
          }
        }
      }
    }
  }
`;

async function fetchSearchList(
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
    SEARCH_LIST_QUERY,
    variables,
    signal
  );
  return (data.Page?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i));
}

'''
    # Insert before export async function searchAnime
    if 'export async function searchAnime' not in t:
        raise SystemExit('searchAnime not found')
    t = t.replace(
        'export async function searchAnime',
        search_block + 'export async function searchAnime',
        1,
    )
    print('SEARCH_LIST_QUERY added')
else:
    print('SEARCH_LIST_QUERY already present')

old_search = '''export async function searchAnime(
  query: string,
  perPage: number = 20,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  return fetchList(
    { page: 1, perPage, sort: ['SEARCH_MATCH'], search: query },
    signal
  );
}'''

new_search = '''export async function searchAnime(
  query: string,
  perPage: number = 50,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const clean = query.trim().replace(/\\s+/g, ' ');
  if (!clean) return [];

  // AniList caps perPage at 50 — pull page 1 (+ page 2 when asking for a wide net).
  const pageSize = Math.min(Math.max(perPage, 1), 50);
  const wantSecondPage = perPage > 25;

  const page1 = await fetchSearchList(
    { page: 1, perPage: pageSize, sort: ['SEARCH_MATCH'], search: clean },
    signal
  );

  let page2: AnimeEntry[] = [];
  if (wantSecondPage && page1.length >= pageSize) {
    try {
      page2 = await fetchSearchList(
        { page: 2, perPage: 50, sort: ['SEARCH_MATCH'], search: clean },
        signal
      );
    } catch {
      page2 = [];
    }
  }

  // If SEARCH_MATCH is thin (typos / alternate names), also try popularity sort once.
  let extra: AnimeEntry[] = [];
  if (page1.length + page2.length < 5) {
    try {
      extra = await fetchSearchList(
        { page: 1, perPage: pageSize, sort: ['POPULARITY_DESC'], search: clean },
        signal
      );
    } catch {
      extra = [];
    }
  }

  const seen = new Set<string>();
  const merged: AnimeEntry[] = [];
  for (const item of [...page1, ...page2, ...extra]) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged;
}'''

if old_search in t:
    t = t.replace(old_search, new_search, 1)
    print('searchAnime replaced')
elif 'fetchSearchList' in t and 'wantSecondPage' in t:
    print('searchAnime already enhanced')
else:
    # replace function body loosely
    m = re.search(
        r'export async function searchAnime\([\s\S]*?\n\}\n\nexport async function',
        t,
    )
    if m:
        t = t[: m.start()] + new_search + '\n\nexport async function' + t[m.end() :]
        # wait that doubles export async function
        print('WARN: loose replace may be wrong')
    else:
        m2 = re.search(r'export async function searchAnime\([\s\S]*?\n\}', t)
        if not m2:
            raise SystemExit('could not replace searchAnime')
        t = t[: m2.start()] + new_search + t[m2.end() :]
        print('searchAnime loose replace OK')

p.write_text(t)

# Ensure isAdult is on AniListMedia type if we query it
if 'isAdult?:' not in t and 'export interface AniListMedia' in t:
    t = Path('src/api/anilist.ts').read_text()
    t = t.replace(
        'export interface AniListMedia {\n  id: number;\n  idMal?: number | null;\n  format?: string | null;',
        'export interface AniListMedia {\n  id: number;\n  idMal?: number | null;\n  format?: string | null;\n  isAdult?: boolean | null;',
        1,
    )
    Path('src/api/anilist.ts').write_text(t)
    print('AniListMedia isAdult field')

# ---- SearchPage: more results, URL q=, better local fallback ----
sp = Path('src/pages/SearchPage.tsx')
st = sp.read_text()

if "useSearchParams" not in st:
    st = st.replace(
        "import { Link, useNavigate } from 'react-router-dom';",
        "import { Link, useNavigate, useSearchParams } from 'react-router-dom';",
        1,
    )
    print('SearchPage search params import')

if 'const [searchParams' not in st:
    st = st.replace(
        '  const navigate = useNavigate();\n',
        "  const navigate = useNavigate();\n  const [searchParams, setSearchParams] = useSearchParams();\n",
        1,
    )

# hydrate query from ?q=
if 'searchParams.get' not in st:
    st = st.replace(
        "  const [query, setQuery] = useState('');",
        "  const [query, setQuery] = useState(() => searchParams.get('q')?.trim() || '');",
        1,
    )

# Keep URL in sync when query changes (debounced lightly via effect)
if 'setSearchParams' in st and "setSearchParams({ q:" not in st:
    sync = '''
  // Keep /search?q= in sync for shareable searches
  useEffect(() => {
    const trimmed = query.trim();
    const current = searchParams.get('q')?.trim() || '';
    if (trimmed === current) return;
    if (!trimmed) {
      if (searchParams.has('q')) {
        const next = new URLSearchParams(searchParams);
        next.delete('q');
        setSearchParams(next, { replace: true });
      }
      return;
    }
    setSearchParams({ q: trimmed }, { replace: true });
  }, [query, searchParams, setSearchParams]);
'''
    # insert after recent searches write effect
    anchor = '  // Live AniList debounced query search'
    if anchor in st:
        st = st.replace(anchor, sync + '\n' + anchor, 1)
        print('URL sync effect')

# bump searchAnime limit 24 -> 50
st = st.replace('searchAnime(trimmed, 24, controller.signal)', 'searchAnime(trimmed, 50, controller.signal)')
st = st.replace('searchAnime(trimmed, 16, controller.signal)', 'searchAnime(trimmed, 50, controller.signal)')

# Improve activeResults: when live empty after load, still show local but don't hide empty live
old_active = '''  const activeResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    if (liveResults && liveResults.length > 0) {
      return groupSequelsForSearch(liveResults);
    }
    const localMatches = trendingAnime.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.genre.toLowerCase().includes(q) ||
        item.studio.toLowerCase().includes(q)
    );
    return groupSequelsForSearch(localMatches).slice(0, 12);
  }, [query, liveResults, trendingAnime]);'''

new_active = '''  const activeResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    if (liveResults && liveResults.length > 0) {
      // Prefer AniList hits; light sequel grouping without dropping unique titles.
      return groupSequelsForSearch(liveResults);
    }
    // While loading, avoid flashing thin local-only matches.
    if (isLoading) return [];
    const localMatches = trendingAnime.filter((item) => {
      const title = item.title?.toLowerCase() || '';
      const native = item.nativeTitle?.toLowerCase() || '';
      const genre = item.genre?.toLowerCase() || '';
      const studio = item.studio?.toLowerCase() || '';
      return (
        title.includes(q) ||
        native.includes(q) ||
        genre.includes(q) ||
        studio.includes(q)
      );
    });
    return groupSequelsForSearch(localMatches).slice(0, 24);
  }, [query, liveResults, trendingAnime, isLoading]);'''

if old_active in st:
    st = st.replace(old_active, new_active, 1)
    print('activeResults improved')

sp.write_text(st)

# ---- QuickSearchModal ----
qs = Path('src/components/QuickSearchModal.tsx')
if qs.exists():
    qt = qs.read_text()
    qt2 = qt.replace('searchAnime(trimmed, 16, controller.signal)', 'searchAnime(trimmed, 40, controller.signal)')
    if qt2 != qt:
        qs.write_text(qt2)
        print('QuickSearch limit 40')

print('DONE')
