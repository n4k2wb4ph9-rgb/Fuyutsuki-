import type { AnimeEntry } from '../data/mockData';

export interface GenreCategoryItem {
  id: string;
  name: string;
  slug: string;
  queryGenre: string;
  tagline: string;
  colorFrom: string;
  colorVia: string;
  colorTo: string;
  gradientClass: string;
  accentColor: string;
  fallbackImage?: string;
}

export const APPLE_TV_GENRE_CATEGORIES: GenreCategoryItem[] = [
  {
    id: 'free',
    name: 'Free for Everyone',
    slug: 'free',
    queryGenre: 'All',
    tagline: 'Great anime available to stream right now',
    colorFrom: 'from-sky-500',
    colorVia: 'via-blue-900',
    colorTo: 'to-black',
    gradientClass: 'from-sky-500 via-blue-950 to-black',
    accentColor: '#38bdf8',
    fallbackImage: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'kids-family',
    name: 'Kids & Family',
    slug: 'kids-family',
    queryGenre: 'Slice of Life',
    tagline: 'Heartwarming adventures the whole family will love',
    colorFrom: 'from-pink-500',
    colorVia: 'via-rose-950',
    colorTo: 'to-black',
    gradientClass: 'from-pink-500 via-rose-950 to-black',
    accentColor: '#f43f5e',
    fallbackImage: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'drama',
    name: 'Drama',
    slug: 'drama',
    queryGenre: 'Drama',
    tagline: 'Deep, emotional stories and complex characters',
    colorFrom: 'from-slate-700',
    colorVia: 'via-zinc-900',
    colorTo: 'to-black',
    gradientClass: 'from-slate-700 via-zinc-950 to-black',
    accentColor: '#94a3b8',
    fallbackImage: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'comedy',
    name: 'Comedy',
    slug: 'comedy',
    queryGenre: 'Comedy',
    tagline: 'Hilarious antics, slice-of-life humor, and laughs',
    colorFrom: 'from-emerald-500',
    colorVia: 'via-teal-950',
    colorTo: 'to-black',
    gradientClass: 'from-emerald-500 via-teal-950 to-black',
    accentColor: '#10b981',
    fallbackImage: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'horror',
    name: 'Horror',
    slug: 'horror',
    queryGenre: 'Horror',
    tagline: 'Chilling curses, supernatural terrors, and dark mysteries',
    colorFrom: 'from-amber-600',
    colorVia: 'via-orange-950',
    colorTo: 'to-black',
    gradientClass: 'from-amber-600 via-orange-950 to-black',
    accentColor: '#f59e0b',
    fallbackImage: 'https://images.unsplash.com/photo-1509248961158-e54f6934749c?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'scifi',
    name: 'Sci-Fi',
    slug: 'sci-fi',
    queryGenre: 'Sci-Fi',
    tagline: 'Futuristic dystopias, space exploration, and cyber tech',
    colorFrom: 'from-cyan-600',
    colorVia: 'via-slate-900',
    colorTo: 'to-black',
    gradientClass: 'from-cyan-600 via-slate-950 to-black',
    accentColor: '#06b6d4',
    fallbackImage: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'action',
    name: 'Action',
    slug: 'action',
    queryGenre: 'Action',
    tagline: 'High-octane battles, epic combat, and fearless heroes',
    colorFrom: 'from-orange-600',
    colorVia: 'via-red-950',
    colorTo: 'to-black',
    gradientClass: 'from-orange-600 via-red-950 to-black',
    accentColor: '#f97316',
    fallbackImage: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'romance',
    name: 'Romance',
    slug: 'romance',
    queryGenre: 'Romance',
    tagline: 'Heartfelt romance, touching confessions, and true love',
    colorFrom: 'from-fuchsia-600',
    colorVia: 'via-pink-950',
    colorTo: 'to-black',
    gradientClass: 'from-fuchsia-600 via-pink-950 to-black',
    accentColor: '#d946ef',
    fallbackImage: 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'fantasy',
    name: 'Fantasy',
    slug: 'fantasy',
    queryGenre: 'Fantasy',
    tagline: 'Magic spells, mystical realms, and mythical quests',
    colorFrom: 'from-purple-600',
    colorVia: 'via-indigo-950',
    colorTo: 'to-black',
    gradientClass: 'from-purple-600 via-indigo-950 to-black',
    accentColor: '#a855f7',
    fallbackImage: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'shonen',
    name: 'Shonen',
    slug: 'shonen',
    queryGenre: 'Action',
    tagline: 'Unbreakable bonds, rising power, and never giving up',
    colorFrom: 'from-red-500',
    colorVia: 'via-amber-950',
    colorTo: 'to-black',
    gradientClass: 'from-red-500 via-amber-950 to-black',
    accentColor: '#ef4444',
    fallbackImage: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'slice-of-life',
    name: 'Slice of Life',
    slug: 'slice-of-life',
    queryGenre: 'Slice of Life',
    tagline: 'Gentle everyday moments, cozy school clubs, and warm smiles',
    colorFrom: 'from-violet-500',
    colorVia: 'via-purple-950',
    colorTo: 'to-black',
    gradientClass: 'from-violet-500 via-purple-950 to-black',
    accentColor: '#8b5cf6',
    fallbackImage: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'sports',
    name: 'Sports',
    slug: 'sports',
    queryGenre: 'Sports',
    tagline: 'Grit, teamwork, tournament glory, and passion',
    colorFrom: 'from-blue-500',
    colorVia: 'via-sky-950',
    colorTo: 'to-black',
    gradientClass: 'from-blue-500 via-sky-950 to-black',
    accentColor: '#3b82f6',
    fallbackImage: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'mystery',
    name: 'Mystery',
    slug: 'mystery',
    queryGenre: 'Mystery',
    tagline: 'Enigmatic clues, brilliant detectives, and shocking twists',
    colorFrom: 'from-teal-600',
    colorVia: 'via-emerald-950',
    colorTo: 'to-black',
    gradientClass: 'from-teal-600 via-emerald-950 to-black',
    accentColor: '#14b8a6',
    fallbackImage: 'https://images.unsplash.com/photo-1509248961158-e54f6934749c?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'adventure',
    name: 'Adventure',
    slug: 'adventure',
    queryGenre: 'Adventure',
    tagline: 'Uncharted territories, daring expeditions, and treasure hunts',
    colorFrom: 'from-amber-500',
    colorVia: 'via-yellow-950',
    colorTo: 'to-black',
    gradientClass: 'from-amber-500 via-yellow-950 to-black',
    accentColor: '#f59e0b',
    fallbackImage: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'supernatural',
    name: 'Supernatural',
    slug: 'supernatural',
    queryGenre: 'Supernatural',
    tagline: 'Spirits, exorcists, demonic pacts, and unseen realms',
    colorFrom: 'from-indigo-600',
    colorVia: 'via-slate-950',
    colorTo: 'to-black',
    gradientClass: 'from-indigo-600 via-slate-950 to-black',
    accentColor: '#6366f1',
    fallbackImage: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'psychological',
    name: 'Psychological',
    slug: 'psychological',
    queryGenre: 'Psychological',
    tagline: 'Mind games, philosophical dilemmas, and psychological thrillers',
    colorFrom: 'from-rose-600',
    colorVia: 'via-stone-950',
    colorTo: 'to-black',
    gradientClass: 'from-rose-600 via-stone-950 to-black',
    accentColor: '#e11d48',
    fallbackImage: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'music',
    name: 'Music',
    slug: 'music',
    queryGenre: 'Music',
    tagline: 'Bands, idols, symphonies, and musical dreams',
    colorFrom: 'from-pink-600',
    colorVia: 'via-purple-950',
    colorTo: 'to-black',
    gradientClass: 'from-pink-600 via-purple-950 to-black',
    accentColor: '#ec4899',
    fallbackImage: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'thriller',
    name: 'Thriller',
    slug: 'thriller',
    queryGenre: 'Thriller',
    tagline: 'Edge-of-your-seat suspense and high-stakes tension',
    colorFrom: 'from-red-700',
    colorVia: 'via-zinc-950',
    colorTo: 'to-black',
    gradientClass: 'from-red-700 via-zinc-950 to-black',
    accentColor: '#b91c1c',
    fallbackImage: 'https://images.unsplash.com/photo-1509248961158-e54f6934749c?w=1200&auto=format&fit=crop&q=80',
  },
];

export function findGenreCategory(rawSlugOrName?: string | null): GenreCategoryItem {
  if (!rawSlugOrName) return APPLE_TV_GENRE_CATEGORIES[6]; // Action default
  const clean = decodeURIComponent(rawSlugOrName).trim().toLowerCase().replace(/[^a-z0-9]/g, '');

  const matched = APPLE_TV_GENRE_CATEGORIES.find((item) => {
    const itemSlug = item.slug.toLowerCase().replace(/[^a-z0-9]/g, '');
    const itemName = item.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const queryName = item.queryGenre.toLowerCase().replace(/[^a-z0-9]/g, '');
    return itemSlug === clean || itemName === clean || queryName === clean;
  });

  if (matched) return matched;

  // Custom dynamically resolved genre
  const rawDecoded = decodeURIComponent(rawSlugOrName).trim();
  const titleCased = rawDecoded.charAt(0).toUpperCase() + rawDecoded.slice(1);
  return {
    id: clean || 'custom-genre',
    name: titleCased,
    slug: rawSlugOrName.toLowerCase(),
    queryGenre: titleCased,
    tagline: `Discover the best ${titleCased} anime`,
    colorFrom: 'from-indigo-600',
    colorVia: 'via-slate-950',
    colorTo: 'to-black',
    gradientClass: 'from-indigo-600 via-slate-950 to-black',
    accentColor: '#6366f1',
  };
}

export function deduplicateAnimeShelves(
  primaryList: AnimeEntry[],
  secondaryList: AnimeEntry[],
  maxPrimary = 12,
  maxSecondary = 12
): { shelf1: AnimeEntry[]; shelf2: AnimeEntry[] } {
  const seen = new Set<string>();
  const shelf1: AnimeEntry[] = [];
  const shelf2: AnimeEntry[] = [];

  for (const item of primaryList) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    shelf1.push(item);
    if (shelf1.length >= maxPrimary) break;
  }

  for (const item of secondaryList) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    shelf2.push(item);
    if (shelf2.length >= maxSecondary) break;
  }

  // If shelf2 has fewer items than minimum target and maxSecondary allows, backfill
  const minTarget = Math.min(4, maxSecondary);
  if (shelf2.length < minTarget) {
    for (const item of secondaryList) {
      if (shelf2.length >= maxSecondary) break;
      if (!shelf2.some((s) => s.id === item.id) && !shelf1.some((s) => s.id === item.id)) {
        shelf2.push(item);
      }
    }
  }

  return { shelf1, shelf2 };
}

export interface GenrePageSections {
  heroItem: AnimeEntry | null;
  featured: AnimeEntry[];
  topCharts: AnimeEntry[];
  trending: AnimeEntry[];
  recentlyAdded: AnimeEntry[];
}

export function formatFeaturedCardMeta(anime: Pick<AnimeEntry, 'mediaFormat' | 'genres' | 'genre'>): string {
  const formatLabel = anime.mediaFormat === 'MOVIE' ? 'Movie' : 'TV Show';
  const rawGenres = (anime.genres?.length ? anime.genres : anime.genre ? [anime.genre] : [])
    .map((g) => g.trim())
    .filter(Boolean);
  const uniqueGenres = Array.from(new Set(rawGenres)).slice(0, 2);
  return [formatLabel, ...uniqueGenres].join(' · ');
}

export function formatChartGenres(
  anime: Pick<AnimeEntry, 'genres' | 'genre'>,
  fallbackGenre?: string
): string {
  const rawGenres = (anime.genres?.length ? anime.genres : anime.genre ? [anime.genre] : [])
    .map((g) => g.trim())
    .filter(Boolean);
  const uniqueGenres = Array.from(new Set(rawGenres));
  if (uniqueGenres.length > 0) {
    return uniqueGenres.slice(0, 2).join(' · ');
  }
  return fallbackGenre?.trim() || 'Anime';
}

export function formatStandardCardMeta(
  anime: Pick<AnimeEntry, 'releaseYear' | 'studio' | 'mediaFormat'>
): string {
  const year = anime.releaseYear?.trim() || '';
  const studio = anime.studio?.trim() || '';
  if (year && studio) return `${year} · ${studio}`;
  if (year) return `${year} · ${anime.mediaFormat === 'MOVIE' ? 'Movie' : 'TV Show'}`;
  if (studio) return studio;
  return anime.mediaFormat === 'MOVIE' ? 'Movie' : 'TV Show';
}

export function buildGenrePageSections(params: {
  popular: AnimeEntry[];
  trending: AnimeEntry[];
  recent: AnimeEntry[];
  localFallback?: AnimeEntry[];
}): GenrePageSections {
  const dedupe = (list: AnimeEntry[]) => {
    const seen = new Set<string>();
    const out: AnimeEntry[] = [];
    for (const item of list) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
    return out;
  };

  const fallback = params.localFallback ?? [];
  const popularPool = dedupe([...params.popular, ...fallback]);
  const trendingPool = dedupe([...params.trending, ...popularPool]);
  const recentPool = dedupe([...params.recent, ...trendingPool]);

  const heroItem =
    popularPool.find((item) => Boolean(item.bannerImage || item.heroUrl || item.posterUrl)) ||
    popularPool[0] ||
    null;

  // Featured picks: prefer distinct popular hits with solid artwork/descriptions
  const featured = popularPool.slice(0, 8);
  const featuredIds = new Set(featured.map((a) => a.id));

  // Top Charts: top ranked titles in the category (ranked 1..10)
  const topCharts = popularPool.slice(0, 10);

  // Trending shelf: prioritize trending items not already leading Featured
  const trendingFresh = trendingPool.filter((a) => !featuredIds.has(a.id));
  const trending = (trendingFresh.length >= 6 ? trendingFresh : trendingPool).slice(0, 14);
  const trendingIds = new Set(trending.map((a) => a.id));

  // Recently Added shelf: newest entries, avoiding heavy overlap with Trending
  const recentFresh = recentPool.filter(
    (a) => !trendingIds.has(a.id) && !featuredIds.has(a.id)
  );
  const recentlyAdded = (
    recentFresh.length >= 6 ? recentFresh : recentPool.filter((a) => !trendingIds.has(a.id))
  ).slice(0, 14);

  return {
    heroItem,
    featured,
    topCharts,
    trending,
    recentlyAdded: recentlyAdded.length > 0 ? recentlyAdded : recentPool.slice(0, 14),
  };
}

