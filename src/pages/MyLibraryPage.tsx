import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ListFilter, Star } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeTitleText } from '../components/AnimeTitleText';
import { AnimeCoverTrigger } from '../components/AnimeCoverTrigger';
import {
  AddListIcon,
  CreateListModal,
  DownloadedCircleIcon,
  EpisodesNoteIcon,
  FavoriteStarTile,
  LibraryMenuRow,
  PlaylistGradientTile,
  PlaylistsMenuIcon,
  SeriesStackIcon,
  StudiosMicIcon,
} from '../components/library/LibraryPrimitives';
import {
  buildLibraryPlaylists,
  buildRecentlyWatchedOrAdded,
  buildUserCollectionPool,
  createCustomListObject,
  getInitials,
  readCustomLists,
  writeCustomLists,
  type CustomLibraryList,
  type LibrarySortMode,
} from '../utils/libraryData';

export function MyLibraryPage() {
  const navigate = useNavigate();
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
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);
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
        sortMenuRef.current &&
        !sortMenuRef.current.contains(e.target as Node)
      ) {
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
      pool,
    ]
  );

  const recentlyAdded = useMemo(() => {
    const base = buildRecentlyWatchedOrAdded({
      pool,
      playlists,
      watchHistory,
      userName: aniListUserName || (userProfile.name === 'Profile' ? 'Fuyu' : userProfile.name),
      limit: 12,
    });
    if (sortMode === 'title') {
      return [...base].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortMode === 'studio') {
      return [...base].sort((a, b) => a.subtitle.localeCompare(b.subtitle));
    }
    return base;
  }, [pool, playlists, watchHistory, userProfile.name, aniListUserName, sortMode]);

  const initials = getInitials(
    userProfile.name && userProfile.name !== 'Profile' ? userProfile.name : 'GG'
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
      {/* Top Apple Music Library Header (IMG_5639 1-to-1) */}
      <header className="mx-auto max-w-5xl pt-5 pr-4 pb-2 pl-[72px] sm:pt-6 sm:px-8 min-[1400px]:pl-8">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-[34px] font-extrabold tracking-tight text-white sm:text-4xl">
            Library
          </h1>

          <div ref={sortMenuRef} className="relative flex items-center gap-2.5">
            {/* Double-icon pill: Create List + Sort */}
            <div className="liquid-glass-ios26-pill flex items-center gap-0.5 rounded-full px-1.5 py-1">
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                aria-label="Create new list"
                className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <AddListIcon />
              </button>

              <button
                type="button"
                onClick={() => setSortMenuOpen((prev) => !prev)}
                aria-label="Sort Library"
                aria-expanded={sortMenuOpen}
                className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <ListFilter className="h-[19px] w-[19px]" aria-hidden="true" />
              </button>
            </div>

            {/* Profile Avatar Button */}
            <button
              type="button"
              onClick={() => navigate('/profile')}
              aria-label={`Open ${userProfile.name} profile`}
              className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#1C1C1E] text-sm font-bold tracking-tight text-white transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              {userProfile.avatarUrl ? (
                <img
                  src={userProfile.avatarUrl}
                  alt={userProfile.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </button>

            <AnimatePresence>
              {sortMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="liquid-glass-surface absolute top-13 right-0 z-50 w-52 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
                >
                  {(
                    [
                      { id: 'recent', label: 'Recently Watched/Added' },
                      { id: 'title', label: 'Title (A–Z)' },
                      { id: 'studio', label: 'Studio / Creator' },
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
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-8">
        {/* Vertical Library Navigation Menu (IMG_5639 1-to-1) */}
        <nav aria-label="Library categories" className="mt-2 divide-y divide-white/10 border-b border-white/10">
          <LibraryMenuRow
            icon={<PlaylistsMenuIcon />}
            label="My Lists"
            onClick={() => navigate('/library/lists')}
          />
          <LibraryMenuRow
            icon={<StudiosMicIcon />}
            label="Studios"
            onClick={() => navigate('/library/studios')}
          />
          <LibraryMenuRow
            icon={<SeriesStackIcon />}
            label="Series"
            onClick={() => navigate('/library/series')}
          />
          <LibraryMenuRow
            icon={<EpisodesNoteIcon />}
            label="Episodes"
            onClick={() => navigate('/library/episodes')}
          />
          <LibraryMenuRow
            icon={<DownloadedCircleIcon />}
            label="Downloaded"
            onClick={() => navigate('/library/downloaded')}
          />
        </nav>

        {/* Recently Watched/Added Grid (IMG_5639 + IMG_5640 1-to-1) */}
        <section className="mt-7" aria-labelledby="recently-watched-added-heading">
          <h2
            id="recently-watched-added-heading"
            className="mb-3.5 text-[22px] font-extrabold tracking-tight text-white sm:text-2xl"
          >
            Recently Watched/Added
          </h2>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {recentlyAdded.map((item) => (
              <motion.div key={item.id} whileTap={{ scale: 0.97 }}>
                {item.kind === 'anime' && item.anime ? (
                  <AnimeCoverTrigger
                    anime={item.anime}
                    onActivate={() =>
                      navigate(item.targetRoute, {
                        state: item.anime ? { anime: item.anime } : undefined,
                      })
                    }
                    ariaLabel={item.title}
                    className="group block"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] ring-1 ring-white/10">
                      <ArtworkDisplay
                        imageUrl={item.coverUrl}
                        alt={item.title}
                        anime={item.anime}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="mt-2 flex items-center gap-1">
                      <p className="truncate text-[15px] font-semibold tracking-tight text-white">
                        <AnimeTitleText anime={item.anime} />
                      </p>
                    </div>
                    <p className="truncate text-[13px] text-gray-400">
                      {item.subtitle}
                    </p>
                  </AnimeCoverTrigger>
                ) : (
                  <Link
                    to={item.targetRoute}
                    state={item.anime ? { anime: item.anime } : undefined}
                    className="group block"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] ring-1 ring-white/10">
                      {item.kind === 'list' ? (
                        item.isFavoriteTile ? (
                          <FavoriteStarTile size="md" />
                        ) : item.coverUrl ? (
                          <ArtworkDisplay
                            imageUrl={item.coverUrl}
                            alt={item.title}
                            variant="poster"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <PlaylistGradientTile
                            title={item.coverText || item.title}
                            gradient={item.gradient!}
                            size="md"
                          />
                        )
                      ) : (
                        <ArtworkDisplay
                          imageUrl={item.coverUrl}
                          alt={item.title}
                          anime={item.anime}
                          artTheme={item.artTheme}
                          variant="poster"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                    </div>

                    <div className="mt-2 flex items-center gap-1">
                      <p className="truncate text-[15px] font-semibold tracking-tight text-white">
                        {item.title}
                      </p>
                      {item.isFavoriteTile && (
                        <Star
                          className="h-3.5 w-3.5 shrink-0 fill-[#FFD60A] text-[#FFD60A]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="truncate text-[13px] text-gray-400">
                      {item.subtitle}
                    </p>
                  </Link>
                )}
              </motion.div>
            ))}
          </div>
        </section>
      </main>

      <CreateListModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreate={handleCreateList}
      />
    </motion.div>
  );
}
