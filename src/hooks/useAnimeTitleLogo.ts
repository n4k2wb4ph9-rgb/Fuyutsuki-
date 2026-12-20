import { useEffect, useState } from 'react';
import type { AnimeEntry } from '../data/mockData';
import { fetchTmdbHero } from '../api/tmdbHero';

const logoCache = new Map<string, string>();

/** Resolve a show's TMDB logo asset, keeping its wordmark separate from backdrop artwork. */
export function useAnimeTitleLogo(anime?: AnimeEntry): string | null {
  const [logo, setLogo] = useState<{ id: string; url: string | null } | null>(() => {
    const url = anime?.id ? logoCache.get(anime.id) : undefined;
    return anime?.id && url ? { id: anime.id, url } : null;
  });

  useEffect(() => {
    if (!anime?.id) {
      setLogo(null);
      return;
    }
    const cached = logoCache.get(anime.id);
    if (cached) {
      setLogo({ id: anime.id, url: cached });
      return;
    }

    const controller = new AbortController();
    setLogo({ id: anime.id, url: null });
    const id = Number(anime.id);
    fetchTmdbHero({
      tmdbId: anime.tmdbId,
      kitsuId: anime.kitsuId,
      malId: anime.malId,
      anilistId: anime.anilistId || (Number.isSafeInteger(id) && id > 0 ? id : undefined),
      anikuraId: anime.anikuraId,
      mediaFormat: anime.mediaFormat || anime.rawFormat,
      title: anime.title,
      nativeTitle: anime.nativeTitle,
      year: anime.releaseYear,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      const url = result?.ok ? result.logoUrl || null : null;
      if (url) logoCache.set(anime.id, url);
      setLogo({ id: anime.id, url });
    });

    return () => controller.abort();
  }, [
    anime?.id,
    anime?.tmdbId,
    anime?.kitsuId,
    anime?.malId,
    anime?.anilistId,
    anime?.anikuraId,
    anime?.mediaFormat,
    anime?.rawFormat,
    anime?.title,
    anime?.nativeTitle,
    anime?.releaseYear,
  ]);

  return anime?.id && logo?.id === anime.id ? logo.url : null;
}
