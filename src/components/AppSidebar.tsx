import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  Dices,
  Moon,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { pickRandomCatalogId } from '../utils/catalog';
import { ArtworkDisplay } from './ArtworkDisplay';
import { AnimeTitleText } from './AnimeTitleText';

const MENU_PRIMARY_CATEGORIES = [
  { to: '/', label: 'Home' },
  { to: '/tv', label: 'Series' },
  { to: '/movies', label: 'Movies' },
  { to: '/my', label: 'My Library' },
  { to: '/profile', label: 'Profile' },
  { to: '/random', label: 'Random', isRandom: true },
] as const;

const MENU_GENRE_LINKS = [
  { to: '/genre/action', label: 'Action' },
  { to: '/genre/romance', label: 'Romance' },
  { to: '/genre/fantasy', label: 'Fantasy' },
  { to: '/genre/shonen', label: 'Shonen' },
  { to: '/genre/isekai', label: 'Isekai' },
] as const;

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const {
    trendingAnime,
    catalogMap,
    libraryIds,
    isSidebarOpen,
    setSidebarOpen,
    setQuickSearchOpen,
    openSettings,
    setProfileOpen,
    userProfile,
    isAuthenticated,
    requestAuth,
    settings,
    effectiveTheme,
    toggleTheme,
  } = useAppState();

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true);

  const isLight = effectiveTheme === 'light';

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

  const airingAlerts = useMemo(
    () =>
      trendingAnime
        .filter((a) => a.status === 'RELEASING' || a.badges.includes('New'))
        .slice(0, 4),
    [trendingAnime]
  );

  const scheduledUpcoming = useMemo(
    () => libraryIds.map((id) => catalogMap[id]).filter((entry) => Boolean(entry?.isUpcoming)),
    [libraryIds, catalogMap],
  );
  const notificationEntries = useMemo(() => {
    const scheduledIds = new Set(scheduledUpcoming.map((entry) => entry.id));
    return [
      ...scheduledUpcoming,
      ...airingAlerts.filter((entry) => !scheduledIds.has(entry.id)),
    ].slice(0, 6);
  }, [airingAlerts, scheduledUpcoming]);

  useEffect(() => {
    if (scheduledUpcoming.length > 0) setHasUnreadNotifications(true);
  }, [scheduledUpcoming.length]);

  const isDetailRoute =
    location.pathname === '/' ||
    location.pathname.startsWith('/anime/') ||
    location.pathname.startsWith('/title/') ||
    location.pathname.startsWith('/cast/') ||
    location.pathname.startsWith('/person/') ||
    location.pathname.startsWith('/genre/') ||
    location.pathname.startsWith('/library/') ||
    location.pathname.startsWith('/profile') ||
    location.pathname.startsWith('/settings') ||
    location.pathname.startsWith('/continue-watching');

  // Lock body scroll while sidebar menu is open
  useEffect(() => {
    if (isSidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isSidebarOpen]);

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
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', damping: 30, stiffness: 320, mass: 0.7 }}
            className="fixed inset-0 z-50 h-screen w-screen overflow-y-auto bg-black/92 text-white"
          >
            <div className="mx-auto flex min-h-full max-w-7xl flex-col pt-[max(env(safe-area-inset-top),1rem)] pr-[max(env(safe-area-inset-right),1.5rem)] pb-[max(env(safe-area-inset-bottom),3rem)] pl-[max(env(safe-area-inset-left),1.5rem)] sm:px-10 sm:pt-6 sm:pb-16">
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
                      {hasUnreadNotifications && notificationEntries.length > 0 && (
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
                        if (!isAuthenticated) {
                          requestAuth('/profile');
                        } else {
                          setProfileOpen(true);
                        }
                      }}
                      aria-label={
                        isAuthenticated
                          ? `Open ${userProfile.name} profile`
                          : 'Sign in to Fuyu'
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-xs font-bold tracking-tight text-white ring-1 ring-white/25 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                    >
                      {isAuthenticated
                        ? userProfile.name.slice(0, 2).toUpperCase()
                        : 'IN'}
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
                              Airing & scheduled
                            </p>
                            <Link
                              to="/schedule"
                              onClick={handleClose}
                              className="text-xs font-semibold text-[#0A84FF] hover:underline"
                            >
                              Schedule
                            </Link>
                          </div>
                          {notificationEntries.length === 0 ? (
                            <p className="px-1 py-3 text-xs text-white/60">
                              All caught up on current simulcasts.
                            </p>
                          ) : (
                            <div className="divide-y divide-white/10">
                              {notificationEntries.map((item) => (
                                <Link
                                  key={`notif-${item.id}`}
                                  to={`/anime/${item.id}`}
                                  state={{ anime: item }}
                                  onClick={handleClose}
                                  className="flex items-center gap-2.5 rounded-lg px-1 py-2 transition-colors hover:bg-white/10"
                                >
                                  <div className="aspect-[2/3] h-10 shrink-0 overflow-hidden rounded bg-[#1C1C1E]">
                                    <ArtworkDisplay
                                      imageUrl={item.posterUrl}
                                      alt={item.title}
                                      anime={item}
                                      artTheme={item.artTheme}
                                      variant="poster"
                                      className="h-full w-full object-cover"
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-semibold text-white">
                                      <AnimeTitleText anime={item} />
                                    </p>
                                    <p className="truncate text-[11px] text-[#8E8E93]">
                                      {item.isUpcoming
                                        ? `Coming soon · ${item.upcoming?.releaseDateLabel || 'Release date TBA'}`
                                        : `${item.genre} · ${item.studio}`}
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

              {/* Menu Body: Main Navigation Categories + Genres + Quick Utilities */}
              <div className="flex-1 max-w-md">
                {/* Main Categories & Genre List */}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="pt-1"
                >
                  <nav aria-label="Main Categories" className="space-y-2">
                    {MENU_PRIMARY_CATEGORIES.map((item) => {
                      if ('isRandom' in item && item.isRandom) {
                        return (
                          <button
                            key={item.to}
                            type="button"
                            onClick={handleRandomClick}
                            className="flex min-h-[44px] w-full items-center gap-2.5 text-left text-[26px] font-extrabold tracking-tight text-white/95 transition-transform hover:text-[#0A84FF] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:text-[30px]"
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
                          : currentFull === item.to || location.pathname.startsWith(item.to);

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={(e) => {
                            if (
                              !isAuthenticated &&
                              (item.to === '/my' || item.to === '/profile')
                            ) {
                              e.preventDefault();
                              handleClose();
                              requestAuth(item.to);
                              return;
                            }
                            handleClose();
                          }}
                          className={`flex min-h-[44px] items-center text-[26px] font-extrabold tracking-tight transition-transform focus-visible:outline-2 focus-visible:outline-[#0A84FF] active:scale-95 sm:text-[30px] ${
                            active ? 'text-[#0A84FF]' : 'text-white hover:text-[#0A84FF]'
                          }`}
                        >
                          {item.label}
                        </NavLink>
                      );
                    })}
                  </nav>

                  {/* Categories Header & Divider (Image 4 1-to-1) */}
                  <div className="mt-5">
                    <Link
                      to="/browse"
                      onClick={handleClose}
                      className="inline-flex min-h-[40px] items-center text-[21px] font-bold tracking-tight text-white transition-colors hover:text-[#0A84FF]"
                    >
                      Categories
                    </Link>
                    <div className="my-2 w-60 border-b border-white/15" aria-hidden="true" />
                  </div>

                  {/* Secondary Genre Links */}
                  <nav aria-label="Genre Categories" className="mt-1.5 space-y-0.5">
                    {MENU_GENRE_LINKS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={handleClose}
                        className="flex min-h-[42px] items-center text-[17px] font-medium tracking-tight text-white/85 transition-transform hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </nav>

                  {/* Quick Utilities (Settings, Quick Search, Theme) */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/12 pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        setQuickSearchOpen(true);
                      }}
                      className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition-transform hover:bg-white/20 active:scale-95"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Quick Find (⌘K)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        openSettings();
                      }}
                      aria-label="Open settings"
                      className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition-transform hover:bg-white/20 active:scale-95"
                    >
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleTheme}
                      aria-label={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
                      className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition-transform hover:bg-white/20 active:scale-95"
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
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
