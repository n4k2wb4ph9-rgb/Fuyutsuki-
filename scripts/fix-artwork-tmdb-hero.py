#!/usr/bin/env python3
"""Allow TMDB/any explicit hero URL in ArtworkDisplay; allow portrait key art."""
from pathlib import Path

p = Path(__file__).resolve().parents[1] / "src/components/ArtworkDisplay.tsx"
t = p.read_text(encoding="utf-8")

old = """      : strictWideArtwork && variant === 'hero'
        ? (() => {
            const candidates = [imageUrl, anikuraBannerResolved].filter((url): url is string =>
              isAnikuraArtworkUrl(url, 'banner')
            );
            return candidates[0];
          })()
        : getAnimeArtworkUrl(anime, settings.artworkStyle, variant, imageUrl);"""

new = """      : strictWideArtwork && variant === 'hero'
        ? (() => {
            // Prefer explicit hero URL (TMDB first poster, AIO, AniList, Anikura).
            // Do NOT require Anikura host — that blocked all TMDB heroes.
            const candidates = [imageUrl, anikuraBannerResolved].filter(
              (url): url is string => typeof url === 'string' && Boolean(url.trim())
            );
            return candidates[0];
          })()
        : getAnimeArtworkUrl(anime, settings.artworkStyle, variant, imageUrl);"""

if old in t:
    t = t.replace(old, new, 1)
    print("hero candidates: allow non-Anikura")
elif "Do NOT require Anikura host" in t:
    print("hero candidates already open")
else:
    print("WARN hero candidates")

old_onLoad = """        onLoad={(event) => {
          if (
            strictWideArtwork &&
            variant === 'hero' &&
            event.currentTarget.naturalWidth > 0 &&
            event.currentTarget.naturalHeight > 0 &&
            event.currentTarget.naturalWidth / event.currentTarget.naturalHeight < 1.2
          ) {
            setImgFailed(true);
            onError?.();
            return;
          }
          onLoad?.();
        }}"""

new_onLoad = """        onLoad={(event) => {
          // Portrait TMDB key art (e.g. Erased red poster) is allowed for heroes.
          // Only reject broken 1x1 / tracking pixels.
          if (
            strictWideArtwork &&
            variant === 'hero' &&
            event.currentTarget.naturalWidth > 0 &&
            event.currentTarget.naturalHeight > 0 &&
            event.currentTarget.naturalWidth < 64 &&
            event.currentTarget.naturalHeight < 64
          ) {
            setImgFailed(true);
            onError?.();
            return;
          }
          onLoad?.();
        }}"""

if old_onLoad in t:
    t = t.replace(old_onLoad, new_onLoad, 1)
    print("portrait hero allowed")
elif "Portrait TMDB key art" in t:
    print("portrait already allowed")
else:
    print("WARN onLoad")

p.write_text(t, encoding="utf-8")
print("DONE")
