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
  seasonNumber: number;
  label: string;
  episodes: EpisodeItem[];
}

export interface CastMember {
  id: string;
  initials: string;
  name: string;
  character: string;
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
  genre?: string;
  relationType?: string;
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
