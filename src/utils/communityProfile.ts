import type { AnimeEntry } from '../data/mockData';
import { buildFavoriteGenres, buildFranchiseCollections, type ExternalUserProfile } from './profileData';

/** Only derive shelves from the visited account's public data, never local/trending fallback data. */
export function buildCommunityProfileSections(profile: ExternalUserProfile) {
  const favorites = profile.favorites ?? [];
  const watching = profile.watching ?? [];
  const completed = profile.completed ?? [];
  const planToWatch = profile.planToWatch ?? [];
  const pool = Array.from(new Map(
    [...favorites, ...watching, ...completed, ...planToWatch, ...(profile.entries ?? [])]
      .map((anime) => [anime.id, anime])
  ).values());
  const movies = pool.filter((anime) => anime.rawFormat === 'OVA' || anime.rawFormat === 'SPECIAL' || anime.mediaFormat === 'MOVIE');
  const trailers = pool.filter((anime) => anime.trailers?.some((trailer) => trailer.url));
  const genres = buildFavoriteGenres(pool, pool, profile.stats.favoriteGenres);
  const lists: { id: string; title: string; kicker: string; items: AnimeEntry[]; color: string }[] = [
    { id: 'favorites', title: 'Top Essentials', kicker: 'Favorites', items: favorites, color: 'bg-[#7DD3FC]' },
    { id: 'watching', title: 'Currently Watching', kicker: 'Watching', items: watching, color: 'bg-[#93C5FD]' },
    { id: 'plan', title: 'Plan to Watch', kicker: 'Up Next', items: planToWatch, color: 'bg-[#C4B5FD]' },
  ];
  return {
    pool, favorites, watching, completed, planToWatch, movies, trailers, genres,
    topAnime: pool.slice(0, 5),
    franchises: buildFranchiseCollections(pool, 8),
    lists: lists.filter((list) => list.items.length > 0),
  };
}
