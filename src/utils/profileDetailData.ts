import type { AnimeEntry } from '../data/mockData';
import type { WatchStatus } from './catalog';

export interface PlaylistDefinition {
  id: string;
  kicker: string;
  title: string;
  shortDescription: string;
  editorialNotes: string[];
  year: string;
  sort: 'SCORE' | 'POPULARITY' | 'YEAR';
  genre?: string;
}

export interface PlaylistTracklistSummary {
  showCount: number;
  episodeCount: number;
  summaryText: string;
}

export interface PlaylistPageCollections {
  tracks: AnimeEntry[];
  relatedVersions: AnimeEntry[];
  moreFromCreator: AnimeEntry[];
  featuredFranchises: Array<{
    id: string;
    title: string;
    subtitle: string;
    coverUrl?: string;
    targetAnime: AnimeEntry;
  }>;
  recommendations: AnimeEntry[];
  primaryCreatorName: string;
}

export const PROFILE_PLAYLIST_DEFINITIONS: Record<string, PlaylistDefinition> = {
  essentials: {
    id: 'essentials',
    kicker: 'Essentials',
    title: 'My Essentials',
    shortDescription:
      'Signature anime series and films defining your personal vault—handpicked favorites balanced with critically acclaimed landmarks.',
    editorialNotes: [
      'Built from your highest-rated series and all-time favorite anime, My Essentials highlights the storytelling peaks that anchor your collection. From atmospheric slow-burn journeys to high-octane shonen climaxes, every entry represents peak animation craft.',
      'As your library grows and external trackers sync, new top-scoring favorites automatically rotate into the tracklist alongside timeless classics and standout seasonal releases.',
    ],
    year: '2026',
    sort: 'SCORE',
  },
  watchlist: {
    id: 'watchlist',
    kicker: 'Watchlist',
    title: 'Currently Watching',
    shortDescription:
      'Active weekly simulcasts, ongoing binge sessions, and priority episodes queued up in your current rotation.',
    editorialNotes: [
      'Your active viewing lineup brings together every currently airing simulcast and ongoing series in progress. Designed for seamless next-episode momentum, each pick stays ready for quick resume.',
      'Shuffle into a random episode when deciding what to queue tonight, or explore related sequels and OVA specials right below the episode list.',
    ],
    year: '2026',
    sort: 'POPULARITY',
  },
  'plan-to-watch': {
    id: 'plan-to-watch',
    kicker: 'Up Next',
    title: 'Plan to Watch',
    shortDescription:
      'Saved must-watch anime series, upcoming premieres, and acclaimed films waiting in your backlog.',
    editorialNotes: [
      'Every title bookmarked for future marathons lives here—curated from seasonal buzz, studio showcases, and community recommendations tailored to your genres.',
      'Hit Play to start episode one anytime, or save the full playlist directly into your active Watchlist rotation.',
    ],
    year: '2026',
    sort: 'YEAR',
  },
};

export function resolvePlaylistDefinition(
  playlistId: string | undefined
): PlaylistDefinition {
  const normalized = (playlistId || 'essentials').toLowerCase().trim();
  if (PROFILE_PLAYLIST_DEFINITIONS[normalized]) {
    return PROFILE_PLAYLIST_DEFINITIONS[normalized];
  }
  const readable = normalized
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    id: normalized,
    kicker: 'Collection',
    title: readable || 'Anime Playlist',
    shortDescription: `Curated anime lineup for ${readable || 'your collection'}, synced with live series metadata and studio highlights.`,
    editorialNotes: [
      `A custom anime collection featuring ${readable || 'selected series'} pulled from your saved library and top seasonal catalog releases.`,
    ],
    year: '2026',
    sort: 'POPULARITY',
  };
}

export function computePlaylistTracklistSummary(
  tracks: AnimeEntry[]
): PlaylistTracklistSummary {
  const showCount = tracks.length;
  const episodeCount = tracks.reduce(
    (sum, item) => sum + Math.max(item.totalEpisodes ?? (item.mediaFormat === 'MOVIE' ? 1 : 12), 1),
    0
  );
  return {
    showCount,
    episodeCount,
    summaryText: `Total: ${showCount} ${showCount === 1 ? 'Show' : 'Shows'}, ${episodeCount.toLocaleString()} ${episodeCount === 1 ? 'Episode' : 'Episodes'}`,
  };
}

export function buildPlaylistDetailCollections(params: {
  playlistId: string;
  favoriteEntries: AnimeEntry[];
  watchingEntries: AnimeEntry[];
  planEntries: AnimeEntry[];
  catalogPool: AnimeEntry[];
  apiEntries: AnimeEntry[];
  catalogMap: Record<string, AnimeEntry>;
  /** When supplied (including an empty array), these are the exact playlist tracks. */
  primaryTracks?: AnimeEntry[];
}): PlaylistPageCollections {
  const {
    playlistId,
    favoriteEntries,
    watchingEntries,
    planEntries,
    catalogPool,
    apiEntries,
    catalogMap,
    primaryTracks,
  } = params;

  const idLower = playlistId.toLowerCase();
  const primaryLocal =
    idLower === 'essentials'
      ? favoriteEntries
      : idLower === 'watchlist'
        ? watchingEntries
        : idLower === 'plan-to-watch'
          ? planEntries
          : [];

  // External playlists must retain their exact AniList ordering and contents; built-in
  // editorial playlists can still blend local entries with browse/catalog fallbacks.
  let tracks: AnimeEntry[];
  if (primaryTracks !== undefined) {
    tracks = primaryTracks;
  } else {
    const trackMap = new Map<string, AnimeEntry>();
    for (const item of [...primaryLocal, ...apiEntries, ...catalogPool]) {
      if (!item?.id || trackMap.has(item.id)) continue;
      trackMap.set(item.id, item);
      if (trackMap.size >= 16) break;
    }
    tracks = Array.from(trackMap.values());
  }
  const trackIds = new Set(tracks.map((t) => t.id));

  // Related Seasons / Movies (replacing "Other Versions")
  const relatedMap = new Map<string, AnimeEntry>();
  for (const track of tracks.slice(0, 6)) {
    for (const rel of track.relatedItems ?? []) {
      const resolved = catalogMap[rel.id];
      if (resolved && !relatedMap.has(resolved.id)) {
        relatedMap.set(resolved.id, resolved);
      }
    }
  }
  if (relatedMap.size < 4) {
    for (const candidate of [...catalogPool, ...apiEntries]) {
      if (
        !relatedMap.has(candidate.id) &&
        (candidate.mediaFormat === 'MOVIE' ||
          candidate.rawFormat === 'OVA' ||
          candidate.title.toLowerCase().includes('season') ||
          !trackIds.has(candidate.id))
      ) {
        relatedMap.set(candidate.id, candidate);
      }
      if (relatedMap.size >= 8) break;
    }
  }
  const relatedVersions = Array.from(relatedMap.values()).slice(0, 8);

  // Determine top studio inside the playlist for "More from [Studio]"
  const studioCounts = new Map<string, number>();
  for (const track of tracks) {
    if (track.studio && track.studio !== 'Japanese Animation Studio') {
      studioCounts.set(track.studio, (studioCounts.get(track.studio) ?? 0) + 1);
    }
  }
  const topStudio = Array.from(studioCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
  const primaryCreatorName = topStudio || tracks[0]?.studio || 'Featured Studios';

  const sameCreatorPool = [...catalogPool, ...apiEntries].filter(
    (item) => item.studio === primaryCreatorName && !trackIds.has(item.id)
  );
  const moreFromCreator = (
    sameCreatorPool.length >= 2
      ? sameCreatorPool
      : [...catalogPool, ...apiEntries].filter((item) => !trackIds.has(item.id))
  ).slice(0, 8);

  // Featured in Franchises (replacing "Featured On")
  const seenFranchise = new Set<string>();
  const featuredFranchises: PlaylistPageCollections['featuredFranchises'] = [];
  for (const item of [...tracks, ...catalogPool]) {
    const baseName = item.title
      .replace(/:\s.*$/, '')
      .replace(/\s+(Season|Part|Cour|2nd|3rd|Final|Movie|\d+).*$/i, '')
      .trim();
    if (!baseName || seenFranchise.has(baseName)) continue;
    seenFranchise.add(baseName);
    featuredFranchises.push({
      id: `feat-${item.id}`,
      title: `${baseName} Universe`,
      subtitle: `${item.genre} · ${item.studio}`,
      coverUrl: item.posterUrl || item.heroUrl,
      targetAnime: item,
    });
    if (featuredFranchises.length >= 8) break;
  }

  // You Might Also Like
  const recommendations = [...catalogPool, ...apiEntries]
    .filter((item) => !trackIds.has(item.id))
    .slice(0, 8);

  return {
    tracks,
    relatedVersions,
    moreFromCreator,
    featuredFranchises,
    recommendations:
      recommendations.length > 0 ? recommendations : tracks.slice(0, 6),
    primaryCreatorName,
  };
}

export function buildFullTopAnimeList(params: {
  favoriteIds: string[];
  watchStatusMap: Record<string, WatchStatus>;
  catalogMap: Record<string, AnimeEntry>;
  trendingAnime: AnimeEntry[];
  apiTopAnime: AnimeEntry[];
  limit?: number;
}): AnimeEntry[] {
  const {
    favoriteIds,
    watchStatusMap,
    catalogMap,
    trendingAnime,
    apiTopAnime,
    limit = 25,
  } = params;

  const prioritizedLocal: AnimeEntry[] = [];
  for (const id of favoriteIds) {
    if (catalogMap[id]) prioritizedLocal.push(catalogMap[id]);
  }
  for (const [id, status] of Object.entries(watchStatusMap)) {
    if ((status === 'completed' || status === 'watching') && catalogMap[id]) {
      prioritizedLocal.push(catalogMap[id]);
    }
  }

  const combined = [...prioritizedLocal, ...apiTopAnime, ...trendingAnime];
  const seen = new Set<string>();
  const out: AnimeEntry[] = [];
  for (const item of combined) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}
