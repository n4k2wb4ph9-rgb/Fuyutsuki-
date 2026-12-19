import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronRight, Mic2 } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { LibrarySubHeader } from '../components/library/LibraryPrimitives';
import {
  buildStudioSummaries,
  buildUserCollectionPool,
  readDownloadedIds,
  type LibrarySortMode,
} from '../utils/libraryData';

export function LibraryStudiosPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const downloadedOnly = searchParams.get('downloaded') === '1';

  const {
    trendingAnime,
    isLoadingTrending,
    catalogMap,
    libraryIds,
    watchStatusMap,
    favoriteIds,
    followingIds,
    watchHistory,
  } = useAppState();

  const [sortMode, setSortMode] = useState<LibrarySortMode>('title');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, []);

  const pool = useMemo(
    () =>
      buildUserCollectionPool({
        libraryIds,
        favoriteIds,
        followingIds,
        watchStatusMap,
        watchHistory,
        catalogMap,
        trendingAnime,
        limit: 30,
      }),
    [
      libraryIds,
      favoriteIds,
      followingIds,
      watchStatusMap,
      watchHistory,
      catalogMap,
      trendingAnime,
    ]
  );

  const downloadedIds = useMemo(
    () => readDownloadedIds(pool.map((a) => a.id)),
    [pool]
  );

  const studios = useMemo(
    () =>
      buildStudioSummaries({
        pool,
        downloadedIds,
        downloadedOnly,
        sortMode,
      }),
    [pool, downloadedIds, downloadedOnly, sortMode]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen bg-black pb-24 text-white"
    >
      <div ref={sortRef}>
        <LibrarySubHeader
          title="Studios"
          subtitle={downloadedOnly ? 'Downloaded Studios' : undefined}
          backFallback="/library"
          showSortButton
          sortLabel="Sort studios"
          onSortClick={() => setSortMenuOpen((prev) => !prev)}
          sortMenuContent={
            <AnimatePresence>
              {sortMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="liquid-glass-surface absolute top-13 right-0 z-50 w-48 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
                >
                  {(
                    [
                      { id: 'title', label: 'Name (A–Z)' },
                      { id: 'recent', label: 'Recently Added' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSortMode(opt.id);
                        setSortMenuOpen(false);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                    >
                      <span>{opt.label}</span>
                      {sortMode === opt.id && (
                        <Check className="h-4 w-4 text-[#0A84FF]" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          }
        />
      </div>

      {/* Circular Studio Avatar Rows (IMG_5645 1-to-1) */}
      <main className="mx-auto max-w-5xl px-4 pt-2 sm:px-8">
        {isLoadingTrending && studios.length === 0 ? (
          <div className="divide-y divide-white/10 border-b border-white/10" aria-busy="true">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex min-h-[64px] items-center gap-3.5 py-2">
                <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-white/10" />
                <div className="h-4 w-40 animate-pulse rounded bg-white/10" />
              </div>
            ))}
          </div>
        ) : studios.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#141416] px-6 py-14 text-center">
            <Mic2 className="h-9 w-9 text-gray-500" aria-hidden="true" />
            <p className="mt-3 text-base font-bold text-white">No Studios Found</p>
            <p className="mt-1 text-xs text-gray-400">
              Download series or add titles to see their animation studios here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10 border-b border-white/10">
            {studios.map((studio) => {
              const targetParams = new URLSearchParams();
              targetParams.set('studio', studio.name);
              if (downloadedOnly) targetParams.set('downloaded', '1');

              return (
                <button
                  key={studio.name}
                  type="button"
                  onClick={() => navigate(`/library/series?${targetParams.toString()}`)}
                  className="flex min-h-[64px] w-full items-center justify-between gap-4 py-2 pr-1 text-left transition-colors hover:bg-white/[0.04] active:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-[#1C1C1E] ring-1 ring-white/10">
                      <ArtworkDisplay
                        imageUrl={studio.avatarUrl}
                        alt={studio.name}
                        anime={studio.animeList[0]}
                        artTheme={studio.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="truncate text-[17px] font-medium tracking-tight text-white">
                      {studio.name}
                    </span>
                  </div>

                  <ChevronRight
                    className="h-5 w-5 shrink-0 text-white/35"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        )}
      </main>
    </motion.div>
  );
}
