import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, SlidersHorizontal, X } from 'lucide-react';
import {
  fetchAiringSchedule,
  mapAniListMediaToAnimeEntry,
  type AiringScheduleEntry,
  type AniListMedia,
} from '../api/anilist';
import {
  fetchAnikuraSchedule,
  mapAnikuraScheduleEntry,
} from '../services/anikuraCatalog';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeCoverTrigger } from '../components/AnimeCoverTrigger';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';
import {
  formatScheduleClock,
  getScheduleDayKey,
} from '../utils/catalog';

const AIRED_TODAY_QUERY = `
  query ($page: Int, $perPage: Int, $airingAtGreater: Int, $airingAtLesser: Int) {
    Page(page: $page, perPage: $perPage) {
      airingSchedules(
        airingAt_greater: $airingAtGreater
        airingAt_lesser: $airingAtLesser
        sort: TIME
      ) {
        id
        airingAt
        episode
        media {
          id
          idMal
          format
          averageScore
          title { romaji english native }
          coverImage { extraLarge large color }
          bannerImage
          description
          genres
          episodes
          duration
          seasonYear
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  }
`;

async function fetchAiredTodayFromAniList(
  startOfTodaySec: number,
  nowSec: number,
  signal?: AbortSignal
): Promise<AiringScheduleEntry[]> {
  try {
    const res = await fetch('/api/anilist/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: AIRED_TODAY_QUERY,
        variables: {
          page: 1,
          perPage: 50,
          airingAtGreater: startOfTodaySec - 1,
          airingAtLesser: nowSec + 1,
        },
      }),
      signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: {
        Page?: {
          airingSchedules?: Array<{
            id: number;
            airingAt: number;
            episode: number;
            media: AniListMedia | null;
          }> | null;
        };
      };
    };
    const schedules = json.data?.Page?.airingSchedules ?? [];
    const list: AiringScheduleEntry[] = [];
    for (const schedule of schedules) {
      if (
        !schedule.media ||
        !Number.isFinite(schedule.airingAt) ||
        !Number.isFinite(schedule.episode)
      ) {
        continue;
      }
      list.push({
        id: schedule.id,
        episode: schedule.episode,
        airingAt: schedule.airingAt,
        media: mapAniListMediaToAnimeEntry(schedule.media, list.length),
      });
    }
    return list;
  } catch {
    return [];
  }
}

function isStreamAvailableForAiredEntry(
  entry: AiringScheduleEntry,
  nowSec: number
): boolean {
  const raw = entry as unknown as Record<string, unknown>;
  if (typeof raw.streamAvailable === 'boolean') return raw.streamAvailable;
  if (typeof raw.isPlayable === 'boolean') return raw.isPlayable;
  if (typeof raw.hasStream === 'boolean') return raw.hasStream;
  if (typeof raw.streamUrl === 'string' && raw.streamUrl.trim().length > 0) {
    return true;
  }

  const hasEpisodeRecord = entry.media.seasons?.some((season) =>
    season.episodes?.some((ep) => ep.number === entry.episode)
  );
  if (entry.media.anikuraEpisodes && hasEpisodeRecord) return true;
  if (hasEpisodeRecord) return true;

  // Treat episodes broadcast 30+ minutes ago as ready to watch; very recent airings await stream
  return nowSec - entry.airingAt >= 1800;
}

function mergeScheduleEntries(
  primary: AiringScheduleEntry[],
  supplemental: AiringScheduleEntry[]
): AiringScheduleEntry[] {
  const map = new Map<string, AiringScheduleEntry>();
  for (const item of primary) {
    map.set(`${item.media.id}-${item.episode}`, item);
  }
  for (const item of supplemental) {
    const key = `${item.media.id}-${item.episode}`;
    if (!map.has(key)) {
      map.set(key, item);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => a.airingAt - b.airingAt || a.id - b.id
  );
}

function getScheduleBadge(
  airingAtSec: number,
  nowSec: number
): { isAiringNow: boolean; isAired: boolean; label: string } {
  const diff = airingAtSec - nowSec;
  if (diff <= 0 && diff > -1800) {
    return { isAiringNow: true, isAired: false, label: 'Airing now' };
  }
  if (diff <= -1800) {
    return { isAiringNow: false, isAired: true, label: 'Aired' };
  }
  const totalMinutes = Math.max(1, Math.floor(diff / 60));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return { isAiringNow: false, isAired: false, label: `in ${days}d ${hours}h` };
  }
  if (hours === 0) {
    return { isAiringNow: false, isAired: false, label: `in ${minutes}m` };
  }
  return { isAiringNow: false, isAired: false, label: `in ${hours}h ${minutes}m` };
}

export function SchedulePage() {
  const {
    registerEntries,
    catalogMap,
    libraryIds,
    scheduledShowIds,
    followingIds,
    watchStatusMap,
    showToast,
  } = useAppState();
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const filterRef = useRef<HTMLDivElement>(null);

  const [entries, setEntries] = useState<AiringScheduleEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hideAired, setHideAired] = useState(false);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [showScope, setShowScope] = useState<'all' | 'yours'>('all');
  const [selectedDay, setSelectedDay] = useState('Today');
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setClockNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!filterPopoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterPopoverOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [filterPopoverOpen]);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    setIsLoading(true);

    const dayKeys = Array.from({ length: 7 }, (_, offset) => {
      const date = new Date();
      date.setUTCDate(date.getUTCDate() + offset);
      return date.toISOString().slice(0, 10);
    });

    async function loadSchedule() {
      const now = new Date();
      const startOfTodaySec = Math.floor(
        new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000
      );
      const currentNowSec = Math.floor(now.getTime() / 1000);

      const airedTodayPromise = fetchAiredTodayFromAniList(
        startOfTodaySec,
        currentNowSec,
        controller.signal
      );

      const anikuraDays = await Promise.allSettled(
        dayKeys.map((date) => fetchAnikuraSchedule(date, { signal: controller.signal }))
      );
      if (!mounted || controller.signal.aborted) return;
      const anikuraEntries = anikuraDays.flatMap((result) =>
        result.status === 'fulfilled' ? result.value : []
      );
      if (anikuraEntries.length > 0) {
        const primaryList = anikuraEntries.map((entry, index) =>
          mapAnikuraScheduleEntry(entry, index)
        );
        const airedTodayList = await airedTodayPromise;
        if (!mounted || controller.signal.aborted) return;
        const merged = mergeScheduleEntries(primaryList, airedTodayList);
        setEntries(merged);
        registerEntries(merged.map((entry) => entry.media));
        setIsLoading(false);
        return;
      }

      try {
        const [fallback, airedTodayList] = await Promise.all([
          fetchAiringSchedule(7, controller.signal),
          airedTodayPromise,
        ]);
        if (!mounted || controller.signal.aborted) return;
        const merged = mergeScheduleEntries(fallback, airedTodayList);
        setEntries(merged);
        if (merged.length > 0) registerEntries(merged.map((entry) => entry.media));
      } catch {
        const airedTodayList = await airedTodayPromise;
        if (mounted && !controller.signal.aborted) {
          setEntries(airedTodayList);
          if (airedTodayList.length > 0) {
            registerEntries(airedTodayList.map((entry) => entry.media));
          }
        }
      } finally {
        if (mounted && !controller.signal.aborted) setIsLoading(false);
      }
    }

    void loadSchedule();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [registerEntries]);

  const nowSec = Math.floor(clockNowMs / 1000);
  const nowMs = clockNowMs;

  const userShowIds = useMemo(() => {
    const set = new Set<string>([...libraryIds, ...followingIds, ...scheduledShowIds]);
    for (const [id, status] of Object.entries(watchStatusMap || {})) {
      if (status) set.add(id);
    }
    return set;
  }, [libraryIds, followingIds, scheduledShowIds, watchStatusMap]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, AiringScheduleEntry[]>();
    const q = searchQuery.trim().toLowerCase();

    for (const entry of entries) {
      const badge = getScheduleBadge(entry.airingAt, nowSec);
      if (hideAired && badge.isAired) continue;
      if (showScope === 'yours' && !userShowIds.has(entry.media.id)) continue;

      const titles = [
        getAnimeTitle(entry.media),
        entry.media.englishTitle,
        entry.media.romajiTitle,
        entry.media.nativeTitle,
      ];
      if (q && !titles.some((title) => title?.toLowerCase().includes(q))) continue;

      const dayKey = getScheduleDayKey(entry.airingAt, nowMs);
      const list = map.get(dayKey) ?? [];
      list.push(entry);
      map.set(dayKey, list);
    }

    return map;
  }, [entries, getAnimeTitle, hideAired, showScope, userShowIds, searchQuery, nowSec, nowMs]);

  const orderedDays = useMemo(() => {
    const keys = Array.from(groupedByDay.keys());
    const priority = ['Today', 'Tomorrow'];
    return keys.sort((a, b) => {
      const ia = priority.indexOf(a);
      const ib = priority.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });
  }, [groupedByDay]);

  const activeDay = groupedByDay.has(selectedDay)
    ? selectedDay
    : orderedDays[0] || 'Today';

  const activeEntries = useMemo(
    () => groupedByDay.get(activeDay) ?? [],
    [groupedByDay, activeDay]
  );

  const isTodayAll = activeDay === 'Today' && showScope === 'all';

  const { comingUpEntries, airedTodayEntries } = useMemo(() => {
    if (!isTodayAll) {
      return {
        comingUpEntries: activeEntries,
        airedTodayEntries: [] as AiringScheduleEntry[],
      };
    }

    const comingUp: AiringScheduleEntry[] = [];
    const airedToday: AiringScheduleEntry[] = [];

    for (const item of activeEntries) {
      if (item.airingAt <= nowSec - 120) {
        airedToday.push(item);
      } else {
        comingUp.push(item);
      }
    }

    return {
      comingUpEntries: comingUp,
      airedTodayEntries: airedToday.sort((a, b) => a.airingAt - b.airingAt),
    };
  }, [isTodayAll, activeEntries, nowSec]);

  const yourUpcoming = Array.from(new Set([...scheduledShowIds, ...libraryIds]))
    .map((id) => catalogMap[id])
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry?.isUpcoming));

  return (
    <div className="min-h-screen bg-black pb-24 text-white">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-8 sm:pt-7">
        {/* Header Row */}
        <header className="flex items-center justify-between gap-2">
          <h1 className="truncate text-3xl font-bold tracking-tight text-white">
            Schedule
          </h1>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSearchOpen((prev) => !prev)}
              aria-expanded={isSearchOpen}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                isSearchOpen || searchQuery
                  ? 'border-white bg-white text-black'
                  : 'border-white/12 bg-[#111111] text-white/85 hover:border-white/30 hover:text-white'
              }`}
            >
              <SearchIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Schedule</span>
            </button>

            <div ref={filterRef} className="relative">
              <button
                type="button"
                onClick={() => setFilterPopoverOpen((prev) => !prev)}
                aria-expanded={filterPopoverOpen}
                aria-label="Filter schedule"
                className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                  hideAired || filterPopoverOpen
                    ? 'border-white bg-white text-black'
                    : 'border-white/12 bg-[#111111] text-white/85 hover:border-white/30 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>

              <AnimatePresence>
                {filterPopoverOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    className="absolute top-12 right-0 z-50 w-56 overflow-hidden rounded-xl border border-white/12 bg-[#0A0A0A] p-2 shadow-2xl"
                  >
                    <p className="px-3 pt-1.5 pb-2 text-xs font-medium text-gray-400">
                      Filters
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setHideAired((h) => !h);
                        setFilterPopoverOpen(false);
                      }}
                      className="flex min-h-[42px] w-full items-center justify-between px-3 text-left text-sm font-medium text-white hover:bg-white/10"
                    >
                      <span>Hide aired</span>
                      <span
                        className={`text-xs font-semibold ${
                          hideAired ? 'text-white' : 'text-gray-400'
                        }`}
                      >
                        {hideAired ? 'On' : 'Off'}
                      </span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Inline expandable search bar */}
        <AnimatePresence initial={false}>
          {isSearchOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-3 flex h-11 items-center gap-2.5 rounded-xl border border-white/12 bg-[#111111] px-4 focus-within:border-white/35">
                <SearchIcon className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search schedule..."
                  aria-label="Search airing schedule"
                  autoFocus
                  className="flex-1 bg-transparent text-sm text-white placeholder-gray-500 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white hover:text-black"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Date Pills Horizontal Scroll */}
        <div
          role="tablist"
          aria-label="Schedule days"
          className="scrollbar-hide mt-5 flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {orderedDays.map((day) => {
            const count = groupedByDay.get(day)?.length ?? 0;
            const isSelected = activeDay === day;
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedDay(day)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'border-white bg-white text-black'
                    : 'border-white/12 bg-[#111111] text-gray-400 hover:border-white/30 hover:text-white'
                }`}
              >
                <span className="relative z-10">{day}</span>
                <span
                  className={`relative z-10 tabular-nums ${
                    isSelected ? 'text-black/70' : 'text-gray-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Second Row Filter Tabs: All / Your shows */}
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowScope('all')}
            className={`rounded-lg border px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
              showScope === 'all'
                ? 'border-white bg-white text-black'
                : 'border-white/12 bg-[#111111] text-gray-400 hover:border-white/30 hover:text-white'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setShowScope('yours')}
            className={`rounded-lg border px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
              showScope === 'yours'
                ? 'border-white bg-white text-black'
                : 'border-white/12 bg-[#111111] text-gray-400 hover:border-white/30 hover:text-white'
            }`}
          >
            Your shows
          </button>
        </div>

        {yourUpcoming.length > 0 && (
          <section aria-labelledby="heading-your-upcoming" className="mt-6">
            <h2 id="heading-your-upcoming" className="mb-3 text-lg font-bold tracking-tight text-white">
              Your upcoming shows
            </h2>
            <div className="scrollbar-hide flex gap-3 overflow-x-auto pb-2">
              {yourUpcoming.map((anime) => (
                <Link
                  key={`your-upcoming-${anime.id}`}
                  to={`/anime/${anime.id}`}
                  state={{ anime }}
                  className="group w-28 shrink-0 sm:w-32"
                >
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                    <ArtworkDisplay
                      imageUrl={anime.posterUrl}
                      alt={getAnimeTitle(anime)}
                      title={anime.posterUrl ? undefined : getAnimeTitle(anime)}
                      anime={anime}
                      artTheme={anime.artTheme}
                      variant="poster"
                    />
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-black/80 px-2 py-1 text-[10px] font-bold text-white">
                      Coming soon
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-white">{getAnimeTitle(anime)}</p>
                  <p className="mt-0.5 truncate text-[10px] text-white/60">
                    {anime.upcoming?.releaseDateLabel || 'Release date TBA'}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Section Label */}
        <p className="mt-5 mb-3 text-sm text-gray-400">Coming up</p>

        {/* 2-Column Poster Grid */}
        {isLoading && entries.length === 0 ? (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="aspect-[2/3] animate-pulse rounded-xl border border-white/10 bg-[#0A0A0A]" />
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#0A0A0A]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[#0A0A0A]" />
              </div>
            ))}
          </div>
        ) : comingUpEntries.length === 0 && airedTodayEntries.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/10 bg-[#0A0A0A] px-6 py-14 text-center">
            <p className="text-base font-semibold text-white">
              {showScope === 'yours' ? 'No saved shows airing' : 'No scheduled airings'}
            </p>
            <p className="mt-1 text-sm text-gray-400">
              {showScope === 'yours'
                ? 'Add shows to your library or switch back to All.'
                : 'Try switching day tabs or clearing your schedule search.'}
            </p>
          </div>
        ) : comingUpEntries.length === 0 ? (
          <div className="mt-3 rounded-xl border border-white/10 bg-[#0A0A0A] px-5 py-6 text-center">
            <p className="text-sm text-gray-400">
              No more episodes coming up today.
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
            {comingUpEntries.map((item) => {
              const badge = getScheduleBadge(item.airingAt, nowSec);
              const clock = formatScheduleClock(item.airingAt);

              return (
                <motion.div
                  key={`${item.id}-${item.media.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <AnimeCoverTrigger
                    anime={item.media}
                    onActivate={() =>
                      navigate(`/anime/${item.media.id}`, { state: { anime: item.media } })
                    }
                    ariaLabel={getAnimeTitle(item.media)}
                    className="group block"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                      <ArtworkDisplay
                        imageUrl={item.media.posterUrl}
                        alt={getAnimeTitle(item.media)}
                        title={item.media.posterUrl ? undefined : getAnimeTitle(item.media)}
                        anime={item.media}
                        artTheme={item.media.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span
                        className={`absolute top-2 right-2 rounded-md px-2 py-1 text-[11px] font-bold tabular-nums backdrop-blur-md ${
                          badge.isAiringNow
                            ? 'bg-rose-600 text-white'
                            : 'border border-white/20 bg-black/75 text-white'
                        }`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-2 truncate text-sm font-semibold tracking-tight text-white">
                      <AnimeTitleText anime={item.media} />
                    </p>
                    <p className="truncate text-xs text-gray-400 tabular-nums">
                      {clock} · Ep {item.episode}
                    </p>
                  </AnimeCoverTrigger>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Aired today section (only Today + All, directly below Coming up) */}
        {isTodayAll && !hideAired && airedTodayEntries.length > 0 && (
          <section aria-label="Aired today" className="mt-8">
            <p className="mb-3 text-sm text-gray-400">Aired today</p>

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
              {airedTodayEntries.map((item) => {
                const clock = formatScheduleClock(item.airingAt);
                const isReady = isStreamAvailableForAiredEntry(item, nowSec);
                const targetTo = isReady
                  ? `/watch/${item.media.id}?s=1&e=${item.episode}`
                  : `/anime/${item.media.id}`;

                return (
                  <motion.div
                    key={`aired-${item.id}-${item.media.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <AnimeCoverTrigger
                      anime={item.media}
                      onActivate={() => {
                        if (!isReady) {
                          showToast('Stream not ready yet');
                        }
                        navigate(targetTo, { state: { anime: item.media } });
                      }}
                      ariaLabel={getAnimeTitle(item.media)}
                      className="group block"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                        <ArtworkDisplay
                          imageUrl={item.media.posterUrl}
                          alt={getAnimeTitle(item.media)}
                          title={item.media.posterUrl ? undefined : getAnimeTitle(item.media)}
                          anime={item.media}
                          artTheme={item.media.artTheme}
                          variant="poster"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        {isReady ? (
                          <span className="absolute top-2 right-2 rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-bold text-black backdrop-blur-sm">
                            Watch
                          </span>
                        ) : (
                          <span className="absolute top-2 right-2 rounded-md border border-white/20 bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                            Awaiting stream
                          </span>
                        )}
                      </div>
                      <p className="mt-2 line-clamp-1 text-sm font-semibold text-white">
                        <AnimeTitleText anime={item.media} />
                      </p>
                      <p className="mt-0.5 truncate text-xs text-gray-400 tabular-nums">
                        {clock} · Ep {item.episode}
                      </p>
                    </AnimeCoverTrigger>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
