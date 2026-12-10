import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  Clock,
  Film,
  Globe2,
  Hash,
  Layers,
  Mic,
  RefreshCw,
  Search,
  Star,
  Tv,
  Building2,
  Calendar,
  BookOpen,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { readLinkedAccounts, writeLinkedAccounts } from '../utils/profileData';
import {
  deriveProfilePaletteFromHex,
  readActiveProfilePalette,
  resolveProfileBackgroundState,
  type ProfileColorPalette,
} from '../utils/profileColor';
import {
  computeLocalFallbackFullStats,
  fetchAniListFullStats,
  formatMinutesToDaysHours,
  type AniListFullStatsData,
} from '../utils/anilistStats';
import { computePersonInitials } from '../utils/castFilmography';

type StatsTabKey =
  | 'all'
  | 'genres-tags'
  | 'formats-lengths'
  | 'studios-actors'
  | 'years-countries';

const STATS_TABS: Array<{ id: StatsTabKey; label: string }> = [
  { id: 'all', label: 'All Stats' },
  { id: 'genres-tags', label: 'Genres & Tags' },
  { id: 'formats-lengths', label: 'Formats & Lengths' },
  { id: 'studios-actors', label: 'Studios & Actors' },
  { id: 'years-countries', label: 'Years & Countries' },
];

export function ProfileStatsPage() {
  const navigate = useNavigate();
  const {
    userProfile,
    trendingAnime,
    catalogMap,
    watchStatusMap,
    watchedEpisodes,
    watchHistory,
    favoriteIds,
    showToast,
  } = useAppState();

  const initialLinked = useMemo(() => readLinkedAccounts(), []);
  const [lookupInput, setLookupInput] = useState<string>(
    initialLinked.anilist?.username || ''
  );
  const [activeUsername, setActiveUsername] = useState<string>(
    initialLinked.anilist?.username || ''
  );
  const [activeToken] = useState<string>(initialLinked.anilist?.token || '');
  const [activeTab, setActiveTab] = useState<StatsTabKey>('all');

  const [remoteStats, setRemoteStats] = useState<AniListFullStatsData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(initialLinked.anilist?.username || initialLinked.anilist?.token)
  );
  const [fetchError, setFetchError] = useState<string | null>(null);

  const localFallbackStats = useMemo(
    () =>
      computeLocalFallbackFullStats({
        username:
          userProfile.name && userProfile.name !== 'Profile'
            ? userProfile.name
            : 'HAYASE FUYUTSUKI',
        watchStatusMap,
        watchedEpisodes,
        watchHistory,
        favoriteIds,
        catalogMap,
        fallbackPool: trendingAnime,
        avatarUrl: userProfile.avatarUrl,
        about: userProfile.about,
      }),
    [
      userProfile.name,
      userProfile.avatarUrl,
      userProfile.about,
      watchStatusMap,
      watchedEpisodes,
      watchHistory,
      favoriteIds,
      catalogMap,
      trendingAnime,
    ]
  );

  useEffect(() => {
    if (!activeUsername && !activeToken) {
      setRemoteStats(null);
      setIsLoading(false);
      setFetchError(null);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setFetchError(null);

    fetchAniListFullStats(
      { username: activeUsername, token: activeToken },
      controller.signal
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        if (!res) {
          setRemoteStats(null);
          setFetchError(`No AniList user found for "${activeUsername}".`);
          return;
        }
        setRemoteStats(res);
        if (activeUsername) {
          const currentAccounts = readLinkedAccounts();
          writeLinkedAccounts({
            ...currentAccounts,
            anilist: {
              provider: 'anilist',
              username: res.username || activeUsername,
              token: currentAccounts.anilist?.token,
              connectedAt: Date.now(),
            },
          });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setRemoteStats(null);
        setFetchError(
          err instanceof Error ? err.message : 'Unable to fetch AniList statistics.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeUsername, activeToken]);

  const stats = remoteStats ?? localFallbackStats;

  const palette: ProfileColorPalette = useMemo(() => {
    const bg = resolveProfileBackgroundState({
      userBannerSetting: userProfile.bannerUrl,
      externalBannerUrl: stats.bannerUrl,
    });
    if (userProfile.bannerUrl) {
      return bg.initialPalette;
    }
    const stored = readActiveProfilePalette();
    return stored || deriveProfilePaletteFromHex('#1E628E');
  }, [userProfile.bannerUrl, stats.bannerUrl]);

  const timeFormatted = useMemo(
    () => formatMinutesToDaysHours(stats.overall.minutesWatched),
    [stats.overall.minutesWatched]
  );

  const maxScoreCount = useMemo(
    () => Math.max(1, ...stats.scores.map((s) => s.count)),
    [stats.scores]
  );

  const maxStatusCount = useMemo(
    () => Math.max(1, ...stats.statuses.map((s) => s.count)),
    [stats.statuses]
  );

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim();
    if (!cleaned) {
      setActiveUsername('');
      setFetchError(null);
      return;
    }
    setActiveUsername(cleaned);
    showToast(`Loading AniList stats for @${cleaned}`);
  };

  const showSection = (section: StatsTabKey) =>
    activeTab === 'all' || activeTab === section;

  return (
    <div
      className="min-h-screen pb-24 text-white"
      style={{
        background: `linear-gradient(180deg, ${palette.topGlow} 0px, ${palette.midGlow} 520px, ${palette.bottomBg} 1200px, ${palette.deepBg} 100%)`,
      }}
    >
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/35 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              aria-label="Back to Profile"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-xl">
                My Anime Stats
              </h1>
              <p className="truncate text-xs text-white/65">
                {stats.source === 'anilist'
                  ? `AniList Profile · @${stats.username}`
                  : `${stats.username} · Local Watch Statistics`}
              </p>
            </div>
          </div>

          <Link
            to="/profile/bio"
            className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            View Bio
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-6 sm:px-8">
        {/* AniList Username Sync Bar */}
        <section aria-label="AniList Statistics Lookup">
          <form
            onSubmit={handleLookupSubmit}
            className="flex flex-col gap-3 rounded-2xl border border-white/12 bg-black/25 p-4 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white">AniList GraphQL Sync</h2>
              <p className="text-xs text-white/65">
                Enter an AniList username to inspect live anime &amp; manga statistics, or browse your local catalog stats below.
              </p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="AniList username (e.g. Josh)"
                  aria-label="AniList username"
                  className="h-11 w-full rounded-xl border border-white/15 bg-black/45 pr-3 pl-9 text-sm text-white placeholder-white/40 focus:border-[#0A84FF] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-white px-4 text-xs font-bold text-black transition-colors hover:bg-white/90 disabled:opacity-60"
              >
                {isLoading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : null}
                <span>{isLoading ? 'Syncing…' : 'Load Stats'}</span>
              </button>
            </div>
          </form>

          {fetchError && (
            <p
              role="alert"
              className="mt-2.5 rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-2.5 text-xs font-medium text-amber-100"
            >
              {fetchError} Showing your local library watch statistics instead.
            </p>
          )}
        </section>

        {/* HERO: OVERALL STATS */}
        <section aria-labelledby="overall-stats-heading">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2
              id="overall-stats-heading"
              className="text-xl font-extrabold tracking-tight text-white sm:text-2xl"
            >
              Overall Statistics
            </h2>
            <span className="text-xs text-white/60">
              {stats.source === 'anilist' ? 'Live AniList Data' : 'Local Tracker'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-white/65">
                <span>Total Anime</span>
                <Tv className="h-3.5 w-3.5 text-white/45" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-black tracking-tight tabular-nums text-white">
                {stats.overall.count.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] text-white/55">Tracked Entries</p>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-white/65">
                <span>Mean Score</span>
                <Star className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              </div>
              <p
                className="mt-2 text-2xl font-black tracking-tight tabular-nums"
                style={{ color: palette.accentHex }}
              >
                {stats.overall.meanScore}%
              </p>
              <p className="mt-0.5 text-[11px] text-white/55">Average Rating</p>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-white/65">
                <span>Std Deviation</span>
                <Hash className="h-3.5 w-3.5 text-white/45" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-black tracking-tight tabular-nums text-white">
                {stats.overall.standardDeviation.toFixed(2)}
              </p>
              <p className="mt-0.5 text-[11px] text-white/55">Score Variance</p>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-white/65">
                <span>Time Watched</span>
                <Clock className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-black tracking-tight tabular-nums text-white">
                {timeFormatted.compactLabel}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-white/55">
                {stats.overall.minutesWatched.toLocaleString()} mins · {timeFormatted.daysDecimal} days
              </p>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-white/65">
                <span>Episodes</span>
                <Film className="h-3.5 w-3.5 text-white/45" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-black tracking-tight tabular-nums text-white">
                {stats.overall.episodesWatched.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] text-white/55">Episodes Watched</p>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-white/65">
                <span>Chapters Read</span>
                <BookOpen className="h-3.5 w-3.5 text-white/45" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-black tracking-tight tabular-nums text-white">
                {stats.overall.chaptersRead.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] text-white/55">Manga Chapters</p>
            </div>
          </div>
        </section>

        {/* Category Filter Tabs */}
        <nav aria-label="Statistics categories" className="scrollbar-hide -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="inline-flex items-center gap-1.5 rounded-2xl border border-white/12 bg-black/30 p-1.5 backdrop-blur-xl">
            {STATS_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-white text-black shadow-sm'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-8"
          >
            {/* STATUS BREAKDOWN + SCORE DISTRIBUTION */}
            {showSection('formats-lengths') && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Status Breakdown */}
                <section
                  aria-labelledby="status-breakdown-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <h2 id="status-breakdown-heading" className="text-lg font-extrabold text-white">
                    Status Breakdown
                  </h2>
                  <p className="mt-0.5 text-xs text-white/60">
                    Distribution across Completed, Watching, Planning, Paused, Dropped &amp; Rewatching
                  </p>
                  <div className="mt-4 space-y-3">
                    {stats.statuses.length === 0 ? (
                      <p className="text-xs text-white/55">No status entries recorded yet.</p>
                    ) : (
                      stats.statuses.map((row) => {
                        const pct = Math.max(4, Math.round((row.count / maxStatusCount) * 100));
                        const hrs = formatMinutesToDaysHours(row.minutesWatched);
                        return (
                          <div key={row.status} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-white">{row.label}</span>
                              <span className="tabular-nums text-white/75">
                                {row.count.toLocaleString()} titles
                                {row.minutesWatched > 0 ? ` · ${hrs.compactLabel}` : ''}
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: palette.accentHex,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>

                {/* Score Distribution */}
                <section
                  aria-labelledby="score-dist-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <h2 id="score-dist-heading" className="text-lg font-extrabold text-white">
                    Score Distribution
                  </h2>
                  <p className="mt-0.5 text-xs text-white/60">
                    Titles grouped across 1/10 through 10/10 rating buckets
                  </p>
                  <div className="mt-5 grid grid-cols-10 items-end gap-1.5 sm:gap-2" style={{ height: 156 }}>
                    {stats.scores.map((bucket) => {
                      const heightPct =
                        bucket.count > 0
                          ? Math.max(12, Math.round((bucket.count / maxScoreCount) * 100))
                          : 4;
                      return (
                        <div
                          key={bucket.score}
                          className="flex h-full flex-col items-center justify-end gap-1.5"
                        >
                          <span className="text-[10px] font-bold tabular-nums text-white/75">
                            {bucket.count}
                          </span>
                          <div className="flex w-full flex-1 items-end">
                            <div
                              className="w-full rounded-t-md transition-all"
                              style={{
                                height: `${heightPct}%`,
                                backgroundColor:
                                  bucket.count > 0
                                    ? palette.accentHex
                                    : 'rgba(255,255,255,0.12)',
                              }}
                              title={`${bucket.bucketLabel}: ${bucket.count} titles`}
                            />
                          </div>
                          <span className="text-[10px] font-medium tabular-nums text-white/60">
                            {bucket.score / 10}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* GENRE BREAKDOWN + TOP TAGS */}
            {showSection('genres-tags') && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Genre Breakdown */}
                <section
                  aria-labelledby="genre-breakdown-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 id="genre-breakdown-heading" className="text-lg font-extrabold text-white">
                      Genre Breakdown
                    </h2>
                    <span className="text-xs tabular-nums text-white/60">
                      {stats.genres.length} Genres
                    </span>
                  </div>
                  <div className="mt-4 divide-y divide-white/10">
                    {stats.genres.slice(0, 14).map((g) => {
                      const time = formatMinutesToDaysHours(g.minutesWatched);
                      return (
                        <div
                          key={g.genre}
                          className="flex items-center justify-between gap-3 py-2.5 text-xs"
                        >
                          <span className="font-bold text-white">{g.genre}</span>
                          <div className="flex items-center gap-3 tabular-nums text-white/75">
                            <span>{g.count.toLocaleString()} anime</span>
                            <span aria-hidden="true">·</span>
                            <span style={{ color: palette.accentHex }}>
                              {g.meanScore}% mean
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{time.compactLabel}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Top Tags */}
                <section
                  aria-labelledby="top-tags-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 id="top-tags-heading" className="text-lg font-extrabold text-white">
                      Top Tags
                    </h2>
                    <span className="text-xs tabular-nums text-white/60">
                      {stats.tags.length} Tags
                    </span>
                  </div>
                  <div className="mt-4 divide-y divide-white/10">
                    {stats.tags.length === 0 ? (
                      <p className="text-xs text-white/55">No tag statistics available.</p>
                    ) : (
                      stats.tags.slice(0, 14).map((tag) => (
                        <div
                          key={`${tag.id}-${tag.name}`}
                          className="flex items-center justify-between gap-3 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-white">{tag.name}</p>
                            {tag.category && (
                              <p className="truncate text-[11px] text-white/50">
                                {tag.category}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-3 tabular-nums text-white/75">
                            <span>{tag.count.toLocaleString()} titles</span>
                            <span aria-hidden="true">·</span>
                            <span style={{ color: palette.accentHex }}>
                              {tag.meanScore}% mean
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* FORMAT BREAKDOWN + LENGTH DISTRIBUTION */}
            {showSection('formats-lengths') && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Format Breakdown */}
                <section
                  aria-labelledby="format-breakdown-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-white/70" aria-hidden="true" />
                    <h2 id="format-breakdown-heading" className="text-lg font-extrabold text-white">
                      Format Breakdown
                    </h2>
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {stats.formats.map((fmt) => {
                      const time = formatMinutesToDaysHours(fmt.minutesWatched);
                      return (
                        <div
                          key={fmt.format}
                          className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-white">{fmt.label}</span>
                            <span
                              className="text-xs font-bold tabular-nums"
                              style={{ color: palette.accentHex }}
                            >
                              {fmt.meanScore}% mean
                            </span>
                          </div>
                          <p className="mt-1 text-xs tabular-nums text-white/70">
                            {fmt.count.toLocaleString()} {fmt.count === 1 ? 'title' : 'titles'} · {time.compactLabel}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Length Distribution */}
                <section
                  aria-labelledby="length-dist-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-white/70" aria-hidden="true" />
                    <h2 id="length-dist-heading" className="text-lg font-extrabold text-white">
                      Episode Length Distribution
                    </h2>
                  </div>
                  <div className="mt-4 divide-y divide-white/10">
                    {stats.lengths.map((len) => {
                      const time = formatMinutesToDaysHours(len.minutesWatched);
                      return (
                        <div
                          key={len.length}
                          className="flex items-center justify-between gap-3 py-2.5 text-xs"
                        >
                          <span className="font-bold text-white">{len.length} Episodes</span>
                          <div className="flex items-center gap-3 tabular-nums text-white/75">
                            <span>{len.count.toLocaleString()} titles</span>
                            <span aria-hidden="true">·</span>
                            <span style={{ color: palette.accentHex }}>
                              {len.meanScore}% mean
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{time.compactLabel}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* TOP STUDIOS + TOP VOICE ACTORS */}
            {showSection('studios-actors') && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Top Studios */}
                <section
                  aria-labelledby="top-studios-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-white/70" aria-hidden="true" />
                    <h2 id="top-studios-heading" className="text-lg font-extrabold text-white">
                      Top Studios
                    </h2>
                  </div>
                  <div className="mt-4 divide-y divide-white/10">
                    {stats.studios.length === 0 ? (
                      <p className="text-xs text-white/55">No studio records found.</p>
                    ) : (
                      stats.studios.slice(0, 12).map((studio, index) => (
                        <div
                          key={`${studio.id}-${studio.name}`}
                          className="flex items-center justify-between gap-3 py-2.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="w-5 text-right font-bold tabular-nums text-white/45">
                              {index + 1}
                            </span>
                            <span className="truncate font-bold text-white">{studio.name}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-3 tabular-nums text-white/75">
                            <span>{studio.count.toLocaleString()} anime</span>
                            <span aria-hidden="true">·</span>
                            <span style={{ color: palette.accentHex }}>
                              {studio.meanScore}% mean
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                {/* Top Voice Actors */}
                <section
                  aria-labelledby="top-va-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center gap-2">
                    <Mic className="h-4 w-4 text-white/70" aria-hidden="true" />
                    <h2 id="top-va-heading" className="text-lg font-extrabold text-white">
                      Top Voice Actors
                    </h2>
                  </div>
                  <div className="mt-4 divide-y divide-white/10">
                    {stats.voiceActors.length === 0 ? (
                      <p className="text-xs text-white/55">
                        Watch or link your AniList profile to populate voice actor statistics.
                      </p>
                    ) : (
                      stats.voiceActors.slice(0, 12).map((va) => (
                        <Link
                          key={`${va.id}-${va.name}`}
                          to={`/person/${va.id}?name=${encodeURIComponent(va.name)}`}
                          className="flex min-h-[52px] items-center justify-between gap-3 py-2 transition-colors hover:bg-white/[0.04]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {va.imageUrl ? (
                              <img
                                src={va.imageUrl}
                                alt={va.name}
                                referrerPolicy="no-referrer"
                                className="h-9 w-9 shrink-0 rounded-full object-cover object-top"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold text-white">
                                {computePersonInitials(va.name)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-white">{va.name}</p>
                              <p className="truncate text-[11px] tabular-nums text-white/55">
                                {va.characterCount} {va.characterCount === 1 ? 'role' : 'roles'}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5 text-xs tabular-nums text-white/75">
                            <span>{va.count} anime</span>
                            <span aria-hidden="true">·</span>
                            <span style={{ color: palette.accentHex }}>
                              {va.meanScore}%
                            </span>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* RELEASE YEARS, START YEARS & COUNTRIES */}
            {showSection('years-countries') && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Release Years */}
                <section
                  aria-labelledby="release-years-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-white/70" aria-hidden="true" />
                    <h2 id="release-years-heading" className="text-lg font-extrabold text-white">
                      Release Years
                    </h2>
                  </div>
                  <div className="mt-4 max-h-80 divide-y divide-white/10 overflow-y-auto pr-1">
                    {stats.releaseYears.map((yr) => (
                      <div
                        key={`rel-${yr.year}`}
                        className="flex items-center justify-between gap-2 py-2 text-xs tabular-nums"
                      >
                        <span className="font-bold text-white">{yr.year}</span>
                        <span className="text-white/75">
                          {yr.count} {yr.count === 1 ? 'title' : 'titles'} ·{' '}
                          <span style={{ color: palette.accentHex }}>{yr.meanScore}%</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Start Years */}
                <section
                  aria-labelledby="start-years-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-white/70" aria-hidden="true" />
                    <h2 id="start-years-heading" className="text-lg font-extrabold text-white">
                      Watch Start Years
                    </h2>
                  </div>
                  <div className="mt-4 max-h-80 divide-y divide-white/10 overflow-y-auto pr-1">
                    {stats.startYears.map((yr) => (
                      <div
                        key={`start-${yr.year}`}
                        className="flex items-center justify-between gap-2 py-2 text-xs tabular-nums"
                      >
                        <span className="font-bold text-white">{yr.year}</span>
                        <span className="text-white/75">
                          {yr.count} {yr.count === 1 ? 'title' : 'titles'} ·{' '}
                          <span style={{ color: palette.accentHex }}>{yr.meanScore}%</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Country Breakdown */}
                <section
                  aria-labelledby="country-breakdown-heading"
                  className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-xl"
                >
                  <div className="flex items-center gap-2">
                    <Globe2 className="h-4 w-4 text-white/70" aria-hidden="true" />
                    <h2 id="country-breakdown-heading" className="text-lg font-extrabold text-white">
                      Countries of Origin
                    </h2>
                  </div>
                  <div className="mt-4 divide-y divide-white/10">
                    {stats.countries.map((country) => {
                      const time = formatMinutesToDaysHours(country.minutesWatched);
                      return (
                        <div
                          key={country.code}
                          className="flex items-center justify-between gap-2 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-bold text-white">{country.label}</p>
                            <p className="text-[11px] tabular-nums text-white/55">
                              {time.compactLabel} watched
                            </p>
                          </div>
                          <div className="text-right tabular-nums text-white/75">
                            <p className="font-bold text-white">
                              {country.count.toLocaleString()} anime
                            </p>
                            <p style={{ color: palette.accentHex }}>{country.meanScore}% mean</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
