import { useMemo } from 'react';
import type { AnimeEntry } from '../types/anime';
import {
  normalizeMediaType,
  useResolvedArtwork,
  type ArtworkResolveRequest,
} from '../services/artworkResolver';

export function resolveAnimeTitleLogo(
  anime: AnimeEntry | undefined,
  resolvedLogoUrl: string | null | undefined
): string | null {
  const localLogo = anime?.logoUrl?.trim();
  const knownPosterUrls = [anime?.posterUrl, anime?.anikuraPoster]
    .map((url) => url?.trim())
    .filter((url): url is string => Boolean(url));
  const validLocalLogo = localLogo && !knownPosterUrls.includes(localLogo) ? localLogo : null;

  // Use the series-level TMDB logo selected in original provider order first;
  // keep the entry's established logo only as an offline/failure fallback.
  return resolvedLogoUrl || validLocalLogo || null;
}

/** Resolve a show or movie title logo through the unified artworkResolver service. */
export function useAnimeTitleLogo(anime?: AnimeEntry, seasonNumber = 1): string | null {
  const request = useMemo<ArtworkResolveRequest | null>(() => {
    if (!anime?.id) return null;
    const numericId = Number(anime.id);
    const selectedMediaType = normalizeMediaType(anime.mediaFormat || anime.rawFormat);
    return {
      selectedAnimeId: anime.id,
      selectedSeasonNumber: selectedMediaType === 'movie' ? 1 : seasonNumber,
      selectedMediaType,
      tmdbId: anime.tmdbId,
      kitsuId: anime.kitsuId,
      malId: anime.malId,
      anilistId:
        anime.anilistId ||
        (Number.isSafeInteger(numericId) && numericId > 0 ? numericId : undefined),
      anikuraId: anime.anikuraId,
      format: anime.mediaFormat || anime.rawFormat,
      title: anime.title,
      nativeTitle: anime.nativeTitle,
      year: anime.releaseYear,
    };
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
    seasonNumber,
  ]);

  const resolved = useResolvedArtwork(request);
  return resolveAnimeTitleLogo(anime, resolved.logoUrl);
}
