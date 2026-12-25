import { useMemo } from 'react';
import type { AnimeEntry } from '../types/anime';
import { isUnreleasedStatus } from '../utils/seasonMedia';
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

  // The unified resolver enforces TMDB English > Japanese > textless language tiers.
  // Prefer that resolved logo over a legacy/local logo whose language is unknown.
  return resolvedLogoUrl || validLocalLogo || null;
}

/** Resolve a show or movie title logo through the unified artworkResolver service. */
export function useAnimeTitleLogo(anime?: AnimeEntry, seasonNumber = 1): string | null {
  const request = useMemo<ArtworkResolveRequest | null>(() => {
    if (!anime?.id || anime.isUpcoming || isUnreleasedStatus(anime.status)) return null;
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
    anime?.status,
    anime?.isUpcoming,
    seasonNumber,
  ]);

  const resolved = useResolvedArtwork(request);
  return resolveAnimeTitleLogo(anime, resolved.logoUrl);
}
