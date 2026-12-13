import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Pencil, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { getInitials } from '../utils/libraryData';
import {
  buildFavoriteGenres,
  fetchAniListPublicProfile,
  readLinkedAccounts,
  type ExternalUserProfile,
} from '../utils/profileData';
import {
  deriveProfilePaletteFromHex,
  parseHexColor,
  readActiveProfilePalette,
  resolveProfileBackgroundState,
  rgbToHsl,
  hslToRgb,
  rgbToHex,
  type ProfileColorPalette,
} from '../utils/profileColor';
import { useUsernameFont } from '../utils/fontLoader';
import { normalizeBioMetadata } from '../utils/anilistStats';
import { fetchAniListFullStats, type AniListFullStatsData } from '../utils/anilistStats';

const PROFILE_AVATAR_STORAGE_KEY = 'anikura_profile_avatar_v1';

function readCustomAvatar(): string {
  try {
    return localStorage.getItem(PROFILE_AVATAR_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

/**
 * Produces an Apple Music Artist Bio saturated backdrop gradient (IMG_5666)
 * derived directly from the active profile's dynamic color palette.
 */
function buildBioSheetGradient(palette: ProfileColorPalette): {
  topVibrant: string;
  midRich: string;
  bottomDeep: string;
  labelMuted: string;
} {
  const rgb = parseHexColor(palette.sourceHex) || parseHexColor(palette.topGlow);
  if (!rgb) {
    return {
      topVibrant: '#0586D6',
      midRich: '#006EC0',
      bottomDeep: '#00569E',
      labelMuted: 'rgba(255, 255, 255, 0.58)',
    };
  }
  const { h, s } = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const effectiveHue = s < 0.08 ? 206 : h;
  const sat = s < 0.08 ? 0.65 : Math.min(0.88, Math.max(0.55, s));

  const topRgb = hslToRgb(effectiveHue, sat, 0.43);
  const midRgb = hslToRgb(effectiveHue, sat * 0.96, 0.36);
  const botRgb = hslToRgb(effectiveHue, sat * 0.9, 0.28);

  return {
    topVibrant: rgbToHex(topRgb.r, topRgb.g, topRgb.b),
    midRich: rgbToHex(midRgb.r, midRgb.g, midRgb.b),
    bottomDeep: rgbToHex(botRgb.r, botRgb.g, botRgb.b),
    labelMuted: 'rgba(255, 255, 255, 0.58)',
  };
}

export function ProfileBioPage() {
  const navigate = useNavigate();
  const {
    userProfile,
    updateUserProfile,
    trendingAnime,
    catalogMap,
    libraryIds,
    favoriteIds,
    watchStatusMap,
    watchHistory,
    showToast,
  } = useAppState();

  const { fontStack } = useUsernameFont(userProfile.usernameFont);

  const [linkedAccounts] = useState(() => readLinkedAccounts());
  const [externalProfile, setExternalProfile] = useState<ExternalUserProfile | null>(null);
  const [fullStats, setFullStats] = useState<AniListFullStatsData | null>(null);
  const [avatarImgError, setAvatarImgError] = useState(false);

  const [isEditBioOpen, setEditBioOpen] = useState(false);
  const [draftLocation, setDraftLocation] = useState(userProfile.location || '');
  const [draftBirthday, setDraftBirthday] = useState(userProfile.birthday || '');
  const [draftAbout, setDraftAbout] = useState(userProfile.about || '');

  useEffect(() => {
    const anilist = linkedAccounts.anilist;
    if (!anilist?.username && !anilist?.token) return;
    const controller = new AbortController();

    Promise.allSettled([
      fetchAniListPublicProfile(anilist.username || '', anilist.token, controller.signal),
      fetchAniListFullStats(
        { username: anilist.username || '', token: anilist.token },
        controller.signal
      ),
    ]).then(([pubRes, fullRes]) => {
      if (controller.signal.aborted) return;
      if (pubRes.status === 'fulfilled' && pubRes.value) {
        setExternalProfile(pubRes.value);
      }
      if (fullRes.status === 'fulfilled' && fullRes.value) {
        setFullStats(fullRes.value);
      }
    });

    return () => controller.abort();
  }, [linkedAccounts]);

  const trackedEntries = useMemo(() => {
    const ids = new Set<string>([
      ...favoriteIds,
      ...libraryIds,
      ...Object.keys(watchStatusMap),
      ...watchHistory.map((h) => h.animeId),
    ]);
    return Array.from(ids)
      .map((id) => catalogMap[id])
      .filter(Boolean);
  }, [favoriteIds, libraryIds, watchStatusMap, watchHistory, catalogMap]);

  const topAnimeForPalette = trackedEntries[0] || trendingAnime[0];

  const palette: ProfileColorPalette = useMemo(() => {
    const stored = readActiveProfilePalette();
    if (userProfile.bannerUrl) {
      return resolveProfileBackgroundState({
        userBannerSetting: userProfile.bannerUrl,
        externalBannerUrl: externalProfile?.bannerUrl,
        topAnimeHeroUrl: topAnimeForPalette?.heroUrl,
        topAnimeBannerImage: topAnimeForPalette?.bannerImage,
        topAnimePosterUrl: topAnimeForPalette?.posterUrl,
        topAnimeCoverColor: topAnimeForPalette?.coverColor,
        topAnimeAccent: topAnimeForPalette?.artTheme?.accent,
      }).initialPalette;
    }
    return stored || deriveProfilePaletteFromHex(topAnimeForPalette?.coverColor || '#0077D4');
  }, [userProfile.bannerUrl, externalProfile?.bannerUrl, topAnimeForPalette]);

  const sheetGradient = useMemo(() => buildBioSheetGradient(palette), [palette]);

  const displayUsername = useMemo(() => {
    if (externalProfile?.username) return externalProfile.username;
    if (userProfile.name && userProfile.name !== 'Profile') return userProfile.name;
    return linkedAccounts.google?.username || 'HAYASE FUYUTSUKI';
  }, [externalProfile?.username, userProfile.name, linkedAccounts.google?.username]);

  const avatarUrl =
    readCustomAvatar() ||
    userProfile.avatarUrl ||
    externalProfile?.avatarUrl ||
    topAnimeForPalette?.posterUrl ||
    '';

  useEffect(() => {
    setAvatarImgError(false);
  }, [avatarUrl]);

  const topGenresList = useMemo(() => {
    if (fullStats?.genres && fullStats.genres.length > 0) {
      return fullStats.genres.slice(0, 3).map((g) => g.genre);
    }
    if (externalProfile?.stats.favoriteGenres?.length) {
      return externalProfile.stats.favoriteGenres.slice(0, 3).map((g) => g.genre);
    }
    return buildFavoriteGenres(trackedEntries, trendingAnime)
      .slice(0, 3)
      .map((g) => g.genre);
  }, [fullStats?.genres, externalProfile?.stats.favoriteGenres, trackedEntries, trendingAnime]);

  const bioData = useMemo(
    () =>
      normalizeBioMetadata({
        customLocation: userProfile.location,
        customBirthday: userProfile.birthday,
        customAbout: userProfile.about,
        externalAbout: externalProfile?.about,
        createdAtSeconds: fullStats?.createdAt,
        genres: topGenresList,
        fallbackCountry: fullStats?.countries?.[0]?.label || 'Tokyo, Japan',
      }),
    [
      userProfile.location,
      userProfile.birthday,
      userProfile.about,
      externalProfile?.about,
      fullStats?.createdAt,
      fullStats?.countries,
      topGenresList,
    ]
  );

  const openEditor = () => {
    setDraftLocation(userProfile.location || bioData.fromLabel);
    setDraftBirthday(userProfile.birthday || '');
    setDraftAbout(userProfile.about || bioData.aboutText);
    setEditBioOpen(true);
  };

  const handleSaveBio = (e: React.FormEvent) => {
    e.preventDefault();
    updateUserProfile({
      location: draftLocation.trim(),
      birthday: draftBirthday.trim(),
      about: draftAbout.trim(),
    });
    setEditBioOpen(false);
    showToast('Bio updated');
  };

  return (
    <div
      className="relative min-h-screen overflow-x-hidden pb-20 text-white"
      style={{
        background: `linear-gradient(180deg, ${sheetGradient.topVibrant} 0%, ${sheetGradient.midRich} 48%, ${sheetGradient.bottomDeep} 100%)`,
      }}
    >
      {/* Top Floating Controls: Circular 'X' Close Button (top-left, IMG_5666) + Edit Bio button (top-right) */}
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 pt-[max(env(safe-area-inset-top),1.25rem)] sm:px-8 sm:pt-7">
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => navigate('/profile')}
          aria-label="Close bio"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/18 text-white shadow-lg backdrop-blur-xl transition-colors hover:bg-white/28 focus-visible:outline-2 focus-visible:outline-white"
        >
          <X className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={openEditor}
          aria-label="Edit bio details"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3.5 text-xs font-bold text-white backdrop-blur-xl transition-colors hover:bg-white/25"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Edit Bio</span>
        </motion.button>
      </header>

      <main className="mx-auto max-w-2xl px-6 pt-2 sm:px-8">
        {/* TOP SECTION: Large centered avatar portrait dissolving seamlessly into the background gradient */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="relative mx-auto flex h-[280px] w-full max-w-[300px] items-end justify-center sm:h-[320px] sm:max-w-[330px]"
          style={{
            maskImage:
              'radial-gradient(ellipse 50% 50% at 50% 48%, #000000 38%, rgba(0,0,0,0.68) 68%, rgba(0,0,0,0.16) 86%, transparent 98%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 50% 50% at 50% 48%, #000000 38%, rgba(0,0,0,0.68) 68%, rgba(0,0,0,0.16) 86%, transparent 98%)',
          }}
        >
          {avatarUrl && !avatarImgError ? (
            <img
              src={avatarUrl}
              alt={`${displayUsername} portrait`}
              referrerPolicy="no-referrer"
              onError={() => setAvatarImgError(true)}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div className="flex h-[240px] w-[240px] items-center justify-center rounded-full border-2 border-white/30 bg-white/15 text-6xl font-black text-white shadow-2xl backdrop-blur-md">
              {getInitials(displayUsername)}
            </div>
          )}
        </motion.div>

        {/* HEADER: User display name in massive, bold text */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.06 }}
          className="-mt-3"
        >
          <h1
            className="break-words text-4xl font-black tracking-tight text-white sm:text-5xl"
            style={{
              fontFamily: fontStack,
              color: userProfile.usernameColor || undefined,
            }}
          >
            {displayUsername}
          </h1>

          {/* TWO-COLUMN DATA GRID: Left 'From', Right 'Born' / 'Member Since' */}
          <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4">
            <div>
              <p
                className="text-sm font-semibold"
                style={{ color: sheetGradient.labelMuted }}
              >
                From
              </p>
              <p className="mt-1 text-[17px] font-bold leading-snug text-white sm:text-lg">
                {bioData.fromLabel}
              </p>
            </div>
            <div>
              <p
                className="text-sm font-semibold"
                style={{ color: sheetGradient.labelMuted }}
              >
                {bioData.bornFieldTitle}
              </p>
              <p className="mt-1 text-[17px] font-bold leading-snug text-white sm:text-lg">
                {bioData.bornValue}
              </p>
            </div>
          </div>

          {/* GENRE SECTION: Top 3 anime genres */}
          <div className="mt-6">
            <p
              className="text-sm font-semibold"
              style={{ color: sheetGradient.labelMuted }}
            >
              Genre
            </p>
            <p className="mt-1 text-[17px] font-bold leading-snug text-white sm:text-lg">
              {bioData.topGenresLabel}
            </p>
          </div>

          {/* ABOUT SECTION: Multi-line biography */}
          <section aria-labelledby="bio-about-heading" className="mt-8">
            <h2
              id="bio-about-heading"
              className="text-2xl font-extrabold tracking-tight text-white"
            >
              About
            </h2>
            <p className="mt-2.5 whitespace-pre-line text-[17px] font-semibold leading-relaxed text-white/95 sm:text-lg">
              {bioData.aboutText}
            </p>
          </section>
        </motion.div>
      </main>

      {/* EDIT BIO MODAL */}
      <AnimatePresence>
        {isEditBioOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
            onClick={() => setEditBioOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              role="dialog"
              aria-modal="true"
              aria-label="Edit Bio Details"
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-surface w-full max-w-md rounded-3xl p-6 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between pb-4">
                <h2 className="text-lg font-extrabold">Edit Profile Bio</h2>
                <button
                  type="button"
                  onClick={() => setEditBioOpen(false)}
                  aria-label="Close bio editor"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveBio} className="space-y-4">
                <div>
                  <label
                    htmlFor="bio-from-input"
                    className="block text-xs font-semibold text-white/75"
                  >
                    From (Country / Region)
                  </label>
                  <input
                    id="bio-from-input"
                    type="text"
                    value={draftLocation}
                    onChange={(e) => setDraftLocation(e.target.value)}
                    placeholder="Tokyo, Japan"
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-sm text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bio-born-input"
                    className="block text-xs font-semibold text-white/75"
                  >
                    Born (leave blank to show Member Since)
                  </label>
                  <input
                    id="bio-born-input"
                    type="text"
                    value={draftBirthday}
                    onChange={(e) => setDraftBirthday(e.target.value)}
                    placeholder="e.g. March 6, 1998"
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-sm text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bio-about-textarea"
                    className="block text-xs font-semibold text-white/75"
                  >
                    About
                  </label>
                  <textarea
                    id="bio-about-textarea"
                    rows={5}
                    value={draftAbout}
                    onChange={(e) => setDraftAbout(e.target.value)}
                    placeholder="Tell your anime story, favorite studios, and memorable series..."
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/45 p-3 text-sm leading-relaxed text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditBioOpen(false)}
                    className="min-h-[42px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-xl bg-white px-5 text-xs font-bold text-black hover:bg-white/90"
                  >
                    Save Bio
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
