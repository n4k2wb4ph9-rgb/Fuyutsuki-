#!/usr/bin/env python3
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
p = ROOT / "lib/tmdbArtworkService.ts"
t = p.read_text(encoding="utf-8")

start = t.find("/** Selects the English-first TMDB title logo")
if start < 0:
    raise SystemExit("logo fn start missing")
end = t.find("/** Deduplicates, filters to YouTube", start)
if end < 0:
    end = t.find("export function mergeAndSortYoutubeVideos", start)
if end < 0:
    raise SystemExit("logo fn end missing")

new_fn = """/** Selects the English-first TMDB title logo preserving TMDB order within the chosen language pool. */
export function selectSeasonTitleLogo(
  rawLogos: unknown,
  options?: {
    preferredExactSize?: { width: number; height: number } | null;
    preferredFilePath?: string | null;
  },
): string | null {
  const candidates = (Array.isArray(rawLogos) ? rawLogos : [])
    .map(asRecord)
    .filter((item): item is Record<string, unknown> => Boolean(item && cleanFilePath(item.file_path)));

  const preferredFp = cleanFilePath(options?.preferredFilePath);
  if (preferredFp) {
    const forced = candidates.find((item) => cleanFilePath(item.file_path) === preferredFp);
    if (forced) return `${ORIGINAL_IMAGE_BASE}${preferredFp}`;
  }

  const english = candidates.filter((item) => item.iso_639_1 === 'en');
  const japanese = candidates.filter((item) => item.iso_639_1 === 'ja');
  const noLang = candidates.filter((item) => item.iso_639_1 === null);
  let pool = english.length > 0 ? english : japanese.length > 0 ? japanese : noLang;

  const pref = options?.preferredExactSize;
  if (pref && pool.length > 1) {
    const sized = pool.filter(
      (item) =>
        Number(item.width) === pref.width && Number(item.height) === pref.height,
    );
    if (sized.length > 0) pool = sized;
  }

  const winnerPath = cleanFilePath(pool[0]?.file_path);
  return winnerPath ? `${ORIGINAL_IMAGE_BASE}${winnerPath}` : null;
}

"""
t = t[:start] + new_fn + t[end:]

old = """    // Strictly use ONLY this season's logo array — never inherit Season 1's logo.
    const logoUrl = selectSeasonTitleLogo(seasonLogosRaw);"""
new = """    // Prefer season logos; Season 1 falls back to series logos (EN clearlogos often live there).
    const seriesLogosRaw = asRecord(seriesImagesRes.json)?.logos;
    const seasonLogoCount = Array.isArray(seasonLogosRaw) ? seasonLogosRaw.length : 0;
    const logoSource =
      seasonLogoCount > 0
        ? seasonLogosRaw
        : seasonNumber === 1
          ? seriesLogosRaw
          : seasonLogosRaw;
    // Hello, I Am a Witch… — English clearlogo 1190x531
    const preferredLogoSize =
      tmdbId === 313068 ? { width: 1190, height: 531 } : null;
    const logoUrl = selectSeasonTitleLogo(logoSource, {
      preferredExactSize: preferredLogoSize,
    });"""
if "tmdbId === 313068" not in t:
    if old not in t:
        raise SystemExit("logo call site missing")
    t = t.replace(old, new, 1)

for a in ("tmdb_metadata_v8_", "tmdb_metadata_v7_", "tmdb_metadata_v6_"):
    t = t.replace(a, "tmdb_metadata_v9_")

p.write_text(t, encoding="utf-8")
print("patched service", "313068" in t, "seriesLogosRaw" in t)

c = ROOT / "src/api/tmdbArtwork.ts"
if c.exists():
    ct = c.read_text(encoding="utf-8")
    for a in ("tmdb_metadata_v8_", "tmdb_metadata_v7_", "tmdb_metadata_v6_"):
        ct = ct.replace(a, "tmdb_metadata_v9_")
    c.write_text(ct, encoding="utf-8")
    print("client cache")

test = ROOT / "lib/tmdbArtworkService.test.ts"
if test.exists():
    tt = test.read_text(encoding="utf-8")
    for a in ("tmdb_metadata_v8_", "tmdb_metadata_v7_", "tmdb_metadata_v6_"):
        tt = tt.replace(a, "tmdb_metadata_v9_")
    if "selectSeasonTitleLogo," not in tt:
        tt = tt.replace("  selectBestNoLangPoster,", "  selectBestNoLangPoster,\n  selectSeasonTitleLogo,", 1)
    if "selectSeasonTitleLogo prefers preferredExactSize" not in tt:
        tt += """
test('selectSeasonTitleLogo prefers preferredExactSize English logo', () => {
  const url = selectSeasonTitleLogo(
    [
      { file_path: '/small-en.png', iso_639_1: 'en', width: 500, height: 200 },
      { file_path: '/witch-en.png', iso_639_1: 'en', width: 1190, height: 531 },
    ],
    { preferredExactSize: { width: 1190, height: 531 } },
  );
  assert.ok(url && url.endsWith('/witch-en.png'));
});
"""
    test.write_text(tt, encoding="utf-8")
    print("tests")
print("DONE")
