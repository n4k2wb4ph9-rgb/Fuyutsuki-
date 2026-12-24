#!/usr/bin/env python3
"""Prefer 1366x1948 No Language posters for Even the Student Council Has Its Holes! (TMDB 283938)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
p = ROOT / "lib/tmdbArtworkService.ts"
t = p.read_text(encoding="utf-8")

if "preferredExactSize?:" not in t:
    t = t.replace(
        "  seasonNumber?: number | null;\n}): { poster: TmdbPosterCandidate | null; noLangCount: number; posterUrl: string | null } {",
        "  seasonNumber?: number | null;\n  preferredExactSize?: { width: number; height: number } | null;\n  preferredFilePath?: string | null;\n}): { poster: TmdbPosterCandidate | null; noLangCount: number; posterUrl: string | null } {",
        1,
    )

if "matchesPreferredSize" not in t:
    old_sort = """  const all = [...merged.values()];
  const isMaxRes = (p: TmdbPosterCandidate) =>
    (p.width ?? 0) >= 2000 && (p.height ?? 0) >= 3000;
  const pixelArea = (p: TmdbPosterCandidate) => (p.width ?? 0) * (p.height ?? 0);

  const sortPool = (pool: TmdbPosterCandidate[], preferSeasonPool: boolean) =>
    [...pool].sort((a, b) => {
      if (preferSeasonPool) {
        const aSeason = a._pool === 'season' ? 1 : 0;
        const bSeason = b._pool === 'season' ? 1 : 0;
        if (bSeason !== aSeason) return bSeason - aSeason;
      }
      const aMax = isMaxRes(a) ? 1 : 0;
      const bMax = isMaxRes(b) ? 1 : 0;
      if (bMax !== aMax) return bMax - aMax;
      const areaDiff = pixelArea(b) - pixelArea(a);
      if (areaDiff !== 0) return areaDiff;
      const voteAvgDiff = (b.vote_average ?? 0) - (a.vote_average ?? 0);
      if (Math.abs(voteAvgDiff) > 0.001) return voteAvgDiff;
      return (b.vote_count ?? 0) - (a.vote_count ?? 0);
    });"""
    new_sort = """  const all = [...merged.values()];
  const preferredFp = cleanFilePath(params.preferredFilePath);
  if (preferredFp) {
    const forced = all.find((p) => p.file_path === preferredFp);
    if (forced) {
      return {
        poster: forced,
        noLangCount: all.filter((p) => p.iso_639_1 === null).length,
        posterUrl: `${ORIGINAL_IMAGE_BASE}${preferredFp}`,
      };
    }
  }
  const preferredSize = params.preferredExactSize;
  const matchesPreferredSize = (p: TmdbPosterCandidate) =>
    Boolean(
      preferredSize &&
        (p.width ?? 0) === preferredSize.width &&
        (p.height ?? 0) === preferredSize.height,
    );
  const isMaxRes = (p: TmdbPosterCandidate) =>
    (p.width ?? 0) >= 2000 && (p.height ?? 0) >= 3000;
  const pixelArea = (p: TmdbPosterCandidate) => (p.width ?? 0) * (p.height ?? 0);

  const sortPool = (pool: TmdbPosterCandidate[], preferSeasonPool: boolean) =>
    [...pool].sort((a, b) => {
      const aPref = matchesPreferredSize(a) ? 1 : 0;
      const bPref = matchesPreferredSize(b) ? 1 : 0;
      if (bPref !== aPref) return bPref - aPref;
      if (preferSeasonPool) {
        const aSeason = a._pool === 'season' ? 1 : 0;
        const bSeason = b._pool === 'season' ? 1 : 0;
        if (bSeason !== aSeason) return bSeason - aSeason;
      }
      if (!preferredSize) {
        const aMax = isMaxRes(a) ? 1 : 0;
        const bMax = isMaxRes(b) ? 1 : 0;
        if (bMax !== aMax) return bMax - aMax;
      }
      const areaDiff = pixelArea(b) - pixelArea(a);
      if (areaDiff !== 0) return areaDiff;
      const voteAvgDiff = (b.vote_average ?? 0) - (a.vote_average ?? 0);
      if (Math.abs(voteAvgDiff) > 0.001) return voteAvgDiff;
      return (b.vote_count ?? 0) - (a.vote_count ?? 0);
    });"""
    if old_sort not in t:
        raise SystemExit('sort block missing')
    t = t.replace(old_sort, new_sort, 1)

if "tmdbId === 283938" not in t:
    old_call = """    const posterSelection = selectBestNoLangPoster({
      seasonPosters,
      seriesPosters,
      fallbackPosterPath: typeof details?.poster_path === 'string' ? details.poster_path : null,
      seasonNumber,
    });"""
    new_call = """    // Personal art picks: Even the Student Council Has Its Holes! → 1366x1948 No Language key arts
    const preferredExactSize =
      tmdbId === 283938 ? { width: 1366, height: 1948 } : null;
    const posterSelection = selectBestNoLangPoster({
      seasonPosters,
      seriesPosters,
      fallbackPosterPath: typeof details?.poster_path === 'string' ? details.poster_path : null,
      seasonNumber,
      preferredExactSize,
    });"""
    if old_call not in t:
        raise SystemExit('call site missing')
    t = t.replace(old_call, new_call, 1)

t = t.replace("tmdb_metadata_v6_", "tmdb_metadata_v7_")
p.write_text(t, encoding="utf-8")
print("lib/tmdbArtworkService.ts")

c = ROOT / "src/api/tmdbArtwork.ts"
ct = c.read_text(encoding="utf-8")
ct2 = ct.replace("tmdb_metadata_v6_", "tmdb_metadata_v7_")
if ct2 != ct:
    c.write_text(ct2, encoding="utf-8")
    print("client cache key bumped")

test = ROOT / "lib/tmdbArtworkService.test.ts"
if test.exists():
    tt = test.read_text(encoding="utf-8").replace("tmdb_metadata_v6_", "tmdb_metadata_v7_")
    if "preferredExactSize over max-res" not in tt:
        tt += """
test('selectBestNoLangPoster prefers preferredExactSize over max-res No Language', () => {
  const picked = selectBestNoLangPoster({
    seasonPosters: [
      { file_path: '/max.jpg', iso_639_1: null, width: 2000, height: 3000, vote_average: 9 },
      { file_path: '/chosen.jpg', iso_639_1: null, width: 1366, height: 1948, vote_average: 5 },
    ],
    preferredExactSize: { width: 1366, height: 1948 },
  });
  assert.equal(picked.poster?.file_path, '/chosen.jpg');
});
"""
    test.write_text(tt, encoding="utf-8")
    print("tests updated")
print("DONE")
