#!/usr/bin/env python3
"""Preserve Anikura catalog banners across AniList detail merge."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

dp = ROOT / "src/pages/DetailPage.tsx"
t = dp.read_text(encoding="utf-8")
if "const live = animeRef.current.id === base.id" not in t:
    old = (
        "        const enrichedBase = {\n"
        "          ...detailed,\n"
        "          malId: detailed.malId || base.malId,\n"
        "          anilistId: detailed.anilistId || base.anilistId || numericId,\n"
        "          kitsuId: detailed.kitsuId || base.kitsuId,\n"
        "          tmdbId: detailed.tmdbId || base.tmdbId,\n"
        "          anikuraId: detailed.anikuraId || base.anikuraId,\n"
        "          anikuraPoster: detailed.anikuraPoster || base.anikuraPoster,\n"
        "          anikuraBanner: detailed.anikuraBanner || base.anikuraBanner,\n"
        "          anikuraEpisodes: detailed.anikuraEpisodes || base.anikuraEpisodes,\n"
        "          anikuraTitle: detailed.anikuraTitle || base.anikuraTitle,\n"
        "          anikuraSynopsis: detailed.anikuraSynopsis || base.anikuraSynopsis,\n"
        "          posterUrl: base.anikuraPoster || detailed.posterUrl,\n"
        "          bannerImage: base.anikuraBanner || detailed.bannerImage,\n"
        "          heroUrl: base.anikuraBanner || detailed.heroUrl || detailed.bannerImage,\n"
        "          seasons: base.anikuraEpisodes\n"
        "            ? base.seasons\n"
        "            : hasPregroupedSequels\n"
        "            ? [\n"
        "                {\n"
        "                  ...((detailed.seasons ?? [])[0] ?? (base.seasons ?? [])[0]),\n"
        "                  animeId: detailed.id,\n"
        "                  title: detailed.title,\n"
        "                  synopsis: detailed.synopsis,\n"
        "                  posterUrl: detailed.posterUrl,\n"
        "                  heroImageUrl: detailed.anikuraBanner || detailed.bannerImage || detailed.heroUrl,\n"
        "                },\n"
        "                ...(base.seasons ?? []).slice(1),\n"
        "              ]\n"
        "            : detailed.seasons,"
    )
    new = (
        "        const live = animeRef.current.id === base.id ? animeRef.current : base;\n"
        "        const anikuraMeta = anikuraMetaRef.current;\n"
        "        const anikuraPoster =\n"
        "          anikuraMeta?.poster || live.anikuraPoster || detailed.anikuraPoster || base.anikuraPoster;\n"
        "        const anikuraBanner =\n"
        "          anikuraMeta?.banner || live.anikuraBanner || detailed.anikuraBanner || base.anikuraBanner;\n"
        "        const enrichedBase = {\n"
        "          ...detailed,\n"
        "          malId: detailed.malId || base.malId || live.malId,\n"
        "          anilistId: detailed.anilistId || base.anilistId || numericId,\n"
        "          kitsuId: detailed.kitsuId || base.kitsuId || live.kitsuId,\n"
        "          tmdbId: detailed.tmdbId || base.tmdbId || live.tmdbId,\n"
        "          anikuraId: anikuraMeta?.anikuraId || detailed.anikuraId || base.anikuraId || live.anikuraId,\n"
        "          anikuraPoster,\n"
        "          anikuraBanner,\n"
        "          anikuraEpisodes: detailed.anikuraEpisodes || base.anikuraEpisodes || live.anikuraEpisodes,\n"
        "          anikuraTitle: anikuraMeta?.title || detailed.anikuraTitle || base.anikuraTitle,\n"
        "          anikuraSynopsis: anikuraMeta?.synopsis || detailed.anikuraSynopsis || base.anikuraSynopsis,\n"
        "          posterUrl: anikuraPoster || detailed.posterUrl,\n"
        "          bannerImage: anikuraBanner || undefined,\n"
        "          heroUrl: anikuraBanner || undefined,\n"
        "          seasons: base.anikuraEpisodes || live.anikuraEpisodes\n"
        "            ? (live.seasons || base.seasons)\n"
        "            : hasPregroupedSequels\n"
        "            ? [\n"
        "                {\n"
        "                  ...((detailed.seasons ?? [])[0] ?? (base.seasons ?? [])[0]),\n"
        "                  animeId: detailed.id,\n"
        "                  title: detailed.title,\n"
        "                  synopsis: detailed.synopsis,\n"
        "                  posterUrl: anikuraPoster || detailed.posterUrl,\n"
        "                  heroImageUrl: anikuraBanner || undefined,\n"
        "                },\n"
        "                ...(base.seasons ?? []).slice(1),\n"
        "              ]\n"
        "            : detailed.seasons,"
    )
    if old not in t:
        raise SystemExit("DetailPage pattern missing")
    t = t.replace(old, new, 1)
    print("DetailPage race fixed")
else:
    print("DetailPage already fixed")
dp.write_text(t, encoding="utf-8")

sm = ROOT / "src/utils/seasonMedia.ts"
st = sm.read_text(encoding="utf-8")
st = st.replace(
    "const primaryBanner = seasonAnime.anikuraBanner || seasonAnime.bannerImage || (isBaseSeries ? (baseAnime.anikuraBanner || baseAnime.bannerImage) : undefined);",
    "const primaryBanner = seasonAnime.anikuraBanner || (isBaseSeries ? baseAnime.anikuraBanner : undefined);",
)
st = st.replace("[baseAnime.anikuraBanner, baseAnime.bannerImage, baseAnime.heroUrl]", "[baseAnime.anikuraBanner]")
st = st.replace("[entry.anikuraBanner, entry.bannerImage, entry.heroUrl]", "[entry.anikuraBanner]")
st = st.replace(
    "[entry.anikuraBanner, entry.bannerImage, entry.heroUrl, baseAnime.anikuraBanner, baseAnime.bannerImage, baseBackdrop]",
    "[entry.anikuraBanner, baseAnime.anikuraBanner, baseBackdrop]",
)
sm.write_text(st, encoding="utf-8")
print("seasonMedia updated")

cat = ROOT / "src/services/anikuraCatalog.ts"
ct = cat.read_text(encoding="utf-8")
ct = ct.replace(
    "bannerImage: metadata.banner || anime.bannerImage || anime.heroUrl,\n    heroUrl: metadata.banner || anime.heroUrl || anime.bannerImage,\n    anikuraBanner: metadata.banner || anime.anikuraBanner,",
    "bannerImage: metadata.banner || anime.anikuraBanner || undefined,\n    heroUrl: metadata.banner || anime.anikuraBanner || undefined,\n    anikuraBanner: metadata.banner || anime.anikuraBanner,",
)

for v in ("v1", "v2", "v3", "v4", "v5"):
    ct = ct.replace(
        f"const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.{v}:';",
        "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v6:';",
    )
cat.write_text(ct, encoding="utf-8")
print("DONE")
