import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  Heart,
  Info,
  MoreHorizontal,
  Play,
  Plus,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { browseAniListAnime } from '../api/anilist';
import type { AnimeEntry } from '../data/mockData';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';
import { buildFullTopAnimeList } from '../utils/profileDetailData';
import {
  deriveProfilePaletteFromHex,
  extractPaletteFromImageUrl,
  readActiveProfilePalette,
  type ProfileColorPalette,
} from '../utils/profileColor';

export function TopAnimePage() {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const {
    trendingAnime,
    catalogMap,
    registerEntries,
    favoriteIds,
    aniListFavorites,
    aniListSyncStatus,
    userProfile,
    toggleFavorite,
    isFavorite,
    watchStatusMap,
    toggleLibrary,
    isInLibrary,
    openPlayer,
  } = useAppState();

  const [apiTopAnime, setApiTopAnime] = useState<AnimeEntry[]>([]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [palette, setPalette] = useState<ProfileColorPalette>(() =>
    readActiveProfilePalette()
  );

  useEffect(() => {
    const controller = new AbortController();
    if (userProfile.provider === 'anilist') {
      setApiTopAnime([]);
      return () => controller.abort();
    }
    browseAniListAnime({ sort: 'SCORE', perPage: 25 }, controller.signal)
      .then((entries) => {
        if (!controller.signal.aborted && entries.length > 0) {
          setApiTopAnime(entries);
          registerEntries(entries);
        }
      })
      .catch(() => {
        // Fallback cleanly to local catalog
      });

    return () => controller.abort();
  }, [registerEntries, userProfile.provider]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-top-anime-menu]')) return;
      setOpenMenuId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const topAnimeList = useMemo(
    () =>
      userProfile.provider === 'anilist'
        ? aniListFavorites.slice(0, 25)
        : buildFullTopAnimeList({
            favoriteIds,
            watchStatusMap,
            catalogMap,
            trendingAnime,
            apiTopAnime,
            limit: 25,
          }),
    [
      userProfile.provider,
      aniListFavorites,
      favoriteIds,
      watchStatusMap,
      catalogMap,
      trendingAnime,
      apiTopAnime,
    ]
  );

  // Use the active profile background palette when set, or refine from the #1 anime artwork
  const activeSavedPalette = useMemo(() => readActiveProfilePalette(), []);
  const leadArtworkUrl = topAnimeList[0]?.heroUrl || topAnimeList[0]?.posterUrl;
  const leadCoverColor = topAnimeList[0]?.coverColor;

  useEffect(() => {
    if (localStorage.getItem('anikura_active_profile_palette_v1')) {
      setPalette(activeSavedPalette);
      return;
    }
    const basePalette = leadCoverColor
      ? deriveProfilePaletteFromHex(leadCoverColor)
      : activeSavedPalette;
    setPalette(basePalette);
    if (!leadArtworkUrl) return;
    let cancelled = false;
    extractPaletteFromImageUrl(leadArtworkUrl, basePalette).then((extracted) => {
      if (!cancelled) setPalette(extracted);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSavedPalette, leadArtworkUrl, leadCoverColor]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen pb-28 text-white"
      style={{
        background: `linear-gradient(180deg, ${palette.topGlow} 0px, ${palette.midGlow} 360px, ${palette.bottomBg} 780px, ${palette.deepBg} 100%)`,
        transition: 'background 450ms ease',
      }}
    >
      {/* Sticky Top Header */}
      <header
        className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-white/10 px-4 backdrop-blur-2xl sm:px-8"
        style={{ backgroundColor: `${palette.topGlow}B8` }}
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() =>
            window.history.length > 1 ? navigate(-1) : navigate('/profile')
          }
          aria-label="Go Back"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.4]" aria-hidden="true" />
        </motion.button>

        <h1 className="text-lg font-extrabold tracking-tight text-white">
          Top Anime
        </h1>

        <div className="w-11" aria-hidden="true" />
      </header>

      {/* Top Anime Rows List */}
      <main className="mx-auto max-w-4xl px-4 pt-2 sm:px-8">
        <div className="divide-y divide-white/10">
          {topAnimeList.length === 0 && (
            <p className="py-8 text-center text-sm text-white/55">
              {userProfile.provider !== 'anilist'
                ? 'No anime to show yet.'
                : aniListSyncStatus === 'loading'
                  ? 'Syncing AniList favorites…'
                  : aniListSyncStatus === 'error'
                    ? 'AniList favorites could not be loaded. Try reconnecting your account.'
                    : aniListSyncStatus === 'idle'
                      ? 'Sign in with AniList to load your favorites.'
                      : 'No anime favorites are listed on AniList yet.'}
            </p>
          )}
          {topAnimeList.map((anime, index) => {
            const isMenuOpen = openMenuId === anime.id;
            return (
              <motion.div
                key={anime.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(index * 0.02, 0.3),
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="relative flex items-center justify-between gap-3 rounded-xl px-1.5 py-2.5 transition-colors active:bg-white/5"
              >
                <Link
                  to={`/anime/${anime.id}`}
                  state={{ anime }}
                  className="flex min-w-0 flex-1 items-center gap-3.5"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#1C1C1E] ring-1 ring-white/10">
                    <ArtworkDisplay
                      imageUrl={anime.posterUrl || anime.heroUrl}
                      alt={getAnimeTitle(anime)}
                      anime={anime}
                      artTheme={anime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-white">
                      <AnimeTitleText anime={anime} />
                    </p>
                    <p className="mt-0.5 truncate text-xs text-white/75">
                      {anime.studio} · {anime.releaseYear || '2025'}
                    </p>
                  </div>
                </Link>

                <div data-top-anime-menu className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenuId((prev) => (prev === anime.id ? null : anime.id))
                    }
                    aria-label={`More actions for ${getAnimeTitle(anime)}`}
                    aria-expanded={isMenuOpen}
                    className="flex h-11 w-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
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
                            setOpenMenuId(null);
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
                            setOpenMenuId(null);
                            navigate(`/anime/${anime.id}`, { state: { anime } });
                          }}
                          className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                        >
                          <Info className="h-3.5 w-3.5" />
                          <span>View Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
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
                            setOpenMenuId(null);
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
      </main>
    </motion.div>
  );
}
