#!/usr/bin/env python3
"""Strip legacy useAnimeLogoWaterfall; keep AIO Metadata logos only."""
from pathlib import Path

def remove_hook_block(text, marker):
    lines = text.splitlines(True)
    out, skip = [], False
    for i, line in enumerate(lines):
        if not skip and line.strip() == "const {" and i + 1 < len(lines) and marker in lines[i + 1]:
            skip = True
            continue
        if skip:
            if line.strip() == "});":
                skip = False
            continue
        out.append(line)
    return "".join(out)

# ---- HomePage ----
p = Path("src/pages/HomePage.tsx")
h = p.read_text()
h = h.replace("import { useAnimeLogoWaterfall } from '../hooks/useAnimeLogoWaterfall';\n", "")
h = remove_hook_block(h, "logoUrl: heroLogoUrl")
old = """  // Prefer AIO Metadata transparent PNG logo (TVDB/TMDB/MAL via addon), then waterfall
  const aioLogo =
    !aioHeroLogoFailed && aioHeroMeta?.logo && aioHeroMeta.logo.trim()
      ? aioHeroMeta.logo.trim()
      : '';
  const waterfallLogo = !heroLogoFailed
    ? heroLogoUrl || activeAnime?.logoUrl || ''
    : '';
  // Never treat a poster as a "logo" — skip if logo URL matches poster
  const posterUrl = activeAnime?.posterUrl || aioHeroMeta?.poster || '';
  const rawLogo = aioLogo || waterfallLogo;
  const effectiveHeroLogoUrl =
    rawLogo && posterUrl && rawLogo === posterUrl ? '' : rawLogo;

  const effectiveHeroBackdropUrl =
    aioHeroMeta?.background ||
    tmdbBackdropUrl ||
    activeAnime?.bannerImage ||
    activeAnime?.heroUrl ||
    activeAnime?.posterUrl;"""
new = """  // AIO Metadata only — clear logos (no legacy waterfall)
  const aioLogo =
    !aioHeroLogoFailed && aioHeroMeta?.logo && aioHeroMeta.logo.trim()
      ? aioHeroMeta.logo.trim()
      : '';
  const posterUrl = activeAnime?.posterUrl || aioHeroMeta?.poster || '';
  const effectiveHeroLogoUrl =
    aioLogo && aioLogo !== posterUrl ? aioLogo : '';

  const effectiveHeroBackdropUrl =
    aioHeroMeta?.background ||
    activeAnime?.bannerImage ||
    activeAnime?.heroUrl ||
    activeAnime?.posterUrl;"""
if old not in h:
    raise SystemExit("HomePage: expected AIO+waterfall block not found")
h = h.replace(old, new, 1)
h = h.replace("logoAspectRatio={aioLogo ? undefined : heroLogoAspectRatio}\n", "")
h = h.replace("loading={!aioLogo && heroLogoLoading}\n", "loading={Boolean(activeAnime) && !aioHeroMeta}\n")
h = h.replace(
"""                      onLogoError={() => {
                        if (aioLogo) {
                          setAioHeroLogoFailed(true);
                        } else {
                          markHeroLogoFailed();
                        }
                      }}""",
"""                      onLogoError={() => setAioHeroLogoFailed(true)}""")
if "useAnimeLogoWaterfall(" in h:
    raise SystemExit("HomePage: waterfall still present")
if h.count("{") != h.count("}"):
    raise SystemExit("HomePage: brace mismatch")
p.write_text(h)
print("HomePage OK")

# ---- DetailPage ----
p = Path("src/pages/DetailPage.tsx")
d = p.read_text()
d = d.replace(
"import {\n  loadAniListToTvdbMap,\n  useAnimeLogoWaterfall,\n} from '../hooks/useAnimeLogoWaterfall';\n",
"import { loadAniListToTvdbMap } from '../hooks/useAnimeLogoWaterfall';\n",
)
d = remove_hook_block(d, "waterfallLogoUrl")
d = d.replace(
"""    logoFailed: aioMeta ? aioLogoFailed : logoFailed,
    fallbackBackdrop: tmdbBackdropUrl || anime.bannerImage || anime.heroUrl,
    fallbackPoster: anime.posterUrl,
    fallbackLogo: waterfallLogoUrl || anime.logoUrl,""",
"""    logoFailed: aioLogoFailed,
    fallbackBackdrop: anime.bannerImage || anime.heroUrl,
    fallbackPoster: anime.posterUrl,
    fallbackLogo: '',""")
d = d.replace("anime.nativeTitle || waterfallJapaneseTitle || subtitle", "anime.nativeTitle || subtitle")
d = d.replace("logoAspectRatio={aioMeta ? undefined : waterfallLogoAspectRatio}\n", "")
d = d.replace("loading={aioMeta ? false : logoLoading}\n", "loading={!aioMeta}\n")
d = d.replace(
"""                onLogoError={() => {
                  if (aioMeta) {
                    setAioLogoFailed(true);
                  } else {
                    markLogoFailed();
                  }
                }}""",
"""                onLogoError={() => setAioLogoFailed(true)}""")
if "useAnimeLogoWaterfall(" in d:
    raise SystemExit("DetailPage: waterfall still present")
if d.count("{") != d.count("}"):
    raise SystemExit("DetailPage: brace mismatch")
p.write_text(d)
print("DetailPage OK")

# ---- MoviesPage ----
p = Path("src/pages/MoviesPage.tsx")
m = p.read_text()
m = m.replace(
"import { useAnimeLogoWaterfall } from '../hooks/useAnimeLogoWaterfall';\n",
"import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';\n",
)
aio_mov = """  const [aioSpotlight, setAioSpotlight] = useState<AioMetaData | null>(null);
  const [aioSpotlightLogoFailed, setAioSpotlightLogoFailed] = useState(false);

  useEffect(() => {
    if (!spotlight?.id) {
      setAioSpotlight(null);
      return;
    }
    const controller = new AbortController();
    setAioSpotlight(null);
    setAioSpotlightLogoFailed(false);
    fetchAioMeta(spotlight.id, {
      title: spotlight.title,
      type: 'movie',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!controller.signal.aborted) setAioSpotlight(meta);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAioSpotlight(null);
      });
    return () => controller.abort();
  }, [spotlight?.id, spotlight?.title]);

  const spotlightPoster = spotlight?.posterUrl || aioSpotlight?.poster || '';
  const spotlightLogoUrl =
    !aioSpotlightLogoFailed &&
    aioSpotlight?.logo &&
    aioSpotlight.logo.trim() &&
    aioSpotlight.logo.trim() !== spotlightPoster
      ? aioSpotlight.logo.trim()
      : '';
  const spotlightBackdropUrl =
    aioSpotlight?.background ||
    spotlight?.bannerImage ||
    spotlight?.heroUrl ||
    spotlight?.posterUrl;

"""
lines = m.splitlines(True)
out, skip, ins = [], False, False
for i, line in enumerate(lines):
    if not skip and line.strip() == "const {" and i + 1 < len(lines) and "spotlightLogoUrl" in lines[i + 1]:
        if not ins:
            out.append(aio_mov)
            ins = True
        skip = True
        continue
    if skip:
        if line.strip() == "});":
            skip = False
        continue
    out.append(line)
m = "".join(out)
m = m.replace(
"""                logoUrl={
                  !spotlightLogoFailed ? spotlightLogoUrl || spotlight.logoUrl : ''
                }
                logoAspectRatio={spotlightLogoAspectRatio}
                loading={spotlightLogoLoading}
""",
"""                logoUrl={spotlightLogoUrl}
                loading={!aioSpotlight}
""")
m = m.replace("onLogoError={markSpotlightLogoFailed}", "onLogoError={() => setAioSpotlightLogoFailed(true)}")
if "useAnimeLogoWaterfall(" in m:
    raise SystemExit("MoviesPage: waterfall still present")
if m.count("{") != m.count("}"):
    raise SystemExit("MoviesPage: brace mismatch")
p.write_text(m)
print("MoviesPage OK")

# ---- AppleTvPage ----
p = Path("src/pages/AppleTvPage.tsx")
a = p.read_text()
if "import { useEffect, useState } from 'react';" not in a:
    a = a.replace(
        "import { Link } from 'react-router-dom';\n",
        "import { useEffect, useState } from 'react';\nimport { Link } from 'react-router-dom';\n",
    )
a = a.replace(
"import { useAnimeLogoWaterfall } from '../hooks/useAnimeLogoWaterfall';\n",
"import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';\n",
)
aio_atv = """  const [aioFeatured, setAioFeatured] = useState<AioMetaData | null>(null);
  const [aioFeaturedLogoFailed, setAioFeaturedLogoFailed] = useState(false);

  useEffect(() => {
    if (!featured?.id) {
      setAioFeatured(null);
      return;
    }
    const controller = new AbortController();
    setAioFeatured(null);
    setAioFeaturedLogoFailed(false);
    fetchAioMeta(featured.id, {
      title: featured.title,
      type: featured.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!controller.signal.aborted) setAioFeatured(meta);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAioFeatured(null);
      });
    return () => controller.abort();
  }, [featured?.id, featured?.title, featured?.mediaFormat]);

  const featuredPoster = featured?.posterUrl || aioFeatured?.poster || '';
  const featuredLogoUrl =
    !aioFeaturedLogoFailed &&
    aioFeatured?.logo &&
    aioFeatured.logo.trim() &&
    aioFeatured.logo.trim() !== featuredPoster
      ? aioFeatured.logo.trim()
      : '';
  const featuredBackdropUrl =
    aioFeatured?.background ||
    featured?.bannerImage ||
    featured?.heroUrl ||
    featured?.posterUrl;

"""
lines = a.splitlines(True)
out, skip, ins = [], False, False
for i, line in enumerate(lines):
    if not skip and line.strip() == "const {" and i + 1 < len(lines) and "featuredLogoUrl" in lines[i + 1]:
        if not ins:
            out.append(aio_atv)
            ins = True
        skip = True
        continue
    if skip:
        if line.strip() == "});":
            skip = False
        continue
    out.append(line)
a = "".join(out)
a = a.replace(
"logoUrl={!featuredLogoFailed ? featuredLogoUrl || featured.logoUrl : ''}\n                logoAspectRatio={featuredLogoAspectRatio}\n                loading={featuredLogoLoading}\n",
"logoUrl={featuredLogoUrl}\n                loading={!aioFeatured}\n",
)
a = a.replace("onLogoError={markFeaturedLogoFailed}", "onLogoError={() => setAioFeaturedLogoFailed(true)}")
if "useAnimeLogoWaterfall(" in a:
    raise SystemExit("AppleTvPage: waterfall still present")
if a.count("{") != a.count("}"):
    raise SystemExit("AppleTvPage: brace mismatch")
p.write_text(a)
print("AppleTvPage OK")
print("ALL DONE")
