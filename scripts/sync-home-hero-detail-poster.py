#!/usr/bin/env python3
"""Home hero backdrop = same TMDB poster Detail page uses."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# --- homeHeroArtwork.ts: ensure tmdbPoster is first ---
ar = ROOT / "src/utils/homeHeroArtwork.ts"
at = ar.read_text(encoding="utf-8")
if "tmdbPoster?: string | null" not in at:
    at = at.replace(
        "export function pickHomeHeroBackdropUrl(params: {\n  tmdbHero?: string | null;",
        "export function pickHomeHeroBackdropUrl(params: {\n  /** Prefer the same TMDB poster the Detail page uses for its hero. */\n  tmdbPoster?: string | null;\n  tmdbHero?: string | null;",
        1,
    )
if "params.tmdbPoster" not in at:
    at = at.replace(
        "  const ordered = [\n    params.tmdbHero,",
        "  const ordered = [\n    params.tmdbPoster,\n    params.tmdbHero,",
        1,
    )
# Move anikuraBanner last if still early
if "params.anikuraBanner,\n    params.bannerImage" in at:
    at = at.replace(
        """  const ordered = [
    params.tmdbPoster,
    params.tmdbHero,
    params.aioBackground,
    params.anikuraBanner,
    params.bannerImage,
    params.heroUrl,
    params.posterUrl,
  ];""",
        """  const ordered = [
    params.tmdbPoster,
    params.tmdbHero,
    params.aioBackground,
    params.bannerImage,
    params.heroUrl,
    params.posterUrl,
    params.anikuraBanner,
  ];""",
        1,
    )
ar.write_text(at, encoding="utf-8")
print("homeHeroArtwork")

hp = ROOT / "src/pages/HomePage.tsx"
t = hp.read_text(encoding="utf-8")
if "fetchTmdbDetailArtwork" not in t:
    t = t.replace(
        "from '../services/artworkResolver';",
        "from '../services/artworkResolver';\nimport { fetchTmdbDetailArtwork } from '../api/tmdbArtwork';",
        1,
    )
if "detailMatchPosterUrl" not in t:
    t = t.replace(
        "  const [anikuraHeroMeta, setAnikuraHeroMeta] = useState<AnikuraMetadata | null>(null);",
        "  const [anikuraHeroMeta, setAnikuraHeroMeta] = useState<AnikuraMetadata | null>(null);\n  /** Same TMDB poster DetailPage uses for season 1 hero. */\n  const [detailMatchPosterUrl, setDetailMatchPosterUrl] = useState<string>('');",
        1,
    )
if "Match Detail page hero art" not in t:
    marker = "  const resolvedHomeArtwork = useResolvedArtwork(homeArtworkRequest);\n"
    effect = '''  const resolvedHomeArtwork = useResolvedArtwork(homeArtworkRequest);

  // Match Detail page hero art: fetch the same TMDB season/movie poster Detail uses.
  useEffect(() => {
    if (!activeAnime?.id) {
      setDetailMatchPosterUrl('');
      return;
    }
    const controller = new AbortController();
    setDetailMatchPosterUrl('');
    const numericId = Number(activeAnime.id);
    const mediaType =
      String(activeAnime.mediaFormat || activeAnime.rawFormat || 'TV').toUpperCase() === 'MOVIE'
        ? 'movie'
        : 'tv';
    void fetchTmdbDetailArtwork({
      mediaType,
      tmdbId: activeAnime.tmdbId,
      kitsuId: activeAnime.kitsuId,
      malId: activeAnime.malId,
      anilistId:
        activeAnime.anilistId ||
        (Number.isSafeInteger(numericId) && numericId > 0 ? numericId : undefined),
      anikuraId: activeAnime.anikuraId,
      title: activeAnime.title,
      nativeTitle: activeAnime.nativeTitle,
      year: activeAnime.releaseYear,
      format: activeAnime.mediaFormat || activeAnime.rawFormat,
      seasonNumber: mediaType === 'tv' ? 1 : undefined,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted || !result || !result.ok) return;
      const poster = typeof result.posterUrl === 'string' ? result.posterUrl.trim() : '';
      if (poster) setDetailMatchPosterUrl(poster);
    });
    return () => controller.abort();
  }, [
    activeAnime?.id,
    activeAnime?.tmdbId,
    activeAnime?.malId,
    activeAnime?.anilistId,
    activeAnime?.kitsuId,
    activeAnime?.anikuraId,
    activeAnime?.title,
    activeAnime?.mediaFormat,
    activeAnime?.rawFormat,
  ]);

'''
    if marker not in t:
        raise SystemExit('resolvedHomeArtwork marker missing')
    t = t.replace(marker, effect, 1)

# Force backdrop to prefer detailMatchPosterUrl
import re
t2, n = re.subn(
    r"tmdbPoster:\s*resolvedHomeArtwork\.posterUrl",
    "tmdbPoster: detailMatchPosterUrl || resolvedHomeArtwork.posterUrl",
    t,
    count=1,
)
if n:
    t = t2
    print("tmdbPoster uses detailMatchPosterUrl")
elif "detailMatchPosterUrl || resolvedHomeArtwork.posterUrl" in t:
    print("tmdbPoster already wired")
else:
    t2, n = re.subn(
        r"(const effectiveHeroBackdropUrl = pickHomeHeroBackdropUrl\(\{\n)",
        r"\1    tmdbPoster: detailMatchPosterUrl || resolvedHomeArtwork.posterUrl,\n",
        t,
        count=1,
    )
    if n:
        t = t2
        print("inserted tmdbPoster line")
    else:
        print("WARN could not wire tmdbPoster")

hp.write_text(t, encoding="utf-8")
print("DONE")
