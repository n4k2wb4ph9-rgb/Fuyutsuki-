import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  Download,
  Info,
  MoreHorizontal,
  Music,
  Play,
  Trash2,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { useAnimeTitleResolver } from '../components/AnimeTitleText';
import {
  LibraryPlayShuffleBar,
  LibrarySubHeader,
} from '../components/library/LibraryPrimitives';
import {
  buildLibraryEpisodes,
  buildUserCollectionPool,
  groupEpisodesAlphabetically,
  pickRandomItem,
  readDownloadedIds,
  toggleDownloadedId,
  writeDownloadedIds,
  type LibraryEpisodeItem,
} from '../utils/libraryData';

export function LibraryEpisodesPage() {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const [searchParams, setSearchParams] = useSearchParams();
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
    watchedEpisodes,
    toggleEpisodeWatched,
    openPlayer,
    showToast,
  } = useAppState();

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
        limit: 24,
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

  const [downloadedIds, setDownloadedIds] = useState<string[]>(() =>
    readDownloadedIds(pool.map((a) => a.id))
  );
  const [groupBy, setGroupBy] = useState<'title' | 'studio'>('title');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (headerRef.current && !headerRef.current.contains(target)) {
        setSortMenuOpen(false);
        setMoreMenuOpen(false);
      }
      if (!target?.closest('[data-episode-row-menu]')) {
        setOpenRowMenuId(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, []);

  const episodes = useMemo(
    () =>
      buildLibraryEpisodes({
        pool,
        watchedEpisodes,
        downloadedIds,
        downloadedOnly,
        episodesPerSeries: 2,
      }),
    [pool, watchedEpisodes, downloadedIds, downloadedOnly]
  );

  const { groups, letters } = useMemo(
    () => groupEpisodesAlphabetically(episodes, groupBy),
    [episodes, groupBy]
  );

  const getEpisodeDisplayTitle = (episode: LibraryEpisodeItem): string => {
    const anime = catalogMap[episode.animeId];
    if (!anime) return episode.title;
    if (episode.title === episode.animeTitle) return getAnimeTitle(anime);
    const generatedEpisodePrefix = `${episode.animeTitle} · Episode `;
    if (episode.title.startsWith(generatedEpisodePrefix)) {
      return `${getAnimeTitle(anime)}${episode.title.slice(episode.animeTitle.length)}`;
    }
    return episode.title;
  };

  const handlePlay = () => {
    const first = groups[0]?.items[0];
    if (!first) return;
    showToast(`Playing ${getEpisodeDisplayTitle(first)}`);
    openPlayer(first.animeId, first.season, first.episodeNumber);
  };

  const handleShuffle = () => {
    const picked = pickRandomItem(episodes);
    if (!picked) return;
    showToast(`Shuffling ${getEpisodeDisplayTitle(picked)}`);
    openPlayer(picked.animeId, picked.season, picked.episodeNumber);
  };

  const handleToggleDownload = (ep: LibraryEpisodeItem) => {
    const targetId = ep.id;
    const next = toggleDownloadedId(downloadedIds, targetId);
    setDownloadedIds(next);
    writeDownloadedIds(next);
    const isNowSaved = next.includes(targetId);
    showToast(
      isNowSaved
        ? `Downloaded "${getEpisodeDisplayTitle(ep)}"`
        : `Removed download for "${getEpisodeDisplayTitle(ep)}"`
    );
  };

  const scrollToLetter = (letter: string) => {
    const el = document.getElementById(`ep-group-${letter}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen bg-black pb-24 text-white"
    >
      <div ref={headerRef}>
        <LibrarySubHeader
          title="Episodes"
          subtitle={downloadedOnly ? 'Downloaded Episodes' : undefined}
          backFallback="/library"
          showSortButton
          sortLabel="Sort episodes"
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
                      { id: 'title', label: 'Episode Title (A–Z)' },
                      { id: 'studio', label: 'Studio (A–Z)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setGroupBy(opt.id);
                        setSortMenuOpen(false);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                    >
                      <span>{opt.label}</span>
                      {groupBy === opt.id && (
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
                      if (downloadedOnly) {
                        setSearchParams({});
                      } else {
                        setSearchParams({ downloaded: '1' });
                      }
                    }}
                    className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                  >
                    <span>Downloaded Only</span>
                    {downloadedOnly && (
                      <Check className="h-4 w-4 text-[#0A84FF]" aria-hidden="true" />
                    )}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          }
        />
      </div>

      {/* Play / Shuffle + Alphabetical Episode List + A-Z Rail (IMG_5647 1-to-1) */}
      <main className="relative mx-auto max-w-5xl px-4 pt-3 sm:px-8">
        <LibraryPlayShuffleBar
          onPlay={handlePlay}
          onShuffle={handleShuffle}
          disabled={episodes.length === 0}
        />

        {isLoadingTrending && groups.length === 0 ? (
          <div className="mt-5 space-y-3" aria-busy="true">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="flex min-h-[64px] items-center gap-3 border-b border-white/10 py-2">
                <div className="h-12 w-12 shrink-0 animate-pulse rounded-lg bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-white/10" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#141416] px-6 py-14 text-center">
            <Music className="h-9 w-9 text-gray-500" aria-hidden="true" />
            <p className="mt-3 text-base font-bold text-white">No Episodes Found</p>
            <p className="mt-1 text-xs text-gray-400">
              Download episodes or add series to your Library to browse them here.
            </p>
          </div>
        ) : (
          <div className="mt-5 flex items-start gap-3">
            <div className="min-w-0 flex-1 space-y-6">
              {groups.map((group) => (
                <section
                  key={group.letter}
                  id={`ep-group-${group.letter}`}
                  aria-label={`Episodes starting with ${group.letter}`}
                >
                  <h2 className="mb-1 text-lg font-extrabold tracking-tight text-white">
                    {group.letter}
                  </h2>

                  <div className="divide-y divide-white/10 border-b border-white/10">
                    {group.items.map((ep) => {
                      const menuOpen = openRowMenuId === ep.id;
                      return (
                        <div
                          key={ep.id}
                          className="relative flex min-h-[64px] items-center justify-between gap-3 py-2 transition-colors hover:bg-white/[0.03] active:bg-white/10"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openPlayer(ep.animeId, ep.season, ep.episodeNumber)
                            }
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#1C1C1E] ring-1 ring-white/10">
                              <ArtworkDisplay
                                imageUrl={ep.coverUrl}
                                alt={getEpisodeDisplayTitle(ep)}
                                anime={catalogMap[ep.animeId]}
                                artTheme={ep.artTheme}
                                variant="poster"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[16px] font-medium tracking-tight text-white">
                                {getEpisodeDisplayTitle(ep)}
                              </p>
                              <p className="truncate text-[13px] text-gray-400">
                                {ep.studio}
                                {ep.isWatched ? ' · Watched' : ''}
                              </p>
                            </div>
                          </button>

                          <div data-episode-row-menu className="relative shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenRowMenuId((prev) =>
                                  prev === ep.id ? null : ep.id
                                )
                              }
                              aria-label={`More actions for ${getEpisodeDisplayTitle(ep)}`}
                              aria-expanded={menuOpen}
                              className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                            >
                              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                            </button>

                            <AnimatePresence>
                              {menuOpen && (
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
                                      setOpenRowMenuId(null);
                                      openPlayer(ep.animeId, ep.season, ep.episodeNumber);
                                    }}
                                    className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                                  >
                                    <Play className="h-3.5 w-3.5 fill-current" />
                                    <span>Play Episode</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenRowMenuId(null);
                                      navigate(`/anime/${ep.animeId}`);
                                    }}
                                    className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                                  >
                                    <Info className="h-3.5 w-3.5" />
                                    <span>Go to Series</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenRowMenuId(null);
                                      toggleEpisodeWatched(
                                        ep.animeId,
                                        ep.season,
                                        ep.episodeNumber
                                      );
                                    }}
                                    className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>
                                      {ep.isWatched ? 'Unmark Watched' : 'Mark as Watched'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenRowMenuId(null);
                                      handleToggleDownload(ep);
                                    }}
                                    className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                                  >
                                    {ep.isDownloaded ? (
                                      <>
                                        <Trash2 className="h-3.5 w-3.5 text-red-400" />
                                        <span>Remove Download</span>
                                      </>
                                    ) : (
                                      <>
                                        <Download className="h-3.5 w-3.5" />
                                        <span>Download Episode</span>
                                      </>
                                    )}
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>

            {/* Right-side Quick Alphabetical Index Rail (IMG_5647) */}
            {letters.length > 1 && (
              <nav
                aria-label="Alphabetical index"
                className="sticky top-24 flex shrink-0 flex-col items-center gap-0.5 py-2"
              >
                {letters.map((letter) => (
                  <button
                    key={`idx-${letter}`}
                    type="button"
                    onClick={() => scrollToLetter(letter)}
                    className="flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold text-[#0A84FF] hover:bg-white/10"
                  >
                    {letter}
                  </button>
                ))}
              </nav>
            )}
          </div>
        )}
      </main>
    </motion.div>
  );
}
