import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronRight, Plus, Star } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import {
  CreateListModal,
  FavoriteStarTile,
  LibrarySubHeader,
  PlaylistGradientTile,
} from '../components/library/LibraryPrimitives';
import {
  buildLibraryPlaylists,
  buildUserCollectionPool,
  createCustomListObject,
  readCustomLists,
  writeCustomLists,
  type CustomLibraryList,
  type LibrarySortMode,
} from '../utils/libraryData';

export function LibraryListsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const downloadedOnly = searchParams.get('downloaded') === '1';

  const {
    trendingAnime,
    catalogMap,
    libraryIds,
    watchStatusMap,
    favoriteIds,
    aniListFavorites,
    aniListLists,
    aniListUserName,
    followingIds,
    watchHistory,
    userProfile,
    showToast,
  } = useAppState();

  const [customLists, setCustomLists] = useState<CustomLibraryList[]>(() =>
    readCustomLists()
  );
  const [sortMode, setSortMode] = useState<LibrarySortMode>('recent');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const libraryFavoriteIds = useMemo(
    () =>
      userProfile.provider === 'anilist'
        ? aniListFavorites.map((entry) => entry.id)
        : favoriteIds,
    [userProfile.provider, aniListFavorites, favoriteIds]
  );

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        headerMenuRef.current &&
        !headerMenuRef.current.contains(e.target as Node)
      ) {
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
        favoriteIds: libraryFavoriteIds,
        followingIds,
        watchStatusMap,
        watchHistory,
        catalogMap,
        trendingAnime,
        limit: 24,
        includeCatalogFallback: userProfile.provider !== 'anilist',
      }),
    [
      userProfile.provider,
      libraryIds,
      libraryFavoriteIds,
      followingIds,
      watchStatusMap,
      watchHistory,
      catalogMap,
      trendingAnime,
    ]
  );

  const playlists = useMemo(
    () =>
      buildLibraryPlaylists({
        favoriteIds: libraryFavoriteIds,
        watchStatusMap,
        followingIds,
        customLists,
        userName: userProfile.name,
        aniListLists,
        aniListUserName: aniListUserName || userProfile.name,
        useAniListAccountData: userProfile.provider === 'anilist',
        downloadedOnly,
        sortMode,
        catalogPool: pool,
      }),
    [
      libraryFavoriteIds,
      watchStatusMap,
      followingIds,
      customLists,
      userProfile.name,
      userProfile.provider,
      aniListLists,
      aniListUserName,
      downloadedOnly,
      sortMode,
      pool,
    ]
  );

  const handleCreateList = (name: string, gradientId: string) => {
    const nextList = createCustomListObject({
      name,
      gradientId,
      animeIds: pool.slice(0, 6).map((a) => a.id),
    });
    const next = [nextList, ...customLists];
    setCustomLists(next);
    writeCustomLists(next);
    showToast(`Created list "${name}"`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen bg-black pb-24 text-white"
    >
      <div ref={headerMenuRef}>
        <LibrarySubHeader
          title="My Lists"
          subtitle={downloadedOnly ? 'Downloaded Lists' : undefined}
          backFallback="/library"
          showCreateButton
          onCreateClick={() => {
            setSortMenuOpen(false);
            setMoreMenuOpen(false);
            setCreateModalOpen(true);
          }}
          showSortButton
          sortLabel="Sort lists"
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
                      { id: 'recent', label: 'Recent Order' },
                      { id: 'title', label: 'Title (A–Z)' },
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
                      setCreateModalOpen(true);
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>New List</span>
                  </button>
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

      {/* Playlist Rows (IMG_5644 1-to-1) */}
      <main className="mx-auto max-w-5xl px-4 pt-2 sm:px-8">
        <div className="divide-y divide-white/10 border-b border-white/10">
          {playlists.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.targetRoute)}
              className="flex min-h-[72px] w-full items-center gap-3.5 py-2.5 pr-1 text-left transition-colors hover:bg-white/[0.04] active:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              {/* Left favorite star indicator column matching IMG_5644 */}
              <span className="flex w-3.5 shrink-0 items-center justify-center">
                {item.isFavoriteTile && (
                  <Star
                    className="h-3.5 w-3.5 fill-[#FFD60A] text-[#FFD60A]"
                    aria-hidden="true"
                  />
                )}
              </span>

              <div className="h-14 w-[38px] shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10">
                {item.isFavoriteTile ? (
                  <FavoriteStarTile size="sm" />
                ) : item.coverUrl ? (
                  <ArtworkDisplay
                    imageUrl={item.coverUrl}
                    alt={item.title}
                    anime={catalogMap[item.animeIds[0]]}
                    variant="poster"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <PlaylistGradientTile
                    title={item.coverText}
                    gradient={item.gradient}
                    size="sm"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-medium tracking-tight text-white">
                  {item.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-white/55">{item.subtitle}</p>
              </div>

              <ChevronRight
                className="h-5 w-5 shrink-0 text-white/35"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </main>

      <CreateListModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreate={handleCreateList}
      />
    </motion.div>
  );
}
