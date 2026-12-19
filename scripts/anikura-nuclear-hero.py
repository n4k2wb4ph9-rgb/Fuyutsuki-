#!/usr/bin/env python3
"""Nuclear: detail hero accepts ONLY anikura.club/media URLs."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
p = ROOT / "src/components/ArtworkDisplay.tsx"
t = p.read_text(encoding="utf-8")

HERO = r""": strictWideArtwork && variant === 'hero'
        ? (() => {
            const isAnikura = (url?: string) =>
              Boolean(url && /anikura\.club\/media\/anime\/\d+\/(?:background|banner)/i.test(url));
            const candidates = [imageUrl, anikuraBannerResolved].filter(isAnikura);
            if (candidates[0]) return candidates[0];
            if (anime?.anikuraId) {
              return `https://www.anikura.club/media/anime/${anime.anikuraId}/background.jpg`;
            }
            return undefined;
          })()
        : getAnimeArtworkUrl(anime, settings.artworkStyle, variant, imageUrl);"""

def hero_repl(_m):
    return HERO

t2, n = re.subn(
    r": strictWideArtwork && variant === 'hero'\s*\?[\s\S]*?:\s*getAnimeArtworkUrl\(anime, settings\.artworkStyle, variant, imageUrl\);",
    hero_repl,
    t,
    count=1,
)
print("hero select", n)
if n == 0:
    if "candidates = [imageUrl, anikuraBannerResolved].filter(isAnikura)" in t:
        print("hero already nuclear")
        t2 = t
    else:
        raise SystemExit("could not patch hero select")
t = t2

t = t.replace(
    r"/anikura\\.club\\/media\\/anime\\/\\d+\\/(?:background|banner)/i",
    r"/anikura\.club\/media\/anime\/\d+\/(?:background|banner)/i",
)
t = t.replace(
    r"/anikura\\.club\\/media\\//i",
    r"/anikura\.club\/media\//i",
)

old_needs = """    const needsPoster = variant === 'poster' && !anikuraPoster;
    const needsBanner =
      variant === 'hero' &&
      strictWideArtwork &&
      !anime?.anikuraBanner &&
      !(resolvedAnikuraBanner?.key === lookupKey && resolvedAnikuraBanner.url);
    if (!anime || (!needsPoster && !needsBanner)) return;"""
new_needs = """    const needsPoster = variant === 'poster' && !anikuraPoster;
    const hasAnikuraBanner =
      Boolean(anime?.anikuraBanner && /anikura\.club\/media\//i.test(anime.anikuraBanner)) ||
      (resolvedAnikuraBanner?.key === lookupKey &&
        Boolean(resolvedAnikuraBanner.url && /anikura\.club\/media\//i.test(resolvedAnikuraBanner.url)));
    const needsBanner = variant === 'hero' && strictWideArtwork && !hasAnikuraBanner;
    if (!anime || (!needsPoster && !needsBanner)) return;"""
if "hasAnikuraBanner" not in t:
    if old_needs in t:
        t = t.replace(old_needs, new_needs, 1)
        print("needsBanner ok")
    else:
        print("WARN needsBanner")
else:
    print("needsBanner already")

old_then = """        if (needsBanner && metadata.banner) {
          setResolvedAnikuraBanner({ key: lookupKey, url: metadata.banner });
        } else if (needsBanner && (metadata.anikuraId || metadata.id)) {
          const id = metadata.anikuraId || metadata.id;
          setResolvedAnikuraBanner({
            key: lookupKey,
            url: `https://www.anikura.club/media/anime/${id}/background.jpg`,
          });
        }"""
new_then = """        if (needsBanner) {
          const id = metadata.anikuraId || metadata.id;
          const banner =
            (metadata.banner && /anikura\.club\/media\//i.test(metadata.banner)
              ? metadata.banner
              : undefined) ||
            (id ? `https://www.anikura.club/media/anime/${id}/background.jpg` : undefined);
          if (banner) {
            setResolvedAnikuraBanner({ key: lookupKey, url: banner });
            if (typeof console !== 'undefined') {
              console.log('[Anikura] hero banner resolved', banner);
            }
          }
        }"""
if "hero banner resolved" not in t:
    if old_then in t:
        t = t.replace(old_then, new_then, 1)
        print("then ok")
    else:
        print("WARN then")
else:
    print("then already")

p.write_text(t, encoding="utf-8")

if r"anikura\\.club" in p.read_text():
    sample = p.read_text()
    sample = sample.replace(r"anikura\\.club\\/media\\/anime\\/\\d+", r"anikura\.club\/media\/anime\/\d+")
    sample = sample.replace(r"anikura\\.club\\/media\\/", r"anikura\.club\/media\/")
    p.write_text(sample)
    print("cleaned over-escapes")

dp = ROOT / "src/pages/DetailPage.tsx"
dt = dp.read_text(encoding="utf-8")
if "anikuraHeroUrl" not in dt:
    old = (
        "  const ambientImageUrl = activeSeasonMedia.heroImageUrl;\n"
        "  const mobileAmbientImageUrl = activeSeasonMedia.heroImageUrl;"
    )
    new = (
        "  const isAnikuraHero = (url?: string) =>\n"
        "    Boolean(url && /anikura\\.club\\/media\\/anime\\/\\d+/i.test(url));\n"
        "  const anikuraHeroUrl = [\n"
        "    activeSeasonMedia.heroImageUrl,\n"
        "    anime.anikuraBanner,\n"
        "    anime.anikuraId\n"
        "      ? `https://www.anikura.club/media/anime/${anime.anikuraId}/background.jpg`\n"
        "      : undefined,\n"
        "  ].find(isAnikuraHero);\n"
        "  const ambientImageUrl = anikuraHeroUrl;\n"
        "  const mobileAmbientImageUrl = anikuraHeroUrl;"
    )
    if old not in dt:
        raise SystemExit("DetailPage ambient missing")
    dt = dt.replace(old, new, 1)
    dt = dt.replace(
        "heroImageUrl={activeSeasonMedia.heroImageUrl}",
        "heroImageUrl={anikuraHeroUrl}",
    )
    print("DetailPage wired")
else:
    print("DetailPage already")
dp.write_text(dt, encoding="utf-8")
print("DONE")
