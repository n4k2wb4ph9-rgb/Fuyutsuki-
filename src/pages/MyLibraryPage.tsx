import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Play,
  Trash2,
  Layers,
  Heart,
  Bell,
  History,
  User,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { fetchAnimeById } from '../api/anilist';
import { createFallbackAnimeEntry, type AnimeEntry } from '../data/mockData';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import {
  WATCH_STATUS_LABELS,
  formatRelativeTime,
  type WatchStatus,
} from '../utils/catalog';

type MyLibraryTab =
  | 'watching'
  | 'planToWatch'
  | 'completed'
  | 'paused'
  | 'dropped'
  | 'favorites'
  | 'following'
  | 'history';

const TABS: Array<{ id: MyLibraryTab; label: string }> = [
  { id: 'watching', label: 'Watching' },
  { id: 'planToWatch', label: 'Plan to Watch' },
  { id: 'completed', label: 'Completed' },
  { id: 'paused', label: 'Paused' },
  { id: 'dropped', label: 'Dropped' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'following', label: 'Following' },
  { id: 'history', label: 'History' },
];

export function MyLibraryPage() {
  const {
    catalogMap,
    registerEntries,
    watchStatusMap,
    setWatchStatus,
    favoriteIds,
    toggleFavorite,
    followingIds,
    toggleFollow,
    watchHistory,
    removeHistoryItem,
    clearWatchHistory,
    openPlayer,
    userProfile,
    openSettings,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<MyLibraryTab>('watching');
  const requestedIdsRef = useRef<Set<string>>(new Set());

  const allTrackedIds = useMemo(() => {
    const ids = new Set<string>([
      ...favoriteIds,
      ...followingIds,
      ...Object.keys(watchStatusMap),
      ...watchHistory.map((h) => h.animeId),
    ]);
    return Array.from(ids);
  }, [favoriteIds, followingIds, watchStatusMap, watchHistory]);

  // Hydrate metadata for saved IDs that aren't in the top 50 trending cache yet
  useEffect(() => {
    const missingNumericIds = allTrackedIds.filter((id) => {
      if (catalogMap[id] || requestedIdsRef.current.has(id)) return false;
      const num = Number(id);
      return Number.isInteger(num) && num > 0;
    });
    if (missingNumericIds.length === 0) return;

    const controller = new AbortController();
    let mounted = true;

    for (const id of missingNumericIds.slice(0, 12)) {
      requestedIdsRef.current.add(id);
      fetchAnimeById(Number(id), controller.signal)
        .then((entry) => {
          if (mounted && entry) {
            registerEntries([entry]);
          }
        })
        .catch(() => {
          // Allow fallback metadata display if offline or rate-limited
        });
    }

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [allTrackedIds, catalogMap, registerEntries]);

  const resolveEntry = (animeId: string): AnimeEntry => {
    const cached = catalogMap[animeId];
    if (cached) return cached;
    const histMatch = watchHistory.find((h) => h.animeId === animeId);
    const fallback = createFallbackAnimeEntry(animeId);
    if (histMatch) {
      return {
        ...fallback,
        title: histMatch.title || `Anime #${animeId}`,
        posterUrl: histMatch.posterUrl || histMatch.heroUrl,
        heroUrl: histMatch.heroUrl || histMatch.posterUrl,
      };
    }
    return {
      ...fallback,
      title: `Anime #${animeId}`,
    };
  };

  const getTabCount = (tab: MyLibraryTab): number => {
    if (tab === 'favorites') return favoriteIds.length;
    if (tab === 'following') return followingIds.length;
    if (tab === 'history') return watchHistory.length;
    return Object.values(watchStatusMap).filter((s) => s === tab).length;
  };

  const listEntries: AnimeEntry[] = (() => {
    if (activeTab === 'favorites') {
      return favoriteIds.map((id) => resolveEntry(id));
    }
    if (activeTab === 'following') {
      return followingIds.map((id) => resolveEntry(id));
    }
    if (activeTab === 'history') return [];
    return Object.entries(watchStatusMap)
      .filter(([, status]) => status === activeTab)
      .map(([id]) => resolveEntry(id));
  })();

  return (
    <div className="min-h-screen pb-16">
      <header className="mx-auto max-w-7xl pt-5 pr-5 pb-4 pl-[72px] sm:pt-6 sm:pr-8 min-[1400px]:pl-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-sm font-bold text-white">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                My Library
              </h1>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                {userProfile.name} · Lists, Favorites, Following &amp; Watch History
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openSettings('account')}
            className="rounded-xl border border-black/15 bg-black/[0.04] px-4 py-2 text-xs font-semibold hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10"
          >
            Account Settings
          </button>
        </div>

        {/* Category / Status Tabs */}
        <div
          role="tablist"
          aria-label="Library sections"
          className="scrollbar-hide mt-5 flex items-center gap-2 overflow-x-auto pb-1"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            const count = getTabCount(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-gray-900 text-white dark:bg-white dark:text-black'
                    : 'liquid-glass text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums ${
                    active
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

      <main className="mx-auto max-w-7xl px-5 sm:px-8">
        {activeTab === 'history' ? (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <History className="h-5 w-5 text-[#0A84FF]" />
                <span>Watch History</span>
              </h2>
              {watchHistory.length > 0 && (
                <button
                  type="button"
                  onClick={clearWatchHistory}
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-500/20 dark:text-red-400"
                >
                  Clear History
                </button>
              )}
            </div>

            {watchHistory.length === 0 ? (
              <div className="liquid-glass-surface rounded-3xl p-12 text-center">
                <History className="mx-auto h-10 w-10 text-gray-500" />
                <p className="mt-3 text-base font-bold">No Watch History Yet</p>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                  Play any episode to track your resume point automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {watchHistory.map((item) => {
                  const anime = catalogMap[item.animeId];
                  const resolved = anime ?? resolveEntry(item.animeId);
                  const displayTitle = anime?.title || item.title || resolved.title;
                  const posterUrl =
                    anime?.posterUrl || item.posterUrl || item.heroUrl;

                  return (
                    <div
                      key={`${item.animeId}-${item.season}-${item.episodeNumber}`}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-black/10 bg-black/[0.04] p-3.5 dark:border-white/10 dark:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <Link
                          to={`/anime/${item.animeId}`}
                          state={{ anime: resolved }}
                          className="h-16 w-12 shrink-0 overflow-hidden rounded-xl bg-[#1C1C1E]"
                        >
                          <ArtworkDisplay
                            imageUrl={posterUrl}
                            alt={displayTitle}
                            title={posterUrl ? undefined : displayTitle}
                            artTheme={resolved.artTheme}
                            variant="poster"
                          />
                        </Link>
                        <div className="min-w-0">
                          <Link
                            to={`/anime/${item.animeId}`}
                            state={{ anime: resolved }}
                            className="block truncate text-sm font-bold hover:underline"
                          >
                            {displayTitle}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-gray-600 dark:text-gray-400">
                            S{item.season} E{item.episodeNumber} ·{' '}
                            {item.episodeTitle || `Episode ${item.episodeNumber}`}
                          </p>
                          <p className="mt-0.5 text-[11px] text-gray-500">
                            Watched {formatRelativeTime(item.watchedAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            openPlayer(
                              item.animeId,
                              item.season,
                              item.episodeNumber,
                              item.currentTime
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Resume</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            removeHistoryItem(
                              item.animeId,
                              item.season,
                              item.episodeNumber
                            )
                          }
                          aria-label={`Remove ${displayTitle} S${item.season} E${item.episodeNumber} from History`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 bg-black/[0.04] text-gray-600 hover:text-red-500 dark:border-white/10 dark:bg-white/5 dark:text-gray-400 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : listEntries.length === 0 ? (
          <div className="liquid-glass-surface mt-4 flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
            <Layers className="h-10 w-10 text-gray-500" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold tracking-tight">
              Nothing in {TABS.find((t) => t.id === activeTab)?.label}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-gray-600 dark:text-gray-400">
              Use the Add to List, Heart, or Follow buttons on any anime to organize
              your collection.
            </p>
            <Link
              to="/browse"
              className="mt-6 rounded-full bg-gray-900 px-6 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-black"
            >
              Browse Anime
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {listEntries.map((item) => (
              <motion.div
                key={`${activeTab}-${item.id}`}
                whileHover={{ scale: 1.02 }}
                className="flex flex-col rounded-2xl border border-black/10 bg-black/[0.04] p-2.5 dark:border-[#2C2C2E] dark:bg-[#1C1C1E]/60"
              >
                <Link
                  to={`/anime/${item.id}`}
                  state={{ anime: item }}
                  className="block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E]">
                    <ArtworkDisplay
                      imageUrl={item.posterUrl}
                      alt={item.title}
                      title={item.posterUrl ? undefined : item.title}
                      artTheme={item.artTheme}
                      variant="poster"
                    />
                  </div>
                  <p className="mt-2.5 truncate text-sm font-bold tracking-tight text-gray-900 dark:text-white">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-gray-600 dark:text-gray-400">
                    {item.nativeTitle || `${item.genre} · ${item.rating}`}
                  </p>
                </Link>

                {activeTab !== 'favorites' && activeTab !== 'following' && (
                  <select
                    aria-label={`Change list status for ${item.title}`}
                    value={watchStatusMap[item.id] || ''}
                    onChange={(e) =>
                      setWatchStatus(
                        item.id,
                        (e.target.value || null) as WatchStatus | null,
                        item.title
                      )
                    }
                    className="mt-2 h-8 w-full rounded-lg border border-black/10 bg-white px-2 text-xs font-semibold text-gray-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
                  >
                    {(Object.keys(WATCH_STATUS_LABELS) as WatchStatus[]).map(
                      (statusKey) => (
                        <option key={statusKey} value={statusKey}>
                          {WATCH_STATUS_LABELS[statusKey]}
                        </option>
                      )
                    )}
                    <option value="">Remove from List</option>
                  </select>
                )}

                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openPlayer(item.id, 1, 1)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gray-900 py-2 text-xs font-bold text-white dark:bg-white dark:text-black"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play</span>
                  </button>

                  {activeTab === 'favorites' && (
                    <button
                      type="button"
                      onClick={() => toggleFavorite(item.id, item.title)}
                      aria-label={`Remove ${item.title} from Favorites`}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF2D55]/20 text-[#FF2D55]"
                    >
                      <Heart className="h-4 w-4 fill-current" />
                    </button>
                  )}

                  {activeTab === 'following' && (
                    <button
                      type="button"
                      onClick={() => toggleFollow(item.id, item.title)}
                      aria-label={`Unfollow ${item.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0A84FF]/20 text-[#0A84FF]"
                    >
                      <Bell className="h-4 w-4 fill-current" />
                    </button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
