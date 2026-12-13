import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Info,
  Link2,
  MoreHorizontal,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Star,
  Tv,
  X,
} from 'lucide-react';
import { getInitials } from '../utils/libraryData';
import { useAppState } from '../context/AppStateContext';
import { browseAniListAnime, fetchAnimeMovies } from '../api/anilist';
import type { AnimeEntry } from '../data/mockData';
import { pickRandomCatalogId } from '../utils/catalog';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AmbientColorBackdrop } from '../components/AmbientColorBackdrop';
import {
  buildContinueWatchingBlocks,
  buildFavoriteGenres,
  buildFranchiseCollections,
  buildProfilePlaylists,
  buildProfileTrailers,
  computeProfileStats,
  fetchAniListPublicProfile,
  fetchKitsuPublicProfile,
  fetchMalPublicProfile,
  readLinkedAccounts,
  writeLinkedAccounts,
  type ExternalUserProfile,
  type LinkedAccountConfig,
  type TrackerProvider,
  type TrailerCardItem,
  type VideoEssayItem,
} from '../utils/profileData';
import {
  buildSimilarTasteItems,
  buildVideoEssays,
  fetchRelatedPodcastEpisodes,
  hydrateCommunityUsers,
  fetchActiveAniListUsers,
} from '../utils/communityAccounts';
import {
  deriveProfilePaletteFromHex,
  BANNER_PRESETS,
  extractPaletteFromImageUrl,
  resolveProfileBackgroundState,
  writeActiveProfilePalette,
  type BannerPresetId,
  type ProfileColorPalette,
} from '../utils/profileColor';
import { useUsernameFont } from '../utils/fontLoader';

const PROFILE_AVATAR_STORAGE_KEY = 'anikura_profile_avatar_v1';

const PROVIDER_LABELS: Record<TrackerProvider, { label: string; colorClass: string }> = {
  google: { label: 'Google', colorClass: 'bg-[#4285F4]/25 text-[#93C5FD] border-[#4285F4]/40' },
  anilist: { label: 'AniList', colorClass: 'bg-[#02A9FF]/25 text-[#7DD3FC] border-[#02A9FF]/40' },
  mal: { label: 'MAL', colorClass: 'bg-[#2E51A2]/35 text-[#BFDBFE] border-[#2E51A2]/50' },
  kitsu: { label: 'Kitsu', colorClass: 'bg-[#F75239]/25 text-[#FCA5A5] border-[#F75239]/40' },
};

function readCustomAvatar(): string {
  try {
    return localStorage.getItem(PROFILE_AVATAR_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeCustomAvatar(url: string) {
  try {
    if (url.trim()) {
      localStorage.setItem(PROFILE_AVATAR_STORAGE_KEY, url.trim());
    } else {
      localStorage.removeItem(PROFILE_AVATAR_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function ProfileAnimeShelf({
  title,
  items,
  unavailable,
}: {
  title: string;
  items: AnimeEntry[];
  unavailable?: boolean;
}) {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-2xl font-extrabold tracking-tight text-white">
        {title}
      </h2>
      {items.length > 0 ? (
        <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          {items.map((anime) => (
            <Link
              key={anime.id}
              to={`/anime/${anime.id}`}
              state={{ anime }}
              className="group w-[142px] shrink-0 sm:w-[162px]"
            >
              <div className="aspect-[2/3] overflow-hidden rounded-xl bg-black/40 shadow-lg ring-1 ring-white/12">
                <ArtworkDisplay
                  imageUrl={anime.posterUrl || anime.heroUrl}
                  alt={anime.title}
                  title={anime.title}
                  artTheme={anime.artTheme}
                  variant="poster"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <p className="mt-2 line-clamp-2 text-sm font-semibold text-white">
                {anime.title}
              </p>
              <p className="mt-1 truncate text-xs text-white/60">
                {anime.releaseYear || anime.studio || 'Anime'}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-5 text-sm text-white/60">
          {unavailable
            ? 'AniList could not load this list right now.'
            : 'No publicly visible titles in this list.'}
        </p>
      )}
    </section>
  );
}

export function Profile() {
  const navigate = useNavigate();
  const { username: routeUsername } = useParams<{ username?: string }>();
  const publicUsername = routeUsername?.trim() || '';
  const isPublicProfile = Boolean(publicUsername);
  const {
    trendingAnime,
    catalogMap,
    registerEntries,
    libraryIds,
    toggleLibrary,
    isInLibrary,
    watchStatusMap,
    favoriteIds,
    toggleFavorite,
    isFavorite,
    watchHistory,
    watchedEpisodes,
    userProfile,
    settings,
    updateDisplayName,
    updateUserProfile,
    openPlayer,
    openSettings,
    showToast,
  } = useAppState();
  const { fontStack } = useUsernameFont(userProfile.usernameFont);

  const [linkedAccounts, setLinkedAccounts] = useState<
    Record<TrackerProvider, LinkedAccountConfig | null>
  >(() => readLinkedAccounts());
  const [externalProfile, setExternalProfile] = useState<ExternalUserProfile | null>(null);
  useEffect(() => {
    if (!routeUsername?.trim()) return;
    const controller = new AbortController();
    let cancelled = false;
    (async () => {
      const al = await fetchAniListPublicProfile(
        routeUsername.trim(),
        undefined,
        controller.signal
      );
      if (!cancelled && al) setExternalProfile(al);
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [routeUsername]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isPublicProfileLoading, setPublicProfileLoading] = useState(
    Boolean(publicUsername)
  );
  const [publicProfileError, setPublicProfileError] = useState(false);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string>(
    () => readCustomAvatar() || userProfile.avatarUrl || ''
  );
  const [avatarImgError, setAvatarImgError] = useState(false);

  const [extraMovies, setExtraMovies] = useState<AnimeEntry[]>([]);
  const [extraTopRated, setExtraTopRated] = useState<AnimeEntry[]>([]);

  // Interactive modals & menus
  const [isStatsModalOpen, setStatsModalOpen] = useState(false);
  const [isEditModalOpen, setEditModalOpen] = useState(false);
  const [isBannerModalOpen, setBannerModalOpen] = useState(false);
  const [editBannerUrl, setEditBannerUrl] = useState(userProfile.bannerUrl || 'meadow');
  const [isMoreMenuOpen, setMoreMenuOpen] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [activeTrailer, setActiveTrailer] = useState<TrailerCardItem | null>(null);
  const [activeEssay, setActiveEssay] = useState<VideoEssayItem | null>(null);

  // Edit profile form state
  const [editName, setEditName] = useState(userProfile.name);
  const [editAvatar, setEditAvatar] = useState(customAvatarUrl);
  const [editAniListUser, setEditAniListUser] = useState(
    linkedAccounts.anilist?.username || ''
  );
  const [editMalUser, setEditMalUser] = useState(linkedAccounts.mal?.username || '');
  const [editKitsuUser, setEditKitsuUser] = useState(linkedAccounts.kitsu?.username || '');
  const [editGoogleName, setEditGoogleName] = useState(
    linkedAccounts.google?.username || ''
  );

  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isPublicProfile) {
      setPublicProfileLoading(false);
      setPublicProfileError(false);
      return;
    }

    const controller = new AbortController();
    setExternalProfile(null);
    setPublicProfileError(false);
    setPublicProfileLoading(true);
    fetchAniListPublicProfile(publicUsername, undefined, controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return;
        if (profile) {
          setExternalProfile(profile);
          registerEntries(profile.entries || []);
        } else {
          setPublicProfileError(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setPublicProfileError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPublicProfileLoading(false);
      });

    return () => controller.abort();
  }, [isPublicProfile, publicUsername, registerEntries]);

  // Sync linked providers only for the local owner's profile.
  useEffect(() => {
    if (isPublicProfile) return;
    const anilistCfg = linkedAccounts.anilist;
    const malCfg = linkedAccounts.mal;
    const kitsuCfg = linkedAccounts.kitsu;
    if (!anilistCfg?.username && !anilistCfg?.token && !malCfg?.username && !kitsuCfg?.username) {
      setExternalProfile(null);
      return;
    }

    const controller = new AbortController();
    setIsSyncing(true);

    async function syncConnectedProfile() {
      try {
        if (anilistCfg?.username || anilistCfg?.token) {
          const al = await fetchAniListPublicProfile(
            anilistCfg.username || '',
            anilistCfg.token,
            controller.signal
          );
          if (al && !controller.signal.aborted) {
            setExternalProfile(al);
            return;
          }
        }
        if (malCfg?.username) {
          const mal = await fetchMalPublicProfile(malCfg.username, controller.signal);
          if (mal && !controller.signal.aborted) {
            setExternalProfile(mal);
            return;
          }
        }
        if (kitsuCfg?.username) {
          const kitsu = await fetchKitsuPublicProfile(kitsuCfg.username, controller.signal);
          if (kitsu && !controller.signal.aborted) {
            setExternalProfile(kitsu);
          }
        }
      } catch {
        // Fallback gracefully to local profile & catalog
      } finally {
        if (!controller.signal.aborted) {
          setIsSyncing(false);
        }
      }
    }

    syncConnectedProfile();
    return () => controller.abort();
  }, [isPublicProfile, linkedAccounts]);

  // Hydrate movies & top-rated catalogs for Movies & OVAs + Completed Masterpieces
  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([
      fetchAnimeMovies(12, controller.signal),
      browseAniListAnime({ sort: 'SCORE', perPage: 16 }, controller.signal),
    ])
      .then(([moviesRes, topRes]) => {
        if (controller.signal.aborted) return;
        const collected: AnimeEntry[] = [];
        if (moviesRes.status === 'fulfilled' && moviesRes.value.length > 0) {
          setExtraMovies(moviesRes.value);
          collected.push(...moviesRes.value);
        }
        if (topRes.status === 'fulfilled' && topRes.value.length > 0) {
          setExtraTopRated(topRes.value);
          collected.push(...topRes.value);
        }
        if (collected.length > 0) registerEntries(collected);
      })
      .catch(() => {
        // Rely cleanly on local trendingAnime
      });

    return () => controller.abort();
  }, [registerEntries]);

  // Close popovers on outside click / Escape
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
      if (!target?.closest('[data-profile-row-menu]')) {
        setOpenRowMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setOpenRowMenuId(null);
        setStatsModalOpen(false);
        setEditModalOpen(false);
        setActiveTrailer(null);
        setActiveEssay(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Resolve local tracked collections cleanly from AppStateContext + catalogMap
  const combinedPool = useMemo(() => {
    const map = new Map<string, AnimeEntry>();
    for (const item of [...trendingAnime, ...extraTopRated, ...extraMovies]) {
      if (item?.id && !map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values());
  }, [trendingAnime, extraTopRated, extraMovies]);
  const profilePool = isPublicProfile ? externalProfile?.entries ?? [] : combinedPool;

  const favoriteEntries = useMemo(() => {
    if (isPublicProfile) return externalProfile?.favorites ?? [];
    return favoriteIds.map((id) => catalogMap[id]).filter(Boolean) as AnimeEntry[];
  }, [isPublicProfile, externalProfile, favoriteIds, catalogMap]);

  const watchingEntries = useMemo(() => {
    if (isPublicProfile) return externalProfile?.watching ?? [];
    return Object.entries(watchStatusMap)
      .filter(([, s]) => s === 'watching')
      .map(([id]) => catalogMap[id])
      .filter(Boolean) as AnimeEntry[];
  }, [isPublicProfile, externalProfile, watchStatusMap, catalogMap]);

  const completedEntries = useMemo(() => {
    if (isPublicProfile) return externalProfile?.completed ?? [];
    const tracked = Object.entries(watchStatusMap)
      .filter(([, s]) => s === 'completed')
      .map(([id]) => catalogMap[id])
      .filter(Boolean) as AnimeEntry[];
    if (tracked.length >= 4) return tracked;
    const highRated = [...combinedPool]
      .sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0))
      .slice(0, 10);
    return [...tracked, ...highRated.filter((a) => !tracked.some((t) => t.id === a.id))];
  }, [isPublicProfile, externalProfile, watchStatusMap, catalogMap, combinedPool]);

  const planEntries = useMemo(() => {
    if (isPublicProfile) return externalProfile?.planToWatch ?? [];
    return Object.entries(watchStatusMap)
      .filter(([, s]) => s === 'planToWatch')
      .map(([id]) => catalogMap[id])
      .filter(Boolean) as AnimeEntry[];
  }, [isPublicProfile, externalProfile, watchStatusMap, catalogMap]);

  const trackedEntries = useMemo(() => {
    if (isPublicProfile) return externalProfile?.entries ?? [];
    const ids = new Set<string>([
      ...favoriteIds,
      ...libraryIds,
      ...Object.keys(watchStatusMap),
      ...watchHistory.map((h) => h.animeId),
    ]);
    return Array.from(ids)
      .map((id) => catalogMap[id])
      .filter(Boolean) as AnimeEntry[];
  }, [isPublicProfile, externalProfile?.entries, favoriteIds, libraryIds, watchStatusMap, watchHistory, catalogMap]);

  const stats = useMemo(
    () =>
      computeProfileStats({
        watchStatusMap,
        watchedEpisodes,
        watchHistory,
        favoriteIds: isPublicProfile
          ? (externalProfile?.favorites ?? []).map((entry) => entry.id)
          : favoriteIds,
        catalogMap,
        externalStats: externalProfile?.stats,
      }),
    [isPublicProfile, watchStatusMap, watchedEpisodes, watchHistory, favoriteIds, catalogMap, externalProfile]
  );

  // Hero banner backdrop & dedicated PFP URL
  const topAnimeForHero = isPublicProfile
    ? favoriteEntries[0] || watchingEntries[0] || trackedEntries[0]
    : favoriteEntries[0] ||
      watchingEntries[0] ||
      trackedEntries[0] ||
      [...combinedPool].sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0))[0] ||
      combinedPool[0];

  const backgroundState = useMemo(
    () =>
      resolveProfileBackgroundState({
        userBannerSetting: isPublicProfile ? undefined : userProfile.bannerUrl,
        externalBannerUrl: externalProfile?.bannerUrl,
        topAnimeHeroUrl: topAnimeForHero?.heroUrl,
        topAnimeBannerImage: topAnimeForHero?.bannerImage,
        topAnimePosterUrl: topAnimeForHero?.posterUrl,
        topAnimeCoverColor: topAnimeForHero?.coverColor,
        topAnimeAccent: topAnimeForHero?.artTheme?.accent,
      }),
    [
      userProfile.bannerUrl,
      isPublicProfile,
      externalProfile?.bannerUrl,
      topAnimeForHero?.heroUrl,
      topAnimeForHero?.bannerImage,
      topAnimeForHero?.posterUrl,
      topAnimeForHero?.coverColor,
      topAnimeForHero?.artTheme?.accent,
    ]
  );

  const heroPortraitUrl = backgroundState.heroImageUrl;
  const heroAmbientBackdrop = backgroundState.ambientBackdropUrl;
  const dynamicAmbientColors = settings.dynamicAmbientColors;
  const profileAmbientColor = isPublicProfile
    ? ''
    : userProfile.profileAmbientColor || '';
  const initialProfilePalette = useMemo(
    () =>
      profileAmbientColor
        ? deriveProfilePaletteFromHex(profileAmbientColor)
        : backgroundState.initialPalette,
    [profileAmbientColor, backgroundState.initialPalette]
  );

  const profileAvatarUrl = isPublicProfile
    ? externalProfile?.avatarUrl || ''
    : customAvatarUrl ||
      userProfile.avatarUrl ||
      externalProfile?.avatarUrl ||
      '';

  useEffect(() => {
    setAvatarImgError(false);
  }, [profileAvatarUrl]);

  const [palette, setPalette] = useState<ProfileColorPalette>(
    () => initialProfilePalette
  );

  useEffect(() => {
    setPalette(initialProfilePalette);
  }, [initialProfilePalette]);

  useEffect(() => {
    if (!dynamicAmbientColors || !heroPortraitUrl || profileAmbientColor) return;
    let cancelled = false;
    extractPaletteFromImageUrl(heroPortraitUrl, backgroundState.initialPalette).then(
      (extracted) => {
        if (!cancelled) {
          setPalette(extracted);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [
    dynamicAmbientColors,
    heroPortraitUrl,
    profileAmbientColor,
    backgroundState.initialPalette,
  ]);

  useEffect(() => {
    writeActiveProfilePalette(palette);
  }, [palette]);

  const displayUsername = useMemo(() => {
    if (isPublicProfile) return externalProfile?.username || publicUsername;
    if (externalProfile?.username) return externalProfile.username;
    if (userProfile.name && userProfile.name !== 'Profile') return userProfile.name;
    return linkedAccounts.google?.username || 'HAYASE FUYUTSUKI';
  }, [isPublicProfile, publicUsername, externalProfile?.username, userProfile.name, linkedAccounts.google?.username]);

  // All 13 Apple Music sections data
  const latestReleaseAnime = useMemo(() => {
    if (isPublicProfile) {
      return externalProfile?.favorites?.[0] ||
        externalProfile?.watching?.[0] ||
        externalProfile?.entries?.[0];
    }
    if (watchHistory[0]) {
      const fromCatalog = catalogMap[watchHistory[0].animeId];
      if (fromCatalog) return fromCatalog;
    }
    return trackedEntries[0] || combinedPool[0];
  }, [isPublicProfile, externalProfile, watchHistory, catalogMap, trackedEntries, combinedPool]);

  const topAnimeList = useMemo(() => {
    const merged = isPublicProfile
      ? [...favoriteEntries, ...watchingEntries, ...completedEntries, ...planEntries]
      : [...favoriteEntries, ...watchingEntries, ...combinedPool];
    const seen = new Set<string>();
    return merged
      .filter((item) => {
        if (!item?.id || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      })
      .slice(0, 5);
  }, [isPublicProfile, favoriteEntries, watchingEntries, completedEntries, planEntries, combinedPool]);

  const franchises = useMemo(() => buildFranchiseCollections(profilePool, 8), [profilePool]);

  const moviesAndOvas = useMemo(() => {
    const movies = profilePool.filter(
      (a) =>
        a.mediaFormat === 'MOVIE' ||
        a.rawFormat === 'OVA' ||
        a.rawFormat === 'SPECIAL'
    );
    return (movies.length > 0 ? movies : profilePool.slice(5, 13)).slice(0, 8);
  }, [profilePool]);

  const trailersAndOpenings = useMemo(
    () => buildProfileTrailers(profilePool, 8),
    [profilePool]
  );

  const continueWatchingBlocks = useMemo(
    () => buildContinueWatchingBlocks(watchHistory, catalogMap, combinedPool),
    [watchHistory, catalogMap, combinedPool]
  );

  const profilePlaylists = useMemo(
    () =>
      buildProfilePlaylists({
        favoriteEntries,
        watchingEntries,
        planEntries,
        fallbackPool: profilePool,
      }),
    [favoriteEntries, watchingEntries, planEntries, profilePool]
  );

  const favoriteGenres = useMemo(
    () =>
      buildFavoriteGenres(
        trackedEntries,
        profilePool,
        externalProfile?.stats.favoriteGenres
      ),
    [trackedEntries, profilePool, externalProfile?.stats.favoriteGenres]
  );

  const cameosAndCrossovers = useMemo(() => {
    const relatedPool: AnimeEntry[] = [];
    for (const item of trackedEntries.slice(0, 4)) {
      for (const rel of item.relatedItems ?? []) {
        const match = catalogMap[rel.id];
        if (match) relatedPool.push(match);
      }
    }
    const base =
      relatedPool.length >= 4
        ? relatedPool
        : combinedPool.slice(8, 16);
    const seen = new Set<string>();
    return base
      .filter((a) => {
        if (seen.has(a.id)) return false;
        seen.add(a.id);
        return true;
      })
      .slice(0, 8);
  }, [trackedEntries, catalogMap, combinedPool]);

  const podcastAnimePool = useMemo(() => {
    if (!isPublicProfile) {
      return trackedEntries.length ? trackedEntries : combinedPool;
    }

    const publicEntries = externalProfile?.entries ?? [];
    const ranked = [
      ...watchingEntries,
      ...completedEntries,
      ...planEntries,
      ...favoriteEntries,
    ];
    const seen = new Set<string>();
    return [...ranked, ...publicEntries].filter((anime) => {
      if (seen.has(anime.id)) return false;
      seen.add(anime.id);
      return true;
    });
  }, [
    isPublicProfile,
    trackedEntries,
    combinedPool,
    externalProfile?.entries,
    watchingEntries,
    completedEntries,
    planEntries,
    favoriteEntries,
  ]);
  const [videoEssays, setVideoEssays] = useState(() =>
    buildVideoEssays(podcastAnimePool)
  );
  useEffect(() => {
    const controller = new AbortController();
    const fallback = buildVideoEssays(podcastAnimePool);
    setVideoEssays(fallback);
    fetchRelatedPodcastEpisodes(podcastAnimePool, controller.signal)
      .then((episodes) => {
        if (!controller.signal.aborted) setVideoEssays(episodes);
      })
      .catch(() => {
        if (!controller.signal.aborted) setVideoEssays(fallback);
      });
    return () => controller.abort();
  }, [podcastAnimePool]);
  const similarTastesBase = useMemo(
    () => buildSimilarTasteItems(combinedPool.slice(2)),
    [combinedPool]
  );
  const [communityUsers, setCommunityUsers] = useState(similarTastesBase);
  useEffect(() => {
    setCommunityUsers(similarTastesBase);
    const controller = new AbortController();
    (async () => {
      try {
        const live = await fetchActiveAniListUsers(40, controller.signal);
        if (controller.signal.aborted) return;
        if (live.length > 0) {
          setCommunityUsers(live);
          return;
        }
        const hydrated = await fetchActiveAniListUsers(40, controller.signal).then(async (live) => {
        if (live.length > 0) return live;
        return hydrateCommunityUsers(similarTastesBase, controller.signal);
      });
        if (!controller.signal.aborted) setCommunityUsers(hydrated);
      } catch {
        /* keep seed */
      }
    })();
    return () => controller.abort();
  }, [similarTastesBase]);
  const similarTastes = communityUsers;

  const connectedProviders = isPublicProfile
    ? []
    : (Object.keys(linkedAccounts) as TrackerProvider[]).filter(
        (p) => Boolean(linkedAccounts[p]?.username || linkedAccounts[p]?.token)
      );

  const handlePlayRandomEpisode = () => {
    const pool = trackedEntries.length > 0 ? trackedEntries : combinedPool;
    const pickedId = pickRandomCatalogId(pool);
    if (!pickedId) return;
    const anime = catalogMap[pickedId] || pool.find((a) => a.id === pickedId);
    const randomEp = Math.max(
      1,
      Math.floor(Math.random() * Math.min(anime?.totalEpisodes ?? 12, 12)) + 1
    );
    showToast(`Playing ${anime?.title || 'Anime'} · Episode ${randomEp}`);
    openPlayer(pickedId, 1, randomEp);
  };

  const handleShareProfile = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${displayUsername} — Anime Profile`,
          text: `${stats.completedCount} Completed Anime · ${stats.episodesWatched} Episodes Watched`,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // User canceled or Web Share unsupported; fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Profile link copied to clipboard');
    } catch {
      showToast(`Profile: ${displayUsername}`);
    }
  };

  const handleSaveEditProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPublicProfile) return;
    const trimmedName = editName.trim() || 'HAYASE FUYUTSUKI';
    const trimmedAvatar = editAvatar.trim();
    updateDisplayName(trimmedName);
    updateUserProfile({ name: trimmedName, avatarUrl: trimmedAvatar });
    setCustomAvatarUrl(trimmedAvatar);
    writeCustomAvatar(trimmedAvatar);

    const nextAccounts: Record<TrackerProvider, LinkedAccountConfig | null> = {
      google: editGoogleName.trim()
        ? { provider: 'google', username: editGoogleName.trim(), connectedAt: Date.now() }
        : null,
      anilist: editAniListUser.trim()
        ? {
            provider: 'anilist',
            username: editAniListUser.trim(),
            token: linkedAccounts.anilist?.token,
            connectedAt: Date.now(),
          }
        : linkedAccounts.anilist?.token
          ? linkedAccounts.anilist
          : null,
      mal: editMalUser.trim()
        ? { provider: 'mal', username: editMalUser.trim(), connectedAt: Date.now() }
        : null,
      kitsu: editKitsuUser.trim()
        ? { provider: 'kitsu', username: editKitsuUser.trim(), connectedAt: Date.now() }
        : null,
    };

    setLinkedAccounts(nextAccounts);
    writeLinkedAccounts(nextAccounts);
    setEditModalOpen(false);
    showToast('Profile updated');
  };

  if (
    isPublicProfile &&
    (isPublicProfileLoading ||
      (!publicProfileError &&
        externalProfile?.username.toLowerCase() !== publicUsername.toLowerCase()))
  ) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-black px-6 text-center text-sm text-white/70"
      >
        Loading AniList profile…
      </div>
    );
  }

  if (isPublicProfile && (publicProfileError || !externalProfile)) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
        <h1 className="text-2xl font-bold">Profile unavailable</h1>
        <p className="mt-2 max-w-md text-sm text-white/65">
          AniList could not load @{publicUsername}. The profile may not exist, may be private, or AniList may be temporarily unavailable.
        </p>
        <Link
          to="/profile"
          className="mt-5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black"
        >
          Return to your profile
        </Link>
      </main>
    );
  }

  return (
    <div
      className="relative isolate min-h-screen overflow-x-hidden pb-32 text-white"
      style={{ background: '#000000' }}
    >
      <AmbientColorBackdrop
        enabled={dynamicAmbientColors}
        imageUrl={heroAmbientBackdrop}
        fullPage={settings.fullPageAmbientColors}
        colorHex={profileAmbientColor || palette.sourceHex}
        gradient={
          settings.fullPageAmbientColors
            ? `linear-gradient(to bottom, rgba(0,0,0,0.12) 0%, ${palette.topGlow}66 20%, ${palette.midGlow}CC 50%, ${palette.bottomBg}F2 78%, ${palette.deepBg} 100%)`
            : `linear-gradient(to bottom, rgba(0,0,0,0.12) 0%, ${palette.topGlow}55 18%, ${palette.midGlow}CC 48%, ${palette.bottomBg}F2 78%, #000000 100%)`
        }
        testId="profile-ambient-background"
      />
      {/* Floating Apple Music Top Controls (`<` left, `[Share | ...]` pill right — IMG_5606 1-to-1) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 bg-gradient-to-b from-black/38 via-black/12 to-transparent">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.85rem)] pb-4 sm:px-8 sm:pt-5">
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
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
            onClick={handleShareProfile}
            aria-label="Share Profile"
            className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>

          {!isPublicProfile && (
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-label="Profile options"
              aria-expanded={isMoreMenuOpen}
              className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <AnimatePresence>
            {isMoreMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.16 }}
                className="liquid-glass-surface absolute top-13 right-0 z-50 w-56 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
              >
                {!isPublicProfile && <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setEditName(displayUsername);
                    setEditAvatar(profileAvatarUrl);
                    setEditModalOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                >
                  <Star className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>Edit Profile & Sync Accounts</span>
                </button>}
                {!isPublicProfile && <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setEditBannerUrl(userProfile.bannerUrl || 'meadow');
                    setBannerModalOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                >
                  <ImageIcon className="h-4 w-4 text-pink-300" aria-hidden="true" />
                  <span>Change Background</span>
                </button>}
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handlePlayRandomEpisode();
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                >
                  <Play className="h-4 w-4 fill-current text-white" aria-hidden="true" />
                  <span>Play Random Episode</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setStatsModalOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                >
                  <Info className="h-4 w-4 text-sky-300" aria-hidden="true" />
                  <span>View Watch Statistics</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    navigate('/my');
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                >
                  <Tv className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span>Open My Library</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    openSettings('account');
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                >
                  <Link2 className="h-4 w-4 text-white/75" aria-hidden="true" />
                  <span>App Settings</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        </div>
      </header>

      {/* 1. HERO HEADER (Seamless dissolve into derived background palette) */}
<section className="relative z-10 overflow-hidden">
        {/* Soft full-bleed ambient color atmosphere behind focal art (fades to 0% cleanly before bottom) */}
        {dynamicAmbientColors && (backgroundState.bannerPreset || heroAmbientBackdrop) && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] sm:h-[490px]"
            style={{
              maskImage:
                'linear-gradient(to bottom, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0.14) 74%, transparent 92%)',
              WebkitMaskImage:
                'linear-gradient(to bottom, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0.14) 74%, transparent 92%)',
            }}
          >
            {backgroundState.bannerPreset ? (
              <div
                className="h-full w-full scale-105 opacity-75 blur-xl"
                style={{ background: backgroundState.bannerPreset.cssGradient }}
              />
            ) : (
              <img
                src={heroAmbientBackdrop}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full scale-110 object-cover opacity-40 blur-2xl"
              />
            )}
          </div>
        )}

        {/* Centered focal portrait/banner layer with true vertical + horizontal feathering (zero cutoff line) */}
        <div
          className="relative mx-auto flex h-[370px] w-full max-w-4xl items-end justify-center sm:h-[450px]"
          style={{
            maskImage:
              'linear-gradient(to bottom, #000000 0%, #000000 30%, rgba(0,0,0,0.72) 52%, rgba(0,0,0,0.24) 72%, rgba(0,0,0,0.04) 85%, transparent 93%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, #000000 0%, #000000 30%, rgba(0,0,0,0.72) 52%, rgba(0,0,0,0.24) 72%, rgba(0,0,0,0.04) 85%, transparent 93%)',
          }}
        >
          <div
            className="h-full w-full"
            style={{
              maskImage:
                'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.72) 7%, #000000 18%, #000000 82%, rgba(0,0,0,0.72) 93%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.72) 7%, #000000 18%, #000000 82%, rgba(0,0,0,0.72) 93%, transparent 100%)',
            }}
          >
            {backgroundState.bannerPreset ? (
              <div
                className="h-full w-full"
                style={{ background: backgroundState.bannerPreset.cssGradient }}
              />
            ) : heroPortraitUrl ? (
              <img
                src={heroPortraitUrl}
                alt={displayUsername}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-[50%_20%]"
              />
            ) : (
              <div
                className="h-full w-full"
                style={{
                  background: `radial-gradient(circle at 50% 25%, ${palette.accentHex}55, transparent 70%)`,
                }}
              />
            )}
          </div>
        </div>

        {/* Continuous color-matched mist transition melting directly into palette.topGlow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[150px] h-[250px] sm:top-[200px] sm:h-[280px]"
          style={{
            background: dynamicAmbientColors
              ? `linear-gradient(to bottom, transparent 0%, ${palette.topGlow}36 32%, ${palette.topGlow}99 64%, ${palette.topGlow}EA 84%, ${palette.topGlow} 100%)`
              : 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.6) 58%, #000000 100%)',
          }}
        />

        {/* Centered Profile Identity + Stats Badge + 3 Circular Action Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 mx-auto -mt-28 flex max-w-3xl flex-col items-center px-4 text-center sm:-mt-32"
        >
          {/* Username */}
          <h1
            className={`mt-2.5 max-w-full break-words text-4xl font-black tracking-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.45)] sm:text-5xl md:text-6xl ${
              isPublicProfile ? '' : 'uppercase'
            }`}
            style={{
              fontFamily: isPublicProfile ? undefined : fontStack,
              color: isPublicProfile ? undefined : userProfile.usernameColor || undefined,
            }}
          >
            {displayUsername}
          </h1>

          {/* Synced provider pills if connected */}
          {connectedProviders.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
              {connectedProviders.map((prov) => (
                <span
                  key={prov}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${PROVIDER_LABELS[prov].colorClass}`}
                >
                  {PROVIDER_LABELS[prov].label}
                  {isSyncing ? (
                    <RefreshCw className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                  ) : null}
                </span>
              ))}
            </div>
          )}

          {isPublicProfile && externalProfile && (
            <p className="mt-2 text-sm font-medium text-white/75">
              {stats.completedCount.toLocaleString()} completed · {stats.episodesWatched.toLocaleString()} episodes · ★ {stats.meanScore}
            </p>
          )}

          {/* Profile actions: Stats + Avatar + Edit */}
          <div className="mt-5 flex items-center justify-center gap-7 sm:gap-9">
            <motion.button
              type="button"
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setStatsModalOpen(true)}
              aria-label="Watch statistics and info"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/18 bg-white/14 text-white shadow-lg backdrop-blur-xl transition-colors hover:bg-white/24 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <Info className="h-5 w-5" aria-hidden="true" />
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                if (isPublicProfile) return;
                setEditName(displayUsername);
                setEditAvatar(profileAvatarUrl);
                setEditModalOpen(true);
              }}
              disabled={isPublicProfile}
              aria-label={`Change ${displayUsername} profile picture`}
              title="Change profile picture"
              className="group relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-white/85 bg-[#1C1C1E] text-white shadow-[0_14px_36px_rgba(0,0,0,0.55)] ring-4 ring-black/20 transition-transform focus-visible:outline-2 focus-visible:outline-[#0A84FF] disabled:cursor-default sm:h-[88px] sm:w-[88px]"
            >
              {profileAvatarUrl && !avatarImgError ? (
                <img
                  src={profileAvatarUrl}
                  alt={`${displayUsername} profile picture`}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0A84FF]/80 via-[#1E293B] to-[#0F172A]">
                  <span className="text-xl font-black tracking-tight text-white">
                    {getInitials(displayUsername)}
                  </span>
                </div>
              )}
              {!isPublicProfile && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <Camera className="h-5 w-5 text-white" />
                </span>
              )}
            </motion.button>

            {!isPublicProfile && <motion.button
              type="button"
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                setEditName(displayUsername);
                setEditAvatar(profileAvatarUrl);
                setEditModalOpen(true);
              }}
              aria-label="Edit profile and linked accounts"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/18 bg-white/14 text-white shadow-lg backdrop-blur-xl transition-colors hover:bg-white/24 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <Star className="h-5 w-5" aria-hidden="true" />
            </motion.button>}
          </div>
        </motion.div>
      </section>

      {/* Main Content Sections */}
      <main className="relative z-10 mx-auto mt-7 max-w-5xl space-y-9 px-4 sm:px-8">
        {isPublicProfile && (
          <>
            {externalProfile?.publicDataIncomplete && (
              <p
                role="status"
                className="rounded-xl border border-amber-300/20 bg-amber-300/5 px-4 py-3 text-sm text-amber-100/80"
              >
                Some AniList list details could not be loaded. The profile information is available, but lists may be incomplete.
              </p>
            )}
            {externalProfile?.about && (
              <section aria-labelledby="public-profile-about-heading">
                <h2
                  id="public-profile-about-heading"
                  className="mb-2 text-2xl font-extrabold tracking-tight text-white"
                >
                  About {displayUsername}
                </h2>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/75">
                  {externalProfile.about}
                </p>
              </section>
            )}
            <ProfileAnimeShelf
              title="Favorites"
              items={favoriteEntries}
              unavailable={externalProfile?.publicDataIncomplete}
            />
            <ProfileAnimeShelf
              title="Watching"
              items={watchingEntries}
              unavailable={externalProfile?.publicDataIncomplete}
            />
            <ProfileAnimeShelf
              title="Completed"
              items={completedEntries}
              unavailable={externalProfile?.publicDataIncomplete}
            />
            <ProfileAnimeShelf
              title="Plan to Watch"
              items={planEntries}
              unavailable={externalProfile?.publicDataIncomplete}
            />
          </>
        )}

        {/* 2. LATEST RELEASE CARD (IMG_5606 1-to-1) */}
        {latestReleaseAnime && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.05 }}
            aria-label="Latest Release"
          >
            <div className="flex items-center gap-3.5 rounded-2xl border border-white/12 bg-white/[0.08] p-3 shadow-xl backdrop-blur-2xl">
              <Link
                to={`/anime/${latestReleaseAnime.id}`}
                state={{ anime: latestReleaseAnime }}
                className="flex min-w-0 flex-1 items-center gap-3.5"
              >
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-black/40 shadow-md">
                  <ArtworkDisplay
                    imageUrl={latestReleaseAnime.posterUrl || latestReleaseAnime.heroUrl}
                    alt={latestReleaseAnime.title}
                    artTheme={latestReleaseAnime.artTheme}
                    variant="poster"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-white/65">
                    {latestReleaseAnime.season
                      ? `${latestReleaseAnime.season} ${latestReleaseAnime.releaseYear}`
                      : latestReleaseAnime.releaseYear || '2026'}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-base font-bold leading-snug tracking-tight text-white">
                    {latestReleaseAnime.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-white/60">
                    {latestReleaseAnime.totalEpisodes
                      ? `${latestReleaseAnime.totalEpisodes} Episodes`
                      : 'Series'}{' '}
                    · {latestReleaseAnime.studio}
                  </p>
                </div>
              </Link>

              {!isPublicProfile && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={() =>
                    toggleLibrary(latestReleaseAnime.id, latestReleaseAnime.title)
                  }
                  aria-label={
                    isInLibrary(latestReleaseAnime.id)
                      ? `Remove ${latestReleaseAnime.title} from watchlist`
                      : `Add ${latestReleaseAnime.title} to watchlist`
                  }
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    isInLibrary(latestReleaseAnime.id)
                      ? 'border-[#38BDF8]/50 bg-[#38BDF8]/25 text-white'
                      : 'border-white/15 bg-white/14 text-white hover:bg-white/24'
                  }`}
                >
                  {isInLibrary(latestReleaseAnime.id) ? (
                    <Check className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Plus className="h-5 w-5" aria-hidden="true" />
                  )}
                </motion.button>
              )}
            </div>
          </motion.section>
        )}

        {/* 3. TOP ANIME LIST (IMG_5606 & IMG_5609 1-to-1) */}
        <section aria-labelledby="profile-top-anime-heading">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            {isPublicProfile ? (
              <h2
                id="profile-top-anime-heading"
                className="text-2xl font-extrabold tracking-tight text-white"
              >
                Top Anime
              </h2>
            ) : (
              <>
                <Link
                  to="/profile/top-anime"
                  id="profile-top-anime-heading"
                  className="group inline-flex items-center gap-1 text-2xl font-extrabold tracking-tight text-white hover:text-sky-200"
                >
                  <span>Top Anime</span>
                  <ChevronRight
                    className="h-5 w-5 stroke-[2.5] text-white/55 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/profile/top-anime"
                  className="inline-flex min-h-[36px] items-center rounded-full px-2.5 text-xs font-bold transition-colors hover:bg-white/10 hover:text-white"
                  style={{ color: palette.accentHex }}
                >
                  See All
                </Link>
              </>
            )}
          </div>

          <div className="divide-y divide-white/10">
            {topAnimeList.map((anime, index) => {
              const menuKey = `top-${anime.id}`;
              const isMenuOpen = openRowMenuId === menuKey;
              return (
                <motion.div
                  key={anime.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: index * 0.03 }}
                  className="relative flex min-h-[60px] items-center justify-between gap-3 py-2.5"
                >
                  <Link
                    to={`/anime/${anime.id}`}
                    state={{ anime }}
                    className="flex min-w-0 flex-1 items-center gap-3.5"
                  >
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-black/40">
                      <ArtworkDisplay
                        imageUrl={anime.posterUrl || anime.heroUrl}
                        alt={anime.title}
                        artTheme={anime.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-white">
                        {anime.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-white/60">
                        {anime.studio} · {anime.releaseYear || '2025'}
                      </p>
                    </div>
                  </Link>

                  {!isPublicProfile && (
                    <div data-profile-row-menu className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenRowMenuId((prev) => (prev === menuKey ? null : menuKey))
                      }
                      aria-label={`More actions for ${anime.title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/12 hover:text-white"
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
                              setOpenRowMenuId(null);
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
                              setOpenRowMenuId(null);
                              toggleFavorite(anime.id, anime.title);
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
                              setOpenRowMenuId(null);
                              toggleLibrary(anime.id, anime.title);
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
                  )}
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* 4. FRANCHISES (replaces 'Albums' in IMG_5609) */}
        <section aria-labelledby="profile-franchises-heading">
          <h2
            id="profile-franchises-heading"
            className="mb-3 text-2xl font-extrabold tracking-tight text-white"
          >
            Franchises
          </h2>
          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {franchises.map((franchise) => (
              <motion.div
                key={franchise.id}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link
                  to={`/anime/${franchise.primaryAnime.id}`}
                  state={{ anime: franchise.primaryAnime }}
                  className="group block"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-black/40 shadow-lg ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={franchise.coverUrl}
                      alt={franchise.name}
                      artTheme={franchise.primaryAnime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    {franchise.name}
                  </p>
                  <p className="truncate text-xs tabular-nums text-white/60">
                    {franchise.year} · {franchise.entryCount}{' '}
                    {franchise.entryCount === 1 ? 'Title' : 'Entries'}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* 5. MOVIES & OVAS (replaces 'Singles & EPs' in IMG_5610) */}
        <section aria-labelledby="profile-movies-heading">
          <div className="mb-3 flex items-center justify-between">
            <Link
              to="/movies"
              id="profile-movies-heading"
              className="group inline-flex items-center gap-1 text-2xl font-extrabold tracking-tight text-white hover:text-sky-200"
            >
              <span>Movies &amp; OVAs</span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-white/55 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {moviesAndOvas.map((movie) => (
              <motion.div
                key={`mov-${movie.id}`}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link
                  to={`/anime/${movie.id}`}
                  state={{ anime: movie }}
                  className="group block"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-black/40 shadow-lg ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={movie.posterUrl || movie.heroUrl}
                      alt={movie.title}
                      artTheme={movie.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    {movie.title}
                  </p>
                  <p className="truncate text-xs tabular-nums text-white/60">
                    {movie.releaseYear || '2025'}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* 6. TRAILERS & OPENINGS (replaces 'Music Videos' wide 16:9 carousel in IMG_5610) */}
        <section aria-labelledby="profile-trailers-heading">
          <div className="mb-3 flex items-center justify-between">
            <Link
              to="/browse"
              id="profile-trailers-heading"
              className="group inline-flex items-center gap-1 text-2xl font-extrabold tracking-tight text-white hover:text-sky-200"
            >
              <span>Trailers &amp; Openings</span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-white/55 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="scrollbar-hide -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {trailersAndOpenings.map((trailer) => (
              <motion.button
                key={trailer.id}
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
                className="group w-[292px] shrink-0 text-left sm:w-[340px]"
              >
                <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black/50 shadow-xl ring-1 ring-white/15">
                  <ArtworkDisplay
                    imageUrl={trailer.thumbnailUrl}
                    alt={trailer.title}
                    artTheme={trailer.anime.artTheme}
                    variant="hero"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent"
                  />
                  <span className="absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md ring-1 ring-white/20">
                    <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 truncate text-sm font-semibold text-white">
                  {trailer.title}
                </p>
                <p className="truncate text-xs tabular-nums text-white/60">
                  {trailer.year}
                </p>
              </motion.button>
            ))}
          </div>
        </section>

        {/* 7. CONTINUE WATCHING (replaces 'All Upcoming Concerts' date-block rows in IMG_5610 & IMG_5611) */}
        {!isPublicProfile && (
        <section aria-labelledby="profile-continue-heading">
          <div className="mb-2.5 flex items-center justify-between">
            <Link
              to="/continue-watching"
              id="profile-continue-heading"
              className="group inline-flex items-center gap-1 text-2xl font-extrabold tracking-tight text-white hover:text-sky-200"
            >
              <span>Continue Watching</span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-white/55 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="divide-y divide-white/10">
            {continueWatchingBlocks.map((item) => (
              <motion.button
                key={`cw-${item.animeId}-${item.season}-${item.episodeNumber}`}
                type="button"
                whileTap={{ scale: 0.99 }}
                onClick={() =>
                  openPlayer(
                    item.animeId,
                    item.season,
                    item.episodeNumber,
                    item.currentTime
                  )
                }
                className="flex min-h-[68px] w-full items-center gap-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
              >
                {/* Apple Music Calendar Date Block style adapted to Season/Episode */}
                <div className="flex h-13 w-13 shrink-0 flex-col items-center justify-center rounded-xl border border-white/12 bg-black/45 shadow-inner">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF453A]">
                    S{item.season} EP
                  </span>
                  <span className="text-lg font-black leading-none tabular-nums text-white">
                    {item.episodeNumber}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[15px] font-semibold text-white">
                      {item.title}
                    </p>
                    <span className="shrink-0 text-xs font-medium tabular-nums text-white/65">
                      {item.minutesLeftLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-white/60">
                    {item.episodeTitle}
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-white"
                      style={{ width: `${item.progressPercent}%` }}
                    />
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        </section>
        )}

        {/* 8. MY PLAYLISTS (replaces 'Artist Playlists' colored header cards in IMG_5611) */}
        {!isPublicProfile && <section aria-labelledby="profile-playlists-heading">
          <h2
            id="profile-playlists-heading"
            className="mb-3 text-2xl font-extrabold tracking-tight text-white"
          >
            My Playlists
          </h2>
          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {profilePlaylists.map((playlist) => (
              <motion.div
                key={playlist.id}
                whileTap={{ scale: 0.96 }}
                className="w-[170px] shrink-0 sm:w-[196px]"
              >
                <Link to={playlist.targetRoute} className="group block">
                  <div className="overflow-hidden rounded-xl bg-black/40 shadow-lg ring-1 ring-white/12">
                    <div
                      className={`flex h-16 flex-col justify-between px-3 py-2 ${playlist.headerBgClass} ${playlist.headerTextClass}`}
                    >
                      <span className="self-end text-[10px] font-extrabold uppercase tracking-wider opacity-75">
                        AniKura
                      </span>
                      <span className="truncate text-sm font-black tracking-tight">
                        {playlist.kicker}
                      </span>
                    </div>
                    <div className="aspect-square w-full overflow-hidden bg-black/50">
                      <ArtworkDisplay
                        imageUrl={playlist.coverUrl}
                        alt={playlist.title}
                        artTheme={playlist.items[0]?.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    {playlist.title}
                  </p>
                  <p className="truncate text-xs text-white/60">{playlist.subtitle}</p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
        }

        {/* 9. COMPLETED MASTERPIECES (replaces 'Live Albums' in IMG_5611) */}
        <section aria-labelledby="profile-completed-heading">
          <h2
            id="profile-completed-heading"
            className="mb-3 text-2xl font-extrabold tracking-tight text-white"
          >
            Completed Masterpieces
          </h2>
          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {completedEntries.slice(0, 8).map((anime) => (
              <motion.div
                key={`completed-${anime.id}`}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link
                  to={`/anime/${anime.id}`}
                  state={{ anime }}
                  className="group block"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-black/40 shadow-lg ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={anime.posterUrl || anime.heroUrl}
                      alt={anime.title}
                      artTheme={anime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    {anime.title}
                  </p>
                  <p className="truncate text-xs tabular-nums text-white/60">
                    {anime.averageScore ? `★ ${anime.averageScore}% · ` : ''}
                    {anime.releaseYear || '2025'}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* 10. FAVORITE GENRES (replaces 'Compilations' in IMG_5607) */}
        <section aria-labelledby="profile-genres-heading">
          <h2
            id="profile-genres-heading"
            className="mb-3 text-2xl font-extrabold tracking-tight text-white"
          >
            Favorite Genres
          </h2>
          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {favoriteGenres.map((item) => (
              <motion.div
                key={`genre-${item.slug}`}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link to={`/genre/${encodeURIComponent(item.slug)}`} className="group block">
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black/40 shadow-lg ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={item.coverUrl}
                      alt={item.genre}
                      artTheme={item.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent"
                    />
                    <span className="absolute bottom-2.5 left-3 text-base font-extrabold tracking-tight text-white drop-shadow">
                      {item.genre}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    {item.genre} Collection
                  </p>
                  <p className="truncate text-xs tabular-nums text-white/60">
                    {item.count} Watched
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* 11. CAMEOS & CROSSOVERS (replaces 'Appears On' in IMG_5607) */}
        <section aria-labelledby="profile-crossovers-heading">
          <div className="mb-3 flex items-center justify-between">
            <Link
              to="/browse"
              id="profile-crossovers-heading"
              className="group inline-flex items-center gap-1 text-2xl font-extrabold tracking-tight text-white hover:text-sky-200"
            >
              <span>Cameos &amp; Crossovers</span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-white/55 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {cameosAndCrossovers.map((anime) => (
              <motion.div
                key={`cameo-${anime.id}`}
                whileTap={{ scale: 0.96 }}
                className="w-[162px] shrink-0 sm:w-[186px]"
              >
                <Link
                  to={`/anime/${anime.id}`}
                  state={{ anime }}
                  className="group block"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-black/40 shadow-lg ring-1 ring-white/12">
                    <ArtworkDisplay
                      imageUrl={anime.posterUrl || anime.heroUrl}
                      alt={anime.title}
                      artTheme={anime.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">
                    {anime.title}
                  </p>
                  <p className="truncate text-xs text-white/60">{anime.studio}</p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* 12. ANIME PODCASTS & VIDEO ESSAYS (replaces 'More To Hear' in IMG_5607 & IMG_5608) */}
        <section aria-labelledby="profile-essays-heading">
          <h2
            id="profile-essays-heading"
            className="mb-2.5 text-2xl font-extrabold tracking-tight text-white"
          >
            Anime Podcasts &amp; Video Essays
          </h2>

          <div className="divide-y divide-white/10">
            {videoEssays.map((essay) => {
              const menuKey = `essay-${essay.id}`;
              const isMenuOpen = openRowMenuId === menuKey;
              return (
                <div
                  key={essay.id}
                  className="relative flex items-center justify-between gap-3.5 py-3"
                >
                  <button
                    type="button"
                    onClick={() => setActiveEssay(essay)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-black/50 ring-1 ring-white/12">
                      <ArtworkDisplay
                        imageUrl={essay.coverUrl}
                        alt={essay.title}
                        variant="poster"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur-sm">
                        {essay.episodeBadge}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-white/65">
                        {essay.showName}
                      </p>
                      <p className="mt-0.5 truncate text-[15px] font-bold text-white">
                        {essay.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-white/65">
                        {essay.description}
                      </p>
                    </div>
                  </button>

                  <div data-profile-row-menu className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenRowMenuId((prev) => (prev === menuKey ? null : menuKey))
                      }
                      aria-label={`More options for ${essay.title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/12 hover:text-white"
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
                          className="liquid-glass-surface absolute top-11 right-0 z-50 w-44 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenRowMenuId(null);
                              if (essay.url) {
                                window.open(essay.url, '_blank', 'noopener,noreferrer');
                              } else {
                                setActiveEssay(essay);
                              }
                            }}
                            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>{essay.url ? 'Open Podcast' : 'Open Summary'}</span>
                          </button>
                          {essay.relatedAnimeId && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuId(null);
                                navigate(`/anime/${essay.relatedAnimeId}`);
                              }}
                              className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>View Featured Anime</span>
                            </button>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {!isPublicProfile && (
          <section aria-labelledby="profile-similar-heading">
            <div className="mb-3 flex items-center justify-between">
              <Link
                to="/discover"
                id="profile-similar-heading"
                className="group inline-flex items-center gap-1 text-2xl font-extrabold tracking-tight text-white hover:text-sky-200"
              >
                <span>Accounts</span>
                <ChevronRight
                  className="h-5 w-5 stroke-[2.5] text-white/55 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>

            <div className="scrollbar-hide -mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
              {similarTastes.map((item) => (
                <motion.div
                  key={item.id}
                  whileTap={{ scale: 0.96 }}
                  className="w-[116px] shrink-0 text-center sm:w-[132px]"
                >
                  <Link
                    to={
                      item.profileUrl?.startsWith('/')
                        ? item.profileUrl
                        : `/u/${encodeURIComponent(item.name)}`
                    }
                    className="group block"
                  >
                    <div className="mx-auto h-28 w-28 overflow-hidden rounded-full bg-black/45 shadow-lg ring-1 ring-white/15 sm:h-32 sm:w-32">
                      {item.avatarUrl ? (
                        <ArtworkDisplay
                          imageUrl={item.avatarUrl}
                          alt={item.name}
                          variant="poster"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0A84FF]/70 to-[#1C1C1E] text-2xl font-black text-white">
                          {(item.name || '?').slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <p className="mt-2 truncate text-xs font-bold text-white">
                      {item.name}
                    </p>
                    <p className="truncate text-[11px] text-white/60">
                      {item.subtitle}
                    </p>
                  </Link>
                </motion.div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* INFO MODAL: Anime Stats (Days Watched, Breakdown, Synced Trackers) */}
      <AnimatePresence>
        {isStatsModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
            onClick={() => setStatsModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              role="dialog"
              aria-modal="true"
              aria-label="Anime Watch Statistics"
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-surface w-full max-w-md rounded-3xl p-6 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight">
                    My Anime Stats
                  </h2>
                  <p className="text-xs text-white/65">
                    {externalProfile
                      ? `Synced from ${PROVIDER_LABELS[externalProfile.provider].label} (@${externalProfile.username})`
                      : 'Local Watch History & Library Stats'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStatsModalOpen(false)}
                  aria-label="Close statistics"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
                  <p className="text-[11px] font-medium text-white/60">
                    Total Days Watched
                  </p>
                  <p className="mt-1 text-2xl font-black tabular-nums">
                    {stats.totalDaysWatched}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
                  <p className="text-[11px] font-medium text-white/60">
                    Episodes Watched
                  </p>
                  <p className="mt-1 text-2xl font-black tabular-nums">
                    {stats.episodesWatched.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
                  <p className="text-[11px] font-medium text-white/60">Completed</p>
                  <p className="mt-1 text-2xl font-black tabular-nums text-sky-300">
                    {stats.completedCount.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
                  <p className="text-[11px] font-medium text-white/60">Mean Score</p>
                  <p className="mt-1 text-2xl font-black tabular-nums text-amber-300">
                    {stats.meanScore}%
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs">
                <span className="text-white/70">Watching / Plan to Watch</span>
                <span className="font-bold tabular-nums">
                  {stats.watchingCount} / {stats.planToWatchCount}
                </span>
              </div>

              {!isPublicProfile && <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setStatsModalOpen(false);
                    setEditName(displayUsername);
                    setEditAvatar(customAvatarUrl);
                    setEditModalOpen(true);
                  }}
                  className="rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-black hover:bg-white/90"
                >
                  Sync AniList / MAL / Kitsu
                </button>
              </div>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EDIT PROFILE & LINKED ACCOUNTS MODAL (triggered by ★ or More menu) */}
      <AnimatePresence>
        {isEditModalOpen && !isPublicProfile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
            onClick={() => setEditModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              role="dialog"
              aria-modal="true"
              aria-label="Edit Profile and Linked Accounts"
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-surface max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl p-6 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between pb-4">
                <h2 className="text-xl font-extrabold tracking-tight">Edit Profile</h2>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  aria-label="Close edit profile"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditProfile} className="space-y-4">
                <div>
                  <label
                    htmlFor="profile-edit-name"
                    className="block text-xs font-semibold text-white/75"
                  >
                    Display Name
                  </label>
                  <input
                    id="profile-edit-name"
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="HAYASE FUYUTSUKI"
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-sm text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-edit-avatar"
                    className="block text-xs font-semibold text-white/75"
                  >
                    Profile Picture (PFP)
                  </label>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-white/25 bg-[#1C1C1E]">
                      {editAvatar.trim() ? (
                        <img
                          src={editAvatar.trim()}
                          alt="Profile preview"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0A84FF]/80 to-[#0F172A] text-sm font-bold text-white">
                          {getInitials(editName || displayUsername)}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/25">
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                setEditAvatar(reader.result);
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {editAvatar.trim() && (
                        <button
                          type="button"
                          onClick={() => setEditAvatar('')}
                          className="min-h-[38px] rounded-xl border border-white/15 px-3 text-xs font-semibold text-white/80 hover:bg-white/10"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    id="profile-edit-avatar"
                    type="text"
                    value={editAvatar}
                    onChange={(e) => setEditAvatar(e.target.value)}
                    placeholder="Or paste an image URL (https://...)"
                    className="mt-2.5 h-11 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-sm text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                  />
                </div>

                <div className="border-t border-white/10 pt-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/60">
                    Connected Anime Trackers
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2.5">
                    <input
                      type="text"
                      value={editAniListUser}
                      onChange={(e) => setEditAniListUser(e.target.value)}
                      placeholder="AniList username (syncs live avatar & stats)"
                      aria-label="AniList username"
                      className="h-10 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-xs text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editMalUser}
                      onChange={(e) => setEditMalUser(e.target.value)}
                      placeholder="MyAnimeList username"
                      aria-label="MyAnimeList username"
                      className="h-10 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-xs text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editKitsuUser}
                      onChange={(e) => setEditKitsuUser(e.target.value)}
                      placeholder="Kitsu username"
                      aria-label="Kitsu username"
                      className="h-10 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-xs text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editGoogleName}
                      onChange={(e) => setEditGoogleName(e.target.value)}
                      placeholder="Google account display handle"
                      aria-label="Google account display handle"
                      className="h-10 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-xs text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(false)}
                    className="min-h-[42px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-xl bg-white px-5 text-xs font-bold text-black hover:bg-white/90"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TRAILER / ESSAY PREVIEW MODAL */}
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
                  <p className="text-xs text-white/60">{activeTrailer.year}</p>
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
                  <p className="text-sm text-white/75">
                    Ready to stream {activeTrailer.anime.title}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const id = activeTrailer.animeId;
                      setActiveTrailer(null);
                      openPlayer(id, 1, 1);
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

      <AnimatePresence>
        {activeEssay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
            onClick={() => setActiveEssay(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-surface w-full max-w-md rounded-3xl p-6 text-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-sky-300">
                    {activeEssay.showName} · {activeEssay.episodeBadge} · {activeEssay.duration}
                  </span>
                  <h3 className="mt-1 text-lg font-extrabold">{activeEssay.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveEssay(null)}
                  aria-label="Close essay modal"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                {activeEssay.description}
              </p>
              {activeEssay.url && (
                <a
                  href={activeEssay.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0A84FF] px-4 text-sm font-bold text-white"
                >
                  <Play className="h-4 w-4" />
                  {activeEssay.platform
                    ? `Open on ${activeEssay.platform}`
                    : 'Open Podcast / Essay'}
                </a>
              )}
              {activeEssay.relatedAnimeId && (
                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeEssay.relatedAnimeId;
                      setActiveEssay(null);
                      if (target) navigate(`/anime/${target}`);
                    }}
                    className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black"
                  >
                    Explore Featured Anime
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Change profile background modal */}
      <AnimatePresence>
        {isBannerModalOpen && !isPublicProfile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setBannerModalOpen(false)}
            role="presentation"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Change profile background"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-t-3xl border border-white/12 bg-[#121214] p-5 text-white shadow-2xl sm:rounded-3xl"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold">Profile background</h3>
                  <p className="mt-0.5 text-xs text-white/50">
                    Preset, upload, or paste a link — same as your profile picture.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setBannerModalOpen(false)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-4 h-28 w-full overflow-hidden rounded-2xl border border-white/10">
                {Object.prototype.hasOwnProperty.call(BANNER_PRESETS, editBannerUrl) ? (
                  <div
                    className="h-full w-full"
                    style={{
                      background: BANNER_PRESETS[editBannerUrl as BannerPresetId].cssGradient,
                    }}
                  />
                ) : editBannerUrl &&
                  (editBannerUrl.startsWith('http') ||
                    editBannerUrl.startsWith('data:') ||
                    editBannerUrl.startsWith('/')) ? (
                  <img
                    src={editBannerUrl}
                    alt="Background preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-zinc-800 text-xs text-white/40">
                    Preview
                  </div>
                )}
              </div>

              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                Presets
              </p>
              <div className="mb-4 grid grid-cols-2 gap-2.5">
                {Object.values(BANNER_PRESETS).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setEditBannerUrl(preset.id)}
                    className={`overflow-hidden rounded-xl border text-left transition ${
                      editBannerUrl === preset.id
                        ? 'border-white ring-2 ring-white/80'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="h-14 w-full" style={{ background: preset.cssGradient }} />
                    <div className="bg-black/40 px-2 py-1.5 text-[11px] font-medium text-white/80">
                      {preset.label}
                    </div>
                  </button>
                ))}
              </div>

              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                Custom image
              </p>
              <div className="mb-3 flex flex-wrap gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-3.5 text-xs font-semibold hover:bg-white/12">
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 4.5 * 1024 * 1024) {
                        showToast('Image must be under 4.5 MB');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setEditBannerUrl(reader.result);
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {editBannerUrl &&
                  (editBannerUrl.startsWith('data:') || editBannerUrl.startsWith('http')) && (
                    <button
                      type="button"
                      onClick={() => setEditBannerUrl('meadow')}
                      className="min-h-[40px] rounded-xl border border-white/15 px-3 text-xs font-semibold text-white/70 hover:bg-white/10"
                    >
                      Clear image
                    </button>
                  )}
              </div>
              <input
                type="url"
                value={
                  editBannerUrl.startsWith('data:')
                    ? ''
                    : Object.prototype.hasOwnProperty.call(BANNER_PRESETS, editBannerUrl)
                      ? ''
                      : editBannerUrl
                }
                onChange={(e) => setEditBannerUrl(e.target.value)}
                placeholder="Or paste image URL (https://...)"
                className="mb-4 h-11 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-sm text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
              />

              <div className="flex justify-end gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setBannerModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-white/15 px-4 text-xs font-semibold hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = (editBannerUrl || 'meadow').trim();
                    updateUserProfile({ bannerUrl: next });
                    setBannerModalOpen(false);
                    showToast('Profile background updated');
                  }}
                  className="min-h-[42px] rounded-xl bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200"
                >
                  Save background
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
