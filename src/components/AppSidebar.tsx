import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  ChevronRight,
  Dices,
  Moon,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { browseAniListAnime } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import type { AnimeEntry } from '../data/mockData';
import { pickRandomCatalogId } from '../utils/catalog';
import { buildNavigationGenreShelves } from '../utils/searchHistory';
import { ArtworkDisplay } from './ArtworkDisplay';

const MENU_PRIMARY_CATEGORIES = [
  { to: '/', label: 'Home' },
  { to: '/tv', label: 'Series' },
  { to: '/movies', label: 'Movies' },
  { to: '/browse', label: 'Channels' },
  { to: '/browse?genre=Sports', label: 'Sports' },
  { to: '/my', label: 'My Library' },
  { to: '/random', label: 'Random', isRandom: true },
] as const;

const MENU_GENRE_LINKS = [
  { to: '/browse?genre=Drama', label: 'Drama' },
  { to: '/browse?genre=Comedy', label: 'Comedy' },
  { to: '/browse?genre=Sci-Fi', label: 'Fantasy & Sci-Fi' },
  { to: '/browse?genre=Action', label: 'Action' },
  { to: '/browse?genre=Adventure', label: 'Adventure' },
  { to: '/browse?genre=Romance', label: 'Romance' },
  { to: '/browse?genre=Slice%20of%20Life', label: 'Slice of Life' },
  { to: '/browse?genre=Horror', label: 'Horror' },
  { to: '/schedule', label: 'Schedule' },
  { to: '/discover', label: 'Discover' },
] as const;

const SHELF_GENRES = ['Sports', 'Drama', 'Comedy'] as const;

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const {
    trendingAnime,
    catalogMap,
    registerEntries,
    isSidebarOpen,
    setSidebarOpen,
    setQuickSearchOpen,
    openSettings,
    setProfileOpen,
    userProfile,
    settings,
    toggleTheme,
  } = useAppState();

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true);
  const [shelfEntries, setShelfEntries] = useState<AnimeEntry[]>([]);
  const fetchedGenresRef = useRef<Set<string>>(new Set());

  const isLight = settings.theme === 'light';

  // Close menu on Escape key
  useEffect(() => {
    if (!isSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (notificationsOpen) {
          setNotificationsOpen(false);
          return;
        }
        setSidebarOpen(false);
        openButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSidebarOpen, notificationsOpen, setSidebarOpen]);

  // Close notifications popover when clicking outside
  useEffect(() => {
    if (!notificationsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(e.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [notificationsOpen]);

  // Reset sub-popovers when overlay closes & move focus when opening
  useEffect(() => {
    if (!isSidebarOpen) {
      setNotificationsOpen(false);
      return;
    }
    const timer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [isSidebarOpen]);

  // Ensure rich Sports / Drama / Comedy poster shelves are populated from AniList when opened
  useEffect(() => {
    if (!isSidebarOpen) return;
    const controller = new AbortController();

    async function hydrateMissingGenreShelves() {
      const existing = buildNavigationGenreShelves(
        [...trendingAnime, ...shelfEntries],
        SHELF_GENRES,
        10
      );
      const missingGenres = existing
        .filter((s) => s.items.length < 6 && !fetchedGenresRef.current.has(s.genre))
        .map((s) => s.genre);

      if (missingGenres.length === 0) return;
      for (const g of missingGenres) fetchedGenresRef.current.add(g);

      const results = await Promise.allSettled(
        missingGenres.map((genre) =>
          browseAniListAnime(
            { genre, sort: 'POPULARITY', perPage: 10 },
            controller.signal
          )
        )
      );

      if (controller.signal.aborted) return;

      const fetched: AnimeEntry[] = [];
      for (const res of results) {
        if (res.status === 'fulfilled' && res.value.length > 0) {
          fetched.push(...res.value);
        }
      }

      if (fetched.length > 0) {
        registerEntries(fetched);
        setShelfEntries((prev) => {
          const map = new Map<string, AnimeEntry>();
          for (const item of [...prev, ...fetched]) {
            map.set(item.id, item);
          }
          return Array.from(map.values());
        });
      }
    }

    hydrateMissingGenreShelves().catch(() => {
      // Retain available catalog entries gracefully
    });

    return () => controller.abort();
  }, [isSidebarOpen, trendingAnime, shelfEntries, registerEntries]);

  const handleClose = () => {
    setNotificationsOpen(false);
    setSidebarOpen(false);
  };

  const handleRandomClick = () => {
    const pool =
      trendingAnime.length > 0 ? trendingAnime : Object.values(catalogMap);
    const currentId = location.pathname.startsWith('/anime/')
      ? location.pathname.split('/')[2]
      : undefined;
    const pickedId = pickRandomCatalogId(pool, currentId);
    handleClose();
    if (pickedId) {
      const entry = catalogMap[pickedId];
      navigate(`/anime/${pickedId}`, {
        state: entry ? { anime: entry } : undefined,
      });
    }
  };

  const genreShelves = useMemo(() => {
    const combined = [...trendingAnime, ...shelfEntries];
    return buildNavigationGenreShelves(combined, SHELF_GENRES, 10);
  }, [trendingAnime, shelfEntries]);

  const airingAlerts = useMemo(
    () =>
      trendingAnime
        .filter((a) => a.status === 'RELEASING' || a.badges.includes('New'))
        .slice(0, 4),
    [trendingAnime]
  );

  const isDetailRoute =
    location.pathname.startsWith('/anime/') ||
    location.pathname.startsWith('/title/') ||
    location.pathname.startsWith('/cast/') ||
    location.pathname.startsWith('/person/');

  return (
    <>
      {/* Floating Top-Left Menu Trigger (only visible when menu is closed and not on detail view) */}
      {!isSidebarOpen && !isDetailRoute && (
        <button
          ref={openButtonRef}
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-expanded={false}
          aria-controls="app-navigation-drawer"
          aria-label="Open navigation menu"
          title="Open menu"
          className="liquid-glass fixed top-[max(env(safe-area-inset-top),1rem)] left-[max(env(safe-area-inset-left),1rem)] z-40 flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:top-5 sm:left-5"
        >
          <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      <AnimatePresence>
        {isSidebarOpen && (
          <motion.aside
            id="app-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Full-screen Navigation Menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-50 overflow-y-auto bg-black/90 text-white backdrop-blur-lg"
          >
            <div className="mx-auto flex min-h-full max-w-7xl flex-col pt-[max(env(safe-area-inset-top),0.85rem)] pr-[max(env(safe-area-inset-right),1.25rem)] pb-[max(env(safe-area-inset-bottom),2.5rem)] pl-[max(env(safe-area-inset-left),1.25rem)] sm:px-8 sm:pt-5 sm:pb-12">
              {/* Top Bar: Large 'X' left, Search + Notification Bell & Profile Avatar right (Image 4 1-to-1) */}
              <div className="flex items-center justify-between gap-4 pb-5">
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={handleClose}
                  aria-label="Close navigation menu"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/12 text-white backdrop-blur-md transition-transform hover:scale-105 hover:bg-white/22 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <X className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
                </button>

                <div className="flex items-center gap-2.5">
                  <Link
                    to="/search"
                    onClick={handleClose}
                    aria-label="Go to Search"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/12 text-white backdrop-blur-md transition-colors hover:bg-white/22 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <Search className="h-5 w-5" aria-hidden="true" />
                  </Link>

                  <div
                    ref={notificationsRef}
                    className="relative flex items-center gap-1 rounded-full border border-white/15 bg-white/12 p-1 backdrop-blur-md"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen((prev) => !prev);
                        setHasUnreadNotifications(false);
                      }}
                      aria-expanded={notificationsOpen}
                      aria-label="Notifications and airing updates"
                      className="relative flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                    >
                      <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                      {hasUnreadNotifications && airingAlerts.length > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-[#0A84FF]"
                        />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        setProfileOpen(true);
                      }}
                      aria-label={`Open ${userProfile.name} profile`}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-xs font-bold tracking-tight text-white ring-1 ring-white/25 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                    >
                      {userProfile.name.slice(0, 2).toUpperCase()}
                    </button>

                    <AnimatePresence>
                      {notificationsOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.97 }}
                          transition={{ duration: 0.16 }}
                          className="liquid-glass-surface absolute top-13 right-0 z-50 w-72 overflow-hidden rounded-2xl p-3 shadow-2xl"
                        >
                          <div className="mb-2 flex items-center justify-between px-1">
                            <p className="text-xs font-bold tracking-tight text-white">
                              Airing Now
                            </p>
                            <Link
                              to="/schedule"
                              onClick={handleClose}
                              className="text-xs font-semibold text-[#0A84FF] hover:underline"
                            >
                              Schedule
                            </Link>
                          </div>
                          {airingAlerts.length === 0 ? (
                            <p className="px-1 py-3 text-xs text-white/60">
                              All caught up on current simulcasts.
                            </p>
                          ) : (
                            <div className="divide-y divide-white/10">
                              {airingAlerts.map((item) => (
                                <Link
                                  key={`notif-${item.id}`}
                                  to={`/anime/${item.id}`}
                                  state={{ anime: item }}
                                  onClick={handleClose}
                                  className="flex items-center gap-2.5 rounded-lg px-1 py-2 transition-colors hover:bg-white/10"
                                >
                                  <div className="h-10 w-7 shrink-0 overflow-hidden rounded bg-[#1C1C1E]">
                                    <ArtworkDisplay
                                      imageUrl={item.posterUrl}
                                      alt={item.title}
                                      artTheme={item.artTheme}
                                      variant="poster"
                                      className="h-full w-full object-cover"
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-semibold text-white">
                                      {item.title}
                                    </p>
                                    <p className="truncate text-[11px] text-[#8E8E93]">
                                      {item.genre} · {item.studio}
                                    </p>
                                  </div>
                                </Link>
                              ))}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* Menu Body: Massive Bold Categories + Genres + Horizontal Genre Poster Shelves */}
              <div className="flex-1 lg:grid lg:grid-cols-[290px_1fr] lg:items-start lg:gap-14">
                {/* Main Categories & Genre List */}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="pt-1"
                >
                  <nav aria-label="Main Categories" className="space-y-3">
                    {MENU_PRIMARY_CATEGORIES.map((item) => {
                      if ('isRandom' in item && item.isRandom) {
                        return (
                          <button
                            key={item.to}
                            type="button"
                            onClick={handleRandomClick}
                            className="flex min-h-[44px] w-full items-center gap-2.5 text-left text-[26px] font-extrabold tracking-tight text-white/95 transition-colors hover:text-[#0A84FF] focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:text-[30px]"
                          >
                            <span>{item.label}</span>
                            <Dices className="h-5 w-5 text-white/50" aria-hidden="true" />
                          </button>
                        );
                      }

                      const currentFull = `${location.pathname}${location.search}`;
                      const active =
                        item.to === '/'
                          ? location.pathname === '/'
                          : currentFull === item.to ||
                            (item.to === '/browse' && location.pathname === '/browse' && !location.search);

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={handleClose}
                          className={`flex min-h-[44px] items-center text-[26px] font-extrabold tracking-tight transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:text-[30px] ${
                            active ? 'text-[#0A84FF]' : 'text-white hover:text-[#0A84FF]'
                          }`}
                        >
                          {item.label}
                        </NavLink>
                      );
                    })}
                  </nav>

                  {/* Categories Header & Divider (Image 4 1-to-1) */}
                  <div className="mt-7">
                    <Link
                      to="/category"
                      onClick={handleClose}
                      className="inline-flex min-h-[44px] items-center text-[22px] font-bold tracking-tight text-white transition-colors hover:text-[#0A84FF]"
                    >
                      Categories
                    </Link>
                    <div className="my-2.5 w-60 border-b border-white/15" aria-hidden="true" />
                  </div>

                  {/* Secondary Genre Links */}
                  <nav aria-label="Genre Categories" className="mt-2 space-y-1">
                    {MENU_GENRE_LINKS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={handleClose}
                        className="flex min-h-[44px] items-center text-[18px] font-medium tracking-tight text-white/85 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </nav>

                  {/* Quick Utilities (Settings, Quick Search, Theme) */}
                  <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-white/12 pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        setQuickSearchOpen(true);
                      }}
                      className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Quick Find (⌘K)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        openSettings('account');
                      }}
                      aria-label="Open settings"
                      className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                    >
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleTheme}
                      aria-label={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
                      className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                    >
                      {isLight ? (
                        <>
                          <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Dark</span>
                        </>
                      ) : (
                        <>
                          <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Light</span>
                        </>
                      )}
                    </button>
                  </div>
                </motion.div>

                {/* Horizontal Scrolling Genre Poster Rows underneath Main Categories (Prompt #1 Layout) */}
                <div className="mt-10 space-y-8 lg:mt-2">
                  {genreShelves.map((shelf) => (
                    <section
                      key={shelf.genre}
                      aria-label={`${shelf.genre} posters`}
                    >
                      <Link
                        to={`/browse?genre=${encodeURIComponent(shelf.genre)}`}
                        onClick={handleClose}
                        className="group mb-3 inline-flex min-h-[44px] items-center gap-1 text-lg font-bold tracking-tight text-white transition-colors hover:text-[#0A84FF]"
                      >
                        <span>{shelf.genre}</span>
                        <ChevronRight
                          className="h-5 w-5 text-white/60 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0A84FF]"
                          aria-hidden="true"
                        />
                      </Link>

                      {shelf.items.length === 0 ? (
                        <div className="flex gap-3.5 overflow-x-auto pb-2 scrollbar-hide">
                          {Array.from({ length: 5 }, (_, idx) => (
                            <div
                              key={idx}
                              className="aspect-[2/3] w-[124px] shrink-0 animate-pulse rounded-xl bg-white/10 sm:w-[144px]"
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="scrollbar-hide -mx-1 flex gap-3.5 overflow-x-auto px-1 pb-2">
                          {shelf.items.map((entry) => (
                            <Link
                              key={`${shelf.genre}-${entry.id}`}
                              to={`/anime/${entry.id}`}
                              state={{ anime: entry }}
                              onClick={handleClose}
                              className="group w-[124px] shrink-0 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-[144px]"
                            >
                              <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E] shadow-lg ring-1 ring-white/10 transition-transform duration-300 group-hover:scale-[1.03]">
                                <ArtworkDisplay
                                  imageUrl={entry.posterUrl}
                                  alt={entry.title}
                                  title={entry.posterUrl ? undefined : entry.title}
                                  artTheme={entry.artTheme}
                                  variant="poster"
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <p className="mt-1.5 truncate text-[13px] font-semibold tracking-tight text-white/90 group-hover:text-white">
                                {entry.title}
                              </p>
                            </Link>
                          ))}
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
