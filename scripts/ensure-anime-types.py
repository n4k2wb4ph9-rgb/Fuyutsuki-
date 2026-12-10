#!/usr/bin/env python3
"""Ensure core anime type modules exist (Render build dependency)."""
from pathlib import Path

TYPES = Path('src/types/anime.ts')
MOCK = Path('src/data/mockData.ts')

TYPES_BODY = r'''/** Core anime domain types used across the app. Do not delete — required for production builds. */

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
  malId?: number;
  anilistId?: number;
  kitsuId?: number;
  tmdbId?: number;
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
  heroImageUrl?: string;
  coverColor?: string;
  trailerUrl?: string;
  trailers?: TrailerItem[];
  cast?: CastMember[];
  seasons?: SeasonData[];
  relatedItems?: RelatedAnimePreview[];
  relatedAnime?: RelatedAnimePreview[];
  relatedIds?: string[];
  externalLinks?: ExternalLinkItem[];
  artTheme: ArtTheme;
  isAdult?: boolean;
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
    seasons: [],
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
'''

MOCK_BODY = '''/**\n * Compatibility barrel for legacy imports of `../data/mockData`.\n * Canonical types live in `src/types/anime.ts` — do not delete either file.\n */\nexport * from '../types/anime';\nexport { default } from '../types/anime';\n'''

TYPES.parent.mkdir(parents=True, exist_ok=True)
MOCK.parent.mkdir(parents=True, exist_ok=True)

if not TYPES.exists() or 'export interface AnimeEntry' not in TYPES.read_text():
    TYPES.write_text(TYPES_BODY)
    print('wrote', TYPES)
else:
    print('ok', TYPES)

if not MOCK.exists() or 'types/anime' not in MOCK.read_text():
    MOCK.write_text(MOCK_BODY)
    print('wrote', MOCK)
else:
    print('ok', MOCK)

print('DONE')
