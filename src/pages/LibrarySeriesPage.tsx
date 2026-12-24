import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Layers } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeCoverTrigger } from '../components/AnimeCoverTrigger';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';
import {
  LibraryPlayShuffleBar,
  LibrarySubHeader,
} from '../components/library/LibraryPrimitives';
import {
  buildLibrarySeriesList,
  buildUserCollectionPool,
  pickRandomItem,
  readDownloadedIds,
  type LibrarySortMode,
} from '../utils/libraryData';

export function LibrarySeriesPage() {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const [searchParams, setSearchParams] = useSearchParams();
  const downloadedOnly = searchParams.get('downloaded') === '1';
  const studioFilter = searchParams.get('studio') || undefined;

  const {
    trendingAnime,
    isLoadingTrending,
    catalogMap,
    libraryIds,
    watchStatusMap,
    favoriteIds,
    followingIds,
    watchHistory,
    openPlayer,
    showToast,
  } = useAppState();

  const [sortMode, setSortMode] = useState<LibrarySortMode>('recent');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
        setMoreMenuOpen(false);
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

  const seriesList = useMemo(
    () =>
      buildLibrarySeriesList({
        pool,
        downloadedIds,
        downloadedOnly,
        studioFilter,
        sortMode,
      }),
    [pool, downloadedIds, downloadedOnly, studioFilter, sortMode]
  );

  const handlePlay = () => {
    const first = seriesList[0];
    if (!first) return;
    showToast(`Playing ${getAnimeTitle(first)} · Episode 1`);
    openPlayer(first.id, 1, 1);
  };

  const handleShuffle = () => {
    const picked = pickRandomItem(seriesList);
    if (!picked) return;
    showToast(`Shuffling ${getAnimeTitle(picked)}`);
    openPlayer(picked.id, 1, 1);
  };

  const pageTitle = studioFilter || 'Series';
  const pageSubtitle = downloadedOnly
    ? studioFilter
      ? 'Downloaded in Studio'
      : 'Downloaded Series'
    : undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen bg-black pb-24 text-white"
    >
      <div ref={headerRef}>
        <LibrarySubHeader
          title={pageTitle}
          subtitle={pageSubtitle}
          backFallback="/library"
          showSortButton
          sortLabel="Sort series"
          onSortClick={() => {
            setMoreMenuOpen(false);
            setSortMenuOpen((prev) => !prev);
          }}
          showMoreButton
          onMoreClick={() => {
            setSortMenuOpen(false);
            setMoreMenuOpen((prev) => !prev);
          }}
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
                      { id: 'recent', label: 'Recently Added' },
                      { id: 'title', label: 'Title (A–Z)' },
                      { id: 'studio', label: 'Studio (A–Z)' },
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
          moreMenuContent={
            <AnimatePresence>
              {moreMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="liquid-glass-surface absolute top-13 right-0 z-50 w-52 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      const next = new URLSearchParams(searchParams);
                      if (downloadedOnly) {
                        next.delete('downloaded');
                      } else {
                        next.set('downloaded', '1');
                      }
                      setSearchParams(next);
                    }}
                    className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                  >
                    <span>Downloaded Only</span>
                    {downloadedOnly && (
                      <Check className="h-4 w-4 text-[#0A84FF]" aria-hidden="true" />
                    )}
                  </button>
                  {studioFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        const next = new URLSearchParams(searchParams);
                        next.delete('studio');
                        setSearchParams(next);
                      }}
                      className="flex min-h-[40px] w-full items-center rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                    >
                      Show All Studios
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          }
        />
      </div>

      {/* Play & Shuffle Pills + 2-Column Square Cover Grid (IMG_5646 1-to-1) */}
      <main className="mx-auto max-w-5xl px-4 pt-3 sm:px-8">
        <LibraryPlayShuffleBar
          onPlay={handlePlay}
          onShuffle={handleShuffle}
          disabled={seriesList.length === 0}
        />

        {isLoadingTrending && seriesList.length === 0 ? (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4" aria-busy="true">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx}>
                <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-white/10" />
                <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-white/10" />
                <div className="mt-1 h-3 w-1/2 animate-pulse rounded bg-white/10" />
              </div>
            ))}
          </div>
        ) : seriesList.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#141416] px-6 py-14 text-center">
            <Layers className="h-9 w-9 text-gray-500" aria-hidden="true" />
            <p className="mt-3 text-base font-bold text-white">No Series Available</p>
            <p className="mt-1 text-xs text-gray-400">
              Try clearing your filter or saving anime from Discover.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {seriesList.map((anime) => (
              <motion.div key={anime.id} whileTap={{ scale: 0.97 }}>
                <AnimeCoverTrigger
                  anime={anime}
                  onActivate={() => navigate(`/anime/${anime.id}`, { state: { anime } })}
                  ariaLabel={getAnimeTitle(anime)}
                  className="group block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] ring-1 ring-white/10">
                    <ArtworkDisplay
                      imageUrl={anime.posterUrl || anime.heroUrl}
                      alt={anime.title}
                      anime={anime}
                      artTheme={anime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <p className="truncate text-[15px] font-semibold tracking-tight text-white">
                      <AnimeTitleText anime={anime} />
                    </p>
                    <span className="shrink-0 rounded bg-white/15 px-1 py-0.5 text-[9px] font-bold uppercase text-gray-300">
                      {anime.mediaFormat === 'MOVIE' ? 'M' : 'TV'}
                    </span>
                  </div>
                  <p className="truncate text-[13px] text-gray-400">
                    {anime.studio}
                  </p>
                </AnimeCoverTrigger>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </motion.div>
  );
}
