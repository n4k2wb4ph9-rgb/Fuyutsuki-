import { useState } from 'react';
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

  const getTabCount = (tab: MyLibraryTab): number => {
    if (tab === 'favorites') return favoriteIds.length;
    if (tab === 'following') return followingIds.length;
    if (tab === 'history') return watchHistory.length;
    return Object.values(watchStatusMap).filter((s) => s === tab).length;
  };

  const listEntries = (() => {
    if (activeTab === 'favorites') {
      return favoriteIds.map((id) => catalogMap[id]).filter(Boolean);
    }
    if (activeTab === 'following') {
      return followingIds.map((id) => catalogMap[id]).filter(Boolean);
    }
    if (activeTab === 'history') return [];
    return Object.entries(watchStatusMap)
      .filter(([, status]) => status === activeTab)
      .map(([id]) => catalogMap[id])
      .filter(Boolean);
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
              <p className="text-xs text-gray-400">
                {userProfile.name} · Lists, Favorites, Following &amp; Watch History
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openSettings('account')}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold hover:bg-white/10"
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
                    ? 'bg-white text-black'
                    : 'liquid-glass text-gray-300 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums ${
                    active ? 'text-black/70' : 'text-gray-400'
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
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-500/20"
                >
                  Clear History
                </button>
              )}
            </div>

            {watchHistory.length === 0 ? (
              <div className="liquid-glass-surface rounded-3xl p-12 text-center">
                <History className="mx-auto h-10 w-10 text-gray-500" />
                <p className="mt-3 text-base font-bold">No Watch History Yet</p>
                <p className="mt-1 text-sm text-gray-400">
                  Play any episode to track your resume point automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {watchHistory.map((item) => {
                  const anime = catalogMap[item.animeId];
                  if (!anime) return null;
                  return (
                    <div
                      key={`${item.animeId}-${item.season}-${item.episodeNumber}`}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <Link
                          to={`/anime/${anime.id}`}
                          state={{ anime }}
                          className="h-16 w-12 shrink-0 overflow-hidden rounded-xl bg-[#1C1C1E]"
                        >
                          <ArtworkDisplay
                            imageUrl={anime.posterUrl}
                            alt={anime.title}
                            artTheme={anime.artTheme}
                            variant="poster"
                          />
                        </Link>
                        <div className="min-w-0">
                          <Link
                            to={`/anime/${anime.id}`}
                            state={{ anime }}
                            className="block truncate text-sm font-bold hover:underline"
                          >
                            {anime.title}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-gray-400">
                            S{item.season} E{item.episodeNumber} · {item.episodeTitle}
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
                              anime.id,
                              item.season,
                              item.episodeNumber,
                              item.currentTime
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-black"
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
                          aria-label={`Remove ${anime.title} S${item.season} E${item.episodeNumber} from History`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-gray-400 hover:text-red-400"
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
            <p className="mt-1 max-w-sm text-sm text-gray-400">
              Use the Add to List, Heart, or Follow buttons on any anime to organize
              your collection.
            </p>
            <Link
              to="/browse"
              className="mt-6 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black"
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
                className="flex flex-col rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]/60 p-2.5"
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
                  <p className="mt-2.5 truncate text-sm font-bold tracking-tight text-white">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-gray-400">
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
                    className="mt-2 h-8 w-full rounded-lg border border-white/10 bg-black/50 px-2 text-xs font-semibold text-white"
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
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white py-2 text-xs font-bold text-black"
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
