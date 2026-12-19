#!/usr/bin/env python3
"""Reject non-Anikura URLs for detail hero; force Anikura CDN after catalog fill."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

p = ROOT / "src/components/ArtworkDisplay.tsx"
t = p.read_text(encoding="utf-8")

patterns = [
    (
        r": strictWideArtwork && variant === 'hero'\s*\?\s*(?://[^\n]*\n\s*)?\[imageUrl, anikuraBannerResolved\]\.find\(\s*\(candidate\) =>\s*Boolean\(candidate\?\.trim\(\)\) &&\s*candidate !== anime\?\.posterUrl &&\s*candidate !== anime\?\.anikuraPoster\s*\)",
        """: strictWideArtwork && variant === 'hero'
        ? (() => {
            const isAnikuraHosted = (url?: string) =>
              Boolean(url && /(?:^|\.)anikura\.club\/media\//i.test(url));
            const candidates = [
              isAnikuraHosted(imageUrl) ? imageUrl : undefined,
              anikuraBannerResolved,
              anime?.anikuraId
                ? `https://www.anikura.club/media/anime/${anime.anikuraId}/background.jpg`
                : undefined,
            ];
            return candidates.find(
              (candidate) =>
                Boolean(candidate?.trim()) &&
                candidate !== anime?.posterUrl &&
                candidate !== anime?.anikuraPoster &&
                (isAnikuraHosted(candidate) || !candidates.some(isAnikuraHosted))
            );
          })()""",
    ),
]

applied = False
for pat, repl in patterns:
    t2, n = re.subn(pat, repl, t, count=1)
    if n:
        t = t2
        applied = True
        print("ArtworkDisplay regex replace", n)

if not applied:
    if "isAnikuraHosted" in t and "strictWideArtwork && variant === 'hero'" in t:
        print("ArtworkDisplay already host-filtered")
    else:
        old = """      : strictWideArtwork && variant === 'hero'
        ? // Anikura catalog/CDN only — never AniList/TMDB bannerImage as detail hero
          [imageUrl, anikuraBannerResolved].find(
            (candidate) =>
              Boolean(candidate?.trim()) &&
              candidate !== anime?.posterUrl &&
              candidate !== anime?.anikuraPoster
          )
        : getAnimeArtworkUrl(anime, settings.artworkStyle, variant, imageUrl);"""
        new = """      : strictWideArtwork && variant === 'hero'
        ? (() => {
            const isAnikuraHosted = (url?: string) =>
              Boolean(url && /(?:^|\.)anikura\.club\/media\//i.test(url));
            const candidates = [
              isAnikuraHosted(imageUrl) ? imageUrl : undefined,
              anikuraBannerResolved,
              anime?.anikuraId
                ? `https://www.anikura.club/media/anime/${anime.anikuraId}/background.jpg`
                : undefined,
            ];
            return candidates.find(
              (candidate) =>
                Boolean(candidate?.trim()) &&
                candidate !== anime?.posterUrl &&
                candidate !== anime?.anikuraPoster &&
                (isAnikuraHosted(candidate) || !candidates.some(isAnikuraHosted))
            );
          })()
        : getAnimeArtworkUrl(anime, settings.artworkStyle, variant, imageUrl);"""
        if old in t:
            t = t.replace(old, new, 1)
            print("ArtworkDisplay literal replace")
        else:
            print("WARN ArtworkDisplay pattern missing")

p.write_text(t, encoding="utf-8")

cat = ROOT / "src/services/anikuraCatalog.ts"
ct = cat.read_text(encoding="utf-8")
if "Never let AniList/TMDB banners masquerade" not in ct:
    needle = """    normalized = await fillMissingArtworkFromAniList({
      ...normalized,
      malId: normalized.malId || ids.malId || input.malId,
      anilistId: normalized.anilistId || ids.anilistId || input.anilistId,
    }, options.signal);"""
    after = """    normalized = await fillMissingArtworkFromAniList({
      ...normalized,
      malId: normalized.malId || ids.malId || input.malId,
      anilistId: normalized.anilistId || ids.anilistId || input.anilistId,
    }, options.signal);
    // Never let AniList/TMDB banners masquerade as Anikura art on the detail hero.
    {
      const anikuraId = normalized.anikuraId || normalized.id;
      const numericAnikuraId =
        (typeof anikuraId === 'number' && anikuraId > 0 ? anikuraId : undefined) ||
        (typeof anikuraId === 'string' && /^\\d+$/.test(anikuraId) ? Number(anikuraId) : undefined);
      if (numericAnikuraId) {
        const cdnBanner = `https://www.anikura.club/media/anime/${numericAnikuraId}/background.jpg`;
        const cdnPoster = `https://www.anikura.club/media/anime/${numericAnikuraId}/poster.jpg`;
        const bannerIsAnikura = Boolean(normalized.banner && /anikura\\.club\\/media\\//i.test(normalized.banner));
        const posterIsAnikura = Boolean(normalized.poster && /anikura\\.club\\/media\\//i.test(normalized.poster));
        if (!bannerIsAnikura) normalized = { ...normalized, banner: cdnBanner };
        if (!posterIsAnikura) normalized = { ...normalized, poster: cdnPoster };
      }
    }"""
    if needle in ct:
        ct = ct.replace(needle, after, 1)
        print("catalog CDN force added")
    else:
        print("WARN catalog fill needle missing")
else:
    print("catalog CDN force already present")

ct = ct.replace(
    """  if (needsPoster && art.poster) next.poster = art.poster;
  if (needsBanner && art.banner) next.banner = art.banner;""",
    """  if (needsPoster && art.poster) next.poster = art.poster;
  const hasAnikuraId = Boolean(next.anikuraId || next.id);
  if (needsBanner && art.banner && !hasAnikuraId) next.banner = art.banner;""",
    1,
)
cat.write_text(ct, encoding="utf-8")

for v in ("v1", "v2", "v3", "v4", "v5", "v6"):
    ct = cat.read_text(encoding="utf-8")
    ct = ct.replace(
        f"const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.{v}:';",
        "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v7:';",
    )
    cat.write_text(ct, encoding="utf-8")

print("DONE")
