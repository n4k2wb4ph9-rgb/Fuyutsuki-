#!/usr/bin/env python3
"""Force detail hero to use Anikura only — never AniList bannerImage."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
p = ROOT / "src/components/ArtworkDisplay.tsx"
t = p.read_text(encoding="utf-8")

old = """      : strictWideArtwork && variant === 'hero'
        ? [imageUrl, anime?.anikuraBanner, anime?.bannerImage, anime?.heroUrl].find(
            (candidate) =>
              Boolean(candidate?.trim()) &&
              candidate !== anime?.posterUrl &&
              candidate !== anime?.anikuraPoster
          )
        : getAnimeArtworkUrl(anime, settings.artworkStyle, variant, imageUrl);"""

new = """      : strictWideArtwork && variant === 'hero'
        ? // Anikura catalog/CDN only — never AniList/TMDB bannerImage as detail hero
          [
            imageUrl,
            anime?.anikuraBanner,
            anime?.anikuraId
              ? `https://www.anikura.club/media/anime/${anime.anikuraId}/background.jpg`
              : undefined,
          ].find(
            (candidate) =>
              Boolean(candidate?.trim()) &&
              candidate !== anime?.posterUrl &&
              candidate !== anime?.anikuraPoster
          )
        : getAnimeArtworkUrl(anime, settings.artworkStyle, variant, imageUrl);"""

if old not in t:
    if "Anikura catalog/CDN only" in t or "never AniList/TMDB bannerImage" in t:
        print("ArtworkDisplay already patched")
    else:
        raise SystemExit("ArtworkDisplay hero select pattern not found")
else:
    t = t.replace(old, new, 1)
    print("ArtworkDisplay hero select patched")

if "resolvedAnikuraBanner" not in t:
    t = t.replace(
        "  const [resolvedAnikuraPoster, setResolvedAnikuraPoster] = useState<{\n    key: string;\n    url: string;\n  } | null>(null);",
        "  const [resolvedAnikuraPoster, setResolvedAnikuraPoster] = useState<{\n    key: string;\n    url: string;\n  } | null>(null);\n  const [resolvedAnikuraBanner, setResolvedAnikuraBanner] = useState<{\n    key: string;\n    url: string;\n  } | null>(null);",
        1,
    )
    t = t.replace(
        """  const anikuraPoster =
    (variant === 'poster' ? anime?.anikuraPoster : undefined) ||
    (resolvedAnikuraPoster?.key === lookupKey ? resolvedAnikuraPoster.url : undefined);""",
        """  const anikuraPoster =
    (variant === 'poster' ? anime?.anikuraPoster : undefined) ||
    (resolvedAnikuraPoster?.key === lookupKey ? resolvedAnikuraPoster.url : undefined);
  const anikuraBannerResolved =
    anime?.anikuraBanner ||
    (resolvedAnikuraBanner?.key === lookupKey ? resolvedAnikuraBanner.url : undefined) ||
    (anime?.anikuraId
      ? `https://www.anikura.club/media/anime/${anime.anikuraId}/background.jpg`
      : undefined);""",
        1,
    )
    t = t.replace(
        """          [
            imageUrl,
            anime?.anikuraBanner,
            anime?.anikuraId
              ? `https://www.anikura.club/media/anime/${anime.anikuraId}/background.jpg`
              : undefined,
          ].find(""",
        """          [imageUrl, anikuraBannerResolved].find(""",
        1,
    )
    t = t.replace(
        "    if (variant !== 'poster' || !anime || anikuraPoster) return;",
        """    const needsPoster = variant === 'poster' && !anikuraPoster;
    const needsBanner =
      variant === 'hero' &&
      strictWideArtwork &&
      !anime?.anikuraBanner &&
      !(resolvedAnikuraBanner?.key === lookupKey && resolvedAnikuraBanner.url);
    if (!anime || (!needsPoster && !needsBanner)) return;""",
        1,
    )
    t = t.replace(
        """      .then((metadata) => {
        if (controller.signal.aborted || !metadata?.poster) return;
        setResolvedAnikuraPoster({ key: lookupKey, url: metadata.poster });
      })""",
        """      .then((metadata) => {
        if (controller.signal.aborted || !metadata) return;
        if (needsPoster && metadata.poster) {
          setResolvedAnikuraPoster({ key: lookupKey, url: metadata.poster });
        }
        if (needsBanner && metadata.banner) {
          setResolvedAnikuraBanner({ key: lookupKey, url: metadata.banner });
        } else if (needsBanner && (metadata.anikuraId || metadata.id)) {
          const id = metadata.anikuraId || metadata.id;
          setResolvedAnikuraBanner({
            key: lookupKey,
            url: `https://www.anikura.club/media/anime/${id}/background.jpg`,
          });
        }
      })""",
        1,
    )
    print("ArtworkDisplay banner resolve added")

p.write_text(t, encoding="utf-8")

dp = ROOT / "src/components/DetailHeroSection.tsx"
dt = dp.read_text(encoding="utf-8")
old_art = """  const artworkAnime: AnimeEntry = {
    ...artworkSource,
    title: resolvedTitle,
    posterUrl: posterUrl || artworkSource.posterUrl,
    bannerImage: heroImageUrl || artworkSource.bannerImage,
    heroUrl: heroImageUrl || artworkSource.heroUrl,
  };"""
new_art = """  const artworkAnime: AnimeEntry = {
    ...artworkSource,
    title: resolvedTitle,
    posterUrl: posterUrl || artworkSource.posterUrl,
    bannerImage: heroImageUrl || artworkSource.anikuraBanner || undefined,
    heroUrl: heroImageUrl || artworkSource.anikuraBanner || undefined,
    anikuraBanner: artworkSource.anikuraBanner || heroImageUrl,
  };"""
if old_art in dt:
    dt = dt.replace(old_art, new_art, 1)
    print("DetailHeroSection patched")
elif "artworkSource.anikuraBanner || heroImageUrl" in dt:
    print("DetailHeroSection already patched")
else:
    print("WARN DetailHeroSection pattern missing")
dp.write_text(dt, encoding="utf-8")

sm = ROOT / "src/utils/seasonMedia.ts"
st = sm.read_text(encoding="utf-8")
st2, n = re.subn(
    r"const fallbackBackdrop = firstWideArtwork\(\s*\[[\s\S]*?\]\.filter\(\(candidate\) => !backgroundFailed \|\| candidate !== displayedPrimaryBackdrop\)",
    """const fallbackBackdrop = firstWideArtwork(
    [
      seasonAnime.anikuraBanner,
      baseAnime.anikuraBanner,
      parentBackdrop,
    ].filter((candidate) => !backgroundFailed || candidate !== displayedPrimaryBackdrop)""",
    st,
    count=1,
)
print("seasonMedia fallback replacements", n)
sm.write_text(st2 if n else st, encoding="utf-8")
print("DONE")
