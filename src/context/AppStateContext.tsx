import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_SUBTITLE_STYLE,
  PALETTE_PRESETS,
  mergeSettingsWithDefaults,
  type AppSettingsState,
  type SettingsTab,
  type SubtitleStyleSettings,
} from '../utils/settingsData';
export type { AppSettingsState, SettingsTab, SubtitleStyleSettings } from '../utils/settingsData';
import { clearAllUserRatingHighlights } from '../utils/reviewsStorage';
import {
  canAutoCompleteOnWatch,
  formatCardDate,
  shouldPreserveCompletedAt,
} from '../utils/collectibleCard';
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ANIME_CATALOG,
  ALL_ANIME_LIST,
  createFallbackAnimeEntry,
  type AnimeEntry,
} from '../types/anime';
import {
  fetchTrendingAnime,
  fetchSimulcasts,
  mapAniListMediaToAnimeEntry,
  type AniListMedia,
} from '../api/anilist';
import {
  CONTINUE_WATCHING_STORAGE_KEY,
  filterHeroBannerItems,
  normalizeWatchHistoryList,
  removeAnimeFromWatchHistory,
  removeWatchHistoryEntry,
  setAnimeWatchStatus,
  toggleLibraryId,
  upsertWatchHistory,
  type WatchHistoryRecord,
  type WatchStatus,
  WATCH_STATUS_LABELS,
} from '../utils/catalog';
import { advanceOrCompleteWatchHistory } from '../utils/continueWatchingData';
import {
  signupWithEmail as apiSignup,
  loginWithEmail as apiLogin,
  loginWithKitsu as apiLoginKitsu,
  fetchAuthMe,
  exchangeOAuthCode,
  logoutRemote,
  getStoredAuthToken,
  setStoredAuthToken,
  fetchAniListLists,
  fetchProviderLists,
  type AniListListsSuccess,
  type AniListMediaSummary,
  type AniListUserList,
  type AuthUser,
} from '../api/authClient';
import {
  clearAniListListsCache,
  isAniListListsCacheFresh,
  readAniListListsCacheSnapshot,
  writeAniListListsCache,
} from '../utils/anilistCache';
import {
  requestBrowserLandscape,
  releaseBrowserLandscape,
} from '../utils/playerControls';
import {
  clearCachedUserStorage,
  hasAuthenticatedSession,
} from '../utils/authFlow';
import {
  cleanOAuthCallbackUrl,
  readOAuthCallbackParams,
} from '../utils/oauthCallback';

interface PlayerSession {
  animeId: string;
  season: number;
  episodeNumber: number;
  resumeSeconds?: number;
}


export type AuthProviderId =
  | 'telegram'
  | 'x'
  | 'apple'
  | 'google'
  | 'anilist'
  | 'mal'
  | 'kitsu'
  | 'email'
  | 'guest';

export interface UserProfileState {
  name: string;
  handle?: string;
  email?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  profileAmbientColor?: string;
  usernameFont?: string;
  usernameColor?: string;
  about?: string;
  location?: string;
  birthday?: string;
  provider?: AuthProviderId;
  signedIn?: boolean;
  signedInAt?: number;
}

interface AppStateContextValue {
  trendingAnime: AnimeEntry[];
  heroAnime: AnimeEntry[];
  isLoadingTrending: boolean;
  isLiveAniList: boolean;
  reloadTrending: () => void;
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
  removeAnimeHistory: (animeId: string) => void;
  markContinueEpisodeWatched: (params: {
    animeId: string;
    season: number;
    episodeNumber: number;
    totalEpisodes?: number;
    isMovie?: boolean;
    durationSeconds?: number;
    title?: string;
    heroUrl?: string;
    posterUrl?: string;
    logoUrl?: string;
    hasNextSeason?: boolean;
  }) => void;
  clearWatchHistory: () => void;
  watchedEpisodes: Record<string, boolean>;
  toggleEpisodeWatched: (animeId: string, season: number, episodeNumber: number) => void;
  isEpisodeWatched: (animeId: string, season: number, episodeNumber: number) => boolean;
  userProfile: UserProfileState;
  aniListLists: AniListUserList[];
  aniListFavorites: AnimeEntry[];
  aniListUserName: string;
  aniListSyncStatus: 'idle' | 'loading' | 'loaded' | 'error';
  currentUser: AuthUser | null;
  isAuthenticated: boolean;
  isAuthChecking: boolean;
  requestAuth: (redirectTo?: string, onAuthenticated?: () => void) => void;
  getPendingAuthPath: () => string | null;
  updateDisplayName: (name: string) => void;
  settings: AppSettingsState;
  effectiveTheme: 'dark' | 'light';
  updateSettings: (partial: Partial<AppSettingsState>) => void;
  updateSubtitles: (partial: Partial<SubtitleStyleSettings>) => void;
  resetSubtitleStyle: () => void;
  resetAllSettings: () => void;
  clearAppCache: () => void;
  toggleTheme: () => void;
  isSidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  settingsTab: SettingsTab;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
  isQuickSearchOpen: boolean;
  setQuickSearchOpen: (open: boolean) => void;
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
  isAuthOpen: boolean;
  setAuthOpen: (open: boolean) => void;
  signInWithProvider: (
    provider: AuthProviderId,
    details?: { name?: string; email?: string }
  ) => Promise<void>;
  signUpWithEmail: (input: {
    email: string;
    password: string;
    name?: string;
  }) => Promise<void>;
  signInWithEmail: (input: { email: string; password: string }) => Promise<void>;
  signInWithKitsu: (input: { username: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  toastMessage: string | null;
  showToast: (message: string) => void;
  playUiFeedbackSound: () => void;
  updateUserProfile: (partial: Partial<UserProfileState>) => void;
  scheduledShowIds: string[];
  toggleScheduleShow: (animeId: string, title?: string) => void;
  isScheduledShow: (animeId: string) => boolean;
  notifications: Array<{ id: string; title: string; body: string; timestamp: number; read: boolean; animeId?: string }>;
  markNotificationRead: (id: string) => void;
  clearAllNotifications: () => void;
  hasUnreadNotifications: boolean;
  completedAtMap: Record<string, number>;
  getCompletedAt: (animeId: string) => number | null;
  markAnimeCompleted: (animeId: string, title?: string) => { alreadyCompleted: boolean; completedAt: number };
  recordCompletionIfFinal: (params: {
    animeId: string;
    totalEpisodes?: number | null;
    animeStatus?: string | null;
    isMovie?: boolean;
    currentEpisode?: number | null;
    currentTime?: number | null;
    duration?: number | null;
    ended?: boolean;
  }) => void;
  activeCard: { anime: AnimeEntry; sourceRect?: { left: number; top: number; width: number; height: number } | null } | null;
  openCollectibleCard: (anime: AnimeEntry, sourceEl?: HTMLElement | null) => void;
  closeCollectibleCard: () => void;
  anyModalOpen: boolean;
}

const STORAGE_KEYS = {
  library: 'appletv_anime_library_v2',
  watched: 'appletv_anime_watched_v2',
  watchStatus: 'anikura_watch_status_v1',
  favorites: 'anikura_favorites_v1',
  following: 'anikura_following_v1',
  history: CONTINUE_WATCHING_STORAGE_KEY,
  settings: 'anikura_settings_v1',
  profile: 'anikura_profile_v1',
  completedAt: 'fuyutsuki_completed_at_v1',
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

// Persisted data can outlive the code that wrote it (old builds, manual edits, a reverted
// feature). Never trust its shape: a non-array here would crash render on `.includes`.
function readStringArray(key: string): string[] {
  const value = readStorage<unknown>(key, []);
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function readRecord<V>(key: string): Record<string, V> {
  const value = readStorage<unknown>(key, {});
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, V>)
    : {};
}

function writeStorage<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

function mapAuthenticatedAniListEntry(
  entry: AniListMediaSummary,
  index: number
): AnimeEntry | null {
  const id = Number(entry.animeId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const media: AniListMedia = {
    id,
    idMal: entry.idMal,
    title: {
      english: entry.englishTitle || entry.title,
      romaji: entry.romajiTitle || entry.title,
      native: entry.nativeTitle || null,
    },
    coverImage: {
      extraLarge: entry.coverImage || null,
      large: entry.coverImage || null,
      color: entry.coverColor || null,
    },
    bannerImage: entry.bannerImage || null,
    description: null,
    genres: entry.genres || [],
    episodes: entry.episodes ?? null,
    duration: entry.duration ?? null,
    seasonYear: entry.seasonYear ?? null,
    studios: { nodes: entry.studio ? [{ name: entry.studio }] : [] },
    format: entry.format || null,
    averageScore: entry.averageScore ?? null,
  };
  return mapAniListMediaToAnimeEntry(media, index);
}

/* settings defaults live in utils/settingsData DEFAULT_APP_SETTINGS */

const DEFAULT_PROFILE: UserProfileState = {
  name: 'Profile',
  handle: 'fuyu_member',
  email: undefined,
  avatarUrl: '',
  bannerUrl: 'meadow',
  profileAmbientColor: '',
  usernameFont: '',
  usernameColor: '',
  about: '',
  location: '',
  birthday: '',
  signedIn: false,
};

const AppStateContext = createContext<AppStateContextValue | null>(null);


function hexToRgbCss(hex: string): string {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '255, 255, 255';
  const n = parseInt(full, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();

  const [trendingAnime, setTrendingAnime] = useState<AnimeEntry[]>(ALL_ANIME_LIST);
  const [isLoadingTrending, setIsLoadingTrending] = useState<boolean>(true);
  const [isLiveAniList, setIsLiveAniList] = useState<boolean>(false);
  const [catalogMap, setCatalogMap] = useState<Record<string, AnimeEntry>>(ANIME_CATALOG);

  const [hasInitialToken] = useState<boolean>(() => Boolean(getStoredAuthToken()));
  const [hasOAuthCallback] = useState<boolean>(() => {
    try {
      return (
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).has('auth_code')
      );
    } catch {
      return false;
    }
  });

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(
    () => hasInitialToken || hasOAuthCallback
  );

  const [libraryIds, setLibraryIds] = useState<string[]>(() =>
    hasInitialToken ? readStringArray(STORAGE_KEYS.library) : []
  );
  const [watchStatusMap, setWatchStatusMap] = useState<Record<string, WatchStatus>>(() =>
    hasInitialToken ? readRecord<WatchStatus>(STORAGE_KEYS.watchStatus) : {}
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    hasInitialToken ? readStringArray(STORAGE_KEYS.favorites) : []
  );
  const [followingIds, setFollowingIds] = useState<string[]>(() =>
    hasInitialToken ? readStringArray(STORAGE_KEYS.following) : []
  );
  const [watchHistory, setWatchHistory] = useState<WatchHistoryRecord[]>(() => {
    if (!hasInitialToken) return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.history);
      if (raw !== null) {
        return normalizeWatchHistoryList(JSON.parse(raw));
      }
    } catch {
      // Ignore malformed storage
    }
    return [];
  });
  const [watchedEpisodes, setWatchedEpisodes] = useState<Record<string, boolean>>(() =>
    hasInitialToken ? readRecord<boolean>(STORAGE_KEYS.watched) : {}
  );
  const [userProfile, setUserProfile] = useState<UserProfileState>(() => {
    if (!hasInitialToken) {
      return { ...DEFAULT_PROFILE };
    }
    const saved = readStorage<Partial<UserProfileState>>(STORAGE_KEYS.profile, DEFAULT_PROFILE);
    return {
      name:
        typeof saved?.name === 'string' && saved.name.trim()
          ? saved.name.trim()
          : DEFAULT_PROFILE.name,
      handle:
        typeof saved?.handle === 'string' && saved.handle.trim()
          ? saved.handle.trim()
          : DEFAULT_PROFILE.handle,
      email: typeof saved?.email === 'string' ? saved.email : undefined,
      avatarUrl: typeof saved?.avatarUrl === 'string' ? saved.avatarUrl : '',
      bannerUrl:
        typeof saved?.bannerUrl === 'string' && saved.bannerUrl.trim()
          ? saved.bannerUrl
          : DEFAULT_PROFILE.bannerUrl,
      profileAmbientColor:
        typeof saved?.profileAmbientColor === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(saved.profileAmbientColor)
          ? saved.profileAmbientColor
          : '',
      usernameFont: typeof saved?.usernameFont === 'string' ? saved.usernameFont : '',
      usernameColor:
        typeof saved?.usernameColor === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(saved.usernameColor)
          ? saved.usernameColor
          : '',
      about: typeof saved?.about === 'string' ? saved.about : '',
      location: typeof saved?.location === 'string' ? saved.location : '',
      birthday: typeof saved?.birthday === 'string' ? saved.birthday : '',
      provider: saved?.provider,
      signedIn: Boolean(saved?.signedIn),
      signedInAt: typeof saved?.signedInAt === 'number' ? saved.signedInAt : undefined,
    };
  });
  const [aniListLists, setAniListLists] = useState<AniListUserList[]>([]);
  const [aniListFavorites, setAniListFavorites] = useState<AnimeEntry[]>([]);
  const [aniListUserName, setAniListUserName] = useState('');
  const [aniListSyncStatus, setAniListSyncStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'error'
  >('idle');
  const [settings, setSettings] = useState<AppSettingsState>(() =>
    mergeSettingsWithDefaults(readRecord<unknown>(STORAGE_KEYS.settings))
  );
  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersLight(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const effectiveTheme: 'dark' | 'light' =
    settings.theme === 'light' || (settings.theme === 'system' && systemPrefersLight)
      ? 'light'
      : 'dark';
  const previousAppearanceRef = useRef<string | null>(null);
  const colorTransitionTimerRef = useRef<number | null>(null);

  const [isSidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [isSettingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('account');
  const [isQuickSearchOpen, setQuickSearchOpen] = useState<boolean>(false);

  const [activePlayer, setActivePlayer] = useState<PlayerSession | null>(null);
  const [isProfileOpen, setProfileOpen] = useState<boolean>(false);
  const [isAuthOpen, setAuthOpenState] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const pendingAuthPathRef = useRef<string | null>(null);
  const pendingAuthActionRef = useRef<(() => void) | null>(null);

  const isAuthenticated = hasAuthenticatedSession({
    signedIn: userProfile.signedIn,
    hasToken: Boolean(currentUser && getStoredAuthToken()),
    hasVerifiedUser: Boolean(currentUser),
  });
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  const setAuthOpen = useCallback((open: boolean) => {
    setAuthOpenState(open);
    if (!open && !isAuthenticatedRef.current) {
      pendingAuthPathRef.current = null;
      pendingAuthActionRef.current = null;
    }
  }, []);

  const requestAuth = useCallback(
    (redirectTo?: string, onAuthenticated?: () => void) => {
      pendingAuthPathRef.current = redirectTo || null;
      pendingAuthActionRef.current = onAuthenticated || null;
      setAuthOpenState(true);
    },
    []
  );

  const getPendingAuthPath = useCallback(() => pendingAuthPathRef.current, []);

  const flushPendingAuthIntent = useCallback(() => {
    const targetPath = pendingAuthPathRef.current;
    const action = pendingAuthActionRef.current;
    pendingAuthPathRef.current = null;
    pendingAuthActionRef.current = null;
    if (action) {
      action();
    } else if (targetPath) {
      const currentFull =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : '';
      if (targetPath !== currentFull) {
        navigate(targetPath);
      }
    }
  }, [navigate]);

  const clearAllUserSessionData = useCallback((options?: { clearUserRatings?: boolean }) => {
    setStoredAuthToken(null);
    clearCachedUserStorage();
    if (options?.clearUserRatings !== false) {
      clearAllUserRatingHighlights();
    }
    clearAniListListsCache();
    setCurrentUser(null);
    setUserProfile({ ...DEFAULT_PROFILE });
    setLibraryIds([]);
    setWatchStatusMap({});
    setFavoriteIds([]);
    setFollowingIds([]);
    setWatchHistory([]);
    setWatchedEpisodes({});
    setAniListLists([]);
    setAniListFavorites([]);
    setAniListUserName('');
    setAniListSyncStatus('idle');
    setSettingsOpen(false);
    setProfileOpen(false);
    pendingAuthPathRef.current = null;
    pendingAuthActionRef.current = null;
  }, []);

  useEffect(() => {
    if (!hasInitialToken && !hasOAuthCallback) {
      clearCachedUserStorage();
    }
  }, [hasInitialToken, hasOAuthCallback]);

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

  const [trendingRefreshKey, setTrendingRefreshKey] = useState<number>(0);

  const reloadTrending = useCallback(() => {
    setTrendingRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function loadTrending() {
      setIsLoadingTrending(true);
      try {
        let liveEntries: AnimeEntry[] = [];
        for (let attempt = 0; attempt < 3 && mounted && !controller.signal.aborted; attempt++) {
          try {
            const [trending, seasonal] = await Promise.all([
              fetchTrendingAnime(30, controller.signal),
              fetchSimulcasts(20, controller.signal).catch(() => [] as AnimeEntry[]),
            ]);
            if (!mounted) return;
            const byId = new Map<string, AnimeEntry>();
            for (const entry of [...trending, ...seasonal]) {
              if (!byId.has(entry.id)) byId.set(entry.id, entry);
            }
            liveEntries = Array.from(byId.values());
            if (liveEntries.length > 0) break;
          } catch {
            // retry
          }
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
        if (!mounted) return;
        if (liveEntries.length === 0) return;
        setTrendingAnime(liveEntries);
        setIsLiveAniList(true);
        registerEntries(liveEntries);
      } catch {
        // Retain prior catalog if offline or aborted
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
  }, [registerEntries, trendingRefreshKey]);

  useEffect(() => {
    if (isAuthenticated) writeStorage(STORAGE_KEYS.library, libraryIds);
  }, [isAuthenticated, libraryIds]);
  useEffect(() => {
    if (isAuthenticated) writeStorage(STORAGE_KEYS.watchStatus, watchStatusMap);
  }, [isAuthenticated, watchStatusMap]);
  useEffect(() => {
    if (isAuthenticated) writeStorage(STORAGE_KEYS.favorites, favoriteIds);
  }, [isAuthenticated, favoriteIds]);
  useEffect(() => {
    if (isAuthenticated) writeStorage(STORAGE_KEYS.following, followingIds);
  }, [isAuthenticated, followingIds]);
  useEffect(() => {
    if (isAuthenticated) writeStorage(STORAGE_KEYS.history, watchHistory);
  }, [isAuthenticated, watchHistory]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.history) {
        if (!isAuthenticatedRef.current) {
          setWatchHistory([]);
          return;
        }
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
  useEffect(() => {
    if (isAuthenticated) writeStorage(STORAGE_KEYS.watched, watchedEpisodes);
  }, [isAuthenticated, watchedEpisodes]);
  useEffect(() => {
    if (isAuthenticated) writeStorage(STORAGE_KEYS.profile, userProfile);
  }, [isAuthenticated, userProfile]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.settings, settings);
    const root = document.documentElement;

    const preferLight = effectiveTheme === 'light';
    const appearanceKey = [effectiveTheme, settings.accentColor, settings.palette].join('|');
    if (previousAppearanceRef.current && previousAppearanceRef.current !== appearanceKey) {
      root.classList.add('color-transitioning');
      if (colorTransitionTimerRef.current !== null) {
        window.clearTimeout(colorTransitionTimerRef.current);
      }
      colorTransitionTimerRef.current = window.setTimeout(() => {
        root.classList.remove('color-transitioning');
        colorTransitionTimerRef.current = null;
      }, 580);
    }
    previousAppearanceRef.current = appearanceKey;

    if (preferLight) {
      root.classList.add('theme-light');
      root.classList.remove('dark');
    } else {
      root.classList.remove('theme-light');
      root.classList.add('dark');
    }

    // Accent + palette CSS variables for global surfaces
    const accentHex = settings.accentColor || '#FFFFFF';
    const accentRgb = hexToRgbCss(accentHex);
    root.style.setProperty('--anikura-accent', accentHex);
    root.style.setProperty('--accent', accentHex);
    root.style.setProperty('--anikura-ambient-intensity', String((settings.ambientColorIntensity ?? 55) / 100));
    root.style.setProperty('--anikura-accent-rgb', accentRgb);
    root.style.setProperty('--accent-rgb', accentRgb);
    const selectedPalette = PALETTE_PRESETS.find((palette) => palette.id === settings.palette);
    root.style.setProperty('--anikura-palette-color', selectedPalette?.dotColor || accentHex);
    root.style.setProperty('--anikura-palette-tint', selectedPalette?.surfaceTint || 'rgba(255, 255, 255, 0.08)');
    root.dataset.dynamicAmbient = String(settings.dynamicAmbientColors !== false);
    root.dataset.palette = settings.palette || 'anikura';
    root.dataset.titleLanguage = settings.titleLanguage || 'english';
    root.dataset.artworkStyle = settings.artworkStyle || 'international';

    // Hydrate persisted custom subtitle fonts on device
    if (typeof FontFace !== 'undefined' && document.fonts) {
      const fontsToLoad = [
        ...(settings.subtitles.customFonts ?? []),
        ...(settings.subtitles.customFontName && settings.subtitles.customFontDataUrl
          ? [{ name: settings.subtitles.customFontName, dataUrl: settings.subtitles.customFontDataUrl }]
          : []),
      ];
      for (const cf of fontsToLoad) {
        if (!cf?.name || !cf?.dataUrl) continue;
        const alreadyLoaded = Array.from(document.fonts).some(
          (f) => f.family.replace(/['"]/g, '') === cf.name && f.status === 'loaded'
        );
        if (!alreadyLoaded) {
          const face = new FontFace(cf.name, `url(${cf.dataUrl})`);
          void face.load().then((loaded) => document.fonts.add(loaded)).catch(() => {
            // ignore corrupt/unsupported font data
          });
        }
      }
    }
  }, [settings, effectiveTheme]);
  useEffect(() => () => {
    if (colorTransitionTimerRef.current !== null) {
      window.clearTimeout(colorTransitionTimerRef.current);
    }
    document.documentElement.classList.remove('color-transitioning');
  }, []);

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

  useEffect(() => {
    let cancelled = false;

    function providerFromUser(user: AuthUser): AuthProviderId {
      const pr = (user.provider || '').toLowerCase();
      if (
        pr === 'anilist' ||
        pr === 'mal' ||
        pr === 'google' ||
        pr === 'kitsu' ||
        pr === 'email' ||
        pr === 'telegram' ||
        pr === 'x' ||
        pr === 'apple' ||
        pr === 'guest'
      ) {
        return pr as AuthProviderId;
      }
      return 'email';
    }

    function applyAniListListsData(result: AniListListsSuccess, fallbackUserName: string) {
      const mappedFavorites = result.favorites
        .map((entry, index) => mapAuthenticatedAniListEntry(entry, index))
        .filter((entry): entry is AnimeEntry => Boolean(entry));
      const mappedCatalog = new Map<string, AnimeEntry>(
        mappedFavorites.map((entry) => [entry.id, entry])
      );
      let catalogIndex = result.favorites.length;
      for (const list of result.lists) {
        for (const entry of list.entries) {
          const mapped = mapAuthenticatedAniListEntry(entry, catalogIndex++);
          if (mapped) mappedCatalog.set(mapped.id, mapped);
        }
      }

      setAniListLists(result.lists);
      setAniListFavorites(mappedFavorites);
      setAniListUserName(result.username || fallbackUserName);
      registerEntries(Array.from(mappedCatalog.values()));

      if (result.entries.length) {
        setWatchStatusMap((prev) => {
          const merged = { ...prev };
          for (const entry of result.entries) {
            const status = entry.status as WatchStatus;
            if (
              status === 'watching' ||
              status === 'planToWatch' ||
              status === 'completed' ||
              status === 'dropped' ||
              status === 'paused'
            ) {
              merged[entry.animeId] = status;
            }
          }
          return merged;
        });
        setLibraryIds((prev) =>
          Array.from(new Set([...prev, ...result.entries.map((entry) => entry.animeId)]))
        );
      }
    }

    async function refreshAniListLists(
      token: string,
      cacheIdentity: string,
      fallbackUserName: string,
      hasCachedLists: boolean,
      showImportToast: boolean
    ) {
      let listResult: Awaited<ReturnType<typeof fetchAniListLists>>;
      try {
        listResult = await fetchAniListLists(token);
      } catch {
        if (cancelled || getStoredAuthToken() !== token) return;
        setAniListSyncStatus(hasCachedLists ? 'loaded' : 'error');
        if (showImportToast) {
          showToast(
            hasCachedLists
              ? 'Signed in with AniList (showing saved lists)'
              : 'Signed in with AniList (list import skipped)'
          );
        }
        return;
      }
      if (cancelled || getStoredAuthToken() !== token) return;
      if (listResult.ok) {
        writeAniListListsCache(cacheIdentity, listResult);
        applyAniListListsData(listResult, fallbackUserName);
        setAniListSyncStatus('loaded');
        if (showImportToast) {
          showToast(
            listResult.count
              ? `Imported ${listResult.count} titles from AniList`
              : 'Signed in with AniList'
          );
        }
        return;
      }

      setAniListSyncStatus(hasCachedLists ? 'loaded' : 'error');
      if (!hasCachedLists) {
        setAniListLists([]);
        setAniListFavorites([]);
      }
      if (showImportToast) {
        showToast(
          hasCachedLists
            ? 'Signed in with AniList (showing saved lists)'
            : 'Signed in with AniList (list import skipped)'
        );
      }
    }

    async function applyUserSession(
      user: AuthUser,
      token: string,
      opts?: { importLists?: boolean }
    ) {
      setStoredAuthToken(token);
      setCurrentUser(user);
      let mergedProfile: UserProfileState = {
        name: user.name || user.email.split('@')[0] || 'User',
        email: user.email.includes('@oauth.local') ? undefined : user.email,
        provider: providerFromUser(user),
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile((prev) => {
        mergedProfile = {
          ...prev,
          ...mergedProfile,
        };
        writeStorage(STORAGE_KEYS.profile, mergedProfile);
        return mergedProfile;
      });
      const next = mergedProfile;

      if (next.provider === 'anilist') {
        const cacheIdentity = user.name.trim() || user.externalId || user.id;
        const cacheSnapshot = readAniListListsCacheSnapshot(cacheIdentity);
        const cachedLists = cacheSnapshot?.payload ?? null;
        if (cachedLists) {
          applyAniListListsData(cachedLists, next.name);
        } else {
          setAniListLists([]);
          setAniListFavorites([]);
          setAniListUserName(next.name);
        }

        if (cacheSnapshot && isAniListListsCacheFresh(cacheSnapshot.cachedAt)) {
          setAniListSyncStatus('loaded');
          if (opts?.importLists) {
            showToast(
              cacheSnapshot.payload.count
                ? `Loaded ${cacheSnapshot.payload.count} saved titles from AniList`
                : 'Signed in with AniList'
            );
          }
          return;
        }

        setAniListSyncStatus('loading');
        // Show stale cache immediately; only hit AniList when that cache is at least 24h old.
        void refreshAniListLists(
          token,
          cacheIdentity,
          next.name,
          Boolean(cachedLists),
          Boolean(opts?.importLists)
        );
        return;
      }

      setAniListLists([]);
      setAniListFavorites([]);
      setAniListUserName('');
      setAniListSyncStatus('idle');

      if (opts?.importLists && (next.provider === 'mal' || next.provider === 'kitsu')) {
        const label = next.provider === 'mal' ? 'MyAnimeList' : 'Kitsu';
        const listResult = await fetchProviderLists(next.provider, token);
        if (cancelled) return;
        if (listResult.ok && listResult.entries.length) {
          setWatchStatusMap((prev) => {
            const merged = { ...prev };
            for (const entry of listResult.entries) {
              const status = entry.status as WatchStatus;
              if (
                status === 'watching' ||
                status === 'planToWatch' ||
                status === 'completed' ||
                status === 'dropped' ||
                status === 'paused'
              ) {
                merged[entry.animeId] = status;
              }
            }
            return merged;
          });
          setLibraryIds((prev) =>
            Array.from(new Set([...prev, ...listResult.entries.map((entry) => entry.animeId)]))
          );
          showToast(`Imported ${listResult.count} titles from ${label}`);
        } else if (!listResult.ok) {
          showToast(`Signed in with ${label} (list import skipped)`);
        } else {
          showToast(`Signed in with ${label}`);
        }
      } else if (opts?.importLists) {
        showToast('Signed in');
      }
    }

    async function restoreSession() {
      try {
        const callback = readOAuthCallbackParams(window.location.search);
        const oauthCode = callback.authCode;
        let oauthToken: string | null = null;
        const authError = callback.authError;
        if (authError) {
          showToast(authError);
          window.history.replaceState(
            {},
            '',
            cleanOAuthCallbackUrl(window.location.href)
          );
        }
        if (callback.hasAuthToken && !oauthCode) {
          window.history.replaceState(
            {},
            '',
            cleanOAuthCallbackUrl(window.location.href)
          );
        }
        if (oauthCode) {
          const importLists = callback.importLists;
          window.history.replaceState(
            {},
            '',
            cleanOAuthCallbackUrl(window.location.href)
          );
          const exchange = await exchangeOAuthCode(oauthCode);
          if (!exchange.ok) {
            if (!cancelled) {
              clearAllUserSessionData();
              setIsAuthChecking(false);
            }
            showToast('Sign-in failed. Try again.');
            return;
          }
          oauthToken = exchange.token;
          const user = await fetchAuthMe(oauthToken);
          if (cancelled) return;
          if (user && oauthToken) {
            await applyUserSession(user, oauthToken, { importLists });
            setIsAuthChecking(false);
            flushPendingAuthIntent();
            return;
          }
          clearAllUserSessionData();
          setIsAuthChecking(false);
          showToast('Sign-in failed. Try again.');
          return;
        }
      } catch {
        // ignore
      }

        const token = getStoredAuthToken();
        if (!token) {
          if (!cancelled) {
            clearAllUserSessionData({ clearUserRatings: false });
            setIsAuthChecking(false);
          }
          return;
        }
        const user = await fetchAuthMe(token);
        if (cancelled) return;
        if (!user) {
          clearAllUserSessionData();
          setIsAuthChecking(false);
          return;
        }
        await applyUserSession(user, token);
        if (!cancelled) {
          setIsAuthChecking(false);
        }
    }
    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [clearAllUserSessionData, flushPendingAuthIntent, showToast]);

  const catalogRef = React.useRef(catalogMap);
  catalogRef.current = catalogMap;
  const trendingRef = React.useRef(trendingAnime);
  trendingRef.current = trendingAnime;

  const getAnimeById = useCallback((id?: string): AnimeEntry => {
    if (id && catalogRef.current[id]) {
      return catalogRef.current[id];
    }
    return createFallbackAnimeEntry(id);
  }, []);

  const toggleLibrary = useCallback(
    (animeId: string, title?: string) => {
      if (!isAuthenticatedRef.current) {
        showToast('Sign in to save anime to your library');
        requestAuth();
        return;
      }
      setLibraryIds((prev) => {
        const exists = prev.includes(animeId);
        const next = toggleLibraryId(prev, animeId);
        if (title) {
          showToast(exists ? `Removed "${title}" from Up Next` : `Added "${title}" to Library`);
        }
        return next;
      });
    },
    [requestAuth, showToast]
  );

  const isInLibrary = useCallback(
    (animeId: string) => libraryIds.includes(animeId),
    [libraryIds]
  );

  const setWatchStatus = useCallback(
    (animeId: string, status: WatchStatus | null, title?: string) => {
      if (!isAuthenticatedRef.current) {
        showToast('Sign in to update your watch list');
        requestAuth();
        return;
      }
      setWatchStatusMap((prev) => setAnimeWatchStatus(prev, animeId, status));
      if (status === 'completed') {
        setCompletedAtMap((prev) => {
          const { value, preserved } = shouldPreserveCompletedAt(prev[animeId], Date.now());
          if (preserved) return prev;
          const next = { ...prev, [animeId]: value };
          writeStorage(STORAGE_KEYS.completedAt, next);
          return next;
        });
      }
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
    [requestAuth, showToast]
  );

  const getWatchStatus = useCallback(
    (animeId: string) => watchStatusMap[animeId],
    [watchStatusMap]
  );

  const toggleFavorite = useCallback(
    (animeId: string, title?: string) => {
      if (!isAuthenticatedRef.current) {
        showToast('Sign in to save favorites');
        requestAuth();
        return;
      }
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
    [requestAuth, showToast]
  );

  const isFavorite = useCallback(
    (animeId: string) => favoriteIds.includes(animeId),
    [favoriteIds]
  );

  const toggleFollow = useCallback(
    (animeId: string, title?: string) => {
      if (!isAuthenticatedRef.current) {
        showToast('Sign in to follow series');
        requestAuth();
        return;
      }
      setFollowingIds((prev) => {
        const exists = prev.includes(animeId);
        const next = toggleLibraryId(prev, animeId);
        showToast(
          exists
            ? `Unfollowed ${title || 'series'}`
            : `Following ${title || 'series'} in My Library`
        );
        return next;
      });
    },
    [requestAuth, showToast]
  );

  const isFollowing = useCallback(
    (animeId: string) => followingIds.includes(animeId),
    [followingIds]
  );

  const recordWatchHistory = useCallback(
    (entry: Omit<WatchHistoryRecord, 'watchedAt'>) => {
      if (!isAuthenticatedRef.current) return;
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
        if (isAuthenticatedRef.current) {
          writeStorage(STORAGE_KEYS.history, next);
        }
        return next;
      });
      showToast('Removed from Continue watching');
    },
    [showToast]
  );

  const removeAnimeHistory = useCallback(
    (animeId: string) => {
      setWatchHistory((prev) => {
        const next = removeAnimeFromWatchHistory(prev, animeId);
        if (isAuthenticatedRef.current) {
          writeStorage(STORAGE_KEYS.history, next);
        }
        return next;
      });
      showToast('Removed from Continue watching');
    },
    [showToast]
  );

  const markContinueEpisodeWatched = useCallback(
    (params: {
      animeId: string;
      season: number;
      episodeNumber: number;
      totalEpisodes?: number;
      isMovie?: boolean;
      durationSeconds?: number;
      title?: string;
      heroUrl?: string;
      posterUrl?: string;
      logoUrl?: string;
      hasNextSeason?: boolean;
    }) => {
      const key = `${params.animeId}:s${params.season}:e${params.episodeNumber}`;
      setWatchedEpisodes((prev) => ({ ...prev, [key]: true }));
      let completedResult = false;
      setWatchHistory((prev) => {
        const result = advanceOrCompleteWatchHistory({
          history: prev,
          animeId: params.animeId,
          season: params.season,
          episodeNumber: params.episodeNumber,
          totalEpisodes: params.totalEpisodes,
          isMovie: params.isMovie,
          durationSeconds: params.durationSeconds,
          title: params.title,
          heroUrl: params.heroUrl,
          posterUrl: params.posterUrl,
          logoUrl: params.logoUrl,
          hasNextSeason: params.hasNextSeason,
        });
        completedResult = result.completed;
        if (isAuthenticatedRef.current) {
          writeStorage(STORAGE_KEYS.history, result.nextHistory);
        }
        return result.nextHistory;
      });
      showToast(
        params.isMovie || completedResult
          ? 'Marked as watched'
          : `Marked S${params.season}, E${params.episodeNumber} as watched`
      );
    },
    [showToast]
  );

  const clearWatchHistory = useCallback(() => {
    if (isAuthenticatedRef.current) {
      writeStorage(STORAGE_KEYS.history, []);
    }
    setWatchHistory([]);
    showToast('Cleared Continue watching');
  }, [showToast]);

  const toggleEpisodeWatched = useCallback(
    (animeId: string, season: number, episodeNumber: number) => {
      if (!isAuthenticatedRef.current) {
        showToast('Sign in to track watched episodes');
        requestAuth();
        return;
      }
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
    [requestAuth, showToast]
  );

  const isEpisodeWatched = useCallback(
    (animeId: string, season: number, episodeNumber: number) =>
      Boolean(watchedEpisodes[`${animeId}:s${season}:e${episodeNumber}`]),
    [watchedEpisodes]
  );

  const updateDisplayName = useCallback(
    (name: string) => {
      if (!isAuthenticatedRef.current) return;
      const clean = name.trim() || DEFAULT_PROFILE.name;
      setUserProfile((prev) => {
        const next = { ...prev, name: clean };
        writeStorage(STORAGE_KEYS.profile, next);
        return next;
      });
    },
    []
  );

  const signInWithProvider = useCallback(
    async (
      provider: AuthProviderId,
      details?: { name?: string; email?: string }
    ) => {
      const providerNames: Record<AuthProviderId, string> = {
        telegram: 'Telegram',
        x: 'X',
        apple: 'Apple',
        google: 'Google',
        anilist: 'AniList',
        mal: 'MyAnimeList',
        kitsu: 'Kitsu',
        email: 'Email',
        guest: 'Guest',
      };
      const baseName =
        details?.name?.trim() ||
        (provider === 'email' && details?.email
          ? details.email.split('@')[0]
          : '') ||
        userProfile.name;
      const next: UserProfileState = {
        name:
          baseName && baseName !== 'Profile'
            ? baseName
            : providerNames[provider] + ' User',
        email: details?.email?.trim() || userProfile.email,
        provider,
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile(next);
      writeStorage(STORAGE_KEYS.profile, next);
      showToast(`Signed in with ${providerNames[provider]}`);
    },
    [showToast, userProfile.email, userProfile.name]
  );

  const applyEmailSession = useCallback(
    (user: AuthUser, token: string) => {
      setStoredAuthToken(token);
      setCurrentUser(user);
      const next: UserProfileState = {
        ...DEFAULT_PROFILE,
        name: user.name || user.email.split('@')[0] || 'User',
        handle: (user.name || user.email.split('@')[0] || 'fuyu_member')
          .toLowerCase()
          .replace(/[^a-z0-9_.-]/g, '_'),
        email: user.email,
        provider: 'email',
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile(next);
      writeStorage(STORAGE_KEYS.profile, next);
      isAuthenticatedRef.current = true;
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (input: { email: string; password: string; name?: string }) => {
      const result = await apiSignup(input);
      if (!result.ok) {
        throw new Error(result.error);
      }
      applyEmailSession(result.user, result.token);
      showToast('Account created — signed in');
      flushPendingAuthIntent();
    },
    [applyEmailSession, flushPendingAuthIntent, showToast]
  );

  const signInWithEmail = useCallback(
    async (input: { email: string; password: string }) => {
      const result = await apiLogin(input);
      if (!result.ok) {
        throw new Error(result.error);
      }
      applyEmailSession(result.user, result.token);
      showToast('Signed in');
      flushPendingAuthIntent();
    },
    [applyEmailSession, flushPendingAuthIntent, showToast]
  );

  const signInWithKitsu = useCallback(
    async (input: { username: string; password: string }) => {
      const result = await apiLoginKitsu(input);
      if (!result.ok) throw new Error(result.error);
      setStoredAuthToken(result.token);
      setCurrentUser(result.user);
      const next: UserProfileState = {
        ...DEFAULT_PROFILE,
        name: result.user.name || 'Kitsu User',
        handle: (result.user.name || 'kitsu_user')
          .toLowerCase()
          .replace(/[^a-z0-9_.-]/g, '_'),
        email: result.user.email.includes('@oauth.local') ? undefined : result.user.email,
        provider: 'kitsu',
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile(next);
      writeStorage(STORAGE_KEYS.profile, next);
      isAuthenticatedRef.current = true;
      const lists = await fetchProviderLists('kitsu', result.token);
      if (lists.ok) {
        setWatchStatusMap((prev) => {
          const merged = { ...prev };
          for (const entry of lists.entries) {
            const status = entry.status as WatchStatus;
            if (['watching', 'planToWatch', 'completed', 'dropped', 'paused'].includes(status)) {
              merged[entry.animeId] = status;
            }
          }
          return merged;
        });
        setLibraryIds((prev) => Array.from(new Set([...prev, ...lists.entries.map((entry) => entry.animeId)])));
        showToast(`Imported ${lists.count} titles from Kitsu`);
      } else {
        showToast('Signed in with Kitsu (list import skipped)');
      }
      flushPendingAuthIntent();
    },
    [flushPendingAuthIntent, showToast]
  );

  const signOut = useCallback(async () => {
    const token = getStoredAuthToken();
    try {
      await logoutRemote(token);
    } finally {
      clearAllUserSessionData();
      showToast('Signed out');
    }
  }, [clearAllUserSessionData, showToast]);


  const playUiFeedbackSound = useCallback(() => {
    try {
      if (!settings.soundEffects) return;
      if (settings.soundVolume === 'off') return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 760;
      const vol = settings.soundVolume === 'quiet' ? 0.03 : 0.07;
      gain.gain.value = vol;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
      osc.stop(ctx.currentTime + 0.09);
      window.setTimeout(() => {
        void ctx.close();
      }, 120);
    } catch {
      // ignore autoplay / audio restrictions
    }
  }, [settings.soundEffects, settings.soundVolume]);

  const updateUserProfile = useCallback((partial: Partial<UserProfileState>) => {
    if (!isAuthenticatedRef.current) return;
    setUserProfile((prev) => {
      const next = { ...prev, ...partial };
      writeStorage(STORAGE_KEYS.profile, next);
      return next;
    });
  }, []);

  const updateSettings = useCallback((partial: Partial<AppSettingsState>) => {
    setSettings((prev) => {
      const next = {
        ...prev,
        ...partial,
        subtitles: partial.subtitles
          ? { ...prev.subtitles, ...partial.subtitles }
          : prev.subtitles,
        keyboardShortcuts: partial.keyboardShortcuts
          ? { ...prev.keyboardShortcuts, ...partial.keyboardShortcuts }
          : prev.keyboardShortcuts,
      };
      return next;
    });
  }, []);

  const updateSubtitles = useCallback((partial: Partial<SubtitleStyleSettings>) => {
    setSettings((prev) => ({
      ...prev,
      subtitles: {
        ...prev.subtitles,
        ...partial,
      },
    }));
  }, []);

  const resetSubtitleStyle = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      subtitles: { ...DEFAULT_SUBTITLE_STYLE },
    }));
    showToast('Reset subtitle style to default');
  }, [showToast]);

  const resetAllSettings = useCallback(() => {
    setSettings({ ...DEFAULT_APP_SETTINGS });
    writeStorage(STORAGE_KEYS.settings, DEFAULT_APP_SETTINGS);
    showToast('Restored default device settings');
  }, [showToast]);

  const clearAppCache = useCallback(() => {
    if (isAuthenticatedRef.current) {
      writeStorage(STORAGE_KEYS.history, []);
    } else {
      try {
        localStorage.removeItem(STORAGE_KEYS.history);
      } catch {
        // Ignore storage errors
      }
    }
    setWatchHistory([]);
    showToast('Cleared playback watch cache');
  }, [showToast]);

  const toggleTheme = useCallback(() => {
    setSettings((prev) => {
      const nextTheme = prev.theme === 'light' ? 'dark' : 'light';
      return { ...prev, theme: nextTheme };
    });
  }, []);

  const openSettings = useCallback((tab?: SettingsTab) => {
    const targetTab: SettingsTab =
      tab ?? (isAuthenticatedRef.current ? 'account' : 'appearance');
    setSettingsTab(targetTab);
    setSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!activePlayer) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [activePlayer]);

  const openPlayer = useCallback(
    (
      animeId: string,
      season: number = 1,
      episodeNumber: number = 1,
      resumeSeconds?: number
    ) => {
      void requestBrowserLandscape(document.documentElement);
      setActivePlayer({
        animeId,
        season,
        episodeNumber,
        resumeSeconds:
          typeof resumeSeconds === 'number' &&
          Number.isFinite(resumeSeconds) &&
          resumeSeconds >= 1
            ? Math.floor(resumeSeconds)
            : undefined,
      });
    },
    []
  );

  const closePlayer = useCallback(() => {
    void releaseBrowserLandscape();
    setActivePlayer(null);
  }, []);

  const [scheduledShowIds, setScheduledShowIds] = useState<string[]>(() =>
    readStringArray('fuyutsuki_scheduled_shows_v1')
  );
  useEffect(() => {
    try {
      localStorage.setItem('fuyutsuki_scheduled_shows_v1', JSON.stringify(scheduledShowIds));
    } catch {}
  }, [scheduledShowIds]);

  const [notifications, setNotifications] = useState<
    Array<{ id: string; title: string; body: string; timestamp: number; read: boolean; animeId?: string }>
  >(() => {
    return readStorage('fuyutsuki_notifications_v1', []);
  });
  useEffect(() => {
    try {
      localStorage.setItem('fuyutsuki_notifications_v1', JSON.stringify(notifications));
    } catch {}
  }, [notifications]);

  const toggleScheduleShow = useCallback(
    (animeId: string, title?: string) => {
      setScheduledShowIds((prev) => {
        const exists = prev.includes(animeId);
        const next = exists ? prev.filter((id) => id !== animeId) : [...prev, animeId];
        if (exists) {
          showToast(title ? `Removed "${title}" from schedule` : 'Removed from schedule');
        } else {
          showToast('Added to your schedule');
          showToast("You'll see it in your Notifications when it airs.");
          setNotifications((nPrev) => [
            {
              id: `notif-${Date.now()}`,
              title: title ? `Added to Schedule: ${title}` : 'Added to Schedule',
              body: "You'll see it in your Notifications when it airs.",
              timestamp: Date.now(),
              read: false,
              animeId,
            },
            ...nPrev,
          ]);
        }
        return next;
      });
    },
    [showToast]
  );

  const isScheduledShow = useCallback(
    (animeId: string) => scheduledShowIds.includes(animeId),
    [scheduledShowIds]
  );

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const hasUnreadNotifications = useMemo(() => {
    return notifications.some((n) => !n.read) || scheduledShowIds.length > 0;
  }, [notifications, scheduledShowIds]);

  const [completedAtMap, setCompletedAtMap] = useState<Record<string, number>>(() => {
    const raw = readRecord<unknown>(STORAGE_KEYS.completedAt);
    const cleaned: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        cleaned[key] = value;
      }
    }
    return cleaned;
  });
  const completedAtRef = useRef<Record<string, number>>(completedAtMap);
  useEffect(() => {
    completedAtRef.current = completedAtMap;
  }, [completedAtMap]);

  const getCompletedAt = useCallback(
    (animeId: string): number | null => {
      const value = completedAtMap[animeId];
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
    },
    [completedAtMap]
  );

  const markAnimeCompleted = useCallback(
    (animeId: string, title?: string): { alreadyCompleted: boolean; completedAt: number } => {
      const existing = completedAtRef.current[animeId];
      const { value, preserved } = shouldPreserveCompletedAt(existing, Date.now());
      if (preserved) {
        const formatted = formatCardDate(value);
        showToast(formatted ? `Already marked completed · ${formatted}` : 'Already marked completed');
        return { alreadyCompleted: true, completedAt: value };
      }
      const next = { ...completedAtRef.current, [animeId]: value };
      completedAtRef.current = next;
      setCompletedAtMap(next);
      writeStorage(STORAGE_KEYS.completedAt, next);
      if (isAuthenticatedRef.current) {
        setWatchStatusMap((prev) => setAnimeWatchStatus(prev, animeId, 'completed'));
      }
      showToast(title ? `Marked ${title} completed` : 'Marked as completed');
      return { alreadyCompleted: false, completedAt: value };
    },
    [showToast]
  );

  const recordCompletionIfFinal = useCallback(
    (params: {
      animeId: string;
      totalEpisodes?: number | null;
      animeStatus?: string | null;
      isMovie?: boolean;
      currentEpisode?: number | null;
      currentTime?: number | null;
      duration?: number | null;
      ended?: boolean;
    }) => {
      if (!params.animeId) return;
      if (!canAutoCompleteOnWatch(params)) return;
      const existing = completedAtRef.current[params.animeId];
      const { value, preserved } = shouldPreserveCompletedAt(existing, Date.now());
      if (preserved) return;
      const next = { ...completedAtRef.current, [params.animeId]: value };
      completedAtRef.current = next;
      setCompletedAtMap(next);
      writeStorage(STORAGE_KEYS.completedAt, next);
      if (isAuthenticatedRef.current) {
        setWatchStatusMap((prev) => setAnimeWatchStatus(prev, params.animeId, 'completed'));
      }
    },
    []
  );

  const [activeCard, setActiveCard] = useState<{
    anime: AnimeEntry;
    sourceRect?: { left: number; top: number; width: number; height: number } | null;
  } | null>(null);

  const anyModalOpen = Boolean(
    activePlayer || isSettingsOpen || isProfileOpen || isAuthOpen || isQuickSearchOpen || activeCard
  );

  const openCollectibleCard = useCallback(
    (anime: AnimeEntry, sourceEl?: HTMLElement | null) => {
      if (!anime?.id) return;
      if (activePlayer || isSettingsOpen || isProfileOpen || isAuthOpen || isQuickSearchOpen || activeCard) {
        return;
      }
      let sourceRect: { left: number; top: number; width: number; height: number } | null = null;
      if (sourceEl && typeof sourceEl.getBoundingClientRect === 'function') {
        const rect = sourceEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          sourceRect = {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          };
        }
      }
      setActiveCard({ anime, sourceRect });
    },
    [activePlayer, isSettingsOpen, isProfileOpen, isAuthOpen, isQuickSearchOpen, activeCard]
  );

  const closeCollectibleCard = useCallback(() => {
    setActiveCard(null);
  }, []);

  const bannerCandidates = filterHeroBannerItems(trendingAnime, 15);
  const heroAnime =
    bannerCandidates.length > 0
      ? bannerCandidates
      : trendingAnime
          .filter((a) => a.bannerImage || a.heroUrl || a.posterUrl)
          .slice(0, 15);

  return (
    <AppStateContext.Provider
      value={{
        trendingAnime,
        heroAnime,
        isLoadingTrending,
        isLiveAniList,
        reloadTrending,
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
        removeAnimeHistory,
        markContinueEpisodeWatched,
        clearWatchHistory,
        watchedEpisodes,
        toggleEpisodeWatched,
        isEpisodeWatched,
        userProfile,
        aniListLists,
        aniListFavorites,
        aniListUserName,
        aniListSyncStatus,
        currentUser,
        isAuthenticated,
        isAuthChecking,
        requestAuth,
        getPendingAuthPath,
        updateDisplayName,
        settings,
        effectiveTheme,
        updateSettings,
        updateSubtitles,
        resetSubtitleStyle,
        resetAllSettings,
        clearAppCache,
        toggleTheme,
        isSidebarOpen,
        setSidebarOpen,
        isSettingsOpen,
        settingsTab,
        openSettings,
        closeSettings,
        isQuickSearchOpen,
        setQuickSearchOpen,
        activePlayer,
        openPlayer,
        closePlayer,
        isProfileOpen,
        setProfileOpen,
        isAuthOpen,
        setAuthOpen,
        signInWithProvider,
        signUpWithEmail,
        signInWithEmail,
        signInWithKitsu,
        signOut,
        toastMessage,
        showToast,
        playUiFeedbackSound,
        updateUserProfile,
        scheduledShowIds,
        toggleScheduleShow,
        isScheduledShow,
        notifications,
        markNotificationRead,
        clearAllNotifications,
        hasUnreadNotifications,
        completedAtMap,
        getCompletedAt,
        markAnimeCompleted,
        recordCompletionIfFinal,
        activeCard,
        openCollectibleCard,
        closeCollectibleCard,
        anyModalOpen,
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
