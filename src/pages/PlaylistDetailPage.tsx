import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Info,
  MoreHorizontal,
  Play,
  Plus,
  Share2,
  Shuffle,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { browseAniListAnime } from '../api/anilist';
import { fetchAioMeta } from '../api/aioMeta';
import type { AnimeEntry } from '../types/anime';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';
import {
  buildProfileTrailers,
  type TrailerCardItem,
} from '../utils/profileData';
import {
  buildPlaylistDetailCollections,
  computePlaylistTracklistSummary,
  resolvePlaylistDefinition,
} from '../utils/profileDetailData';

export function PlaylistDetailPage() {
  const getAnimeTitle = useAnimeTitleResolver();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    trendingAnime,
    catalogMap,
    registerEntries,
    favoriteIds,
    aniListFavorites,
    aniListLists,
    aniListUserName,
    aniListSyncStatus,
    toggleFavorite,
    isFavorite,
    watchStatusMap,
    libraryIds,
    toggleLibrary,
    isInLibrary,
    userProfile,
    openPlayer,
    showToast,
  } = useAppState();
  const isAniListListRoute = Boolean(id?.startsWith('anilist-list-'));
  const isAniListFavoritesRoute = id?.toLowerCase() === 'essentials';
  const isAniListAccountPlaylist =
    isAniListListRoute ||
    (isAniListFavoritesRoute && userProfile.provider === 'anilist');

  const aniListList = useMemo(
    () => aniListLists.find((list) => list.id === id),
    [aniListLists, id]
  );
  const definition = useMemo(() => {
    const base = resolvePlaylistDefinition(id);
    if (isAniListFavoritesRoute && userProfile.provider === 'anilist') {
      const shortDescription =
        aniListSyncStatus === 'loading'
          ? 'Syncing your AniList favorites.'
          : aniListSyncStatus === 'error'
            ? 'AniList favorites could not be loaded.'
            : aniListSyncStatus === 'loaded'
              ? `${aniListFavorites.length} anime favorited on ${aniListUserName || userProfile.name}.`
              : 'Sign in with AniList to load your favorites.';
      return {
        ...base,
        id: 'anilist-favorites',
        kicker: 'AniList Favorites',
        title: 'AniList Favorites',
        shortDescription,
        editorialNotes:
          aniListSyncStatus === 'loaded'
            ? [`Favorites synced directly from ${aniListUserName || userProfile.name}'s AniList account.`]
            : [],
        year: 'AniList',
        sort: 'SCORE' as const,
      };
    }
    if (!aniListList) {
      if (!isAniListListRoute) return base;
      const statusMessage =
        aniListSyncStatus === 'loading'
          ? 'Syncing your private AniList playlist.'
          : aniListSyncStatus === 'error'
            ? 'AniList list data could not be loaded. Try reconnecting your account.'
            : aniListSyncStatus === 'loaded'
              ? 'This list is not available in the connected AniList account.'
              : 'Sign in with AniList to open this playlist.';
      return {
        ...base,
        id: `anilist:${id}`,
        kicker: 'AniList List',
        title:
          aniListSyncStatus === 'loading'
            ? 'Loading AniList List…'
            : aniListSyncStatus === 'error'
              ? 'AniList List Unavailable'
              : aniListSyncStatus === 'loaded'
                ? 'AniList List Not Found'
                : 'AniList List',
        shortDescription: statusMessage,
        editorialNotes: [],
        year: 'AniList',
        sort: 'POPULARITY' as const,
      };
    }
    const listStatus = aniListList.status
      ? aniListList.status.replace(/_/g, ' ').toLowerCase()
      : 'custom';
    return {
      ...base,
      id: `anilist:${aniListList.id}`,
      kicker: 'AniList List',
      title: aniListList.name,
      shortDescription: `${aniListList.entries.length} anime in this AniList ${listStatus} list.`,
      editorialNotes: [
        `This list is synced directly from ${aniListUserName || userProfile.name}'s AniList account.`,
      ],
      year: 'AniList',
      sort: 'POPULARITY' as const,
    };
  }, [
    id,
    aniListList,
    aniListFavorites,
    aniListUserName,
    aniListSyncStatus,
    isAniListListRoute,
    isAniListFavoritesRoute,
    userProfile.name,
    userProfile.provider,
  ]);

  const selectedAniListTracks = useMemo(
    () =>
      aniListList
        ? aniListList.entries
            .map((entry) => catalogMap[entry.animeId])
            .filter((entry): entry is AnimeEntry => Boolean(entry))
        : undefined,
    [aniListList, catalogMap]
  );

  const [apiEntries, setApiEntries] = useState<AnimeEntry[]>([]);
  const [aioBackground, setAioBackground] = useState<{ animeId: string; url: string } | null>(null);
  const [isSavedPlaylist, setIsSavedPlaylist] = useState(false);
  const [isDescriptionModalOpen, setDescriptionModalOpen] = useState(false);
  const [isMoreMenuOpen, setMoreMenuOpen] = useState(false);
  const [openTrackMenuId, setOpenTrackMenuId] = useState<string | null>(null);
  const [activeTrailer, setActiveTrailer] = useState<TrailerCardItem | null>(null);

  const moreMenuRef = useRef<HTMLDivElement>(null);

  // Fetch metadata from our AniList API for the requested playlist sort/category
  useEffect(() => {
    const controller = new AbortController();
    if (aniListList || isAniListListRoute) {
      setApiEntries([]);
      return () => controller.abort();
    }
    browseAniListAnime(
      {
        sort: definition.sort,
        genre: definition.genre,
        perPage: 16,
      },
      controller.signal
    )
      .then((entries) => {
        if (!controller.signal.aborted && entries.length > 0) {
          setApiEntries(entries);
          registerEntries(entries);
        }
      })
      .catch(() => {
        // Fallback gracefully to cached catalog & trendingAnime
      });

    return () => controller.abort();
  }, [definition.sort, definition.genre, registerEntries, aniListList, isAniListListRoute]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
      if (!target?.closest('[data-playlist-track-menu]')) {
        setOpenTrackMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setOpenTrackMenuId(null);
        setDescriptionModalOpen(false);
        setActiveTrailer(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const favoriteEntries = useMemo(
    () =>
      userProfile.provider === 'anilist'
        ? aniListFavorites
        : (favoriteIds.map((fid) => catalogMap[fid]).filter(Boolean) as AnimeEntry[]),
    [userProfile.provider, aniListFavorites, favoriteIds, catalogMap]
  );

  const watchingEntries = useMemo(
    () =>
      Object.entries(watchStatusMap)
        .filter(([, s]) => s === 'watching')
        .map(([aid]) => catalogMap[aid])
        .filter(Boolean) as AnimeEntry[],
    [watchStatusMap, catalogMap]
  );

  const planEntries = useMemo(
    () =>
      Object.entries(watchStatusMap)
        .filter(([, s]) => s === 'planToWatch')
        .map(([aid]) => catalogMap[aid])
        .filter(Boolean) as AnimeEntry[],
    [watchStatusMap, catalogMap]
  );

  const collections = useMemo(
    () =>
      buildPlaylistDetailCollections({
        playlistId: definition.id,
        favoriteEntries,
        watchingEntries,
        planEntries,
        catalogPool: trendingAnime,
        apiEntries,
        catalogMap,
        primaryTracks:
          selectedAniListTracks ??
          (isAniListListRoute
            ? []
            : isAniListFavoritesRoute && userProfile.provider === 'anilist'
              ? aniListFavorites
              : undefined),
      }),
    [
      definition.id,
      favoriteEntries,
      watchingEntries,
      planEntries,
      trendingAnime,
      apiEntries,
      catalogMap,
      selectedAniListTracks,
      isAniListListRoute,
      isAniListFavoritesRoute,
      aniListFavorites,
      userProfile.provider,
    ]
  );

  const { tracks, relatedVersions, moreFromCreator, featuredFranchises, recommendations, primaryCreatorName } =
    collections;
  const aniListEntryById = useMemo(
    () => new Map(aniListList?.entries.map((entry) => [entry.animeId, entry]) || []),
    [aniListList]
  );

  const summary = useMemo(() => computePlaylistTracklistSummary(tracks), [tracks]);
  const trailersAndOpenings = useMemo(
    () => buildProfileTrailers(tracks.length > 0 ? tracks : trendingAnime, 8),
    [tracks, trendingAnime]
  );

  const displayCreator = isAniListAccountPlaylist
    ? aniListUserName || userProfile.name || 'AniList User'
    : userProfile.name && userProfile.name !== 'Profile'
      ? userProfile.name
      : 'HAYASE FUYUTSUKI';

  const firstTrack = tracks[0];
  const firstAniListEntry = aniListList?.entries[0];
  const firstAnimeId = firstAniListEntry?.animeId || firstTrack?.id || '';
  const firstAnimeTitle = firstAniListEntry?.title || firstTrack?.title || '';
  const firstAnimeType =
    firstAniListEntry?.format === 'MOVIE' || firstTrack?.mediaFormat === 'MOVIE'
      ? 'movie'
      : 'series';
  const coverArtUrl =
    firstAniListEntry?.coverImage || firstTrack?.posterUrl || firstTrack?.heroUrl;

  useEffect(() => {
    setAioBackground(null);
    if (!firstAnimeId) return;

    const controller = new AbortController();
    let mounted = true;
    fetchAioMeta(firstAnimeId, {
      title: firstAnimeTitle || undefined,
      type: firstAnimeType,
      signal: controller.signal,
    })
      .then((meta) => {
        if (!mounted || controller.signal.aborted) return;
        setAioBackground(
          meta?.background ? { animeId: firstAnimeId, url: meta.background } : null
        );
      })
      .catch(() => {
        if (mounted) setAioBackground(null);
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [firstAnimeId, firstAnimeTitle, firstAnimeType]);

  const ambientImageUrl =
    aioBackground && aioBackground.animeId === firstAnimeId ? aioBackground.url : coverArtUrl;

  const allTracksInLibrary =
    tracks.length > 0 && tracks.every((track) => libraryIds.includes(track.id));

  const handlePlayFirst = () => {
    const first = tracks[0];
    if (!first) return;
    showToast(`Playing ${getAnimeTitle(first)} · Episode 1`);
    openPlayer(first.id, 1, 1);
  };

  const handleShufflePlay = () => {
    if (tracks.length === 0) return;
    const picked = tracks[Math.floor(Math.random() * tracks.length)];
    const randomEp = Math.max(
      1,
      Math.floor(Math.random() * Math.min(picked.totalEpisodes ?? 12, 12)) + 1
    );
    showToast(`Shuffling: ${getAnimeTitle(picked)} · Episode ${randomEp}`);
    openPlayer(picked.id, 1, randomEp);
  };

  const handleSavePlaylist = () => {
    setIsSavedPlaylist((prev) => !prev);
    if (!isSavedPlaylist && !allTracksInLibrary) {
      for (const track of tracks) {
        if (!isInLibrary(track.id)) toggleLibrary(track.id);
      }
    }
    showToast(
      isSavedPlaylist
        ? `Removed "${definition.title}" from saved playlists`
        : `Saved "${definition.title}" to your Library`
    );
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: definition.title,
          text: `${definition.title} · ${summary.summaryText}`,
          url,
        });
        return;
      }
    } catch {
      // Fall back to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Playlist link copied to clipboard');
    } catch {
      showToast(`Playlist: ${definition.title}`);
    }
  };

  return (
    <div className="relative isolate min-h-screen overflow-x-hidden bg-transparent pb-32 text-white">
      {/* Cover art continues behind the page as a fixed ambient background. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full overflow-hidden"
      >
        {ambientImageUrl && (
          <img
            src={ambientImageUrl}
            alt=""
            className="absolute inset-0 h-full w-full scale-150 object-cover opacity-60 blur-3xl"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/60 to-black" />
      </div>

      {/* Floating Apple Music Album Top Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 bg-gradient-to-b from-black/55 via-black/20 to-transparent backdrop-blur-[2px]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.85rem)] pb-4 sm:px-8 sm:pt-5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() =>
              window.history.length > 1 ? navigate(-1) : navigate('/profile')
            }
            aria-label="Go Back"
            className="liquid-glass-ios26-button pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full text-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <ChevronLeft className="h-6 w-6 stroke-[2.4]" aria-hidden="true" />
          </motion.button>

          <div
            ref={moreMenuRef}
            className="liquid-glass-ios26-pill pointer-events-auto relative flex items-center gap-1 rounded-full px-1.5 py-1"
          >
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share playlist"
              className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-label="Playlist options"
              aria-expanded={isMoreMenuOpen}
              className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {isMoreMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: 0.16 }}
                  className="liquid-glass-surface absolute top-13 right-0 z-50 w-52 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handlePlayFirst();
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play from Beginning</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleShufflePlay();
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                  >
                    <Shuffle className="h-4 w-4" />
                    <span>Shuffle Playlist</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleSavePlaylist();
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {isSavedPlaylist || allTracksInLibrary
                        ? 'Saved in Library'
                        : 'Save to Library'}
                    </span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* Cover art sits above the tracklist while the ambient image fills the page behind it. */}
      <main className="relative z-10 bg-transparent">
        <section className="relative h-[50vh] min-h-[400px] w-full overflow-hidden bg-transparent text-center">
          <div className="absolute inset-x-3 top-3 bottom-0 overflow-hidden rounded-2xl bg-black/20 shadow-2xl">
            {coverArtUrl ? (
              <img
                src={coverArtUrl}
                alt={`${definition.title} cover`}
                referrerPolicy="no-referrer"
                className="h-full w-full rounded-2xl object-cover drop-shadow-2xl"
              />
            ) : (
              <div className="h-full w-full rounded-2xl bg-[#111]" aria-hidden="true" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#111] via-[#111]/40 to-transparent" />
          </div>

          <div className="absolute inset-x-0 bottom-0 z-10 flex w-full flex-col items-center px-4 pb-6">
            <h1 className="max-w-full text-5xl font-extrabold tracking-tight text-white sm:text-6xl">
              {definition.title}
            </h1>
            <p className="mt-1 text-xl text-gray-200">
              Created by {displayCreator}
            </p>
            <p className="mt-1 text-sm tabular-nums text-gray-400">
              Anime · {isAniListAccountPlaylist ? '' : `${definition.year} · `}{tracks.length}{' '}
              {tracks.length === 1 ? 'Show' : 'Shows'}
            </p>

            <div className="mt-5 flex w-full max-w-[420px] items-center justify-center gap-4 px-3">
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                onClick={handleShufflePlay}
                aria-label="Shuffle playlist"
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition-colors hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <Shuffle className="h-6 w-6" aria-hidden="true" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                onClick={handlePlayFirst}
                aria-label="Play playlist"
                className="flex h-16 flex-1 items-center justify-center gap-3 rounded-full bg-white px-6 text-lg font-bold text-black transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                <span>Play</span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                onClick={handleSavePlaylist}
                aria-label={isSavedPlaylist ? 'Saved playlist' : 'Add playlist to library'}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition-colors hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                {isSavedPlaylist || allTracksInLibrary ? (
                  <Check className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Plus className="h-6 w-6" aria-hidden="true" />
                )}
              </motion.button>
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-4xl px-4 sm:px-8">
          <section className="mt-6" aria-label="Playlist description">
            <div className="flex w-full items-end justify-between gap-3 text-left">
              <p className="line-clamp-2 flex-1 text-base leading-relaxed text-gray-300">
                {definition.shortDescription}
              </p>
              <button
                type="button"
                onClick={() => setDescriptionModalOpen(true)}
                className="shrink-0 pb-0.5 text-xs font-bold uppercase tracking-wider text-gray-300 transition-opacity hover:opacity-80"
              >
                More
              </button>
            </div>
          </section>

          {/* NUMBERED TRACKLIST / ANIME LIST (IMG_5613 & IMG_5615 1-to-1) */}
          <section className="mt-6" aria-label="Playlist Anime List">
          <div className="border-t border-white/10">
            {tracks.length === 0 && (
              <p className="py-8 text-center text-sm text-white/55">
                {aniListList
                  ? 'This AniList list is empty.'
                  : isAniListAccountPlaylist && aniListSyncStatus === 'loading'
                    ? isAniListFavoritesRoute
                      ? 'Syncing your AniList favorites…'
                      : 'Syncing your AniList list…'
                    : isAniListAccountPlaylist && aniListSyncStatus === 'error'
                      ? 'AniList data could not be loaded. Try reconnecting your account.'
                      : isAniListAccountPlaylist && aniListSyncStatus === 'idle'
                        ? 'Sign in with AniList to view your lists.'
                        : isAniListListRoute && userProfile.provider !== 'anilist'
                          ? 'Sign in with AniList to open this list.'
                          : isAniListListRoute
                            ? 'This AniList list is not available.'
                            : isAniListFavoritesRoute && userProfile.provider === 'anilist'
                              ? 'No anime favorites are listed on AniList yet.'
                              : 'No anime are available in this playlist yet.'}
              </p>
            )}
            {tracks.map((anime, index) => {
              const isMenuOpen = openTrackMenuId === anime.id;
              const listEntry = aniListEntryById.get(anime.id);
              const episodeTotal = listEntry?.episodes ?? anime.totalEpisodes;
              const progress = listEntry?.progress ?? 0;
              const episodeBadge = listEntry && progress > 0
                ? `EP ${progress}${episodeTotal ? `/${episodeTotal}` : ''}`
                : episodeTotal
                  ? `${episodeTotal} EPS`
                  : anime.mediaFormat === 'MOVIE'
                    ? 'MOVIE'
                    : 'TV';
              return (
                <motion.div
                  key={`track-${anime.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(index * 0.02, 0.25),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="relative flex min-h-[64px] items-center justify-between gap-3 border-b border-white/10 bg-transparent py-3"
                >
                  <button
                    type="button"
                    onClick={() => openPlayer(anime.id, 1, 1)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="w-8 shrink-0 text-sm font-normal tabular-nums text-gray-400">
                      {index + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-base font-bold text-white">
                          <AnimeTitleText anime={anime} />
                        </span>
                        <span className="shrink-0 rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold tabular-nums text-gray-300">
                          {episodeBadge}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm text-gray-400">
                        {anime.studio || anime.releaseYear || 'Anime'}
                      </p>
                    </div>
                  </button>

                  <div data-playlist-track-menu className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenTrackMenuId((prev) =>
                          prev === anime.id ? null : anime.id
                        )
                      }
                      aria-label={`More actions for ${getAnimeTitle(anime)}`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white"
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
                          className="liquid-glass-surface absolute top-11 right-0 z-50 w-48 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              openPlayer(anime.id, 1, 1);
                            }}
                            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            <span>Play Episode 1</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              navigate(`/anime/${anime.id}`, { state: { anime } });
                            }}
                            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                          >
                            <Info className="h-3.5 w-3.5" />
                            <span>View Anime Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              toggleFavorite(anime.id, getAnimeTitle(anime));
                            }}
                            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                isFavorite(anime.id) ? 'fill-[#FF2D55] text-[#FF2D55]' : ''
                              }`}
                            />
                            <span>
                              {isFavorite(anime.id) ? 'Remove Favorite' : 'Add to Favorites'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              toggleLibrary(anime.id, getAnimeTitle(anime));
                            }}
                            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>
                              {isInLibrary(anime.id) ? 'In Watchlist' : 'Add to Watchlist'}
                            </span>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Playlist Footer Block (IMG_5615 1-to-1) */}
          <div className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed text-gray-400">
            <p>{isAniListAccountPlaylist ? 'Synced from AniList' : `Updated ${definition.year}`}</p>
            <p className="tabular-nums">{summary.summaryText}</p>
            <p className="mt-1">
              Curated Anime Collection · {displayCreator}
            </p>
          </div>
        </section>

        {!isAniListAccountPlaylist && (
          <>
        {/* RELATED SEASONS / MOVIES (replaces 'Other Versions' in IMG_5615) */}
        <section className="mt-10" aria-labelledby="playlist-related-heading">
          <h2
            id="playlist-related-heading"
            className="mb-3 text-xl font-extrabold tracking-tight text-white sm:text-2xl"
          >
            Related Seasons / Movies
          </h2>
          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {relatedVersions.map((anime) => (
              <motion.div
                key={`rel-${anime.id}`}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link
                  to={`/anime/${anime.id}`}
                  state={{ anime }}
                  className="group block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={anime.posterUrl || anime.heroUrl}
                      alt={anime.title}
                      anime={anime}
                      artTheme={anime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    <AnimeTitleText anime={anime} />
                  </p>
                  <p className="truncate text-xs tabular-nums text-gray-400">
                    {anime.totalEpisodes ?? 12}{' '}
                    {(anime.totalEpisodes ?? 12) === 1 ? 'Episode' : 'Episodes'}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* TRAILERS & OPENINGS (replaces 'Music Videos' 16:9 carousel in IMG_5616) */}
        <section className="mt-10" aria-labelledby="playlist-trailers-heading">
          <h2
            id="playlist-trailers-heading"
            className="mb-3 text-xl font-extrabold tracking-tight text-white sm:text-2xl"
          >
            Trailers &amp; Openings
          </h2>
          <div className="scrollbar-hide -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {trailersAndOpenings.map((trailer) => (
              <motion.button
                key={`pl-tr-${trailer.id}`}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  if (trailer.url) {
                    setActiveTrailer(trailer);
                  } else {
                    navigate(`/anime/${trailer.animeId}`, {
                      state: { anime: trailer.anime },
                    });
                  }
                }}
                className="group w-[150px] shrink-0 text-left sm:w-[178px]"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] ring-1 ring-white/15">
                  <ArtworkDisplay
                    imageUrl={trailer.anime.anikuraPoster || trailer.anime.posterUrl}
                    alt={trailer.title}
                    anime={trailer.anime}
                    artTheme={trailer.anime.artTheme}
                    variant="poster"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-md ring-1 ring-white/20">
                    <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 truncate text-sm font-semibold text-white">
                  {trailer.title}
                </p>
                <p className="truncate text-xs text-gray-400">
                  {trailer.anime.studio}
                </p>
              </motion.button>
            ))}
          </div>
        </section>

        {/* MORE FROM [STUDIO / USER] (replaces 'More By Don Toliver' in IMG_5616) */}
        <section className="mt-10" aria-labelledby="playlist-creator-heading">
          <div className="mb-3 flex items-center justify-between">
            <Link
              to="/browse"
              id="playlist-creator-heading"
              className="group inline-flex items-center gap-1 text-xl font-extrabold tracking-tight text-white hover:text-[#7DD3FC] sm:text-2xl"
            >
              <span>More from {primaryCreatorName}</span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-gray-400 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {moreFromCreator.map((anime) => (
              <motion.div
                key={`more-${anime.id}`}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link
                  to={`/anime/${anime.id}`}
                  state={{ anime }}
                  className="group block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={anime.posterUrl || anime.heroUrl}
                      alt={anime.title}
                      anime={anime}
                      artTheme={anime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    <AnimeTitleText anime={anime} />
                  </p>
                  <p className="truncate text-xs tabular-nums text-gray-400">
                    {anime.releaseYear || '2025'}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* FEATURED IN FRANCHISES (replaces 'Featured On' in IMG_5617) */}
        <section className="mt-10" aria-labelledby="playlist-featured-heading">
          <div className="mb-3 flex items-center justify-between">
            <Link
              to="/browse"
              id="playlist-featured-heading"
              className="group inline-flex items-center gap-1 text-xl font-extrabold tracking-tight text-white hover:text-[#7DD3FC] sm:text-2xl"
            >
              <span>Featured in Franchises</span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-gray-400 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {featuredFranchises.map((item) => (
              <motion.div
                key={item.id}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link
                  to={`/anime/${item.targetAnime.id}`}
                  state={{ anime: item.targetAnime }}
                  className="group block"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={item.coverUrl}
                      alt={item.title}
                      anime={item.targetAnime}
                      artTheme={item.targetAnime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute top-2 right-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white backdrop-blur-sm">
                      Fuyu
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-gray-400">{item.subtitle}</p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* YOU MIGHT ALSO LIKE (IMG_5617 1-to-1) */}
        <section className="mt-10" aria-labelledby="playlist-recs-heading">
          <div className="mb-3 flex items-center justify-between">
            <Link
              to="/discover"
              id="playlist-recs-heading"
              className="group inline-flex items-center gap-1 text-xl font-extrabold tracking-tight text-white hover:text-[#7DD3FC] sm:text-2xl"
            >
              <span>You Might Also Like</span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-gray-400 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
            {recommendations.map((anime) => (
              <motion.div
                key={`rec-${anime.id}`}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link
                  to={`/anime/${anime.id}`}
                  state={{ anime }}
                  className="group block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={anime.posterUrl || anime.heroUrl}
                      alt={anime.title}
                      anime={anime}
                      artTheme={anime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    <AnimeTitleText anime={anime} />
                  </p>
                  <p className="truncate text-xs text-gray-400">
                    {anime.studio}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
          </>
        )}
        </div>
      </main>

      {/* EDITORIAL DESCRIPTION MODAL (IMG_5614 1-to-1) */}
      <AnimatePresence>
        {isDescriptionModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col bg-[#141416] text-white"
            role="dialog"
            aria-modal="true"
            aria-label={`${definition.title} notes`}
          >
            <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-4 sm:px-8 sm:pt-6">
              <button
                type="button"
                onClick={() => setDescriptionModalOpen(false)}
                aria-label="Close description"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
              </button>
              <h2 className="text-lg font-extrabold tracking-tight uppercase">
                {definition.title}
              </h2>
              <div className="w-11" aria-hidden="true" />
            </div>

            <div className="mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 pb-12 text-lg leading-relaxed text-white/90 sm:px-8 sm:text-xl">
              {definition.editorialNotes.map((paragraph, i) => (
                <p key={`note-${i}`}>{paragraph}</p>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TRAILER PREVIEW MODAL */}
      <AnimatePresence>
        {activeTrailer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
            onClick={() => setActiveTrailer(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-surface w-full max-w-2xl overflow-hidden rounded-3xl p-4 text-white shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold">{activeTrailer.title}</p>
                  <p className="text-xs text-gray-400">{activeTrailer.year}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTrailer(null)}
                  aria-label="Close trailer modal"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {activeTrailer.url?.includes('youtube.com/watch?v=') ? (
                <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
                  <iframe
                    title={activeTrailer.title}
                    src={`https://www.youtube.com/embed/${
                      activeTrailer.url.split('v=')[1]?.split('&')[0] || ''
                    }?autoplay=1`}
                    className="h-full w-full border-0"
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4 py-8">
                  <p className="text-sm text-gray-300">
                    Ready to stream {getAnimeTitle(activeTrailer.anime)}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = activeTrailer.animeId;
                      setActiveTrailer(null);
                      openPlayer(targetId, 1, 1);
                    }}
                    className="rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black"
                  >
                    Watch Full Episode
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
