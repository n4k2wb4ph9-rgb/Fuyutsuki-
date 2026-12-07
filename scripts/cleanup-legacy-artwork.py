#!/usr/bin/env python3
"""Remove legacy logo pipelines. AIO Metadata is the only clearlogo source."""
from pathlib import Path
import sys

def fail(msg):
    print(msg, file=sys.stderr)
    raise SystemExit(1)

# ---------- tvdb.ts ----------
tvdb_path = Path('src/api/tvdb.ts')
tvdb = tvdb_path.read_text()
if 'fetchTvdbClearLogo' in tvdb:
    s = tvdb.index('interface TvdbArtwork {')
    e = tvdb.index('interface TvdbEpisodeRecord {')
    tvdb = tvdb[:s] + tvdb[e:]
if 'parseAniListToTvdbCsv' not in tvdb:
    tvdb = tvdb.replace(
        "import type { EpisodeItem, ArtTheme } from '../data/mockData';\n",
        "import type { EpisodeItem, ArtTheme } from '../data/mockData';\n"
        "import { parseAniListToTvdbCsv, type TvdbMappingEntry } from '../utils/catalog';\n",
    )
if 'loadAniListToTvdbMap' not in tvdb:
    mapping = """
const ANILIST_TO_TVDB_CSV_URL =
  'https://raw.githubusercontent.com/noggl/AniListToTVDB/main/mapping.csv';
const TVDB_MAPPING_STORAGE_KEY = 'anilist_tvdb_mapping_v1';

let tvdbMappingCache: Record<string, TvdbMappingEntry> | null = null;
let tvdbMappingInFlight: Promise<Record<string, TvdbMappingEntry>> | null = null;

/** AniList to TVDB id map (episode enrichment only, not logos). */
export async function loadAniListToTvdbMap(
  signal?: AbortSignal
): Promise<Record<string, TvdbMappingEntry>> {
  if (tvdbMappingCache) return tvdbMappingCache;

  try {
    const cachedRaw = sessionStorage.getItem(TVDB_MAPPING_STORAGE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as Record<string, TvdbMappingEntry>;
      if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
        tvdbMappingCache = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore
  }

  if (!tvdbMappingInFlight) {
    tvdbMappingInFlight = fetch(ANILIST_TO_TVDB_CSV_URL, { signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Mapping CSV returned HTTP ${res.status}`);
        return res.text();
      })
      .then((csvText) => {
        const parsed = parseAniListToTvdbCsv(csvText);
        tvdbMappingCache = parsed;
        try {
          sessionStorage.setItem(TVDB_MAPPING_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // ignore
        }
        return parsed;
      })
      .finally(() => {
        tvdbMappingInFlight = null;
      });
  }

  return tvdbMappingInFlight;
}

"""
    i = tvdb.index('export async function fetchTvdbSeriesEpisodes')
    tvdb = tvdb[:i] + mapping + tvdb[i:]
tvdb_path.write_text(tvdb)
print('tvdb.ts OK')

# ---------- DetailPage ----------
det_path = Path('src/pages/DetailPage.tsx')
det = det_path.read_text()
det = det.replace(
    "import { loadAniListToTvdbMap } from '../hooks/useAnimeLogoWaterfall';\n",
    "import { loadAniListToTvdbMap } from '../api/tvdb';\n",
)
if "from '../hooks/useAnimeLogoWaterfall'" in det:
    fail('DetailPage still imports useAnimeLogoWaterfall')
det_path.write_text(det)
print('DetailPage OK')

# ---------- catalog.ts ----------
cat_path = Path('src/utils/catalog.ts')
c = cat_path.read_text()
if 'extractAniZipLogoAndSubtitle' in c:
    c = c[: c.index('export interface AniZipMappingPayload')] + c[c.index('export interface TvdbMappingEntry') :]
if 'extractFanartLogoUrl' in c:
    c = c[: c.index('interface FanartLogoItem')] + c[c.index('export function formatSeasonYear') :]
if 'extractFanartLogoUrl' in c or 'extractAniZipLogoAndSubtitle' in c:
    fail('catalog still has logo extractors')
cat_path.write_text(c)
print('catalog.ts OK')

# ---------- catalog.test.ts ----------
test_path = Path('src/utils/catalog.test.ts')
if test_path.exists():
    t = test_path.read_text()
    t = t.replace('  extractAniZipLogoAndSubtitle,\n', '').replace('  extractFanartLogoUrl,\n', '')
    for marker in ["test('extractAniZipLogoAndSubtitle", "test('extractFanartLogoUrl"]:
        while marker in t:
            s = t.index(marker)
            e = t.index('\n});\n', s) + 5
            t = t[:s] + t[e:]
    test_path.write_text(t)
    print('catalog.test.ts OK')

# ---------- server.ts ----------
srv_path = Path('server.ts')
srv = srv_path.read_text()
srv = srv.replace(
"""import {
  getImageConfig,
  isTmdbConfigured,
  resolveAnimeArtwork,
  type TmdbMediaType,
} from './lib/tmdbArtwork.ts';
""",
    '',
)

def remove_route(text, path):
    marker = f"app.get('{path}'"
    if marker not in text:
        return text
    s = text.index(marker)
    while s > 0 and text[s - 1] in ' \t\n':
        s -= 1
        if text[s] == '\n':
            break
    i = text.index('{', s)
    depth = 0
    while i < len(text):
        ch = text[i]
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                i += 1
                break
        i += 1
    if text.startswith(');', i):
        i += 2
    if i < len(text) and text[i] == '\n':
        i += 1
    return text[:s] + '\n' + text[i:]

srv = remove_route(srv, '/api/tmdb/config')
srv = remove_route(srv, '/api/tmdb/artwork')
if '/api/tmdb' in srv or 'tmdbArtwork' in srv:
    fail('server still references TMDB artwork routes')
srv_path.write_text(srv)
print('server.ts OK')

# ---------- delete ----------
for f in [
    'src/hooks/useAnimeLogoWaterfall.ts',
    'src/api/tmdb.ts',
    'lib/tmdbArtwork.ts',
    'lib/tmdbArtwork.test.ts',
]:
    p = Path(f)
    if p.exists():
        p.unlink()
        print('deleted', f)
    else:
        print('already gone', f)

print('ALL DONE')
