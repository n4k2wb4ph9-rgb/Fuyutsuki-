import { useMemo } from 'react';
import type { AnimeEntry } from '../types/anime';
import { isUnreleasedStatus } from '../utils/seasonMedia';
import {
  normalizeMediaType,
  useResolvedArtwork,
  type ArtworkResolveRequest,
} from '../services/artworkResolver';

/** Resolve one anime's TMDB poster, hero image, and original-language logo. */
export function useResolvedAnimeArtwork(
  anime?: AnimeEntry,
  seasonNumber = 1,
): ReturnType<typeof useResolvedArtwork> {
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

  return useResolvedArtwork(request);
}
