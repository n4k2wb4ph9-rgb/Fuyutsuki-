import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  Bookmark,
  CalendarDays,
  ChevronDown,
  Compass,
  Grid2x2,
  Home,
  Info,
  Menu,
  MoreHorizontal,
  Play,
  Search,
  Settings,
  Trash2,
  User,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { clampProgress, type WatchHistoryRecord } from '../utils/catalog';
import { AnimeTitleText, useAnimeTitleResolver } from './AnimeTitleText';
import { FuyutsukiMark } from './FuyutsukiMark';
import {
  NotificationsOverlay,
  type NotificationItem,
} from './NotificationsOverlay';

const READ_NOTIFICATIONS_STORAGE_KEY = 'fuyutsuki_read_notifications_v1';

function readStoredNotificationIds(): string[] {
  try {
    const raw = localStorage.getItem(READ_NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeStoredNotificationIds(ids: string[]): void {
  try {
    localStorage.setItem(READ_NOTIFICATIONS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

const PRIMARY_NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, exact: true },
  { to: '/discover', label: 'Discover', icon: Compass, exact: false },
  { to: '/browse', label: 'New releases', icon: Grid2x2, exact: false },
  { to: '/schedule', label: 'Schedule', icon: CalendarDays, exact: false },
  { to: '/my', label: 'My Fuyutsuki', icon: Bookmark, exact: false, hasDot: true },
] as const;

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const openButtonRef = useRef<HTMLButtonElement>(null);

  const {
    trendingAnime,
    catalogMap,
    watchHistory,
    watchedEpisodes,
    libraryIds,
    followingIds,
    isSidebarOpen,
    setSidebarOpen,
    openSettings,
    setProfileOpen,
    openPlayer,
    removeHistoryItem,
    userProfile,
    isAuthenticated,
    requestAuth,
  } = useAppState();

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() =>
    readStoredNotificationIds()
  );
  const [continueOpen, setContinueOpen] = useState(true);
  const [drawerMenuKey, setDrawerMenuKey] = useState<string | null>(null);

  const isDetailRoute =
    location.pathname.startsWith('/search') ||
    location.pathname.startsWith('/anime/') ||
    location.pathname.startsWith('/title/') ||
    location.pathname.startsWith('/cast/') ||
    location.pathname.startsWith('/person/') ||
    location.pathname.startsWith('/genre/') ||
    location.pathname.startsWith('/watch/') ||
    location.pathname.startsWith('/library/') ||
    location.pathname.startsWith('/profile') ||
    location.pathname.startsWith('/settings') ||
    location.pathname.startsWith('/continue-watching');

  // Close drawer / popovers on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (drawerMenuKey) {
        setDrawerMenuKey(null);
        return;
      }
      if (notificationsOpen) {
        setNotificationsOpen(false);
        return;
      }
      if (isSidebarOpen) {
        setSidebarOpen(false);
        openButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSidebarOpen, notificationsOpen, drawerMenuKey, setSidebarOpen]);

  // Reset sub-menus when drawer closes & lock body scroll
  useEffect(() => {
    if (isSidebarOpen) {
      document.body.style.overflow = 'hidden';
      setNotificationsOpen(false);
    } else {
      document.body.style.overflow = '';
      setDrawerMenuKey(null);
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isSidebarOpen]);

  useEffect(() => {
    writeStoredNotificationIds(readNotificationIds);
  }, [readNotificationIds]);

  useEffect(() => {
    const syncReadIds = () => setReadNotificationIds(readStoredNotificationIds());
    window.addEventListener('fuyutsuki-notifications-updated', syncReadIds);
    return () => window.removeEventListener('fuyutsuki-notifications-updated', syncReadIds);
  }, []);

  const handleClose = () => {
    setNotificationsOpen(false);
    setDrawerMenuKey(null);
    setSidebarOpen(false);
  };

  // Real episode notifications derived strictly from airing shows the user follows or saved
  const notificationItems = useMemo<NotificationItem[]>(() => {
    const trackedIds = Array.from(new Set([...followingIds, ...libraryIds]));
    if (trackedIds.length === 0) return [];
    const items: NotificationItem[] = [];
    const seen = new Set<string>();
    for (const id of trackedIds) {
      if (seen.has(id)) continue;
      const entry =
        catalogMap[id] || trendingAnime.find((a) => a.id === id);
      if (!entry || entry.status !== 'RELEASING') continue;
      seen.add(id);
      items.push({
        id: `episode-airing-${entry.id}`,
        category: 'Episodes',
        title: entry.title,
        subtitle: entry.genre
          ? `${entry.genre} · Currently airing`
          : 'Currently airing',
        timestamp: 'Airing',
        anime: entry,
        targetPath: `/anime/${entry.id}`,
      });
    }
    return items;
  }, [followingIds, libraryIds, catalogMap, trendingAnime]);

  const readNotificationSet = useMemo(
    () => new Set(readNotificationIds),
    [readNotificationIds]
  );

  const hasUnreadNotifications = useMemo(
    () => notificationItems.some((item) => !readNotificationSet.has(item.id)),
    [notificationItems, readNotificationSet]
  );

  const handleMarkAllNotificationsRead = () => {
    setReadNotificationIds((prev) => {
      const next = new Set(prev);
      for (const item of notificationItems) {
        next.add(item.id);
      }
      return Array.from(next);
    });
  };

  const handleMarkOneNotificationRead = (id: string) => {
    setReadNotificationIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  // Compact continue watching list for sidebar drawer
  const drawerContinueItems = useMemo(() => {
    if (!isAuthenticated) return [];

    if (watchHistory.length > 0) {
      const seenAnime = new Set<string>();
      const unique: WatchHistoryRecord[] = [];
      for (const rec of [...watchHistory].sort(
        (a, b) => (b.watchedAt || 0) - (a.watchedAt || 0)
      )) {
        if (!rec.animeId || seenAnime.has(rec.animeId)) continue;
        seenAnime.add(rec.animeId);
        unique.push(rec);
        if (unique.length >= 5) break;
      }

      return unique.map((rec) => {
        const entry =
          catalogMap[rec.animeId] ||
          trendingAnime.find((a) => a.id === rec.animeId);
        const epNumber = rec.episodeNumber ?? rec.episode ?? 1;
        const pct =
          typeof rec.currentTime === 'number' &&
          typeof rec.duration === 'number' &&
          rec.duration > 0
            ? Math.max(4, clampProgress((rec.currentTime / rec.duration) * 100))
            : Math.max(4, clampProgress(rec.progress));

        return {
          key: `dr-${rec.animeId}-${rec.season}-${epNumber}`,
          animeId: rec.animeId,
          season: rec.season || 1,
          episodeNumber: epNumber,
          resumeTime: rec.currentTime,
          title: entry ? getAnimeTitle(entry) : rec.title || `Anime #${rec.animeId}`,
          progressPct: pct,
          isHistoryRecord: true,
          entry,
        };
      });
    }

    const fallback = [
      ...libraryIds.map((id) => catalogMap[id]).filter(Boolean),
      ...trendingAnime.filter((a) => !libraryIds.includes(a.id)),
    ].slice(0, 4);

    return fallback.map((entry) => ({
      key: `dr-seed-${entry.id}`,
      animeId: entry.id,
      season: 1,
      episodeNumber: 1,
      resumeTime: undefined,
      title: getAnimeTitle(entry),
      progressPct: 0,
      isHistoryRecord: false,
      entry,
    }));
  }, [isAuthenticated, watchHistory, catalogMap, trendingAnime, libraryIds, getAnimeTitle]);

  const totalWatchedCount = useMemo(() => {
    return Object.values(watchedEpisodes || {}).filter(Boolean).length;
  }, [watchedEpisodes]);

  const userLevel = Math.max(1, 1 + Math.floor(totalWatchedCount / 10));
  const userInitials = useMemo(() => {
    const raw = (userProfile?.name || 'Guest').trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return raw.slice(0, 2).toUpperCase() || 'FY';
  }, [userProfile?.name]);

  return (
    <>
      {/* Sticky Top App Bar (~56px, dark translucent, subtle bottom border) */}
      {!isDetailRoute && (
        <header className="sticky top-0 z-40 h-14 border-b border-white/10 bg-[#0A0A0A]/85 backdrop-blur-xl supports-[padding:max(0px)]:pt-[env(safe-area-inset-top)] supports-[padding:max(0px)]:h-[calc(3.5rem+env(safe-area-inset-top))]">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-3 sm:px-6">
            {/* Left: Menu toggle + Search */}
            <div className="flex items-center gap-1.5">
              <button
                ref={openButtonRef}
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-expanded={isSidebarOpen}
                aria-controls="app-navigation-drawer"
                aria-label="Open navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-[#111111] text-white transition-colors hover:bg-white/10 active:scale-95 focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>

              <Link
                to="/search"
                aria-label="Search anime"
                className="flex h-10 w-10 items-center justify-center rounded-full text-gray-300 transition-colors hover:bg-white/10 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <Search className="h-[18px] w-[18px]" aria-hidden="true" />
              </Link>
            </div>

            {/* Center: Fuyutsuki Brand Emblem */}
            <Link
              to="/"
              aria-label="Fuyutsuki home"
              className="flex h-10 items-center justify-center gap-2 rounded-full px-3 text-white transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <FuyutsukiMark className="h-6 w-6 text-white" />
              <span className="hidden text-sm font-bold tracking-tight sm:inline">
                Fuyutsuki
              </span>
            </Link>

            {/* Right: Notifications bell (with unread white dot) + Settings gear */}
            <div className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-expanded={notificationsOpen}
                aria-label="Notifications and airing updates"
                className="relative flex h-10 w-10 items-center justify-center rounded-full text-gray-300 transition-colors hover:bg-white/10 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                {hasUnreadNotifications && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 h-2 w-2 rounded-full bg-white ring-2 ring-[#0A0A0A]"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => openSettings()}
                aria-label="Open settings"
                className="flex h-10 w-10 items-center justify-center rounded-full text-gray-300 transition-colors hover:bg-white/10 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>
      )}

      <NotificationsOverlay
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        items={notificationItems}
        readIds={readNotificationIds}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onMarkOneRead={handleMarkOneNotificationRead}
      />

      {/* Slide-in Left Sidebar Drawer */}
      <AnimatePresence>
        {isSidebarOpen && (
          <div className="fixed inset-0 z-50 flex">
            {/* Backdrop Dim */}
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={handleClose}
              className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            />

            {/* Drawer Panel */}
            <motion.aside
              id="app-navigation-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Fuyutsuki navigation drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 320, mass: 0.85 }}
              className="relative z-10 flex h-full w-[82%] max-w-[340px] flex-col border-r border-white/10 bg-[#0A0A0A] text-white shadow-2xl"
            >
              {/* Top Row: Fuyutsuki Emblem + Wordmark left, Search icon right */}
              <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-4">
                <Link
                  to="/"
                  onClick={handleClose}
                  className="flex items-center gap-2.5 text-white focus-visible:outline-2 focus-visible:outline-white/70"
                >
                  <FuyutsukiMark className="h-6 w-6 text-white" />
                  <span className="text-lg font-bold tracking-tight">Fuyutsuki</span>
                </Link>

                <Link
                  to="/search"
                  onClick={handleClose}
                  aria-label="Search Fuyutsuki"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-gray-300 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
                >
                  <Search className="h-[18px] w-[18px]" aria-hidden="true" />
                </Link>
              </div>

              {/* Scrollable Body */}
              <div className="liquid-glass-scrollbar flex-1 overflow-y-auto px-3 pb-4">
                {/* Primary Nav Items */}
                <nav aria-label="Primary navigation" className="space-y-1">
                  {PRIMARY_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = item.exact
                      ? location.pathname === item.to
                      : location.pathname.startsWith(item.to);
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={(e) => {
                          if (!isAuthenticated && item.to === '/my') {
                            e.preventDefault();
                            handleClose();
                            requestAuth('/my');
                            return;
                          }
                          handleClose();
                        }}
                        className={`flex min-h-[44px] items-center justify-between rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors active:scale-[0.99] ${
                          active
                            ? 'bg-white/10 font-semibold text-white'
                            : 'text-gray-400 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon
                            className={`h-[19px] w-[19px] shrink-0 ${
                              active ? 'text-white' : 'text-gray-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </span>
                        {'hasDot' in item && item.hasDot && hasUnreadNotifications && (
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full bg-white"
                          />
                        )}
                      </NavLink>
                    );
                  })}
                </nav>

                {/* Collapsible Continue Watching Section */}
                <div className="mt-6 border-t border-white/10 pt-4">
                  <div className="flex items-center justify-between px-2">
                    <button
                      type="button"
                      onClick={() => setContinueOpen((prev) => !prev)}
                      aria-expanded={continueOpen}
                      className="flex min-h-[36px] items-center gap-2 text-xs font-semibold tracking-tight text-gray-400 transition-colors hover:text-white"
                    >
                      <span>Continue watching</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          continueOpen ? 'rotate-0' : '-rotate-90'
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        navigate('/continue-watching');
                      }}
                      aria-label="Open full continue watching list"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {continueOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        {!isAuthenticated ? (
                          <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                            <p className="text-xs text-gray-400">
                              Sign in to resume watched episodes.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                handleClose();
                                requestAuth('/');
                              }}
                              className="mt-2.5 min-h-[36px] w-full rounded-full bg-white text-xs font-semibold text-black transition-colors hover:bg-gray-200"
                            >
                              Sign in
                            </button>
                          </div>
                        ) : drawerContinueItems.length === 0 ? (
                          <p className="px-2 py-3 text-xs text-gray-500">
                            No episodes in progress yet.
                          </p>
                        ) : (
                          <ul className="mt-1 space-y-0.5">
                            {drawerContinueItems.map((item) => {
                              const isMenuOpen = drawerMenuKey === item.key;
                              return (
                                <li key={item.key} className="relative">
                                  <div className="flex items-center gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-white/[0.06]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleClose();
                                        openPlayer(
                                          item.animeId,
                                          item.season,
                                          item.episodeNumber,
                                          item.resumeTime
                                        );
                                      }}
                                      className="min-w-0 flex-1 text-left"
                                    >
                                      <p className="truncate text-[13px] font-medium text-white">
                                        {item.entry ? (
                                          <AnimeTitleText anime={item.entry} />
                                        ) : (
                                          item.title
                                        )}
                                      </p>
                                      <div className="mt-1 flex items-center gap-2">
                                        <span className="shrink-0 text-[11px] text-gray-400 tabular-nums">
                                          Ep {item.episodeNumber}
                                        </span>
                                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
                                          <div
                                            className="h-full rounded-full bg-white"
                                            style={{
                                              width: `${item.progressPct > 0 ? item.progressPct : 6}%`,
                                            }}
                                          />
                                        </div>
                                      </div>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDrawerMenuKey((prev) =>
                                          prev === item.key ? null : item.key
                                        )
                                      }
                                      aria-label={`Options for ${item.title}`}
                                      aria-expanded={isMenuOpen}
                                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
                                    >
                                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                  </div>

                                  <AnimatePresence>
                                    {isMenuOpen && (
                                      <motion.div
                                        initial={{ opacity: 0, y: -4, scale: 0.96 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: -4, scale: 0.96 }}
                                        transition={{ duration: 0.12 }}
                                        className="absolute right-2 bottom-10 z-20 w-44 overflow-hidden rounded-xl border border-white/12 bg-[#0A0A0A] p-1 shadow-2xl"
                                      >
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleClose();
                                            openPlayer(
                                              item.animeId,
                                              item.season,
                                              item.episodeNumber,
                                              item.resumeTime
                                            );
                                          }}
                                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                                        >
                                          <Play className="h-3.5 w-3.5 fill-current" />
                                          <span>Resume</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleClose();
                                            navigate(`/anime/${item.animeId}`, {
                                              state: item.entry ? { anime: item.entry } : undefined,
                                            });
                                          }}
                                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                                        >
                                          <Info className="h-3.5 w-3.5" />
                                          <span>Details</span>
                                        </button>
                                        {item.isHistoryRecord && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setDrawerMenuKey(null);
                                              removeHistoryItem(
                                                item.animeId,
                                                item.season,
                                                item.episodeNumber
                                              );
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-rose-400 hover:bg-white/10"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            <span>Remove</span>
                                          </button>
                                        )}
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Bottom Pinned Profile Footer */}
              <div className="border-t border-white/10 px-3 pt-3 pb-[max(env(safe-area-inset-bottom),0.875rem)]">
                <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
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
                    className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-white/70"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#1F1F23] text-xs font-bold text-white">
                      {isAuthenticated && userProfile.avatarUrl ? (
                        <img
                          src={userProfile.avatarUrl}
                          alt={userProfile.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : isAuthenticated ? (
                        userInitials
                      ) : (
                        <User className="h-4 w-4 text-gray-300" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">
                        {isAuthenticated ? userProfile.name : 'Guest'}
                      </p>
                      <p className="truncate text-xs text-gray-400 tabular-nums">
                        {isAuthenticated ? `Level ${userLevel}` : 'Tap to sign in'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      openSettings();
                    }}
                    aria-label="Open settings"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
                  >
                    <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
