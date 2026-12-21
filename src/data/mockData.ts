export interface ArtTheme {
  from: string;
  via: string;
  to: string;
  accent: string;
  motif: 'blades' | 'portal' | 'titan' | 'crown' | 'aurora' | 'eclipse' | 'cyber' | 'prism';
}

export interface EpisodeItem {
  number: number;
  title: string;
  duration: string;
  description: string;
  imageUrl?: string;
  artTheme: ArtTheme;
}

export interface SeasonData {
  id?: string;
  seasonNumber: number;
  label: string;
  episodes: EpisodeItem[];
  animeId?: string;
  title?: string;
  synopsis?: string;
  posterUrl?: string;
  heroImageUrl?: string;
  logoUrl?: string;
}

export interface CastMember {
  id: string;
  staffId?: number;
  initials: string;
  name: string;
  character: string;
  roleType?: 'CAST' | 'CREW';
  imageUrl?: string;
  accentColor?: string;
}

export interface TrailerItem {
  id: string;
  title: string;
  duration?: string;
  thumbnailUrl?: string;
  url?: string;
}

export interface RelatedAnimePreview {
  id: string;
  title: string;
  nativeTitle?: string;
  posterUrl?: string;
  bannerImage?: string;
  genre?: string;
  relationType?: string;
  format?: string;
  releaseYear?: string;
  totalEpisodes?: number;
  episodeDurationMinutes?: number;
}

export interface ExternalLinkItem {
  site: string;
  url: string;
}

export interface AnimeEntry {
  id: string;
  /** MyAnimeList ID (for AniSkip, etc.) */
  malId?: number;
  title: string;
  subtitle?: string;
  nativeTitle?: string;
  logoTitle?: string;
  logoUrl?: string;
  mediaFormat?: 'TV' | 'MOVIE';
  rawFormat?: string;
  averageScore?: number;
  director?: string;
  writer?: string;
  genre: string;
  genres: string[];
  categoryLabel: string;
  releaseYear: string;
  season?: string;
  source?: string;
  status?: string;
  totalEpisodes?: number;
  episodeDurationMinutes?: number;
  contentAdvisories?: string[];
  rating: string;
  studio: string;
  regionOfOrigin: string;
  badges: string[];
  synopsis: string;
  posterUrl?: string;
  bannerImage?: string;
  heroUrl?: string;
  artTheme: ArtTheme;
  seasons: SeasonData[];
  trailers?: TrailerItem[];
  relatedIds: string[];
  relatedItems?: RelatedAnimePreview[];
  externalLinks?: ExternalLinkItem[];
  cast: CastMember[];
}

export const ANIME_CATALOG: Record<string, AnimeEntry> = {};

export const ALL_ANIME_LIST: AnimeEntry[] = Object.values(ANIME_CATALOG);

export function createFallbackAnimeEntry(id: string = 'unknown'): AnimeEntry {
  return {
    id: id || 'unknown',
    title: 'Loading Title...',
    genre: 'Anime',
    genres: ['Anime'],
    categoryLabel: 'Series',
    releaseYear: '2026',
    rating: 'TV-14',
    studio: 'Unknown Studio',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB'],
    synopsis: 'Loading anime details and episode metadata.',
    artTheme: {
      from: '#0f172a',
      via: '#1e1b4b',
      to: '#09090b',
      accent: '#0A84FF',
      motif: 'aurora',
    },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [],
      },
    ],
    relatedIds: [],
    cast: [],
  };
}

export const catalog = ANIME_CATALOG;

export default catalog;
