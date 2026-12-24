#!/usr/bin/env python3
"""Remove leftover Tenrai imports/calls after src/api/tenrai.ts was deleted."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

# --- searchCatalog.ts ---
p = ROOT / "src/api/searchCatalog.ts"
t = p.read_text(encoding="utf-8")
t = t.replace("import { fetchTenraiSearchData, mapTenraiUpcomingItems } from './tenrai';\n", "")
t = t.replace('import { fetchTenraiSearchData, mapTenraiUpcomingItems } from "./tenrai";\n', "")

old_fn = """export function shouldQueryTenraiForSearch(
  _query: string,
  anilistResults: readonly AnimeEntry[],
): boolean {
  if (anilistResults.length === 0) return true;
  const primary = anilistResults[0];
  return Boolean(primary.isUpcoming || isUnreleasedStatus(primary.status));
}"""
new_fn = """export function shouldQueryTenraiForSearch(
  _query: string,
  _anilistResults: readonly AnimeEntry[],
): boolean {
  // Tenrai provider removed — never query.
  return false;
}"""
if "fetchTenraiSearchData" in t or "return Boolean(primary.isUpcoming" in t:
    if old_fn in t:
        t = t.replace(old_fn, new_fn, 1)
    elif "Tenrai provider removed" not in t:
        raise SystemExit("shouldQueryTenraiForSearch body not found")

old = """  const anilist = await anilistPromise;
  if (!signal?.aborted) onPrimaryResults?.(anilist);
  const tenraiDataPromise = shouldQueryTenraiForSearch(clean, anilist)
    ? fetchTenraiSearchData(clean, signal)
    : Promise.resolve([]);
  const [jikan, kitsu, tenraiData] = await Promise.all([
    jikanPromise,
    kitsuPromise,
    tenraiDataPromise,
  ]);
  const tenrai = tenraiData.length > 0
    ? await mapTenraiUpcomingItems(tenraiData, anilist, signal)
    : [];
"""
new = """  const anilist = await anilistPromise;
  if (!signal?.aborted) onPrimaryResults?.(anilist);
  // Tenrai integration removed — AniList + Jikan + Kitsu only.
  const [jikan, kitsu] = await Promise.all([
    jikanPromise,
    kitsuPromise,
  ]);
  const tenrai: AnimeEntry[] = [];
"""
if "fetchTenraiSearchData" in t:
    if old not in t:
        raise SystemExit("searchCatalog tenrai block missing")
    t = t.replace(old, new, 1)
if "export function searchLocalAnime" not in t and "export function searchLocalAnime(" not in t:
    raise SystemExit("searchLocalAnime export missing after patch")
p.write_text(t, encoding="utf-8")
print("searchCatalog")

# --- DetailPage ---
p = ROOT / "src/pages/DetailPage.tsx"
t = p.read_text(encoding="utf-8")
t = t.replace("import { fetchUpcomingOnly } from '../api/tenrai';\n", "")
t = t.replace('import { fetchUpcomingOnly } from "../api/tenrai";\n', "")
pat = re.compile(
    r"if \(\(!seasonEntry\.synopsis \|\| seasonEntry\.synopsis === seasonEntry\.title \|\| !seasonEntry\.upcoming\) && \(targetMalId \|\| numericTargetId\)\) \{\s*"
    r"const tenraiFallback = await fetchUpcomingOnly\(\{[\s\S]*?\}\);\s*"
    r"if \(tenraiFallback && !controller\.signal\.aborted\) \{\s*"
    r"seasonEntry = sanitizeCanonicalAnimeEntry\(\{[\s\S]*?\}\);\s*"
    r"\}\s*"
    r"\}",
)
t, n = pat.subn("/* Tenrai upcoming fallback removed */", t, count=1)
print("DetailPage block1", n)
pat = re.compile(
    r"\.catch\(async \(\) => \{\s*"
    r"if \(controller\.signal\.aborted \|\| !seasonIsUnreleased \|\| \(!targetMalId && !numericTargetId\)\) return;\s*"
    r"const tenraiFallback = await fetchUpcomingOnly\(\{[\s\S]*?\}\);\s*"
    r"if \(tenraiFallback && !controller\.signal\.aborted\) \{\s*"
    r"upsertSeasonEntry\(\{[\s\S]*?\}\);\s*"
    r"\}\s*"
    r"\}\);",
)
t, n = pat.subn(".catch(() => {\n          // Season fetch failed; keep existing metadata.\n        });", t, count=1)
print("DetailPage block2", n)
pat = re.compile(
    r"else if \(seasonIsUnreleased && targetMalId\) \{\s*"
    r"fetchUpcomingOnly\(\{[\s\S]*?\}\)\s*"
    r"\.then\(\(tenraiEntry\) => \{[\s\S]*?\}\)\s*"
    r"\.catch\(\(\) => \{[\s\S]*?\}\);\s*"
    r"\}",
)
t, n = pat.subn(
    "else if (seasonIsUnreleased && targetMalId) {\n      // Tenrai upcoming fallback removed — rely on AniList/route state.\n    }",
    t,
    count=1,
)
print("DetailPage block3", n)
if "fetchUpcomingOnly" in t:
    raise SystemExit("DetailPage still references fetchUpcomingOnly")
p.write_text(t, encoding="utf-8")

# --- HomePage ---
p = ROOT / "src/pages/HomePage.tsx"
t = p.read_text(encoding="utf-8")
t = t.replace("import { fetchTenraiUpcomingEntries } from '../api/tenrai';\n", "")
t = t.replace("  const [tenraiUpcoming, setTenraiUpcoming] = useState<AnimeEntry[]>([]);\n", "")
pat = re.compile(
    r"\s*useEffect\(\(\) => \{\s*const controller = new AbortController\(\);[\s\S]*?fetchTenraiUpcomingEntries[\s\S]*?\}, \[[^\]]*\]\);\n",
)
t, n = pat.subn("\n", t, count=1)
print("HomePage effect", n)
t = t.replace("const combined = [...tenraiUpcoming, ...unreleasedAnime];", "const combined = [...unreleasedAnime];")
t = t.replace("}, [tenraiUpcoming, unreleasedAnime]);", "}, [unreleasedAnime]);")
if "fetchTenrai" in t or "tenraiUpcoming" in t:
    raise SystemExit("HomePage still has tenrai")
p.write_text(t, encoding="utf-8")

# --- canonicalSeasonResolver ---
p = ROOT / "src/services/canonicalSeasonResolver.ts"
t = p.read_text(encoding="utf-8")
t = t.replace("import { fetchUpcomingOnly } from '../api/tenrai';\n", "")
t = re.sub(r"const tenraiEntry = await fetchUpcomingOnly\(\{[\s\S]*?\}\);", "const tenraiEntry = null;", t)
t = re.sub(r"const tenraiData = await fetchUpcomingOnly\(\{[\s\S]*?\}\);", "const tenraiData = null;", t)
if "fetchUpcomingOnly" in t:
    raise SystemExit("resolver still has fetchUpcomingOnly")
p.write_text(t, encoding="utf-8")
print("resolver")

# --- tests ---
p = ROOT / "src/api/searchCatalog.test.ts"
if p.exists():
    t = p.read_text(encoding="utf-8")
    t = t.replace("import { mapTenraiAnimeToEntry } from './tenrai';\n", "")
    t = re.sub(
        r"test\('merges Tenrai upcoming search entries against existing MAL-linked AniList results', \(\) => \{[\s\S]*?\n\}\);\n",
        "test('mergeAnimeSearchResults prefers AniList entry over upcoming-only duplicate', () => {\n  const anilist = {\n    ...createFallbackAnimeEntry('anilist'),\n    malId: 21,\n    title: 'One Piece',\n    status: 'RELEASING',\n    isUpcoming: false,\n  };\n  const upcoming = {\n    ...createFallbackAnimeEntry('upcoming'),\n    malId: 21,\n    title: 'One Piece',\n    status: 'NOT_YET_RELEASED',\n    isUpcoming: true,\n    synopsis: 'Upcoming synopsis',\n  };\n  const [merged] = mergeAnimeSearchResults([upcoming], [anilist]);\n  assert.equal(merged.id, 'anilist');\n  assert.equal(merged.isUpcoming, false);\n});\n\n",
        t,
        count=1,
    )
    t = re.sub(
        r"test\('shouldQueryTenraiForSearch skips Tenrai for airing/finished searches and allows unreleased/empty', \(\) => \{[\s\S]*?\n\}\);\n",
        "test('shouldQueryTenraiForSearch always returns false after Tenrai removal', () => {\n  assert.equal(shouldQueryTenraiForSearch('One Piece', []), false);\n  assert.equal(shouldQueryTenraiForSearch('Frieren', [createFallbackAnimeEntry('1')]), false);\n});\n\n",
        t,
        count=1,
    )
    t = re.sub(
        r"test\('mergeAnimeSearchResults never lets Tenrai upcoming data overwrite a released entry', \(\) => \{[\s\S]*?\n\}\);\n",
        "test('mergeAnimeSearchResults never lets upcoming data overwrite a released entry', () => {\n  const released = {\n    ...createFallbackAnimeEntry('released'),\n    malId: 1,\n    title: 'Released Show',\n    status: 'FINISHED',\n    isUpcoming: false,\n  };\n  const upcoming = {\n    ...createFallbackAnimeEntry('upcoming'),\n    malId: 1,\n    title: 'Released Show',\n    status: 'NOT_YET_RELEASED',\n    isUpcoming: true,\n  };\n  const [merged] = mergeAnimeSearchResults([upcoming], [released]);\n  assert.equal(merged.id, 'released');\n  assert.equal(merged.isUpcoming, false);\n});\n\n",
        t,
        count=1,
    )
    p.write_text(t, encoding="utf-8")
    print("tests")

print("DONE")
