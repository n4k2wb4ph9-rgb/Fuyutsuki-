import type { AnimeEntry } from '../data/mockData';
import type { WatchHistoryRecord, WatchStatus } from './catalog';

export interface AniListGenreStat {
  genre: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListFormatStat {
  format: string;
  label: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListStatusStat {
  status: string;
  label: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListYearStat {
  year: number;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListStudioStat {
  id: number;
  name: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListTagStat {
  id: number;
  name: string;
  category?: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListVoiceActorStat {
  id: number;
  name: string;
  imageUrl?: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
  characterCount: number;
  mediaIds: number[];
}

export interface AniListCountryStat {
  code: string;
  label: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListLengthStat {
  length: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListScoreStat {
  score: number;
  bucketLabel: string;
  count: number;
  meanScore: number;
  minutesWatched: number;
}

export interface AniListFullStatsData {
  source: 'anilist' | 'local';
  username: string;
  avatarUrl?: string;
  bannerUrl?: string;
  about?: string;
  createdAt?: number;
  overall: {
    count: number;
    meanScore: number;
    standardDeviation: number;
    minutesWatched: number;
    episodesWatched: number;
    chaptersRead: number;
  };
  genres: AniListGenreStat[];
  formats: AniListFormatStat[];
  statuses: AniListStatusStat[];
  releaseYears: AniListYearStat[];
  startYears: AniListYearStat[];
  studios: AniListStudioStat[];
  tags: AniListTagStat[];
  voiceActors: AniListVoiceActorStat[];
  countries: AniListCountryStat[];
  lengths: AniListLengthStat[];
  scores: AniListScoreStat[];
}

export const ANILIST_USER_FULL_STATS_QUERY = `
  query ($name: String) {
    User(name: $name) {
      id
      name
      about(asHtml: false)
      avatar {
        large
        medium
      }
      bannerImage
      createdAt
      statistics {
        anime {
          count
          meanScore
          standardDeviation
          minutesWatched
          episodesWatched
          genres(limit: 25, sort: COUNT_DESC) {
            genre
            count
            meanScore
            minutesWatched
          }
          formats(sort: COUNT_DESC) {
            format
            count
            meanScore
            minutesWatched
          }
          statuses(sort: COUNT_DESC) {
            status
            count
            meanScore
            minutesWatched
          }
          releaseYears(limit: 30, sort: COUNT_DESC) {
            releaseYear
            count
            meanScore
            minutesWatched
          }
          startYears(limit: 30, sort: COUNT_DESC) {
            startYear
            count
            meanScore
            minutesWatched
          }
          studios(limit: 25, sort: COUNT_DESC) {
            studio {
              id
              name
            }
            count
            meanScore
            minutesWatched
          }
          tags(limit: 25, sort: COUNT_DESC) {
            tag {
              id
              name
              category
            }
            count
            meanScore
            minutesWatched
          }
          voiceActors(limit: 24, sort: COUNT_DESC) {
            voiceActor {
              id
              name {
                full
              }
              image {
                large
                medium
              }
            }
            count
            meanScore
            minutesWatched
            characterIds
            mediaIds
          }
          countries(sort: COUNT_DESC) {
            country
            count
            meanScore
            minutesWatched
          }
          lengths(sort: COUNT_DESC) {
            length
            count
            meanScore
            minutesWatched
          }
          scores(sort: COUNT_DESC) {
            score
            count
            meanScore
            minutesWatched
          }
        }
        manga {
          chaptersRead
        }
      }
    }
  }
`;

const ANILIST_VIEWER_FULL_STATS_QUERY = ANILIST_USER_FULL_STATS_QUERY
  .replace('query ($name: String)', 'query')
  .replace('User(name: $name)', 'Viewer');

export function formatMinutesToDaysHours(minutes: number): {
  days: number;
  hours: number;
  remainingMinutes: number;
  daysDecimal: string;
  compactLabel: string;
} {
  const safe = Math.max(0, Math.round(Number.isFinite(minutes) ? minutes : 0));
  const totalHours = Math.floor(safe / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const remainingMinutes = safe % 60;
  const daysDecimal = (safe / (60 * 24)).toFixed(1);
  const compactLabel =
    days > 0
      ? `${days.toLocaleString()}d ${hours}h`
      : totalHours > 0
        ? `${totalHours}h ${remainingMinutes}m`
        : `${remainingMinutes}m`;

  return {
    days,
    hours,
    remainingMinutes,
    daysDecimal,
    compactLabel,
  };
}

export function formatAniListFormatStatLabel(format?: string | null): string {
  switch ((format || '').toUpperCase()) {
    case 'TV':
      return 'TV';
    case 'TV_SHORT':
      return 'TV Short';
    case 'MOVIE':
      return 'Movie';
    case 'SPECIAL':
      return 'Special';
    case 'OVA':
      return 'OVA';
    case 'ONA':
      return 'ONA';
    case 'MUSIC':
      return 'Music';
    default:
      return format || 'Other';
  }
}

export function formatAniListStatusStatLabel(status?: string | null): string {
  switch ((status || '').toUpperCase()) {
    case 'COMPLETED':
      return 'Completed';
    case 'CURRENT':
      return 'Watching';
    case 'PLANNING':
      return 'Planning';
    case 'PAUSED':
      return 'Paused';
    case 'DROPPED':
      return 'Dropped';
    case 'REPEATING':
      return 'Rewatching';
    default:
      return status || 'Unknown';
  }
}

export function formatCountryName(code?: string | null): string {
  const upper = (code || '').trim().toUpperCase();
  switch (upper) {
    case 'JP':
      return 'Japan';
    case 'CN':
      return 'China';
    case 'KR':
      return 'South Korea';
    case 'TW':
      return 'Taiwan';
    case 'US':
      return 'United States';
    default:
      return upper || 'Unknown';
  }
}

export function normalizeScoreBuckets(
  rawScores?: Array<{
    score?: number | null;
    count?: number | null;
    meanScore?: number | null;
    minutesWatched?: number | null;
  }> | null
): AniListScoreStat[] {
  const bucketMap = new Map<number, { count: number; meanSum: number; minutes: number }>();

  for (let b = 1; b <= 10; b += 1) {
    bucketMap.set(b * 10, { count: 0, meanSum: 0, minutes: 0 });
  }

  for (const row of rawScores ?? []) {
    const rawScore = Number(row.score ?? 0);
    if (!Number.isFinite(rawScore) || rawScore <= 0) continue;
    // AniList stores scores 10..100 (or 1..100 if user uses 100-point scale)
    const bucket = Math.min(100, Math.max(10, Math.round(rawScore / 10) * 10));
    const current = bucketMap.get(bucket) ?? { count: 0, meanSum: 0, minutes: 0 };
    const count = Math.max(0, Math.round(row.count ?? 0));
    bucketMap.set(bucket, {
      count: current.count + count,
      meanSum: current.meanSum + (row.meanScore ?? bucket) * count,
      minutes: current.minutes + (row.minutesWatched ?? 0),
    });
  }

  return Array.from(bucketMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([score, agg]) => ({
      score,
      bucketLabel: `${score / 10}/10`,
      count: agg.count,
      meanScore: agg.count > 0 ? Number((agg.meanSum / agg.count).toFixed(1)) : score,
      minutesWatched: agg.minutes,
    }));
}

export function normalizeBioMetadata(params: {
  customLocation?: string;
  customBirthday?: string;
  customAbout?: string;
  externalAbout?: string;
  createdAtSeconds?: number;
  genres?: string[];
  fallbackCountry?: string;
}): {
  fromLabel: string;
  bornFieldTitle: string;
  bornValue: string;
  topGenresLabel: string;
  aboutText: string;
} {
  const fromLabel =
    params.customLocation?.trim() ||
    params.fallbackCountry?.trim() ||
    'Tokyo, Japan';

  const cleanBirthday = params.customBirthday?.trim();
  let bornFieldTitle = 'Born';
  let bornValue = cleanBirthday || '';

  if (!bornValue) {
    if (params.createdAtSeconds && params.createdAtSeconds > 0) {
      const date = new Date(params.createdAtSeconds * 1000);
      bornFieldTitle = 'Member Since';
      bornValue = date.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    } else {
      bornFieldTitle = 'Member Since';
      bornValue = String(new Date().getFullYear());
    }
  }

  const cleanGenres = Array.from(
    new Set(
      (params.genres ?? [])
        .map((g) => g.trim())
        .filter((g) => Boolean(g) && g.toLowerCase() !== 'anime')
    )
  ).slice(0, 3);

  const topGenresLabel =
    cleanGenres.length > 0 ? cleanGenres.join(' / ') : 'Action / Fantasy / Drama';

  const cleanExternalAbout = (params.externalAbout || '')
    .replace(/~~~+/g, '')
    .replace(/<[^>]+>/g, '')
    .trim();

  const aboutText =
    params.customAbout?.trim() ||
    cleanExternalAbout ||
    'Tracking favorite anime series, seasonal discoveries, and theatrical classics in one curated library. Tap the edit button to write your personal anime story, favorite studios, and viewing milestones.';

  return {
    fromLabel,
    bornFieldTitle,
    bornValue,
    topGenresLabel,
    aboutText,
  };
}

interface RawAniListStatsResponse {
  User?: RawAniListUser | null;
  Viewer?: RawAniListUser | null;
}

interface RawAniListUser {
  id: number;
  name: string;
  about?: string | null;
  avatar?: { large?: string | null; medium?: string | null } | null;
  bannerImage?: string | null;
  createdAt?: number | null;
  statistics?: {
    anime?: {
      count?: number | null;
      meanScore?: number | null;
      standardDeviation?: number | null;
      minutesWatched?: number | null;
      episodesWatched?: number | null;
      genres?: Array<{
        genre?: string | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      formats?: Array<{
        format?: string | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      statuses?: Array<{
        status?: string | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      releaseYears?: Array<{
        releaseYear?: number | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      startYears?: Array<{
        startYear?: number | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      studios?: Array<{
        studio?: { id?: number | null; name?: string | null } | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      tags?: Array<{
        tag?: { id?: number | null; name?: string | null; category?: string | null } | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      voiceActors?: Array<{
        voiceActor?: {
          id?: number | null;
          name?: { full?: string | null } | null;
          image?: { large?: string | null; medium?: string | null } | null;
        } | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
        characterIds?: number[] | null;
        mediaIds?: number[] | null;
      }> | null;
      countries?: Array<{
        country?: string | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      lengths?: Array<{
        length?: string | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
      scores?: Array<{
        score?: number | null;
        count?: number | null;
        meanScore?: number | null;
        minutesWatched?: number | null;
      }> | null;
    } | null;
    manga?: {
      chaptersRead?: number | null;
    } | null;
  } | null;
}

export function mapRawAniListUserToFullStats(user: RawAniListUser): AniListFullStatsData {
  const anime = user.statistics?.anime;
  const manga = user.statistics?.manga;

  return {
    source: 'anilist',
    username: user.name,
    avatarUrl: user.avatar?.large || user.avatar?.medium || undefined,
    bannerUrl: user.bannerImage || undefined,
    about: user.about || undefined,
    createdAt: user.createdAt ?? undefined,
    overall: {
      count: anime?.count ?? 0,
      meanScore: Number((anime?.meanScore ?? 0).toFixed(1)),
      standardDeviation: Number((anime?.standardDeviation ?? 0).toFixed(2)),
      minutesWatched: anime?.minutesWatched ?? 0,
      episodesWatched: anime?.episodesWatched ?? 0,
      chaptersRead: manga?.chaptersRead ?? 0,
    },
    genres: (anime?.genres ?? [])
      .filter((g) => Boolean(g.genre))
      .map((g) => ({
        genre: g.genre!,
        count: g.count ?? 0,
        meanScore: Number((g.meanScore ?? 0).toFixed(1)),
        minutesWatched: g.minutesWatched ?? 0,
      })),
    formats: (anime?.formats ?? [])
      .filter((f) => Boolean(f.format))
      .map((f) => ({
        format: f.format!,
        label: formatAniListFormatStatLabel(f.format),
        count: f.count ?? 0,
        meanScore: Number((f.meanScore ?? 0).toFixed(1)),
        minutesWatched: f.minutesWatched ?? 0,
      })),
    statuses: (anime?.statuses ?? [])
      .filter((s) => Boolean(s.status))
      .map((s) => ({
        status: s.status!,
        label: formatAniListStatusStatLabel(s.status),
        count: s.count ?? 0,
        meanScore: Number((s.meanScore ?? 0).toFixed(1)),
        minutesWatched: s.minutesWatched ?? 0,
      })),
    releaseYears: (anime?.releaseYears ?? [])
      .filter((y) => typeof y.releaseYear === 'number')
      .map((y) => ({
        year: y.releaseYear!,
        count: y.count ?? 0,
        meanScore: Number((y.meanScore ?? 0).toFixed(1)),
        minutesWatched: y.minutesWatched ?? 0,
      }))
      .sort((a, b) => b.year - a.year),
    startYears: (anime?.startYears ?? [])
      .filter((y) => typeof y.startYear === 'number')
      .map((y) => ({
        year: y.startYear!,
        count: y.count ?? 0,
        meanScore: Number((y.meanScore ?? 0).toFixed(1)),
        minutesWatched: y.minutesWatched ?? 0,
      }))
      .sort((a, b) => b.year - a.year),
    studios: (anime?.studios ?? [])
      .filter((s) => Boolean(s.studio?.name))
      .map((s) => ({
        id: s.studio?.id ?? 0,
        name: s.studio!.name!,
        count: s.count ?? 0,
        meanScore: Number((s.meanScore ?? 0).toFixed(1)),
        minutesWatched: s.minutesWatched ?? 0,
      })),
    tags: (anime?.tags ?? [])
      .filter((t) => Boolean(t.tag?.name))
      .map((t) => ({
        id: t.tag?.id ?? 0,
        name: t.tag!.name!,
        category: t.tag?.category || undefined,
        count: t.count ?? 0,
        meanScore: Number((t.meanScore ?? 0).toFixed(1)),
        minutesWatched: t.minutesWatched ?? 0,
      })),
    voiceActors: (anime?.voiceActors ?? [])
      .filter((va) => Boolean(va.voiceActor?.name?.full))
      .map((va) => ({
        id: va.voiceActor?.id ?? 0,
        name: va.voiceActor!.name!.full!,
        imageUrl: va.voiceActor?.image?.large || va.voiceActor?.image?.medium || undefined,
        count: va.count ?? 0,
        meanScore: Number((va.meanScore ?? 0).toFixed(1)),
        minutesWatched: va.minutesWatched ?? 0,
        characterCount: va.characterIds?.length ?? va.count ?? 0,
        mediaIds: va.mediaIds ?? [],
      })),
    countries: (anime?.countries ?? [])
      .filter((c) => Boolean(c.country))
      .map((c) => ({
        code: c.country!,
        label: formatCountryName(c.country),
        count: c.count ?? 0,
        meanScore: Number((c.meanScore ?? 0).toFixed(1)),
        minutesWatched: c.minutesWatched ?? 0,
      })),
    lengths: (anime?.lengths ?? [])
      .filter((l) => Boolean(l.length))
      .map((l) => ({
        length: l.length!,
        count: l.count ?? 0,
        meanScore: Number((l.meanScore ?? 0).toFixed(1)),
        minutesWatched: l.minutesWatched ?? 0,
      })),
    scores: normalizeScoreBuckets(anime?.scores),
  };
}

export async function fetchAniListFullStats(
  params: { username?: string; token?: string },
  signal?: AbortSignal
): Promise<AniListFullStatsData | null> {
  const cleanName = (params.username || '').trim();
  const token = (params.token || '').trim();
  if (!cleanName && !token) return null;

  const query = token && !cleanName
    ? ANILIST_VIEWER_FULL_STATS_QUERY
    : ANILIST_USER_FULL_STATS_QUERY;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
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

  if (!res.ok) {
    throw new Error(`AniList stats request failed (${res.status})`);
  }

  const json = (await res.json()) as {
    data?: RawAniListStatsResponse;
    errors?: Array<{ message?: string }>;
  };

  if (json.errors?.length && !json.data?.User && !json.data?.Viewer) {
    throw new Error(json.errors[0]?.message || 'User not found on AniList');
  }

  const user = json.data?.User ?? json.data?.Viewer;
  if (!user) return null;

  return mapRawAniListUserToFullStats(user);
}

export function computeLocalFallbackFullStats(params: {
  username: string;
  watchStatusMap: Record<string, WatchStatus>;
  watchedEpisodes: Record<string, boolean>;
  watchHistory: WatchHistoryRecord[];
  favoriteIds: string[];
  catalogMap: Record<string, AnimeEntry>;
  fallbackPool: AnimeEntry[];
  avatarUrl?: string;
  about?: string;
}): AniListFullStatsData {
  const {
    username,
    watchStatusMap,
    watchedEpisodes,
    watchHistory,
    favoriteIds,
    catalogMap,
    fallbackPool,
    avatarUrl,
    about,
  } = params;

  const trackedIds = Array.from(
    new Set([
      ...Object.keys(watchStatusMap),
      ...favoriteIds,
      ...watchHistory.map((h) => h.animeId),
    ])
  );

  const trackedEntries = trackedIds
    .map((id) => catalogMap[id])
    .filter(Boolean) as AnimeEntry[];

  const activePool = trackedEntries.length > 0 ? trackedEntries : fallbackPool;

  const scoresList = activePool
    .map((a) => a.averageScore ?? 84)
    .filter((s) => Number.isFinite(s) && s > 0);
  const meanScore =
    scoresList.length > 0
      ? Number((scoresList.reduce((acc, s) => acc + s, 0) / scoresList.length).toFixed(1))
      : 85;
  const variance =
    scoresList.length > 0
      ? scoresList.reduce((acc, s) => acc + (s - meanScore) ** 2, 0) / scoresList.length
      : 0;
  const standardDeviation = Number(Math.sqrt(variance).toFixed(2));

  const checkedEpCount = Object.values(watchedEpisodes).filter(Boolean).length;
  const completedCatalogEps = Object.entries(watchStatusMap)
    .filter(([, status]) => status === 'completed')
    .reduce((sum, [id]) => sum + Math.max(catalogMap[id]?.totalEpisodes ?? 12, 1), 0);

  const episodesWatched = Math.max(
    checkedEpCount + watchHistory.length,
    completedCatalogEps
  );
  const minutesWatched =
    episodesWatched * 24 +
    watchHistory.reduce((acc, item) => acc + Math.round((item.currentTime || 0) / 60), 0);

  // Genres aggregation
  const genreAgg = new Map<string, { count: number; scoreSum: number; minutes: number }>();
  const formatAgg = new Map<string, { count: number; scoreSum: number; minutes: number }>();
  const studioAgg = new Map<string, { count: number; scoreSum: number; minutes: number }>();
  const yearAgg = new Map<number, { count: number; scoreSum: number; minutes: number }>();
  const lengthAgg = new Map<string, { count: number; scoreSum: number; minutes: number }>();
  const vaAgg = new Map<
    string,
    { id: number; name: string; imageUrl?: string; count: number; scoreSum: number; minutes: number }
  >();

  for (const anime of activePool) {
    const score = anime.averageScore ?? 84;
    const epMins =
      (anime.totalEpisodes ?? (anime.mediaFormat === 'MOVIE' ? 1 : 12)) *
      (anime.episodeDurationMinutes ?? 24);

    const uniqueGenres = anime.genres?.length ? anime.genres : [anime.genre];
    for (const g of uniqueGenres) {
      if (!g || g === 'Anime') continue;
      const cur = genreAgg.get(g) ?? { count: 0, scoreSum: 0, minutes: 0 };
      genreAgg.set(g, {
        count: cur.count + 1,
        scoreSum: cur.scoreSum + score,
        minutes: cur.minutes + epMins,
      });
    }

    const fmt = (anime.rawFormat || anime.mediaFormat || 'TV').toUpperCase();
    const fCur = formatAgg.get(fmt) ?? { count: 0, scoreSum: 0, minutes: 0 };
    formatAgg.set(fmt, {
      count: fCur.count + 1,
      scoreSum: fCur.scoreSum + score,
      minutes: fCur.minutes + epMins,
    });

    if (anime.studio && anime.studio !== 'Japanese Animation Studio') {
      const sCur = studioAgg.get(anime.studio) ?? { count: 0, scoreSum: 0, minutes: 0 };
      studioAgg.set(anime.studio, {
        count: sCur.count + 1,
        scoreSum: sCur.scoreSum + score,
        minutes: sCur.minutes + epMins,
      });
    }

    const year = Number(anime.releaseYear);
    if (Number.isInteger(year) && year > 1950) {
      const yCur = yearAgg.get(year) ?? { count: 0, scoreSum: 0, minutes: 0 };
      yearAgg.set(year, {
        count: yCur.count + 1,
        scoreSum: yCur.scoreSum + score,
        minutes: yCur.minutes + epMins,
      });
    }

    const eps = anime.totalEpisodes ?? 12;
    const lenBucket =
      eps === 1
        ? '1'
        : eps <= 6
          ? '2-6'
          : eps <= 16
            ? '7-16'
            : eps <= 28
              ? '17-28'
              : eps <= 55
                ? '29-55'
                : '56+';
    const lCur = lengthAgg.get(lenBucket) ?? { count: 0, scoreSum: 0, minutes: 0 };
    lengthAgg.set(lenBucket, {
      count: lCur.count + 1,
      scoreSum: lCur.scoreSum + score,
      minutes: lCur.minutes + epMins,
    });

    for (const member of (anime.cast ?? []).filter((c) => c.roleType !== 'CREW').slice(0, 3)) {
      const key = member.name.trim();
      if (!key) continue;
      const numericId = Number(member.staffId) || key.length * 101;
      const cur = vaAgg.get(key) ?? {
        id: numericId,
        name: key,
        imageUrl: member.imageUrl,
        count: 0,
        scoreSum: 0,
        minutes: 0,
      };
      vaAgg.set(key, {
        ...cur,
        imageUrl: cur.imageUrl || member.imageUrl,
        count: cur.count + 1,
        scoreSum: cur.scoreSum + score,
        minutes: cur.minutes + epMins,
      });
    }
  }

  const statusValues = Object.values(watchStatusMap);
  const countByStatus = (status: WatchStatus) =>
    statusValues.filter((s) => s === status).length;

  const statuses: AniListStatusStat[] = [
    {
      status: 'COMPLETED',
      label: 'Completed',
      count: countByStatus('completed'),
      meanScore,
      minutesWatched,
    },
    {
      status: 'CURRENT',
      label: 'Watching',
      count: countByStatus('watching'),
      meanScore,
      minutesWatched: Math.round(minutesWatched * 0.25),
    },
    {
      status: 'PLANNING',
      label: 'Planning',
      count: countByStatus('planToWatch'),
      meanScore: 0,
      minutesWatched: 0,
    },
    {
      status: 'PAUSED',
      label: 'Paused',
      count: countByStatus('paused'),
      meanScore,
      minutesWatched: 0,
    },
    {
      status: 'DROPPED',
      label: 'Dropped',
      count: countByStatus('dropped'),
      meanScore: 0,
      minutesWatched: 0,
    },
  ];

  const rawScores = activePool.map((a) => ({
    score: Math.min(100, Math.max(10, Math.round((a.averageScore ?? 84) / 10) * 10)),
    count: 1,
    meanScore: a.averageScore ?? 84,
    minutesWatched: (a.episodeDurationMinutes ?? 24) * (a.totalEpisodes ?? 12),
  }));

  return {
    source: 'local',
    username,
    avatarUrl,
    about,
    overall: {
      count: trackedIds.length,
      meanScore,
      standardDeviation,
      minutesWatched,
      episodesWatched,
      chaptersRead: 0,
    },
    genres: Array.from(genreAgg.entries())
      .map(([genre, agg]) => ({
        genre,
        count: agg.count,
        meanScore: Number((agg.scoreSum / agg.count).toFixed(1)),
        minutesWatched: agg.minutes,
      }))
      .sort((a, b) => b.count - a.count),
    formats: Array.from(formatAgg.entries())
      .map(([format, agg]) => ({
        format,
        label: formatAniListFormatStatLabel(format),
        count: agg.count,
        meanScore: Number((agg.scoreSum / agg.count).toFixed(1)),
        minutesWatched: agg.minutes,
      }))
      .sort((a, b) => b.count - a.count),
    statuses,
    releaseYears: Array.from(yearAgg.entries())
      .map(([year, agg]) => ({
        year,
        count: agg.count,
        meanScore: Number((agg.scoreSum / agg.count).toFixed(1)),
        minutesWatched: agg.minutes,
      }))
      .sort((a, b) => b.year - a.year),
    startYears: Array.from(yearAgg.entries())
      .map(([year, agg]) => ({
        year,
        count: agg.count,
        meanScore: Number((agg.scoreSum / agg.count).toFixed(1)),
        minutesWatched: agg.minutes,
      }))
      .sort((a, b) => b.year - a.year),
    studios: Array.from(studioAgg.entries())
      .map(([name, agg], idx) => ({
        id: idx + 1,
        name,
        count: agg.count,
        meanScore: Number((agg.scoreSum / agg.count).toFixed(1)),
        minutesWatched: agg.minutes,
      }))
      .sort((a, b) => b.count - a.count),
    tags: Array.from(genreAgg.entries())
      .slice(0, 8)
      .map(([name, agg], idx) => ({
        id: idx + 1,
        name,
        category: 'Theme',
        count: agg.count,
        meanScore: Number((agg.scoreSum / agg.count).toFixed(1)),
        minutesWatched: agg.minutes,
      })),
    voiceActors: Array.from(vaAgg.values())
      .map((agg) => ({
        id: agg.id,
        name: agg.name,
        imageUrl: agg.imageUrl,
        count: agg.count,
        meanScore: Number((agg.scoreSum / agg.count).toFixed(1)),
        minutesWatched: agg.minutes,
        characterCount: agg.count,
        mediaIds: [],
      }))
      .sort((a, b) => b.count - a.count),
    countries: [
      {
        code: 'JP',
        label: 'Japan',
        count: activePool.length,
        meanScore,
        minutesWatched,
      },
    ],
    lengths: Array.from(lengthAgg.entries())
      .map(([length, agg]) => ({
        length,
        count: agg.count,
        meanScore: Number((agg.scoreSum / agg.count).toFixed(1)),
        minutesWatched: agg.minutes,
      }))
      .sort((a, b) => b.count - a.count),
    scores: normalizeScoreBuckets(rawScores),
  };
}
