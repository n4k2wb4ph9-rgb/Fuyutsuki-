import type { AnimeEntry } from '../data/mockData';

export const RECENT_SEARCHES_STORAGE_KEY = 'anikura_recent_searches_v1';

export interface RecentSearchItem {
  id: string;
  title: string;
  mediaFormat: 'TV' | 'MOVIE';
  releaseYear: string;
  genre: string;
  posterUrl?: string;
  searchedAt: number;
}

export const DEFAULT_RECENT_SEARCHES: RecentSearchItem[] = [
  {
    id: '171627',
    title: 'Chainsaw Man - The Movie: Reze Arc',
    mediaFormat: 'MOVIE',
    releaseYear: '2025',
    genre: 'Action',
    searchedAt: 4,
  },
  {
    id: '20954',
    title: 'A Silent Voice: The Movie',
    mediaFormat: 'MOVIE',
    releaseYear: '2017',
    genre: 'Drama',
    searchedAt: 3,
  },
  {
    id: '1689',
    title: '5 Centimeters Per Second',
    mediaFormat: 'MOVIE',
    releaseYear: '2007',
    genre: 'Romance',
    searchedAt: 2,
  },
  {
    id: '142770',
    title: 'Suzume',
    mediaFormat: 'MOVIE',
    releaseYear: '2022',
    genre: 'Fantasy',
    searchedAt: 1,
  },
];

export function formatSearchResultMeta(item: {
  mediaFormat?: 'TV' | 'MOVIE';
  rawFormat?: string;
  releaseYear?: string;
}): string {
  const isMovie =
    item.mediaFormat === 'MOVIE' || item.rawFormat?.toUpperCase() === 'MOVIE';
  const kind = isMovie ? 'Movie' : 'Series';
  const year = item.releaseYear?.trim() || '2025';
  return `${kind} · Anime · ${year}`;
}

export function normalizeRecentSearchList(raw: unknown): RecentSearchItem[] {
  if (!Array.isArray(raw)) return DEFAULT_RECENT_SEARCHES;
  const cleaned: RecentSearchItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<RecentSearchItem>;
    if (!obj.id || !obj.title) continue;
    cleaned.push({
      id: String(obj.id),
      title: String(obj.title),
      mediaFormat: obj.mediaFormat === 'MOVIE' ? 'MOVIE' : 'TV',
      releaseYear: obj.releaseYear ? String(obj.releaseYear) : '2025',
      genre: obj.genre ? String(obj.genre) : 'Anime',
      posterUrl: typeof obj.posterUrl === 'string' ? obj.posterUrl : undefined,
      searchedAt:
        typeof obj.searchedAt === 'number' && Number.isFinite(obj.searchedAt)
          ? obj.searchedAt
          : Date.now(),
    });
  }
  return cleaned;
}

export function readRecentSearches(): RecentSearchItem[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (raw === null) return DEFAULT_RECENT_SEARCHES;
    return normalizeRecentSearchList(JSON.parse(raw));
  } catch {
    return DEFAULT_RECENT_SEARCHES;
  }
}

export function writeRecentSearches(items: RecentSearchItem[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function upsertRecentSearch(
  existing: RecentSearchItem[],
  entry: Pick<
    AnimeEntry,
    'id' | 'title' | 'mediaFormat' | 'rawFormat' | 'releaseYear' | 'genre' | 'posterUrl'
  >,
  maxItems: number = 12
): RecentSearchItem[] {
  const cleanTitle = entry.title.trim();
  if (!entry.id || !cleanTitle) return existing;

  const isMovie =
    entry.mediaFormat === 'MOVIE' || entry.rawFormat?.toUpperCase() === 'MOVIE';

  const record: RecentSearchItem = {
    id: String(entry.id),
    title: cleanTitle,
    mediaFormat: isMovie ? 'MOVIE' : 'TV',
    releaseYear: entry.releaseYear?.trim() || '2025',
    genre: entry.genre?.trim() || 'Anime',
    posterUrl: entry.posterUrl,
    searchedAt: Date.now(),
  };

  const filtered = existing.filter(
    (item) =>
      item.id !== record.id &&
      item.title.toLowerCase() !== cleanTitle.toLowerCase()
  );

  return [record, ...filtered].slice(0, maxItems);
}

export function removeRecentSearchById(
  existing: RecentSearchItem[],
  id: string
): RecentSearchItem[] {
  return existing.filter((item) => item.id !== id);
}

export interface MenuGenreShelf {
  genre: string;
  items: AnimeEntry[];
}

export function buildNavigationGenreShelves(
  entries: AnimeEntry[],
  genres: readonly string[] = ['Sports', 'Drama', 'Comedy'],
  perShelf: number = 10
): MenuGenreShelf[] {
  const dedupedById = new Map<string, AnimeEntry>();
  for (const entry of entries) {
    if (entry?.id && !dedupedById.has(entry.id)) {
      dedupedById.set(entry.id, entry);
    }
  }
  const pool = Array.from(dedupedById.values());

  return genres.map((genre) => {
    const targetLower = genre.toLowerCase();
    const matched = pool.filter(
      (item) =>
        item.genre?.toLowerCase() === targetLower ||
        item.genres?.some((g) => g.toLowerCase() === targetLower)
    );
    return {
      genre,
      items: matched.slice(0, perShelf),
    };
  });
}
