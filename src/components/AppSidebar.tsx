import { useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home,
  Compass,
  Library,
  Dices,
  CalendarDays,
  User,
  Bell,
  Search,
  PanelLeftOpen,
  X,
  Sun,
  Moon,
  Settings,
  Tv,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { pickRandomCatalogId } from '../utils/catalog';

const PRIMARY_LINKS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/discover', label: 'Discover', icon: Compass },
  { to: '/browse', label: 'Browse', icon: Library },
  { to: '/schedule', label: 'Schedule', icon: CalendarDays },
  { to: '/random', label: 'Random', icon: Dices, isRandom: true },
  { to: '/my', label: 'My Library', icon: User },
];

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const {
    trendingAnime,
    catalogMap,
    isSidebarOpen,
    setSidebarOpen,
    unreadNotificationsCount,
    setNotificationsOpen,
    setQuickSearchOpen,
    openSettings,
    setProfileOpen,
    userProfile,
    settings,
    toggleTheme,
  } = useAppState();

  const isLight = settings.theme === 'light';

  // Close sidebar on Escape key
  useEffect(() => {
    if (!isSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        openButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSidebarOpen, setSidebarOpen]);

  // Move focus to close button when sidebar opens
  useEffect(() => {
    if (isSidebarOpen) {
      const timer = window.setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }
  }, [isSidebarOpen]);

  const handleClose = () => {
    setSidebarOpen(false);
  };

  const handleRandomClick = () => {
    const pool =
      trendingAnime.length > 0 ? trendingAnime : Object.values(catalogMap);
    const currentId = location.pathname.startsWith('/anime/')
      ? location.pathname.split('/')[2]
      : undefined;
    const pickedId = pickRandomCatalogId(pool, currentId);
    setSidebarOpen(false);
    if (pickedId) {
      const entry = catalogMap[pickedId];
      navigate(`/anime/${pickedId}`, {
        state: entry ? { anime: entry } : undefined,
      });
    }
  };

  return (
    <>
      {/* Floating Top-Left Sidebar Toggle (only visible when sidebar is closed) */}
      {!isSidebarOpen && (
        <button
          ref={openButtonRef}
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-expanded={false}
          aria-controls="app-navigation-drawer"
          aria-label="Open navigation sidebar"
          title="Open menu"
          className="liquid-glass fixed top-4 left-4 z-40 flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:top-5 sm:left-5"
        >
          <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      <AnimatePresence>
        {isSidebarOpen && (
          <>
            {/* Backdrop Scrim */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={handleClose}
              aria-hidden="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            />

            {/* Closable Liquid Glass Sidebar Drawer */}
            <motion.aside
              id="app-navigation-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation Sidebar"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`fixed top-0 bottom-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col justify-between overflow-y-auto border-r p-4 shadow-2xl backdrop-blur-2xl ${
                isLight
                  ? 'border-black/10 bg-white/92 text-gray-900'
                  : 'border-white/12 bg-[#09090B]/92 text-white'
              }`}
            >
              <div>
                {/* Header: Brand + Close Button */}
                <div className="flex items-center justify-between gap-2 pb-4">
                  <NavLink
                    to="/"
                    onClick={handleClose}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1.5 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                    aria-label="Apple TV Anime Home"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-white shadow-md">
                      <Tv className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="leading-none">
                      <span className="block whitespace-nowrap text-sm font-bold tracking-tight">
                        Apple TV
                      </span>
                      <span
                        className={`block whitespace-nowrap text-[11px] font-medium ${
                          isLight ? 'text-gray-500' : 'text-gray-400'
                        }`}
                      >
                        Anime Club
                      </span>
                    </div>
                  </NavLink>

                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={handleClose}
                    aria-label="Close navigation sidebar"
                    title="Close sidebar"
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                      isLight
                        ? 'text-gray-600 hover:bg-black/5 hover:text-black'
                        : 'text-gray-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>

                {/* Quick Search Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    setQuickSearchOpen(true);
                  }}
                  aria-label="Quick Search (Cmd+K)"
                  className={`mb-4 flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                    isLight
                      ? 'border-black/10 bg-black/[0.04] text-gray-600 hover:bg-black/8 hover:text-black'
                      : 'border-white/10 bg-white/[0.05] text-gray-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Search anime</span>
                  </span>
                  <kbd
                    className={`text-[11px] font-semibold ${
                      isLight ? 'text-gray-400' : 'text-gray-500'
                    }`}
                  >
                    ⌘K
                  </kbd>
                </button>

                {/* Primary Navigation Links */}
                <nav aria-label="Primary Navigation" className="space-y-1">
                  {PRIMARY_LINKS.map(({ to, label, icon: Icon, isRandom }) => {
                    if (isRandom) {
                      return (
                        <button
                          key={to}
                          type="button"
                          onClick={handleRandomClick}
                          className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                            isLight
                              ? 'text-gray-700 hover:bg-black/5 hover:text-black'
                              : 'text-gray-300 hover:bg-white/8 hover:text-white'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      );
                    }

                    const active =
                      to === '/'
                        ? location.pathname === '/'
                        : to === '/browse'
                          ? location.pathname === '/browse' ||
                            location.pathname === '/search' ||
                            location.pathname === '/tv' ||
                            location.pathname === '/movies'
                          : to === '/my'
                            ? location.pathname === '/my' ||
                              location.pathname === '/library'
                            : location.pathname.startsWith(to);

                    return (
                      <NavLink
                        key={to}
                        to={to}
                        onClick={handleClose}
                        className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                          active
                            ? isLight
                              ? 'bg-black/10 font-semibold text-black'
                              : 'bg-white/12 font-semibold text-white'
                            : isLight
                              ? 'text-gray-600 hover:bg-black/5 hover:text-black'
                              : 'text-gray-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${active ? 'text-[#0A84FF]' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </NavLink>
                    );
                  })}
                </nav>
              </div>

              {/* Bottom Tools & Account Section */}
              <div
                className={`mt-6 space-y-1 border-t pt-4 ${
                  isLight ? 'border-black/10' : 'border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    setNotificationsOpen(true);
                  }}
                  aria-label="Open notifications"
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                    isLight
                      ? 'text-gray-700 hover:bg-black/5 hover:text-black'
                      : 'text-gray-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Notifications</span>
                  </span>
                  {unreadNotificationsCount > 0 && (
                    <span className="text-xs font-bold text-[#0A84FF] tabular-nums">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={
                    isLight ? 'Switch to dark theme' : 'Switch to light theme'
                  }
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                    isLight
                      ? 'text-gray-700 hover:bg-black/5 hover:text-black'
                      : 'text-gray-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {isLight ? (
                    <>
                      <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Dark Mode</span>
                    </>
                  ) : (
                    <>
                      <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Light Mode</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    openSettings('account');
                  }}
                  aria-label="Open settings"
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                    isLight
                      ? 'text-gray-700 hover:bg-black/5 hover:text-black'
                      : 'text-gray-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Settings</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    setProfileOpen(true);
                  }}
                  aria-label="Open account profile"
                  className={`mt-1 flex min-h-[48px] w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                    isLight ? 'hover:bg-black/5' : 'hover:bg-white/8'
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-xs font-bold text-white">
                    {userProfile.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {userProfile.name}
                    </span>
                    <span
                      className={`block truncate text-xs ${
                        isLight ? 'text-gray-500' : 'text-gray-400'
                      }`}
                    >
                      {userProfile.tier}
                    </span>
                  </span>
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
