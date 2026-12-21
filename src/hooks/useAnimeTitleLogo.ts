import type { AnimeEntry } from '../types/anime';
import { useResolvedAnimeArtwork } from './useResolvedAnimeArtwork';

export function resolveAnimeTitleLogo(
  anime: AnimeEntry | undefined,
  resolvedLogoUrl: string | null | undefined
): string | null {
  const localLogo = anime?.logoUrl?.trim();
  const knownPosterUrls = [anime?.posterUrl, anime?.anikuraPoster]
    .map((url) => url?.trim())
    .filter((url): url is string => Boolean(url));
  const validLocalLogo = localLogo && !knownPosterUrls.includes(localLogo) ? localLogo : null;
  return resolvedLogoUrl || validLocalLogo || null;
}

/** Resolve a show or movie title logo through TMDB, falling back only to a valid local logo. */
export function useAnimeTitleLogo(anime?: AnimeEntry, seasonNumber = 1): string | null {
  const artwork = useResolvedAnimeArtwork(anime, seasonNumber);
  return resolveAnimeTitleLogo(anime, artwork.logoUrl);
}
