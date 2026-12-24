import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CalendarDays, Search as SearchIcon, SlidersHorizontal } from 'lucide-react';
import { fetchAiringSchedule, type AiringScheduleEntry } from '../api/anilist';
import {
  fetchAnikuraSchedule,
  mapAnikuraScheduleEntry,
} from '../services/anikuraCatalog';
import { fetchTenraiUpcomingEntries } from '../api/tenrai';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';
import {
  formatScheduleClock,
  formatScheduleCountdown,
  getScheduleDayKey,
} from '../utils/catalog';

export function SchedulePage() {
  const { registerEntries, libraryIds, catalogMap } = useAppState();
  const getAnimeTitle = useAnimeTitleResolver();
  const [entries, setEntries] = useState<AiringScheduleEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [hideAired, setHideAired] = useState(false);
  const [selectedDay, setSelectedDay] = useState('Today');
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setClockNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchTenraiUpcomingEntries(controller.signal)
      .then((upcoming) => {
        if (!controller.signal.aborted && upcoming.length > 0) registerEntries(upcoming);
      })
      .catch(() => {
        // Your shows stays hidden if the cached/upcoming feed is unavailable.
      });
    return () => controller.abort();
  }, [registerEntries]);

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
      const anikuraDays = await Promise.allSettled(
        dayKeys.map((date) => fetchAnikuraSchedule(date, { signal: controller.signal }))
      );
      if (!mounted || controller.signal.aborted) return;
      const anikuraEntries = anikuraDays.flatMap((result) =>
        result.status === 'fulfilled' ? result.value : []
      );
      if (anikuraEntries.length > 0) {
        const list = anikuraEntries.map((entry, index) => mapAnikuraScheduleEntry(entry, index));
        setEntries(list);
        registerEntries(list.map((entry) => entry.media));
        setIsLoading(false);
        return;
      }

      try {
        const fallback = await fetchAiringSchedule(7, controller.signal);
        if (!mounted || controller.signal.aborted) return;
        setEntries(fallback);
        if (fallback.length > 0) registerEntries(fallback.map((entry) => entry.media));
      } catch {
        if (mounted && !controller.signal.aborted) setEntries([]);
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

  const groupedByDay = useMemo(() => {
    const map = new Map<string, AiringScheduleEntry[]>();
    const q = searchQuery.trim().toLowerCase();

    for (const entry of entries) {
      const countdown = formatScheduleCountdown(entry.airingAt, nowSec);
      if (hideAired && countdown.isAired) continue;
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
  }, [entries, getAnimeTitle, hideAired, searchQuery, nowSec, nowMs]);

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

  const activeEntries = groupedByDay.get(activeDay) ?? [];
  const yourUpcoming = libraryIds
    .map((id) => catalogMap[id])
    .filter((anime) => Boolean(anime?.isUpcoming));

  return (
    <div className="min-h-screen pb-16">
      <header className="mx-auto max-w-7xl pt-5 pr-5 pb-4 pl-[72px] sm:pt-6 sm:pr-8 min-[1400px]:pl-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-7 w-7 text-[#0A84FF]" aria-hidden="true" />
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Schedule
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search schedule"
                aria-label="Search airing schedule"
                className="liquid-glass h-10 w-full rounded-xl pr-3 pl-10 text-sm font-medium placeholder-gray-400 focus:border-[#0A84FF] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setHideAired((h) => !h)}
              aria-pressed={hideAired}
              title={hideAired ? 'Showing upcoming only' : 'Show upcoming only'}
              className={`liquid-glass inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                hideAired
                  ? 'border-[#0A84FF] text-[#0A84FF]'
                  : 'text-gray-700 dark:text-gray-300'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {hideAired ? 'Upcoming Only' : 'All'}
              </span>
            </button>
          </div>
        </div>

        {/* Day Tabs */}
        <div
          role="tablist"
          aria-label="Schedule days"
          className="scrollbar-hide mt-5 flex items-center gap-2 overflow-x-auto pb-1"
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
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-gray-900 text-white dark:bg-white dark:text-black'
                    : 'liquid-glass text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                <span>{day}</span>
                <span
                  className={`tabular-nums ${
                    isSelected
                      ? 'text-white/75 dark:text-black/70'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {yourUpcoming.length > 0 && (
        <section aria-labelledby="heading-your-upcoming" className="mx-auto mb-8 max-w-7xl px-5 sm:px-8">
          <h2 id="heading-your-upcoming" className="mb-3 text-xl font-bold tracking-tight">
            Your shows
          </h2>
          <div className="scrollbar-hide flex gap-3 overflow-x-auto pb-2">
            {yourUpcoming.map((anime) => (
              <Link
                key={`your-upcoming-${anime.id}`}
                to={`/anime/${anime.id}`}
                state={{ anime }}
                className="group w-28 shrink-0 sm:w-32"
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-[#1C1C1E]">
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
                <p className="mt-1.5 line-clamp-2 text-xs font-semibold">{getAnimeTitle(anime)}</p>
                <p className="mt-0.5 truncate text-[10px] text-white/60">
                  {anime.upcoming?.releaseDateLabel || 'Release date TBA'}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <main className="mx-auto max-w-7xl px-5 sm:px-8">
        {isLoading && entries.length === 0 ? (
          <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[2/3] animate-pulse rounded-2xl bg-[#1C1C1E]"
              />
            ))}
          </div>
        ) : activeEntries.length === 0 ? (
          <div className="liquid-glass-surface mt-6 rounded-3xl p-10 text-center">
            <p className="text-base font-bold">No Scheduled Airings</p>
            <p className="mt-1 text-sm text-gray-400">
              Try switching day tabs or clearing your schedule search filter.
            </p>
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {activeEntries.map((item) => {
              const countdown = formatScheduleCountdown(item.airingAt, nowSec);
              const clock = formatScheduleClock(item.airingAt);

              return (
                <motion.div
                  key={`${item.id}-${item.media.id}`}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <Link
                    to={`/anime/${item.media.id}`}
                    state={{ anime: item.media }}
                    className="block"
                  >
                    <div
                      className={`relative aspect-[2/3] w-full overflow-hidden rounded-2xl border bg-[#1C1C1E] ${
                        countdown.isAired
                          ? 'border-[#2C2C2E]'
                          : 'border-white/35'
                      }`}
                    >
                      <ArtworkDisplay
                        imageUrl={item.media.posterUrl}
                        alt={getAnimeTitle(item.media)}
                        title={item.media.posterUrl ? undefined : getAnimeTitle(item.media)}
                        anime={item.media}
                        artTheme={item.media.artTheme}
                        variant="poster"
                      />
                      <span
                        className={`absolute top-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-md ${
                          countdown.isAired
                            ? 'bg-black/70 text-gray-300'
                            : 'bg-black/80 text-white ring-1 ring-white/25'
                        }`}
                      >
                        {countdown.label}
                      </span>
                    </div>
                    <p className="mt-2 truncate text-sm font-bold tracking-tight">
                      <AnimeTitleText anime={item.media} />
                    </p>
                    <p className="truncate text-xs tabular-nums text-gray-400">
                      {clock} · Ep {item.episode}
                    </p>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
