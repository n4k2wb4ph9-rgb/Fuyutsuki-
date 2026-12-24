import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { fetchAnimeById } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import { ContinueWatchingCard } from '../components/ContinueWatchingCard';
import { deriveContinueWatchingItems } from '../utils/continueWatchingData';

export function ContinueWatchingPage() {
  const navigate = useNavigate();
  const {
    isAuthenticated,
    requestAuth,
    watchHistory,
    watchedEpisodes,
    catalogMap,
    trendingAnime,
    registerEntries,
    clearWatchHistory,
  } = useAppState();

  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const attemptedHydrateIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const toFetch = Array.from(
      new Set(
        watchHistory
          .map((rec) => rec.animeId)
          .filter((id) => {
            if (!id || catalogMap[id] || attemptedHydrateIdsRef.current.has(id)) {
              return false;
            }
            const num = Number(id);
            return Number.isInteger(num) && num > 0;
          })
      )
    ).slice(0, 24);

    if (toFetch.length === 0) return;

    const controller = new AbortController();
    toFetch.forEach((id) => {
      attemptedHydrateIdsRef.current.add(id);
      fetchAnimeById(Number(id), controller.signal)
        .then((entry) => {
          if (!controller.signal.aborted && entry) {
            registerEntries([entry]);
          }
        })
        .catch(() => {});
    });

    return () => controller.abort();
  }, [watchHistory, catalogMap, registerEntries]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-cw-card-menu]')) return;
      setOpenMenuKey(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuKey(null);
        setConfirmClearOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const items = useMemo(() => {
    if (!isAuthenticated) return [];
    return deriveContinueWatchingItems({
      watchHistory,
      watchedEpisodes,
      catalogMap,
      trendingAnime,
      limit: 40,
    });
  }, [isAuthenticated, watchHistory, watchedEpisodes, catalogMap, trendingAnime]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen bg-[#000000] pb-28 text-white"
    >
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050505]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 pt-[env(safe-area-inset-top)] sm:px-8">
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() =>
                window.history.length > 1 ? navigate(-1) : navigate('/')
              }
              aria-label="Go Back"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-[#0A0A0A] text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <ChevronLeft
                className="h-5 w-5 -translate-x-[1px] stroke-[2.2]"
                aria-hidden="true"
              />
            </motion.button>
            <h1 className="text-[19px] font-bold tracking-tight text-white sm:text-xl">
              Continue watching
            </h1>
          </div>

          {isAuthenticated && items.length > 0 ? (
            <button
              type="button"
              data-testid="continue-clear-all-btn"
              onClick={() => setConfirmClearOpen(true)}
              className="min-h-[44px] rounded-xl px-3 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
            >
              Clear all
            </button>
          ) : (
            <div className="w-11" aria-hidden="true" />
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 pt-5 sm:px-8">
        {!isAuthenticated ? (
          <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] px-6 py-16 text-center">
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
        ) : items.length === 0 ? (
          <div
            data-testid="continue-empty-state"
            className="rounded-2xl border border-white/10 bg-[#0A0A0A] px-6 py-16 text-center"
          >
            <p className="text-base font-semibold text-white">
              Nothing to continue. Start watching something.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5">
            {items.map((item, index) => (
              <motion.div
                key={item.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(index * 0.03, 0.24),
                  ease: [0.16, 1, 0.3, 1],
                }}
              >
                <ContinueWatchingCard
                  item={item}
                  isMenuOpen={openMenuKey === item.key}
                  onToggleMenu={() =>
                    setOpenMenuKey((prev) => (prev === item.key ? null : item.key))
                  }
                  onCloseMenu={() => setOpenMenuKey(null)}
                />
              </motion.div>
            ))}
          </div>
        )}
      </main>

      {/* Clear All Confirmation Dialog */}
      <AnimatePresence>
        {confirmClearOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-cw-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            onClick={() => setConfirmClearOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 shadow-2xl"
            >
              <h2
                id="clear-cw-title"
                className="text-base font-bold text-white"
              >
                Clear continue watching?
              </h2>
              <p className="mt-1.5 text-sm text-gray-400">
                This removes all in-progress titles from Continue watching.
              </p>
              <div className="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(false)}
                  className="min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="continue-clear-confirm-btn"
                  onClick={() => {
                    clearWatchHistory();
                    setConfirmClearOpen(false);
                  }}
                  className="min-h-[44px] rounded-xl bg-rose-500 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-400"
                >
                  Clear all
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
