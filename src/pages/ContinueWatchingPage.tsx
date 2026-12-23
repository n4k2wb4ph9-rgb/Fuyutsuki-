import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  Info,
  MoreHorizontal,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { fetchAnimeById } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';
import { buildContinueWatchingListItems } from '../utils/continueWatchingData';

export function ContinueWatchingPage() {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const {
    isAuthenticated,
    requestAuth,
    watchHistory,
    watchedEpisodes,
    watchStatusMap,
    libraryIds,
    catalogMap,
    trendingAnime,
    registerEntries,
    openPlayer,
    removeHistoryItem,
    toggleLibrary,
    isInLibrary,
  } = useAppState();

  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const attemptedHydrateIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const missingIds = new Set<string>();
    for (const rec of watchHistory) {
      if (rec.animeId && !catalogMap[rec.animeId]) {
        missingIds.add(rec.animeId);
      }
    }
    for (const [id, status] of Object.entries(watchStatusMap)) {
      if (status === 'watching' && !catalogMap[id]) {
        missingIds.add(id);
      }
    }
    for (const id of libraryIds) {
      if (id && !catalogMap[id]) {
        missingIds.add(id);
      }
    }

    const toFetch = Array.from(missingIds).filter((id) => {
      if (attemptedHydrateIdsRef.current.has(id)) return false;
      const numericId = Number(id);
      return Number.isInteger(numericId) && numericId > 0;
    });

    if (toFetch.length === 0) return;

    const controller = new AbortController();
    toFetch.slice(0, 12).forEach((id) => {
      attemptedHydrateIdsRef.current.add(id);
      fetchAnimeById(Number(id), controller.signal)
        .then((entry) => {
          if (!controller.signal.aborted && entry) {
            registerEntries([entry]);
          }
        })
        .catch(() => {
          // Graceful fallback handled by buildContinueWatchingListItems
        });
    });

    return () => controller.abort();
  }, [watchHistory, watchStatusMap, libraryIds, catalogMap, registerEntries]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-cw-row-menu]')) return;
      setOpenMenuKey(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuKey(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const rows = useMemo(
    () =>
      isAuthenticated
        ? buildContinueWatchingListItems({
            watchHistory,
            watchedEpisodes,
            watchStatusMap,
            libraryIds,
            catalogMap,
            trendingAnime,
            limit: 24,
          })
        : [],
    [
      isAuthenticated,
      watchHistory,
      watchedEpisodes,
      watchStatusMap,
      libraryIds,
      catalogMap,
      trendingAnime,
    ]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen bg-[#0A0A0A] pb-28 text-white"
    >
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A0A0A]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 pt-[env(safe-area-inset-top)] sm:px-8">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() =>
              window.history.length > 1 ? navigate(-1) : navigate('/')
            }
            aria-label="Go Back"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#161616] text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white/70"
          >
            <ChevronLeft
              className="h-5 w-5 -translate-x-[1px] stroke-[2.2]"
              aria-hidden="true"
            />
          </motion.button>

          <h1 className="text-[17px] font-bold tracking-tight text-white sm:text-xl">
            Continue watching
          </h1>

          <div className="w-10" aria-hidden="true" />
        </div>
      </header>

      {/* Vertical Landscape Card Stack */}
      <main className="mx-auto max-w-5xl px-4 pt-5 sm:px-8">
        {!isAuthenticated ? (
          <div className="rounded-2xl border border-white/10 bg-[#161616] px-6 py-16 text-center">
            <p className="text-base font-semibold text-white">
              Sign in to save your watch progress.
            </p>
            <p className="mt-1.5 text-sm text-gray-400">
              Sync your watched episodes and resume right where you left off.
            </p>
            <button
              type="button"
              onClick={() => requestAuth('/continue-watching')}
              className="mt-5 min-h-[44px] rounded-full bg-white px-6 py-2.5 text-xs font-semibold text-black transition hover:bg-gray-200 active:scale-[0.98]"
            >
              Sign in
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#161616] px-6 py-16 text-center">
            <p className="text-base font-semibold text-white">
              Nothing in continue watching
            </p>
            <p className="mt-1.5 text-sm text-gray-400">
              Start watching any anime series or film to pick up right where you left off.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5">
            {rows.map((row, index) => {
              const isMenuOpen = openMenuKey === row.key;
              const displayTitle = row.anime ? getAnimeTitle(row.anime) : row.title;
              const durationMin = row.anime?.episodeDurationMinutes ?? 24;
              const epLabel = `S${row.season || 1}, E${row.episodeNumber} · ${durationMin}m`;
              const backdropUrl =
                row.anime?.bannerImage ||
                row.anime?.anikuraBanner ||
                row.anime?.heroUrl ||
                row.imageUrl;
              const matchedHist = watchHistory.find(
                (rec) =>
                  rec.animeId === row.animeId &&
                  (rec.season || 1) === (row.season || 1) &&
                  (rec.episodeNumber ?? rec.episode ?? 1) === row.episodeNumber
              );
              const progressPct = matchedHist
                ? typeof matchedHist.currentTime === 'number' &&
                  typeof matchedHist.duration === 'number' &&
                  matchedHist.duration > 0
                  ? Math.max(0, Math.min(100, (matchedHist.currentTime / matchedHist.duration) * 100))
                  : Math.max(0, Math.min(100, matchedHist.progress || 0))
                : 0;

              return (
                <motion.div
                  key={row.key}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: Math.min(index * 0.03, 0.24),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="relative"
                >
                  <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
                    <button
                      type="button"
                      onClick={() =>
                        openPlayer(
                          row.animeId,
                          row.season,
                          row.episodeNumber,
                          row.resumeTime
                        )
                      }
                      aria-label={`Play ${displayTitle} ${epLabel}`}
                      className="group block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-white/70"
                    >
                      <ArtworkDisplay
                        imageUrl={backdropUrl}
                        alt={displayTitle}
                        anime={row.anime}
                        artTheme={row.artTheme}
                        variant="hero"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-transparent"
                      />
                      <div className="absolute right-14 bottom-3.5 left-4 text-left">
                        <p className="truncate text-sm font-semibold tracking-tight text-white/90 drop-shadow">
                          {row.anime ? <AnimeTitleText anime={row.anime} /> : row.title}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2.5">
                          <Play
                            className="h-4 w-4 shrink-0 fill-white text-white"
                            aria-hidden="true"
                          />
                          <div className="h-1 w-24 shrink-0 overflow-hidden rounded-full bg-white/25">
                            <div
                              className="h-full rounded-full bg-white"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <span className="truncate text-sm font-bold text-white tabular-nums">
                            {epLabel}
                          </span>
                        </div>
                      </div>
                    </button>

                    <div data-cw-row-menu className="absolute right-2.5 bottom-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuKey((prev) => (prev === row.key ? null : row.key))
                        }
                        aria-label={`More options for ${displayTitle}`}
                        aria-expanded={isMenuOpen}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/15 hover:text-white active:scale-95"
                      >
                        <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                      </button>

                      <AnimatePresence>
                        {isMenuOpen && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 4 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 4 }}
                            transition={{ duration: 0.14 }}
                            className="absolute right-0 bottom-12 z-50 w-52 overflow-hidden rounded-2xl border border-white/10 bg-[#1C1C1E] p-1.5 shadow-2xl"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null);
                                openPlayer(
                                  row.animeId,
                                  row.season,
                                  row.episodeNumber,
                                  row.resumeTime
                                );
                              }}
                              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/10"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" />
                              <span>
                                {row.isHistoryRecord ? 'Resume watching' : 'Play next episode'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null);
                                navigate(`/anime/${row.animeId}`, {
                                  state: row.anime ? { anime: row.anime } : undefined,
                                });
                              }}
                              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/10"
                            >
                              <Info className="h-3.5 w-3.5" />
                              <span>View details</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null);
                                toggleLibrary(row.animeId, displayTitle);
                              }}
                              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/10"
                            >
                              {isInLibrary(row.animeId) ? (
                                <Check className="h-3.5 w-3.5 text-white" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {isInLibrary(row.animeId) ? 'In watchlist' : 'Add to watchlist'}
                              </span>
                            </button>
                            {row.isHistoryRecord && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuKey(null);
                                  removeHistoryItem(
                                    row.animeId,
                                    row.season,
                                    row.episodeNumber
                                  );
                                }}
                                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-rose-400 hover:bg-white/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Remove from continue</span>
                              </button>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </motion.div>
  );
}
