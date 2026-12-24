#!/usr/bin/env python3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
hp = ROOT / "src/pages/HomePage.tsx"
t = hp.read_text(encoding="utf-8")

if "detailMatchLogoUrl" not in t:
    t = t.replace(
        "  const [detailMatchPosterUrl, setDetailMatchPosterUrl] = useState<string>('');",
        "  const [detailMatchPosterUrl, setDetailMatchPosterUrl] = useState<string>('');\n  const [detailMatchLogoUrl, setDetailMatchLogoUrl] = useState<string>('');",
        1,
    )

old_then = """    }).then((result) => {
      if (controller.signal.aborted || !result || !result.ok) return;
      const poster = typeof result.posterUrl === 'string' ? result.posterUrl.trim() : '';
      if (poster) setDetailMatchPosterUrl(poster);
    });"""
new_then = """    }).then((result) => {
      if (controller.signal.aborted || !result || !result.ok) return;
      const poster = typeof result.posterUrl === 'string' ? result.posterUrl.trim() : '';
      if (poster) setDetailMatchPosterUrl(poster);
      const logo = typeof result.logoUrl === 'string' ? result.logoUrl.trim() : '';
      if (logo) setDetailMatchLogoUrl(logo);
    });"""
if "setDetailMatchLogoUrl(logo)" not in t:
    if old_then not in t:
        raise SystemExit("then block missing")
    t = t.replace(old_then, new_then, 1)

if "setDetailMatchLogoUrl('')" not in t:
    t = t.replace(
        """    if (!activeAnime?.id) {
      setDetailMatchPosterUrl('');
      return;
    }
    const controller = new AbortController();
    setDetailMatchPosterUrl('');""",
        """    if (!activeAnime?.id) {
      setDetailMatchPosterUrl('');
      setDetailMatchLogoUrl('');
      return;
    }
    const controller = new AbortController();
    setDetailMatchPosterUrl('');
    setDetailMatchLogoUrl('');""",
        1,
    )

old_logo = """  const effectiveHeroLogoUrl = pickHomeHeroLogoUrl({
    tmdbLogo: resolvedHomeArtwork.logoUrl,
    aioLogo,
    posterUrl,
    anime: activeAnime,
  });"""
new_logo = """  // Same TMDB clearlogo Detail page uses (season-artwork logoUrl).
  const effectiveHeroLogoUrl = pickHomeHeroLogoUrl({
    tmdbLogo: detailMatchLogoUrl || resolvedHomeArtwork.logoUrl,
    aioLogo,
    posterUrl,
    anime: activeAnime,
  });"""
if "detailMatchLogoUrl || resolvedHomeArtwork.logoUrl" not in t:
    if old_logo not in t:
        raise SystemExit("logo pick missing")
    t = t.replace(old_logo, new_logo, 1)

hp.write_text(t, encoding="utf-8")
print("HomePage")

ar = ROOT / "src/utils/homeHeroArtwork.ts"
at = ar.read_text(encoding="utf-8")
if "image.tmdb.org/t/p/" not in at or "Official TMDB logo assets" not in at:
    old = """export function isLikelyPromoOrCompositeLogo(
  logoUrl: string,
  anime?: AnimeEntry | null
): boolean {
  if (!logoUrl) return true;
  const lower = logoUrl.toLowerCase();
  if (PROMO_LOGO_HINTS.test(lower)) return true;"""
    new = """export function isLikelyPromoOrCompositeLogo(
  logoUrl: string,
  anime?: AnimeEntry | null
): boolean {
  if (!logoUrl) return true;
  const lower = logoUrl.toLowerCase();
  // Official TMDB logo assets are trusted clearlogos (Detail uses these).
  if (lower.includes('image.tmdb.org/t/p/') && !PROMO_LOGO_HINTS.test(lower)) {
    return false;
  }
  if (PROMO_LOGO_HINTS.test(lower)) return true;"""
    if old not in at:
        raise SystemExit("promo filter missing")
    at = at.replace(old, new, 1)
    ar.write_text(at, encoding="utf-8")
    print("homeHeroArtwork")
else:
    print("homeHeroArtwork already ok")
print("DONE")
