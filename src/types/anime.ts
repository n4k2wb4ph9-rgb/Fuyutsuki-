/** Core anime domain types used across the app. Do not delete — required for production builds. */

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
  airDate?: string;
  voteAverage?: number;
  artTheme: ArtTheme;
}

export interface ExternalAnimeRatings {
  imdb?: string;
  tmdb?: string;
  mal?: string;
  rottenTomatoes?: string;
  popcornmeter?: string;
}

export interface SeasonData {
  id?: string;
  seasonNumber: number;
  label: string;
  episodes: EpisodeItem[];
  animeId?: string;
  anilistId?: number;
  malId?: number;
  tmdbId?: number;
  tmdbSeasonNumber?: number;
  status?: string;
  format?: string;
  isSpecials?: boolean;
  title?: string;
  synopsis?: string;
  posterUrl?: string;
  heroImageUrl?: string;
  logoUrl?: string;
  englishTitle?: string;
  nativeTitle?: string;
  releaseYear?: string;
  runtimeMinutes?: number;
  episodeCount?: number;
  rating?: string;
  averageScore?: number;
  externalRatings?: ExternalAnimeRatings;
  genres?: string[];
  studio?: string;
  writer?: string;
  director?: string;
  trailers?: TrailerItem[];
  voteAverage?: number;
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
  type?: string;
  publishedAt?: string;
  official?: boolean;
  key?: string;
  site?: string;
}

export interface RelatedAnimePreview {
  id: string;
  anilistId?: number;
  malId?: number;
  tmdbId?: number;
  title: string;
  englishTitle?: string;
  romajiTitle?: string;
  nativeTitle?: string;
  posterUrl?: string;
  bannerImage?: string;
  artTheme?: ArtTheme;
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

export interface AnimeArtworkVariantSet {
  poster?: string;
  landscape?: string;
}

export interface AnimeArtworkVariants {
  international?: AnimeArtworkVariantSet;
  japanese?: AnimeArtworkVariantSet;
  textless?: AnimeArtworkVariantSet;
}

export interface AnimeEntry {
  id: string;
  /** MyAnimeList ID (for AniSkip, etc.) */
  malId?: number;
  anilistId?: number;
  kitsuId?: number;
  tmdbId?: number;
  anikuraId?: number | string;
  /** Primary poster returned by Anikura; retained separately for strict artwork precedence. */
  anikuraPoster?: string;
  /** Primary wide banner returned by Anikura; never reused as a poster fallback. */
  anikuraBanner?: string;
  /** True when season episode names/numbers came from Anikura and should beat generic feeds. */
  anikuraEpisodes?: boolean;
  anikuraTitle?: string;
  anikuraSynopsis?: string;
  title: string;
  englishTitle?: string;
  romajiTitle?: string;
  subtitle?: string;
  nativeTitle?: string;
  logoTitle?: string;
  logoUrl?: string;
  mediaFormat?: 'TV' | 'MOVIE';
  rawFormat?: string;
  isSpecials?: boolean;
  averageScore?: number;
  externalRatings?: ExternalAnimeRatings;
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
  /** AniList cover art, preferred for small card/search artwork. */
  anilistPoster?: string;
  /** Optional localized or textless artwork supplied by metadata providers. */
  artworkVariants?: AnimeArtworkVariants;
  bannerImage?: string;
  heroUrl?: string;
  heroImageUrl?: string;
  /** Dominant cover color from AniList (hex) */
  coverColor?: string;
  trailerUrl?: string;
  trailers?: TrailerItem[];
  cast?: CastMember[];
  seasons?: SeasonData[];
  /** Related media from AniList relations */
  relatedItems?: RelatedAnimePreview[];
  /** Alias used by some legacy paths */
  relatedAnime?: RelatedAnimePreview[];
  relatedIds?: string[];
  externalLinks?: ExternalLinkItem[];
  artTheme: ArtTheme;
  isAdult?: boolean;
  /** True for announced entries that have not aired yet. */
  isUpcoming?: boolean;
  /** Tenrai/MAL release and announcement fields kept separate from AniList artwork data. */
  upcoming?: {
    status?: string;
    releaseDateLabel: string;
    format?: string;
    source?: string;
    rating?: string;
    episodes?: number;
    season?: string;
    year?: number;
    broadcast?: string;
    approved?: boolean;
    malUrl?: string;
    trailerYoutubeId?: string;
    studios: string[];
    genres: string[];
  };
}

export const ANIME_CATALOG: Record<string, AnimeEntry> = {};

export const ALL_ANIME_LIST: AnimeEntry[] = Object.values(ANIME_CATALOG);

export function createFallbackAnimeEntry(id: string = 'unknown'): AnimeEntry {
  return {
    id,
    title: 'Unknown Anime',
    genre: 'Anime',
    genres: ['Anime'],
    categoryLabel: 'Anime',
    releaseYear: '',
    rating: 'NR',
    studio: '',
    regionOfOrigin: '',
    badges: [],
    synopsis: '',
    relatedItems: [],
    relatedIds: [],
    seasons: [{ seasonNumber: 1, label: 'Season 1', episodes: [] }],
    cast: [],
    artTheme: {
      from: '#0f172a',
      via: '#1e293b',
      to: '#020617',
      accent: '#38bdf8',
      motif: 'aurora',
    },
  };
}

export const catalog = ANIME_CATALOG;

export default catalog;
