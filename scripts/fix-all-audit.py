#!/usr/bin/env python3
"""Restore mockData and fix optional seasons/cast TypeScript errors."""
from pathlib import Path
import re

# ---- 1. mockData (must never be missing) ----
Path('src/data').mkdir(parents=True, exist_ok=True)
Path('src/data/mockData.ts').write_text('''export interface ArtTheme {
  from: string;
  via: string;
  to: string;
  accent: string;
  motif: \'blades\' | \'portal\' | \'titan\' | \'crown\' | \'aurora\' | \'eclipse\' | \'cyber\' | \'prism\';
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
  roleType?: \'CAST\' | \'CREW\';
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
  anilistId?: number;
  kitsuId?: number;
  tmdbId?: number;
  title: string;
  subtitle?: string;
  nativeTitle?: string;
  logoTitle?: string;
  logoUrl?: string;
  mediaFormat?: \'TV\' | \'MOVIE\';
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
}

export const ANIME_CATALOG: Record<string, AnimeEntry> = {};

export const ALL_ANIME_LIST: AnimeEntry[] = Object.values(ANIME_CATALOG);

export function createFallbackAnimeEntry(id: string = \'unknown\'): AnimeEntry {
  return {
    id,
    title: \'Unknown Anime\',
    genre: \'Anime\',
    genres: [\'Anime\'],
    categoryLabel: \'Anime\',
    releaseYear: \'\',
    rating: \'NR\',
    studio: \'\',
    regionOfOrigin: \'\',
    badges: [],
    synopsis: \'\',
    relatedItems: [],
    relatedIds: [],
    seasons: [],
    cast: [],
    artTheme: {
      from: \'#0f172a\',
      via: \'#1e293b\',
      to: \'#020617\',
      accent: \'#38bdf8\',
      motif: \'aurora\',
    },
  };
}

export const catalog = ANIME_CATALOG;

export default catalog;
''')
print('wrote mockData.ts')

# ---- 2. LiquidGlassVideoPlayer ----
p = Path('src/components/LiquidGlassVideoPlayer.tsx')
if p.exists():
    t = p.read_text()
    t = t.replace(
        '''  const seasonData =
    anime?.seasons.find((s) => s.seasonNumber === activePlayer?.season) ??
    anime?.seasons[0];''',
        '''  const seasonData =
    (anime?.seasons ?? []).find((s) => s.seasonNumber === activePlayer?.season) ??
    (anime?.seasons ?? [])[0];''',
    )
    p.write_text(t)
    print('LiquidGlassVideoPlayer')

# ---- 3. CastCrewPage ----
p = Path('src/pages/CastCrewPage.tsx')
if p.exists():
    t = p.read_text()
    t = t.replace(': cachedAnime.cast\n  );', ': (cachedAnime.cast ?? [])\n  );')
    t = t.replace('cachedAnime.cast.length === 0', '(cachedAnime.cast ?? []).length === 0')
    t = t.replace('setCast(entry.cast);', 'setCast(entry.cast ?? []);')
    p.write_text(t)
    print('CastCrewPage')

# ---- 4. PersonProfilePage ----
p = Path('src/pages/PersonProfilePage.tsx')
if p.exists():
    lines = p.read_text().splitlines()
    for i, line in enumerate(lines):
        if 'entry.cast' in line and '??' not in line and 'entry.cast?' not in line:
            lines[i] = line.replace('entry.cast', '(entry.cast ?? [])')
    p.write_text('\n'.join(lines) + '\n')
    print('PersonProfilePage')

# ---- 5. DetailPage ----
p = Path('src/pages/DetailPage.tsx')
if p.exists():
    t = p.read_text()
    for old in ('fallbackAnime.seasons', 'base.seasons', 'detailed.seasons'):
        t = t.replace(f'({old} ?? [])', f'__KEEP_{old}__')
        t = t.replace(old, f'({old} ?? [])')
        t = t.replace(f'__KEEP_{old}__', f'({old} ?? [])')
        t = t.replace(f'(({old} ?? []) ?? [])', f'({old} ?? [])')
    p.write_text(t)
    print('DetailPage')

# ---- 6. searchGrouping ----
p = Path('src/utils/searchGrouping.ts')
if p.exists():
    t = p.read_text()
    for old in ('item.seasons', 'child.seasons'):
        t = t.replace(f'({old} ?? [])', f'__KEEP_{old}__')
        t = t.replace(old, f'({old} ?? [])')
        t = t.replace(f'__KEEP_{old}__', f'({old} ?? [])')
        t = t.replace(f'(({old} ?? []) ?? [])', f'({old} ?? [])')
    p.write_text(t)
    print('searchGrouping')

# ---- 7. seasonMedia ----
p = Path('src/utils/seasonMedia.ts')
if p.exists():
    t = p.read_text()
    for old in ('entry.seasons', 'baseAnime.seasons'):
        t = t.replace(f'({old} ?? [])', f'__KEEP_{old}__')
        t = t.replace(old, f'({old} ?? [])')
        t = t.replace(f'__KEEP_{old}__', f'({old} ?? [])')
        t = t.replace(f'(({old} ?? []) ?? [])', f'({old} ?? [])')
    lines = t.splitlines()
    for i, line in enumerate(lines):
        if line.strip() == 'cast,' and i > 480:
            lines[i] = line.replace('cast,', 'cast: cast ?? [],')
            break
    p.write_text('\n'.join(lines) + '\n')
    print('seasonMedia')

print('DONE')
