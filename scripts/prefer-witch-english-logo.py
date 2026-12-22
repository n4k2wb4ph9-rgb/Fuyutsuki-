#!/usr/bin/env python3
"""Use English series clearlogo for Hello, I Am a Witch… (TMDB 313068)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
p = ROOT / "lib/tmdbArtworkService.ts"
t = p.read_text(encoding="utf-8")

old_fn = """/** Selects the English-first TMDB title logo preserving TMDB order within the chosen language pool. */
export function selectSeasonTitleLogo(rawLogos: unknown): string | null {
  const candidates = (Array.isArray(rawLogos) ? rawLogos : [])
    .map(asRecord)
    .filter((item): item is Record<string, unknown> => Boolean(item && cleanFilePath(item.file_path)));

  const english = candidates.filter((item) => item.iso_639_1 === 'en');
  const japanese = candidates.filter((item) => item.iso_639_1 === 'ja');
  const noLang = candidates.filter((item) => item.iso_639_1 === null);
  const pool = english.length > 0 ? english : japanese.length > 0 ? japanese : noLang;
  const winnerPath = cleanFilePath(pool[0]?.file_path);
  return winnerPath ? `${ORIGINAL_IMAGE_BASE}${winnerPath}` : null;
}"""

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
}"""

if "preferredExactSize?: { width: number; height: number }" not in t:
    if old_fn not in t:
        raise SystemExit('selectSeasonTitleLogo not found')
    t = t.replace(old_fn, new_fn, 1)

old_logo = """    // Strictly use ONLY this season's logo array — never inherit Season 1's logo.
    const logoUrl = selectSeasonTitleLogo(seasonLogosRaw);"""
new_logo = """    // Prefer season logos; for Season 1 fall back to series logos (often where EN clearlogos live).
    const seriesLogosRaw = asRecord(seriesImagesRes.json)?.logos;
    const seasonLogoCount = Array.isArray(seasonLogosRaw) ? seasonLogosRaw.length : 0;
    const logoSource =
      seasonLogoCount > 0
        ? seasonLogosRaw
        : seasonNumber === 1
          ? seriesLogosRaw
          : seasonLogosRaw;
    // Hello, I Am a Witch… — prefer English clearlogo (1190x531).
    const preferredLogoSize =
      tmdbId === 313068 ? { width: 1190, height: 531 } : null;
    const logoUrl = selectSeasonTitleLogo(logoSource, {
      preferredExactSize: preferredLogoSize,
    });"""

if "tmdbId === 313068" not in t:
    if old_logo not in t:
        # maybe already partially applied
        if "seriesLogosRaw" not in t:
            raise SystemExit('logo call site missing')
    else:
        t = t.replace(old_logo, new_logo, 1)

# bump cache if still v7
if "tmdb_metadata_v7_" in t:
    t = t.replace("tmdb_metadata_v7_", "tmdb_metadata_v8_")
elif "tmdb_metadata_v6_" in t:
    t = t.replace("tmdb_metadata_v6_", "tmdb_metadata_v8_")

p.write_text(t, encoding="utf-8")
print("service")

for rel in ("src/api/tmdbArtwork.ts", "lib/tmdbArtworkService.test.ts"):
    f = ROOT / rel
    if not f.exists():
        continue
    txt = f.read_text(encoding="utf-8")
    txt2 = txt.replace("tmdb_metadata_v7_", "tmdb_metadata_v8_").replace("tmdb_metadata_v6_", "tmdb_metadata_v8_")
    if rel.endswith(".test.ts") and "selectSeasonTitleLogo prefers preferredExactSize" not in txt2:
        if "selectSeasonTitleLogo," not in txt2:
            txt2 = txt2.replace(
                "  selectBestNoLangPoster,",
                "  selectBestNoLangPoster,\n  selectSeasonTitleLogo,",
                1,
            )
        txt2 += """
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
    f.write_text(txt2, encoding="utf-8")
    print(rel)
print("DONE")
