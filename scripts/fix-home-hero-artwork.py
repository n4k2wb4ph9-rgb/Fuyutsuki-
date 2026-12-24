#!/usr/bin/env python3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

hp = ROOT / "src/pages/HomePage.tsx"
t = hp.read_text(encoding="utf-8")
if "homeHeroArtwork" not in t:
    t = t.replace(
        "from '../services/artworkResolver';",
        "from '../services/artworkResolver';\nimport {\n  pickHomeHeroBackdropUrl,\n  pickHomeHeroLogoUrl,\n  preferMainSeriesHeroItems,\n  toHighestResImageUrl,\n} from '../utils/homeHeroArtwork';",
        1,
    )

old_pool = """    const pool = [...withBanner, ...withHero, ...withPoster, ...source].slice(0, 12);
    return pool.length > 0 ? pool.slice(0, Math.min(7, pool.length)) : ALL_ANIME_LIST.slice(0, 5);
  }, [anikuraTrending, heroAnime, trendingAnime]);"""
new_pool = """    const pool = preferMainSeriesHeroItems(
      [...withBanner, ...withHero, ...withPoster, ...source]
    ).slice(0, 12);
    const fallback = preferMainSeriesHeroItems(ALL_ANIME_LIST);
    return pool.length > 0
      ? pool.slice(0, Math.min(7, pool.length))
      : fallback.slice(0, 5);
  }, [anikuraTrending, heroAnime, trendingAnime]);"""
if old_pool in t:
    t = t.replace(old_pool, new_pool, 1)
    print("heroItems main-series filter")
elif "preferMainSeriesHeroItems" in t:
    print("heroItems already filtered")
else:
    print("WARN heroItems")

old_eff = """  const aioLogo =
    !aioHeroLogoFailed && aioHeroMeta?.logo && aioHeroMeta.logo.trim()
      ? aioHeroMeta.logo.trim()
      : '';
  const posterUrl =
    activeAnime?.anikuraPoster || anikuraHeroMeta?.poster || activeAnime?.posterUrl || aioHeroMeta?.poster || '';
  const effectiveHeroLogoUrl =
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
new_eff = """  const aioLogo =
    !aioHeroLogoFailed && aioHeroMeta?.logo && aioHeroMeta.logo.trim()
      ? aioHeroMeta.logo.trim()
      : '';
  const posterUrl =
    activeAnime?.anikuraPoster || anikuraHeroMeta?.poster || activeAnime?.posterUrl || aioHeroMeta?.poster || '';
  // Home hero only: clean clearlogo (reject promo composites) + highest-res backdrop.
  const effectiveHeroLogoUrl = pickHomeHeroLogoUrl({
    tmdbLogo: resolvedHomeArtwork.logoUrl,
    aioLogo,
    posterUrl,
    anime: activeAnime,
  });

  const effectiveHeroBackdropUrl = pickHomeHeroBackdropUrl({
    tmdbHero: resolvedHomeArtwork.heroUrl,
    anikuraBanner: anikuraHeroMeta?.banner || activeAnime?.anikuraBanner,
    aioBackground: aioHeroMeta?.background,
    bannerImage: activeAnime?.bannerImage,
    heroUrl: activeAnime?.heroUrl,
    posterUrl: toHighestResImageUrl(posterUrl) || posterUrl,
  });"""
if old_eff in t:
    t = t.replace(old_eff, new_eff, 1)
    print("logo/backdrop pickers")
elif "pickHomeHeroLogoUrl" in t:
    print("logo/backdrop already patched")
else:
    print("WARN effective art")
hp.write_text(t, encoding="utf-8")

hero = ROOT / "src/components/HomeHeroSection.tsx"
ht = hero.read_text(encoding="utf-8")
old_bg = """                    {/* Mobile portrait key art (center 20% vertical crop) */}
                    <div className="h-full w-full sm:hidden">
                      <ArtworkDisplay
                        imageUrl={effectiveHeroBackdropUrl}
                        alt={displayTitle}
                        anime={activeAnime}
                        artTheme={activeAnime.artTheme}
                        variant="hero"
                        strictWideArtwork
                        className="h-full w-full object-cover object-[50%_20%]"
                      />
                    </div>

                    {/* Desktop & tablet widescreen framing (center 20% vertical crop) */}
                    <div className="hidden h-full w-full sm:block">
                      <ArtworkDisplay
                        imageUrl={effectiveHeroBackdropUrl}
                        alt={displayTitle}
                        anime={activeAnime}
                        artTheme={activeAnime.artTheme}
                        variant="hero"
                        strictWideArtwork
                        className="h-full w-full object-cover object-[50%_20%]"
                      />
                    </div>"""
new_bg = """                    {/* Hero backdrop: ambient blur fill + sharper foreground (avoids zoomed low-res poster) */}
                    <div className="relative h-full w-full overflow-hidden">
                      <ArtworkDisplay
                        imageUrl={effectiveHeroBackdropUrl}
                        alt=""
                        anime={activeAnime}
                        artTheme={activeAnime.artTheme}
                        variant="hero"
                        strictWideArtwork
                        className="absolute inset-0 h-full w-full scale-110 object-cover object-top opacity-55 blur-2xl"
                      />
                      <ArtworkDisplay
                        imageUrl={effectiveHeroBackdropUrl}
                        alt={displayTitle}
                        anime={activeAnime}
                        artTheme={activeAnime.artTheme}
                        variant="hero"
                        strictWideArtwork
                        className="relative h-full w-full object-cover object-top sm:object-[50%_18%]"
                      />
                    </div>"""
if old_bg in ht:
    ht = ht.replace(old_bg, new_bg, 1)
    print("backdrop dual-layer")
elif "scale-110 object-cover object-top opacity-55 blur-2xl" in ht:
    print("backdrop already dual-layer")
else:
    print("WARN backdrop")
if "h-[62%] bg-gradient-to-t from-black via-black/55 to-transparent" in ht:
    ht = ht.replace(
        "h-[62%] bg-gradient-to-t from-black via-black/55 to-transparent",
        "h-[72%] bg-gradient-to-t from-black via-black/75 to-transparent",
        1,
    )
    print("stronger bottom gradient")
hero.write_text(ht, encoding="utf-8")
print("DONE")
