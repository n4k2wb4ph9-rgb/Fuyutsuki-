import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { ANIME_CATALOG, ALL_ANIME_LIST, type AnimeEntry } from '../data/mockData';
import {
  SEED_NOTIFICATIONS,
  type AppNotificationItem,
} from '../data/communitySeed';
import { fetchTrendingAnime } from '../api/anilist';
import {
  CONTINUE_WATCHING_STORAGE_KEY,
  filterHeroBannerItems,
  normalizeWatchHistoryList,
  removeWatchHistoryEntry,
  setAnimeWatchStatus,
  toggleLibraryId,
  upsertWatchHistory,
  type WatchHistoryRecord,
  type WatchStatus,
  WATCH_STATUS_LABELS,
} from '../utils/catalog';

interface PlayerSession {
  animeId: string;
  season: number;
  episodeNumber: number;
}

export type SettingsTab = 'account' | 'appearance' | 'playback' | 'preferences';

export interface AppSettingsState {
  theme: 'dark' | 'light';
  compactCards: boolean;
  defaultAudio: 'SUB' | 'DUB';
  autoplayNext: boolean;
  autoSkipIntro: boolean;
  subtitlesEnabled: boolean;
  blurSpoilers: boolean;
  defaultLanding: '/' | '/discover' | '/browse' | '/schedule';
  matureFilter: boolean;
}

export interface UserProfileState {
  name: string;
  handle: string;
  tier: 'Free' | 'Apple One' | 'Premium';
  signedIn: boolean;
}

interface AppStateContextValue {
  trendingAnime: AnimeEntry[];
  heroAnime: AnimeEntry[];
  isLoadingTrending: boolean;
  isLiveAniList: boolean;
  catalogMap: Record<string, AnimeEntry>;
  registerEntries: (entries: AnimeEntry[]) => void;
  getAnimeById: (id?: string) => AnimeEntry;
  libraryIds: string[];
  toggleLibrary: (animeId: string, title?: string) => void;
  isInLibrary: (animeId: string) => boolean;
  watchStatusMap: Record<string, WatchStatus>;
  setWatchStatus: (animeId: string, status: WatchStatus | null, title?: string) => void;
  getWatchStatus: (animeId: string) => WatchStatus | undefined;
  favoriteIds: string[];
  toggleFavorite: (animeId: string, title?: string) => void;
  isFavorite: (animeId: string) => boolean;
  followingIds: string[];
  toggleFollow: (animeId: string, title?: string) => void;
  isFollowing: (animeId: string) => boolean;
  watchHistory: WatchHistoryRecord[];
  recordWatchHistory: (entry: Omit<WatchHistoryRecord, 'watchedAt'>) => void;
  removeHistoryItem: (animeId: string, season: number, episodeNumber: number) => void;
  clearWatchHistory: () => void;
  watchedEpisodes: Record<string, boolean>;
  toggleEpisodeWatched: (animeId: string, season: number, episodeNumber: number) => void;
  isEpisodeWatched: (animeId: string, season: number, episodeNumber: number) => boolean;
  notifications: AppNotificationItem[];
  unreadNotificationsCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  userProfile: UserProfileState;
  signInUser: (name: string) => void;
  signOutUser: () => void;
  settings: AppSettingsState;
  updateSettings: (partial: Partial<AppSettingsState>) => void;
  toggleTheme: () => void;
  isSidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  settingsTab: SettingsTab;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
  isNotificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  isQuickSearchOpen: boolean;
  setQuickSearchOpen: (open: boolean) => void;
  isHeroMuted: boolean;
  toggleHeroMute: () => void;
  activePlayer: PlayerSession | null;
  openPlayer: (
    animeId: string,
    season?: number,
    episodeNumber?: number,
    resumeSeconds?: number
  ) => void;
  closePlayer: () => void;
  isProfileOpen: boolean;
  setProfileOpen: (open: boolean) => void;
  offerAccepted: boolean;
  acceptOffer: () => void;
  toastMessage: string | null;
  showToast: (message: string) => void;
}

const STORAGE_KEYS = {
  library: 'appletv_anime_library_v2',
  watched: 'appletv_anime_watched_v2',
  watchStatus: 'anikura_watch_status_v1',
  favorites: 'anikura_favorites_v1',
  following: 'anikura_following_v1',
  history: CONTINUE_WATCHING_STORAGE_KEY,
  notifications: 'anikura_notifications_v1',
  settings: 'anikura_settings_v1',
  profile: 'anikura_profile_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // Ignore storage errors
  }
  return fallback;
}

function writeStorage<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

const DEFAULT_SETTINGS: AppSettingsState = {
  theme: 'dark',
  compactCards: false,
  defaultAudio: 'SUB',
  autoplayNext: true,
  autoSkipIntro: true,
  subtitlesEnabled: true,
  blurSpoilers: true,
  defaultLanding: '/',
  matureFilter: false,
};

const DEFAULT_PROFILE: UserProfileState = {
  name: 'GG',
  handle: 'gg_member',
  tier: 'Apple One',
  signedIn: true,
};

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();

  const [trendingAnime, setTrendingAnime] = useState<AnimeEntry[]>(ALL_ANIME_LIST);
  const [isLoadingTrending, setIsLoadingTrending] = useState<boolean>(true);
  const [isLiveAniList, setIsLiveAniList] = useState<boolean>(false);
  const [catalogMap, setCatalogMap] = useState<Record<string, AnimeEntry>>(ANIME_CATALOG);

  const [libraryIds, setLibraryIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.library, ['solo-leveling', 'frieren'])
  );
  const [watchStatusMap, setWatchStatusMap] = useState<Record<string, WatchStatus>>(() =>
    readStorage<Record<string, WatchStatus>>(STORAGE_KEYS.watchStatus, {
      'solo-leveling': 'watching',
      frieren: 'completed',
      'kaiju-no-8': 'planToWatch',
    })
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.favorites, ['frieren'])
  );
  const [followingIds, setFollowingIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.following, ['solo-leveling'])
  );
  const [watchHistory, setWatchHistory] = useState<WatchHistoryRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.history);
      if (raw !== null) {
        return normalizeWatchHistoryList(JSON.parse(raw));
      }
    } catch {
      // Ignore malformed storage
    }
    return [
      {
        animeId: 'solo-leveling',
        season: 1,
        episode: 13,
        episodeNumber: 13,
        episodeTitle: 'Arise',
        currentTime: 1325,
        duration: 1440,
        progress: 92,
        watchedAt: Date.now() - 1800_000,
      },
      {
        animeId: 'kaiju-no-8',
        season: 1,
        episode: 6,
        episodeNumber: 6,
        episodeTitle: 'The Man Who Became a Kaiju',
        currentTime: 922,
        duration: 1440,
        progress: 64,
        watchedAt: Date.now() - 5400_000,
      },
    ];
  });
  const [watchedEpisodes, setWatchedEpisodes] = useState<Record<string, boolean>>(() =>
    readStorage<Record<string, boolean>>(STORAGE_KEYS.watched, {})
  );
  const [notifications, setNotifications] = useState<AppNotificationItem[]>(() =>
    readStorage<AppNotificationItem[]>(STORAGE_KEYS.notifications, SEED_NOTIFICATIONS)
  );
  const [userProfile, setUserProfile] = useState<UserProfileState>(() =>
    readStorage<UserProfileState>(STORAGE_KEYS.profile, DEFAULT_PROFILE)
  );
  const [settings, setSettings] = useState<AppSettingsState>(() =>
    readStorage<AppSettingsState>(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );

  const [isSidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [isSettingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('account');
  const [isNotificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [isQuickSearchOpen, setQuickSearchOpen] = useState<boolean>(false);

  const [isHeroMuted, setIsHeroMuted] = useState<boolean>(true);
  const [activePlayer, setActivePlayer] = useState<PlayerSession | null>(null);
  const [isProfileOpen, setProfileOpen] = useState<boolean>(false);
  const [offerAccepted, setOfferAccepted] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const registerEntries = useCallback((entries: AnimeEntry[]) => {
    if (!entries.length) return;
    setCatalogMap((prev) => {
      const next = { ...prev };
      for (const entry of entries) {
        next[entry.id] = entry;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function loadTrending() {
      setIsLoadingTrending(true);
      try {
        const liveEntries = await fetchTrendingAnime(15, controller.signal);
        if (!mounted || liveEntries.length === 0) return;
        setTrendingAnime(liveEntries);
        setIsLiveAniList(true);
        registerEntries(liveEntries);
      } catch {
        // Retain deterministic catalog if offline or aborted
      } finally {
        if (mounted) {
          setIsLoadingTrending(false);
        }
      }
    }

    loadTrending();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [registerEntries]);

  useEffect(() => writeStorage(STORAGE_KEYS.library, libraryIds), [libraryIds]);
  useEffect(() => writeStorage(STORAGE_KEYS.watchStatus, watchStatusMap), [watchStatusMap]);
  useEffect(() => writeStorage(STORAGE_KEYS.favorites, favoriteIds), [favoriteIds]);
  useEffect(() => writeStorage(STORAGE_KEYS.following, followingIds), [followingIds]);
  useEffect(() => writeStorage(STORAGE_KEYS.history, watchHistory), [watchHistory]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.history) {
        try {
          setWatchHistory(
            e.newValue ? normalizeWatchHistoryList(JSON.parse(e.newValue)) : []
          );
        } catch {
          // Ignore malformed storage updates
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useEffect(() => writeStorage(STORAGE_KEYS.watched, watchedEpisodes), [watchedEpisodes]);
  useEffect(() => writeStorage(STORAGE_KEYS.notifications, notifications), [notifications]);
  useEffect(() => writeStorage(STORAGE_KEYS.profile, userProfile), [userProfile]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.settings, settings);
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.add('theme-light');
      root.classList.remove('dark');
    } else {
      root.classList.remove('theme-light');
      root.classList.add('dark');
    }
  }, [settings]);

  // Global Cmd+K / Ctrl+K shortcut for Quick Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const catalogRef = React.useRef(catalogMap);
  catalogRef.current = catalogMap;
  const trendingRef = React.useRef(trendingAnime);
  trendingRef.current = trendingAnime;

  const getAnimeById = useCallback((id?: string): AnimeEntry => {
    if (id && catalogRef.current[id]) {
      return catalogRef.current[id];
    }
    return trendingRef.current[0] ?? ANIME_CATALOG['solo-leveling'];
  }, []);

  const toggleLibrary = useCallback(
    (animeId: string, title?: string) => {
      setLibraryIds((prev) => {
        const exists = prev.includes(animeId);
        const next = toggleLibraryId(prev, animeId);
        if (title) {
          showToast(exists ? `Removed "${title}" from Up Next` : `Added "${title}" to Library`);
        }
        return next;
      });
    },
    [showToast]
  );

  const isInLibrary = useCallback(
    (animeId: string) => libraryIds.includes(animeId),
    [libraryIds]
  );

  const setWatchStatus = useCallback(
    (animeId: string, status: WatchStatus | null, title?: string) => {
      setWatchStatusMap((prev) => setAnimeWatchStatus(prev, animeId, status));
      if (status) {
        setLibraryIds((prev) => (prev.includes(animeId) ? prev : [animeId, ...prev]));
        showToast(
          title
            ? `${title} set to ${WATCH_STATUS_LABELS[status]}`
            : `Updated list: ${WATCH_STATUS_LABELS[status]}`
        );
      } else {
        showToast(title ? `Removed ${title} from status list` : 'Removed from list');
      }
    },
    [showToast]
  );

  const getWatchStatus = useCallback(
    (animeId: string) => watchStatusMap[animeId],
    [watchStatusMap]
  );

  const toggleFavorite = useCallback(
    (animeId: string, title?: string) => {
      setFavoriteIds((prev) => {
        const exists = prev.includes(animeId);
        const next = toggleLibraryId(prev, animeId);
        showToast(
          exists
            ? `Removed ${title || 'title'} from Favorites`
            : `Added ${title || 'title'} to Favorites`
        );
        return next;
      });
    },
    [showToast]
  );

  const isFavorite = useCallback(
    (animeId: string) => favoriteIds.includes(animeId),
    [favoriteIds]
  );

  const toggleFollow = useCallback(
    (animeId: string, title?: string) => {
      setFollowingIds((prev) => {
        const exists = prev.includes(animeId);
        const next = toggleLibraryId(prev, animeId);
        showToast(
          exists
            ? `Unfollowed ${title || 'series'}`
            : `Following ${title || 'series'} for new episode alerts`
        );
        return next;
      });
    },
    [showToast]
  );

  const isFollowing = useCallback(
    (animeId: string) => followingIds.includes(animeId),
    [followingIds]
  );

  const recordWatchHistory = useCallback(
    (entry: Omit<WatchHistoryRecord, 'watchedAt'>) => {
      setWatchHistory((prev) => {
        const next = upsertWatchHistory(prev, { ...entry, watchedAt: Date.now() });
        writeStorage(STORAGE_KEYS.history, next);
        return next;
      });
    },
    []
  );

  const removeHistoryItem = useCallback(
    (animeId: string, season: number, episodeNumber: number) => {
      setWatchHistory((prev) => {
        const next = removeWatchHistoryEntry(prev, animeId, season, episodeNumber);
        writeStorage(STORAGE_KEYS.history, next);
        return next;
      });
      showToast('Removed from Watch History');
    },
    [showToast]
  );

  const clearWatchHistory = useCallback(() => {
    writeStorage(STORAGE_KEYS.history, []);
    setWatchHistory([]);
    showToast('Cleared Watch History');
  }, [showToast]);

  const toggleEpisodeWatched = useCallback(
    (animeId: string, season: number, episodeNumber: number) => {
      const key = `${animeId}:s${season}:e${episodeNumber}`;
      setWatchedEpisodes((prev) => {
        const nextVal = !prev[key];
        showToast(
          nextVal
            ? `Marked S${season} E${episodeNumber} as Watched`
            : `Unmarked S${season} E${episodeNumber}`
        );
        return { ...prev, [key]: nextVal };
      });
    },
    [showToast]
  );

  const isEpisodeWatched = useCallback(
    (animeId: string, season: number, episodeNumber: number) =>
      Boolean(watchedEpisodes[`${animeId}:s${season}:e${episodeNumber}`]),
    [watchedEpisodes]
  );

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showToast('All notifications marked as read');
  }, [showToast]);

  const signInUser = useCallback(
    (name: string) => {
      const clean = name.trim() || 'GG';
      setUserProfile({
        name: clean,
        handle: clean.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        tier: 'Apple One',
        signedIn: true,
      });
      showToast(`Signed in as ${clean}`);
    },
    [showToast]
  );

  const signOutUser = useCallback(() => {
    setUserProfile({
      name: 'Guest',
      handle: 'guest',
      tier: 'Free',
      signedIn: false,
    });
    showToast('Switched to Guest mode');
  }, [showToast]);

  const updateSettings = useCallback((partial: Partial<AppSettingsState>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const openSettings = useCallback((tab: SettingsTab = 'account') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  const toggleHeroMute = useCallback(() => {
    setIsHeroMuted((prev) => !prev);
  }, []);

  const openPlayer = useCallback(
    (
      animeId: string,
      season: number = 1,
      episodeNumber: number = 1,
      resumeSeconds?: number
    ) => {
      const anime = catalogRef.current[animeId];
      const timeQuery =
        typeof resumeSeconds === 'number' &&
        Number.isFinite(resumeSeconds) &&
        resumeSeconds >= 1
          ? `&t=${Math.floor(resumeSeconds)}`
          : '';
      navigate(`/watch/${animeId}?s=${season}&e=${episodeNumber}${timeQuery}`, {
        state: anime ? { anime } : undefined,
      });
    },
    [navigate]
  );

  const closePlayer = useCallback(() => {
    setActivePlayer(null);
  }, []);

  const acceptOffer = useCallback(() => {
    setOfferAccepted(true);
    showToast('Apple TV+ 3-Month Offer Activated');
  }, [showToast]);

  const bannerCandidates = filterHeroBannerItems(trendingAnime, 5);
  const heroAnime =
    bannerCandidates.length > 0 ? bannerCandidates : trendingAnime.slice(0, 5);

  return (
    <AppStateContext.Provider
      value={{
        trendingAnime,
        heroAnime,
        isLoadingTrending,
        isLiveAniList,
        catalogMap,
        registerEntries,
        getAnimeById,
        libraryIds,
        toggleLibrary,
        isInLibrary,
        watchStatusMap,
        setWatchStatus,
        getWatchStatus,
        favoriteIds,
        toggleFavorite,
        isFavorite,
        followingIds,
        toggleFollow,
        isFollowing,
        watchHistory,
        recordWatchHistory,
        removeHistoryItem,
        clearWatchHistory,
        watchedEpisodes,
        toggleEpisodeWatched,
        isEpisodeWatched,
        notifications,
        unreadNotificationsCount,
        markNotificationRead,
        markAllNotificationsRead,
        userProfile,
        signInUser,
        signOutUser,
        settings,
        updateSettings,
        toggleTheme,
        isSidebarOpen,
        setSidebarOpen,
        isSettingsOpen,
        settingsTab,
        openSettings,
        closeSettings,
        isNotificationsOpen,
        setNotificationsOpen,
        isQuickSearchOpen,
        setQuickSearchOpen,
        isHeroMuted,
        toggleHeroMute,
        activePlayer,
        openPlayer,
        closePlayer,
        isProfileOpen,
        setProfileOpen,
        offerAccepted,
        acceptOffer,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
