#!/usr/bin/env python3
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]

hp = ROOT / "src/pages/HomePage.tsx"
t = hp.read_text(encoding="utf-8")
old = """  const effectiveHeroLogoUrl =
    resolvedHomeArtwork.logoUrl ||
    (aioLogo && aioLogo !== posterUrl ? aioLogo : '');

  const effectiveHeroBackdropUrl =
    resolvedHomeArtwork.heroUrl ||
    anikuraHeroMeta?.banner ||
    activeAnime?.anikuraBanner ||
    aioHeroMeta?.background ||
    activeAnime?.bannerImage ||
    activeAnime?.heroUrl ||
    activeAnime?.posterUrl;"""
new = """  // Title art: prefer clear transparent AIO logo; never use a poster as the logo.
  const effectiveHeroLogoUrl =
    (aioLogo && aioLogo !== posterUrl ? aioLogo : '') ||
    resolvedHomeArtwork.logoUrl ||
    '';

  // Hero background: TMDB wide art, then AIO background, Anikura banner, AniList, poster last.
  const effectiveHeroBackdropUrl =
    resolvedHomeArtwork.heroUrl ||
    aioHeroMeta?.background ||
    anikuraHeroMeta?.banner ||
    activeAnime?.anikuraBanner ||
    activeAnime?.bannerImage ||
    activeAnime?.heroUrl ||
    activeAnime?.posterUrl;"""
if old in t:
    t = t.replace(old, new, 1)
    hp.write_text(t, encoding="utf-8")
    print("HomePage priority fixed")
elif "Title art: prefer clear transparent AIO logo" in t:
    print("HomePage already fixed")
else:
    print("WARN HomePage")

ar = ROOT / "src/services/artworkResolver.ts"
at = ar.read_text(encoding="utf-8")
at = at.replace("export const ARTWORK_CACHE_VERSION = 'v4_';", "export const ARTWORK_CACHE_VERSION = 'v5_';", 1)
old_fn = """  const isTmdbUrl = (value?: string) => Boolean(value && /image\.tmdb\.org\/t\/p\//i.test(value));
  const anilistPoster = clean(source.anilistPoster);
  if (anilistPoster) return anilistPoster;
  const primaryPoster = clean(source.posterUrl);
  if (primaryPoster && !isTmdbUrl(primaryPoster)) return primaryPoster;
  return clean(source.anikuraPoster) || primaryPoster;"""
if old_fn in at:
    at = at.replace(
        old_fn,
        """  // Cards: Anikura / primary poster first, then AniList cover, never banners/heroes.
  return (
    clean(source.anikuraPoster) ||
    clean(source.posterUrl) ||
    clean(source.anilistPoster) ||
    undefined
  );""",
        1,
    )
    print("thumbnail priority fixed")
elif "Cards: Anikura / primary poster first" in at:
    print("thumbnail already fixed")
else:
    print("WARN thumbnail")
ar.write_text(at, encoding="utf-8")

pc = ROOT / "src/components/HomePosterCarousel.tsx"
pt = pc.read_text(encoding="utf-8")
pt2 = pt.replace(
    "imageUrl={show.posterUrl}",
    "imageUrl={show.anikuraPoster || show.posterUrl || show.anilistPoster}",
)
pt2 = pt2.replace(
    "imageUrl={item.posterUrl}",
    "imageUrl={item.anikuraPoster || item.posterUrl || item.anilistPoster}",
)
if pt2 != pt:
    pc.write_text(pt2, encoding="utf-8")
    print("HomePosterCarousel fixed")
else:
    print("HomePosterCarousel unchanged")
print("DONE")
