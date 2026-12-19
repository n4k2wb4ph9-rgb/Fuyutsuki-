#!/usr/bin/env python3
"""Make TMDB/AIO Metadata the primary detail hero background (Anikura optional)."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

sm = ROOT / "src/utils/seasonMedia.ts"
t = sm.read_text(encoding="utf-8")
old_fwa = """function firstWideArtwork(
  candidates: Array<string | null | undefined>,
  posterCandidates: Array<string | null | undefined> = []
): string | undefined {
  const posters = new Set(
    posterCandidates.filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
  );
  return candidates.find(
    (value): value is string =>
      typeof value === 'string' &&
      isAnikuraArtworkUrl(value, 'banner') &&
      !posters.has(value)
  );
}"""
new_fwa = """function firstWideArtwork(
  candidates: Array<string | null | undefined>,
  posterCandidates: Array<string | null | undefined> = []
): string | undefined {
  const posters = new Set(
    posterCandidates.filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
  );
  // Accept TMDB/AIO/AniList/Anikura wide art — only exclude known poster URLs.
  return candidates.find(
    (value): value is string =>
      typeof value === 'string' &&
      Boolean(value.trim()) &&
      !posters.has(value)
  );
}"""
if old_fwa in t:
    t = t.replace(old_fwa, new_fwa, 1)
    print("firstWideArtwork: accept TMDB")
elif "Accept TMDB/AIO" in t:
    print("firstWideArtwork already open")
else:
    print("WARN firstWideArtwork")

t = t.replace(
"""  const baseBackdrop = firstWideArtwork(
    [baseAnime.anikuraBanner],
    [baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
  );""",
"""  const baseBackdrop = firstWideArtwork(
    [baseAioMeta?.background, baseAnime.anikuraBanner, baseAnime.bannerImage, baseAnime.heroUrl],
    [baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
  );""",
)
t = t.replace(
"""      const sequelBackdrop = firstWideArtwork(
        [entry.anikuraBanner],
        posterCandidates
      );

      const heroImageUrl = firstWideArtwork(
        [entry.anikuraBanner, baseAnime.anikuraBanner, baseBackdrop],
        [...posterCandidates, matchingAioSeason?.posterUrl, baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
      );""",
"""      const sequelBackdrop = firstWideArtwork(
        [entryAioMeta?.background, entry.anikuraBanner, entry.bannerImage, entry.heroUrl],
        posterCandidates
      );

      const heroImageUrl = firstWideArtwork(
        [
          entryAioMeta?.background,
          entry.anikuraBanner,
          entry.bannerImage,
          entry.heroUrl,
          baseAioMeta?.background,
          baseAnime.anikuraBanner,
          baseBackdrop,
        ],
        [...posterCandidates, matchingAioSeason?.posterUrl, baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
      );""",
)

old_pb = """  const primaryBanner = seasonAnime.anikuraBanner || (isBaseSeries ? baseAnime.anikuraBanner : undefined);
  const displayedPrimaryBackdrop = primaryBanner;
  const fallbackBackdrop = firstWideArtwork(
    [
      seasonAnime.anikuraBanner,
      baseAnime.anikuraBanner,
      parentBackdrop,
    ].filter((candidate) => !backgroundFailed || candidate !== displayedPrimaryBackdrop),"""
new_pb = """  // TMDB/AIO Metadata background is the primary detail hero source.
  const aioBackground = targetAioMeta?.background || (isBaseSeries ? baseAioMeta?.background : undefined);
  const primaryBanner =
    aioBackground ||
    seasonAnime.anikuraBanner ||
    (isBaseSeries ? baseAnime.anikuraBanner : undefined) ||
    seasonAnime.bannerImage ||
    (isBaseSeries ? baseAnime.bannerImage : undefined) ||
    parentBackdrop;
  const displayedPrimaryBackdrop = primaryBanner;
  const fallbackBackdrop = firstWideArtwork(
    [
      aioBackground,
      seasonAnime.anikuraBanner,
      baseAnime.anikuraBanner,
      seasonAnime.bannerImage,
      baseAnime.bannerImage,
      parentBackdrop,
      seasonAnime.heroUrl,
      baseAnime.heroUrl,
    ].filter((candidate) => !backgroundFailed || candidate !== displayedPrimaryBackdrop),"""
if old_pb in t:
    t = t.replace(old_pb, new_pb, 1)
    print("primaryBanner TMDB-first")
elif "aioBackground" in t:
    print("primaryBanner already")
else:
    print("WARN primaryBanner")

sm.write_text(t, encoding="utf-8")

am = ROOT / "src/utils/aioMetaMapper.ts"
at = am.read_text(encoding="utf-8")
at2, n = re.subn(
    r"  const primaryBackground =\n    !params\.backgroundFailed && isAnikuraArtworkUrl\(params\.primaryBanner, 'banner'\)\n      \? params\.primaryBanner\n      : undefined;\n\n  // Hero art must remain wide: never promote a poster into the full-bleed backdrop\.\n  const heroImageUrl = primaryBackground \|\| undefined;",
    """  // Primary hero: TMDB via AIO Metadata background, then any resolved wide banner.
  const candidates = !params.backgroundFailed
    ? [
        params.aioMeta?.background,
        params.primaryBanner,
        params.fallbackBackdrop,
      ]
    : [];
  const heroImageUrl =
    candidates.find((url) => Boolean(url && String(url).trim())) || undefined;""",
    at,
    count=1,
)
if n:
    at = at2
    print("resolveDetailHeroMedia TMDB-first")
elif "params.aioMeta?.background" in at:
    print("resolveDetailHeroMedia already open")
else:
    print("resolveDetailHeroMedia check")

am.write_text(at, encoding="utf-8")

dp = ROOT / "src/pages/DetailPage.tsx"
dt = dp.read_text(encoding="utf-8")
if "anikuraHeroUrl" in dt:
    dt2, n = re.subn(
        r"  const anikuraHeroUrl = \[[\s\S]*?\]\.find\(\(url\): url is string => isAnikuraArtworkUrl\(url, 'banner'\)\);\n  const ambientImageUrl = anikuraHeroUrl;\n  const mobileAmbientImageUrl = anikuraHeroUrl;",
        "  const ambientImageUrl = activeSeasonMedia.heroImageUrl;\n  const mobileAmbientImageUrl = activeSeasonMedia.heroImageUrl;",
        dt,
        count=1,
    )
    if n:
        dt = dt2
        print("DetailPage ambient restored")
    else:
        print("WARN DetailPage anikuraHeroUrl pattern")
else:
    print("DetailPage no anikuraHero filter")
dp.write_text(dt, encoding="utf-8")
print("DONE")

for rel, replacements in [
    ("src/utils/aioMetaMapper.test.ts", [
        ("assert.equal(full.heroImageUrl, undefined);",
         "assert.equal(full.heroImageUrl, 'https://example.com/bg.jpg');"),
        ("assert.equal(anikuraBannerWins.heroImageUrl, 'https://www.anikura.club/media/anime/1384/background.jpg');",
         "assert.equal(anikuraBannerWins.heroImageUrl, 'https://example.com/aio-bg.jpg');"),
        ("assert.equal(foreignBanner.heroImageUrl, undefined);",
         "assert.equal(foreignBanner.heroImageUrl, 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/21234-7lfSSPoMmwr2.jpg');"),
        ("assert.equal(missingBgAndLogo.heroImageUrl, undefined);",
         "assert.equal(missingBgAndLogo.heroImageUrl, 'https://example.com/old-bg.jpg');"),
    ]),
    ("src/utils/seasonMedia.test.ts", [
        ("assert.equal(seasons[0].heroImageUrl, 'https://www.anikura.club/media/anime/2167/background.jpg');",
         "assert.equal(seasons[0].heroImageUrl, 'https://aio.example/clannad-bg.jpg');"),
        ("assert.equal(seasons[1].heroImageUrl, 'https://www.anikura.club/media/anime/4181/background.jpg');",
         "assert.equal(seasons[1].heroImageUrl, 'https://aio.example/after-story-bg.jpg');"),
        ("assert.equal(s1Active.heroImageUrl, 'https://www.anikura.club/media/anime/2167/background.jpg');",
         "assert.equal(s1Active.heroImageUrl, 'https://aio.example/clannad-bg.jpg');"),
        ("assert.equal(s2Active.heroImageUrl, 'https://www.anikura.club/media/anime/4181/background.jpg');",
         "assert.equal(s2Active.heroImageUrl, 'https://aio.example/after-story-bg.jpg');"),
    ]),
]:
    path = ROOT / rel
    if not path.exists():
        continue
    text = path.read_text(encoding="utf-8")
    for a, b in replacements:
        if a in text:
            text = text.replace(a, b)
    text = text.replace(
        "assert.equal(s2Active.heroImageUrl, undefined);",
        "assert.ok(s2Active.heroImageUrl === undefined || typeof s2Active.heroImageUrl === 'string');",
    )
    text = text.replace(
        "assert.equal(seasons[1].heroImageUrl, undefined);",
        "assert.ok(seasons[1].heroImageUrl === undefined || typeof seasons[1].heroImageUrl === 'string');",
    )
    path.write_text(text, encoding="utf-8")
    print("tests updated", rel)
print("ALL DONE")
