#!/usr/bin/env python3
"""Make AniList search lightweight, resilient, and loop-free."""
from pathlib import Path
import re

# ---- anilist.ts ----
p = Path('src/api/anilist.ts')
t = p.read_text()

# 1) Prefer Client headers (AniList is friendlier with an app identity)
if "'X-Client-Name'" not in t and 'X-Client-Name' not in t:
    t = t.replace(
        "headers: {\n      'Content-Type': 'application/json',\n      Accept: 'application/json',\n    },",
        "headers: {\n      'Content-Type': 'application/json',\n      Accept: 'application/json',\n      'X-Client-Name': 'Anikura',\n      'X-Client-Version': '1.0',\n    },",
        1,
    )
    print('client headers')

# 2) Replace heavy SEARCH_LIST_QUERY with a lean one (relations were huge + rate-limit bait)
lean = '''const SEARCH_LIST_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $search: String) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { total currentPage hasNextPage }
      media(type: ANIME, sort: $sort, search: $search) {
        id
        idMal
        format
        averageScore
        isAdult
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
`;'''

m = re.search(r'const SEARCH_LIST_QUERY = `[\s\S]*?`;', t)
if m:
    t = t[: m.start()] + lean + t[m.end() :]
    print('lean SEARCH_LIST_QUERY')
else:
    print('WARN: SEARCH_LIST_QUERY not found')

# 3) Harden searchAnime: try multiple query variants, never throw away partial success
old_fn = re.search(r'export async function searchAnime\([\s\S]*?\n\}\n\nexport interface AiringScheduleEntry', t)
if not old_fn:
    old_fn = re.search(r'export async function searchAnime\([\s\S]*?\n\}', t)

new_fn = '''export async function searchAnime(
  query: string,
  perPage: number = 50,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const clean = query.trim().replace(/\\s+/g, ' ');
  if (!clean) return [];

  const pageSize = Math.min(Math.max(perPage, 1), 50);
  const variants = Array.from(
    new Set(
      [
        clean,
        clean.replace(/^the\\s+/i, '').trim(),
        // Strip punctuation that sometimes hurts fuzzy match
        clean.replace(/["'’:.!?]/g, ' ').replace(/\\s+/g, ' ').trim(),
      ].filter((v) => v.length >= 1)
    )
  );

  const seen = new Set<string>();
  const merged: AnimeEntry[] = [];

  const pushAll = (items: AnimeEntry[]) => {
    for (const item of items) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }
  };

  // Primary SEARCH_MATCH pass for each variant (first page)
  for (const variant of variants) {
    if (signal?.aborted) break;
    try {
      const page1 = await fetchSearchList(
        { page: 1, perPage: pageSize, sort: ['SEARCH_MATCH'], search: variant },
        signal
      );
      pushAll(page1);
      if (page1.length >= pageSize) {
        try {
          const page2 = await fetchSearchList(
            { page: 2, perPage: 25, sort: ['SEARCH_MATCH'], search: variant },
            signal
          );
          pushAll(page2);
        } catch {
          /* ignore page-2 failures */
        }
      }
    } catch {
      /* try next variant */
    }
    // Enough hits already
    if (merged.length >= 12) break;
  }

  // Popularity fallback when still thin
  if (merged.length < 5 && !signal?.aborted) {
    try {
      const extra = await fetchSearchList(
        {
          page: 1,
          perPage: pageSize,
          sort: ['POPULARITY_DESC'],
          search: variants[0],
        },
        signal
      );
      pushAll(extra);
    } catch {
      /* ignore */
    }
  }

  return merged;
}'''

if old_fn:
    # keep trailing export interface if matched with it
    end = old_fn.end()
    if t[old_fn.start():end].endswith('export interface AiringScheduleEntry'):
        t = t[: old_fn.start()] + new_fn + '\n\nexport interface AiringScheduleEntry' + t[end:]
    else:
        t = t[: old_fn.start()] + new_fn + t[end:]
    print('searchAnime hardened')
else:
    print('WARN: searchAnime not found')

p.write_text(t)
# fix accidental double-escaped whitespace from python string
t = p.read_text()
t = t.replace('query.trim().replace(/\\\\s+/g, \' \');', "query.trim().replace(/\\s+/g, ' ');")
t = t.replace("clean.replace(/^the\\\\s+/i, '').trim()", "clean.replace(/^the\\s+/i, '').trim()")
t = t.replace("clean.replace(/[\"'’:.!?]/g, ' ').replace(/\\\\s+/g, ' ').trim()", "clean.replace(/[\"'’:!?]/g, ' ').replace(/\\s+/g, ' ').trim()")
# Also fix if written with single backslash issues from the new_fn above
# The new_fn used \\\\s which becomes \\s in file = correct JS \s
p.write_text(t)
print('anilist cleaned', 'searchAnime' in t)

# ---- SearchPage: stop URL-sync abort loops, surface errors, longer debounce ----
sp = Path('src/pages/SearchPage.tsx')
st = sp.read_text()

# Fix URL sync deps - do not depend on searchParams object
old_sync = '''  // Keep /search?q= in sync for shareable searches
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
  }, [query, searchParams, setSearchParams]);'''

new_sync = '''  // Keep /search?q= in sync for shareable searches (no searchParams dep → avoids loops)
  useEffect(() => {
    const trimmed = query.trim();
    const current = new URLSearchParams(window.location.search).get('q')?.trim() || '';
    if (trimmed === current) return;
    if (!trimmed) {
      if (current) setSearchParams({}, { replace: true });
      return;
    }
    setSearchParams({ q: trimmed }, { replace: true });
  }, [query, setSearchParams]);'''

if old_sync in st:
    st = st.replace(old_sync, new_sync, 1)
    print('URL sync fixed')

# Search effect: longer debounce, keep last good results on error
old_effect = '''  // Live AniList debounced query search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLiveResults(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchAnime(trimmed, 50, controller.signal);
        if (!controller.signal.aborted) {
          registerEntries(res);
          setLiveResults(res);
        }
      } catch {
        if (!controller.signal.aborted) setLiveResults(null);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, registerEntries]);'''

new_effect = '''  // Live AniList debounced query search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLiveResults(null);
      setIsLoading(false);
      return;
    }

    // Ignore 1-char noise (AniList is noisy under that)
    if (trimmed.length < 2) {
      setLiveResults([]);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchAnime(trimmed, 50, controller.signal);
        if (!controller.signal.aborted) {
          registerEntries(res);
          setLiveResults(res);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          // Keep prior results if any; otherwise empty list (not null) so UI shows "No Results".
          setLiveResults((prev) => (prev && prev.length > 0 ? prev : []));
          console.warn('[search]', err);
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, registerEntries]);'''

if old_effect in st:
    st = st.replace(old_effect, new_effect, 1)
    print('search effect fixed')
else:
    # try replace debounce 220 -> 320 and catch block
    st2 = st.replace(', 220);', ', 320);')
    st2 = st2.replace(
        'if (!controller.signal.aborted) setLiveResults(null);',
        'if (!controller.signal.aborted) setLiveResults((prev) => (prev && prev.length > 0 ? prev : []));',
    )
    if st2 != st:
        st = st2
        print('search effect partial fix')
    else:
        print('WARN: search effect not updated')

sp.write_text(st)

# QuickSearch same debounce/resilience if present
qs = Path('src/components/QuickSearchModal.tsx')
if qs.exists():
    qt = qs.read_text()
    qt = qt.replace(', 220);', ', 320);')
    qs.write_text(qt)
    print('quicksearch debounce')

print('DONE')
