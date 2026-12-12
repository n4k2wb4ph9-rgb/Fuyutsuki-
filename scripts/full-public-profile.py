#!/usr/bin/env python3
"""Expand AniList public profile fetch + wire Profile to use full remote data."""
from pathlib import Path
import re

pd = Path('src/utils/profileData.ts')
t = pd.read_text()

# Expand ExternalUserProfile interface
old_iface = '''export interface ExternalUserProfile {
  provider: TrackerProvider;
  username: string;
  avatarUrl?: string;
  bannerUrl?: string;
  about?: string;
  stats: ExternalProfileStats;
  entries?: AnimeEntry[];
  statusMap?: Record<string, WatchStatus>;
}'''

new_iface = '''export interface ExternalUserProfile {
  provider: TrackerProvider;
  username: string;
  avatarUrl?: string;
  bannerUrl?: string;
  about?: string;
  stats: ExternalProfileStats;
  /** All mapped anime from lists + favourites */
  entries?: AnimeEntry[];
  favorites?: AnimeEntry[];
  watching?: AnimeEntry[];
  completed?: AnimeEntry[];
  planToWatch?: AnimeEntry[];
  statusMap?: Record<string, WatchStatus>;
}'''

if old_iface in t:
    t = t.replace(old_iface, new_iface, 1)
    print('iface expanded')
else:
    print('iface already or missing')

# Replace GraphQL query + fetch function body through AniListUserPayload
start = t.find('const ANILIST_USER_PROFILE_QUERY = `')
end = t.find('export async function fetchKitsuPublicProfile')
if start < 0 or end < 0:
    raise SystemExit('anchors missing')

new_block = r'''const ANILIST_USER_PROFILE_QUERY = `
  query ($name: String) {
    User(name: $name) {
      id
      name
      about(asHtml: false)
      avatar { large medium }
      bannerImage
      favourites {
        anime(page: 1, perPage: 24) {
          nodes {
            id
            idMal
            title { romaji english native }
            coverImage { large extraLarge color }
            bannerImage
            seasonYear
            episodes
            duration
            averageScore
            genres
            format
            status
            studios(isMain: true) { nodes { name } }
            description(asHtml: false)
          }
        }
      }
      mediaListCollection(type: ANIME) {
        lists {
          name
          status
          entries {
            score
            progress
            status
            media {
              id
              idMal
              title { romaji english native }
              coverImage { large extraLarge color }
              bannerImage
              seasonYear
              episodes
              duration
              averageScore
              genres
              format
              status
              studios(isMain: true) { nodes { name } }
              description(asHtml: false)
            }
          }
        }
      }
      statistics {
        anime {
          count
          meanScore
          minutesWatched
          episodesWatched
          genres(limit: 8, sort: COUNT_DESC) {
            genre
            count
          }
          statuses {
            status
            count
          }
        }
      }
    }
  }
`;

interface AniListMediaNode {
  id?: number;
  idMal?: number | null;
  title?: { romaji?: string | null; english?: string | null; native?: string | null } | null;
  coverImage?: {
    large?: string | null;
    extraLarge?: string | null;
    color?: string | null;
  } | null;
  bannerImage?: string | null;
  seasonYear?: number | null;
  episodes?: number | null;
  duration?: number | null;
  averageScore?: number | null;
  genres?: string[] | null;
  format?: string | null;
  status?: string | null;
  studios?: { nodes?: Array<{ name?: string | null } | null> | null } | null;
  description?: string | null;
}

function mapAniListMediaNodeToEntry(media: AniListMediaNode, index: number = 0): AnimeEntry | null {
  if (!media?.id) return null;
  const title =
    media.title?.english?.trim() ||
    media.title?.romaji?.trim() ||
    media.title?.native?.trim() ||
    `Anime #${media.id}`;
  const genres = (media.genres || []).filter(Boolean) as string[];
  const format = (media.format || '').toUpperCase();
  const poster =
    media.coverImage?.extraLarge || media.coverImage?.large || undefined;
  const banner = media.bannerImage || undefined;
  const artTheme = {
    from: '#0f172a',
    via: '#1e293b',
    to: '#020617',
    accent: media.coverImage?.color || '#38bdf8',
    motif: 'aurora' as const,
  };
  return {
    id: String(media.id),
    malId: media.idMal ?? undefined,
    anilistId: media.id,
    title,
    nativeTitle: media.title?.native || undefined,
    genre: genres[0] || 'Anime',
    genres: genres.length ? genres : ['Anime'],
    categoryLabel: genres[0] || 'Anime',
    releaseYear: media.seasonYear ? String(media.seasonYear) : '',
    rating: 'NR',
    studio: media.studios?.nodes?.[0]?.name || '',
    regionOfOrigin: 'Japan',
    badges: [],
    synopsis: (media.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    posterUrl: poster,
    bannerImage: banner,
    heroUrl: banner || poster,
    coverColor: media.coverImage?.color || undefined,
    mediaFormat: format === 'MOVIE' ? 'MOVIE' : 'TV',
    rawFormat: format || undefined,
    totalEpisodes: media.episodes ?? undefined,
    episodeDurationMinutes: media.duration ?? undefined,
    averageScore: media.averageScore ?? undefined,
    status: media.status || undefined,
    relatedItems: [],
    relatedIds: [],
    seasons: [],
    cast: [],
    artTheme,
  };
}

export async function fetchAniListPublicProfile(
  username: string,
  token?: string,
  signal?: AbortSignal
): Promise<ExternalUserProfile | null> {
  const cleanName = username.trim();
  if (!cleanName && !token) return null;

  const query =
    token && !cleanName
      ? ANILIST_USER_PROFILE_QUERY.replace('query ($name: String)', 'query').replace(
          'User(name: $name)',
          'Viewer'
        )
      : ANILIST_USER_PROFILE_QUERY;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Client-Name': 'Anikura',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      query,
      variables: cleanName ? { name: cleanName } : {},
    }),
    signal,
  });

  if (!res.ok) return null;
  const json = (await res.json()) as {
    data?: {
      User?: AniListUserPayload;
      Viewer?: AniListUserPayload;
    };
  };

  const user = json.data?.User ?? json.data?.Viewer;
  if (!user) return null;

  const statuses = user.statistics?.anime?.statuses ?? [];
  const countFor = (key: string) =>
    statuses.find((s) => s.status === key)?.count ?? 0;

  const favorites: AnimeEntry[] = [];
  const favNodes = user.favourites?.anime?.nodes ?? [];
  favNodes.forEach((node, i) => {
    const entry = node ? mapAniListMediaNodeToEntry(node, i) : null;
    if (entry) favorites.push(entry);
  });

  const watching: AnimeEntry[] = [];
  const completed: AnimeEntry[] = [];
  const planToWatch: AnimeEntry[] = [];
  const statusMap: Record<string, WatchStatus> = {};
  const byId = new Map<string, AnimeEntry>();

  for (const fav of favorites) byId.set(fav.id, fav);

  for (const list of user.mediaListCollection?.lists ?? []) {
    const listStatus = (list.status || '').toUpperCase();
    let mappedStatus: WatchStatus | null = null;
    if (listStatus === 'CURRENT' || listStatus === 'REPEATING') mappedStatus = 'watching';
    else if (listStatus === 'COMPLETED') mappedStatus = 'completed';
    else if (listStatus === 'PLANNING') mappedStatus = 'planToWatch';
    else if (listStatus === 'PAUSED' || listStatus === 'DROPPED') mappedStatus = 'watching';

    for (const row of list.entries ?? []) {
      const media = row.media;
      if (!media?.id) continue;
      const entry = mapAniListMediaNodeToEntry(media);
      if (!entry) continue;
      if (!byId.has(entry.id)) byId.set(entry.id, entry);
      if (mappedStatus) statusMap[entry.id] = mappedStatus;
      if (mappedStatus === 'watching' && watching.length < 40) watching.push(entry);
      if (mappedStatus === 'completed' && completed.length < 60) completed.push(entry);
      if (mappedStatus === 'planToWatch' && planToWatch.length < 40) planToWatch.push(entry);
    }
  }

  // Prefer favourites first in combined entries, then lists
  const entries = [
    ...favorites,
    ...Array.from(byId.values()).filter((e) => !favorites.some((f) => f.id === e.id)),
  ];

  return {
    provider: 'anilist',
    username: user.name,
    avatarUrl: user.avatar?.large || user.avatar?.medium || undefined,
    bannerUrl: user.bannerImage || undefined,
    about: user.about || undefined,
    stats: {
      completedCount: countFor('COMPLETED') || user.statistics?.anime?.count || 0,
      watchingCount: countFor('CURRENT'),
      planToWatchCount: countFor('PLANNING'),
      episodesWatched: user.statistics?.anime?.episodesWatched ?? 0,
      minutesWatched: user.statistics?.anime?.minutesWatched ?? 0,
      meanScore: user.statistics?.anime?.meanScore
        ? Math.round(user.statistics.anime.meanScore)
        : undefined,
      favoriteGenres: user.statistics?.anime?.genres ?? [],
    },
    entries,
    favorites,
    watching,
    completed,
    planToWatch,
    statusMap,
  };
}

interface AniListUserPayload {
  id: number;
  name: string;
  about?: string | null;
  avatar?: { large?: string | null; medium?: string | null } | null;
  bannerImage?: string | null;
  favourites?: {
    anime?: { nodes?: Array<AniListMediaNode | null> | null } | null;
  } | null;
  mediaListCollection?: {
    lists?: Array<{
      name?: string | null;
      status?: string | null;
      entries?: Array<{
        score?: number | null;
        progress?: number | null;
        status?: string | null;
        media?: AniListMediaNode | null;
      } | null> | null;
    } | null> | null;
  } | null;
  statistics?: {
    anime?: {
      count?: number;
      meanScore?: number;
      minutesWatched?: number;
      episodesWatched?: number;
      genres?: Array<{ genre: string; count: number }>;
      statuses?: Array<{ status: string; count: number }>;
    } | null;
  } | null;
}

'''

t = t[:start] + new_block + t[end:]
pd.write_text(t)
print('profileData AniList block replaced')

# ---- Profile.tsx: prefer external data for public profiles ----
pp = Path('src/pages/Profile.tsx')
pt = pp.read_text()

# Avatar: on public profile force external avatar
old_avatar = '''  const profileAvatarUrl =
    customAvatarUrl ||
    userProfile.avatarUrl ||
    externalProfile?.avatarUrl ||
    '';'''

new_avatar = '''  const profileAvatarUrl = isPublicProfile
    ? externalProfile?.avatarUrl || ''
    : customAvatarUrl ||
      userProfile.avatarUrl ||
      externalProfile?.avatarUrl ||
      '';'''

if old_avatar in pt:
    pt = pt.replace(old_avatar, new_avatar, 1)
    print('avatar public priority')

# Background: on public profile prioritize external banner only
old_bg = '''      resolveProfileBackgroundState({
        userBannerSetting: userProfile.bannerUrl,
        externalBannerUrl: externalProfile?.bannerUrl,'''

new_bg = '''      resolveProfileBackgroundState({
        userBannerSetting: isPublicProfile ? undefined : userProfile.bannerUrl,
        externalBannerUrl: externalProfile?.bannerUrl,'''

if old_bg in pt:
    pt = pt.replace(old_bg, new_bg, 1)
    print('banner public priority')

# Override collections when external profile has list data
# Insert after planEntries / trackedEntries definitions
if 'const publicFavoriteEntries' not in pt:
    anchor = '  const trackedEntries = useMemo(() => {'
    if anchor in pt:
        # Find end of trackedEntries useMemo - brittle; instead patch favoriteEntries definitions
        pass

    # Replace favoriteEntries / watching / completed / plan to merge external
    pt = pt.replace(
        '''  const favoriteEntries = useMemo(
    () => favoriteIds.map((id) => catalogMap[id]).filter(Boolean) as AnimeEntry[],
    [favoriteIds, catalogMap]
  );''',
        '''  const favoriteEntries = useMemo(() => {
    if (isPublicProfile && (externalProfile?.favorites?.length || externalProfile?.entries?.length)) {
      return (externalProfile.favorites?.length
        ? externalProfile.favorites
        : externalProfile.entries?.slice(0, 24)) as AnimeEntry[];
    }
    return favoriteIds.map((id) => catalogMap[id]).filter(Boolean) as AnimeEntry[];
  }, [isPublicProfile, externalProfile, favoriteIds, catalogMap]);''',
        1,
    )

    pt = pt.replace(
        '''  const watchingEntries = useMemo(
    () =>
      Object.entries(watchStatusMap)
        .filter(([, s]) => s === 'watching')
        .map(([id]) => catalogMap[id])
        .filter(Boolean) as AnimeEntry[],
    [watchStatusMap, catalogMap]
  );''',
        '''  const watchingEntries = useMemo(() => {
    if (isPublicProfile && externalProfile?.watching?.length) {
      return externalProfile.watching;
    }
    return Object.entries(watchStatusMap)
      .filter(([, s]) => s === 'watching')
      .map(([id]) => catalogMap[id])
      .filter(Boolean) as AnimeEntry[];
  }, [isPublicProfile, externalProfile, watchStatusMap, catalogMap]);''',
        1,
    )

    pt = pt.replace(
        '''  const completedEntries = useMemo(() => {
    const tracked = Object.entries(watchStatusMap)
      .filter(([, s]) => s === 'completed')
      .map(([id]) => catalogMap[id])
      .filter(Boolean) as AnimeEntry[];
    if (tracked.length >= 4) return tracked;
    const highRated = [...combinedPool]
      .sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0))
      .slice(0, 10);
    return [...tracked, ...highRated.filter((a) => !tracked.some((t) => t.id === a.id))];
  }, [watchStatusMap, catalogMap, combinedPool]);''',
        '''  const completedEntries = useMemo(() => {
    if (isPublicProfile && externalProfile?.completed?.length) {
      return externalProfile.completed;
    }
    const tracked = Object.entries(watchStatusMap)
      .filter(([, s]) => s === 'completed')
      .map(([id]) => catalogMap[id])
      .filter(Boolean) as AnimeEntry[];
    if (tracked.length >= 4) return tracked;
    const highRated = [...combinedPool]
      .sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0))
      .slice(0, 10);
    return [...tracked, ...highRated.filter((a) => !tracked.some((t) => t.id === a.id))];
  }, [isPublicProfile, externalProfile, watchStatusMap, catalogMap, combinedPool]);''',
        1,
    )

    pt = pt.replace(
        '''  const planEntries = useMemo(
    () =>
      Object.entries(watchStatusMap)
        .filter(([, s]) => s === 'planToWatch')
        .map(([id]) => catalogMap[id])
        .filter(Boolean) as AnimeEntry[],
    [watchStatusMap, catalogMap]
  );''',
        '''  const planEntries = useMemo(() => {
    if (isPublicProfile && externalProfile?.planToWatch?.length) {
      return externalProfile.planToWatch;
    }
    return Object.entries(watchStatusMap)
      .filter(([, s]) => s === 'planToWatch')
      .map(([id]) => catalogMap[id])
      .filter(Boolean) as AnimeEntry[];
  }, [isPublicProfile, externalProfile, watchStatusMap, catalogMap]);''',
        1,
    )
    print('collections wired to external')

# Register external entries into catalog when public profile loads
if 'externalProfile?.entries' in pt and 'registerEntries(externalProfile.entries' not in pt:
    # After external profile effect for routeUsername, add register effect
    if "registerEntries(externalProfile.entries" not in pt:
        inject = '''
  useEffect(() => {
    if (!externalProfile?.entries?.length) return;
    registerEntries(externalProfile.entries);
  }, [externalProfile, registerEntries]);
'''
        # Place after public routeUsername effect
        marker = '  }, [routeUsername]);'
        if marker in pt:
            pt = pt.replace(marker, marker + inject, 1)
            print('register external entries')

# Display name already uses externalProfile.username

pp.write_text(pt)
print('Profile.tsx patched')
print('DONE')
