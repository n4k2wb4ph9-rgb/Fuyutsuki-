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
      className="min-h-screen bg-black pb-28 text-white"
    >
      {/* Sticky Apple TV Top Bar (IMG_5651 1-to-1) */}
      <header className="sticky top-0 z-40 bg-black/85 backdrop-blur-2xl">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 pt-[env(safe-area-inset-top)] sm:h-16 sm:px-8">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() =>
              window.history.length > 1 ? navigate(-1) : navigate('/')
            }
            aria-label="Go Back"
            className="liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <ChevronLeft
              className="h-6 w-6 -translate-x-[1px] stroke-[2.4]"
              aria-hidden="true"
            />
          </motion.button>

          <h1 className="text-[17px] font-bold tracking-tight text-white sm:text-xl">
            Continue Watching
          </h1>

          <div className="w-11" aria-hidden="true" />
        </div>
      </header>

      {/* Apple TV Horizontal Thumbnail List Rows */}
      <main className="mx-auto max-w-4xl px-4 pt-2 sm:px-8">
        {!isAuthenticated ? (
          <div className="py-20 text-center">
            <p className="text-base font-semibold text-white">
              Log in to save your watch progress.
            </p>
            <p className="mt-1.5 text-sm text-[#9A9AA0]">
              Sign in to sync your watched episodes and resume right where you left off.
            </p>
            <button
              type="button"
              onClick={() => requestAuth('/continue-watching')}
              className="mt-5 min-h-[44px] rounded-full bg-white px-6 py-2.5 text-xs font-bold text-black transition hover:bg-neutral-200 active:scale-[0.98]"
            >
              Log In
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-base font-semibold text-white">
              Nothing in Continue Watching
            </p>
            <p className="mt-1.5 text-sm text-[#9A9AA0]">
              Start watching any anime series or film to pick up right where you left off.
            </p>
          </div>
        ) : (
          <div className="flex flex-col">
            {rows.map((row, index) => {
              const isMenuOpen = openMenuKey === row.key;
              const isLast = index === rows.length - 1;
              return (
                <motion.div
                  key={row.key}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(index * 0.02, 0.28),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="flex items-center gap-3 sm:gap-4"
                >
                  {/* Anikura poster thumbnail in the shared 2:3 card format */}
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
                    aria-label={`Play ${row.anime ? getAnimeTitle(row.anime) : row.title} ${row.subtitle}`}
                    className="group relative my-2 aspect-[2/3] w-[74px] shrink-0 overflow-hidden rounded-[10px] bg-[#1C1C1E] ring-1 ring-white/10 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:my-2.5 sm:w-[92px] sm:rounded-xl"
                  >
                    <ArtworkDisplay
                      imageUrl={row.imageUrl}
                      alt={row.anime ? getAnimeTitle(row.anime) : row.title}
                      anime={row.anime}
                      artTheme={row.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>

                  {/* Right Text + Three-Dot Container with Inset Divider Matching IMG_5651 */}
                  <div
                    className={`flex min-w-0 flex-1 items-center justify-between gap-1.5 py-3.5 sm:gap-2 ${
                      !isLast ? 'border-b border-white/12' : ''
                    }`}
                  >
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
                      className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                    >
                      <p className="truncate text-[15px] font-semibold leading-snug tracking-tight text-white sm:text-[17px]">
                        {row.anime ? <AnimeTitleText anime={row.anime} /> : row.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-bold uppercase tracking-[0.01em] text-[#9A9AA0] tabular-nums sm:text-[12px] sm:tracking-[0.02em]">
                        {row.subtitle}
                      </p>
                    </button>

                    <div data-cw-row-menu className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuKey((prev) => (prev === row.key ? null : row.key))
                        }
                        aria-label={`More options for ${row.anime ? getAnimeTitle(row.anime) : row.title}`}
                        aria-expanded={isMenuOpen}
                        className="-mr-1 flex h-10 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white active:scale-95 sm:mr-0 sm:h-11 sm:w-11"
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
                            className="liquid-glass-surface absolute top-11 right-0 z-50 w-52 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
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
                              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" />
                              <span>
                                {row.isHistoryRecord ? 'Resume Watching' : 'Play Next Episode'}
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
                              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                            >
                              <Info className="h-3.5 w-3.5" />
                              <span>View Anime Details</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null);
                                toggleLibrary(row.animeId, row.anime ? getAnimeTitle(row.anime) : row.title);
                              }}
                              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                            >
                              {isInLibrary(row.animeId) ? (
                                <Check className="h-3.5 w-3.5 text-[#0A84FF]" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {isInLibrary(row.animeId) ? 'In Watchlist' : 'Add to Watchlist'}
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
                                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-red-400 hover:bg-white/12"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Remove from Continue</span>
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
