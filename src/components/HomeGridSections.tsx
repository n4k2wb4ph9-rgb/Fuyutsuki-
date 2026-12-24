import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronRight,
  ArrowUpRight,
  MoreHorizontal,
  Play,
  Trash2,
  Info,
  Plus,
} from 'lucide-react';
import type { AnimeEntry } from '../types/anime';
import { ArtworkDisplay } from './ArtworkDisplay';
import { TmdbPosterArtwork } from './TmdbPosterArtwork';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from './AnimeTitleText';
import { useAppState } from '../context/AppStateContext';
import { clampProgress, type WatchHistoryRecord } from '../utils/catalog';
import { formatContinueCardEpisodeLabel } from '../utils/homeCarousels';

interface ContinueItemCardModel {
  key: string;
  animeId: string;
  season: number;
  episodeNumber: number;
  title: string;
  episodeLabel: string;
  imageUrl?: string;
  artTheme: AnimeEntry['artTheme'];
  progressPct: number;
  resumeTime?: number;
  isHistoryRecord: boolean;
  catalogAnime?: AnimeEntry;
}

export function HomeContinueWatchingSection() {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const {
    isAuthenticated,
    requestAuth,
    watchHistory,
    catalogMap,
    trendingAnime,
    libraryIds,
    openPlayer,
    removeHistoryItem,
    toggleLibrary,
  } = useAppState();
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuKey) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuKey(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuKey(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuKey]);

  const cards: ContinueItemCardModel[] = (() => {
    if (!isAuthenticated) {
      return [];
    }

    if (watchHistory.length > 0) {
      const seenAnime = new Set<string>();
      const uniqueHistory: WatchHistoryRecord[] = [];
      for (const rec of [...watchHistory].sort(
        (a, b) => (b.watchedAt || 0) - (a.watchedAt || 0)
      )) {
        if (!rec.animeId || seenAnime.has(rec.animeId)) continue;
        seenAnime.add(rec.animeId);
        uniqueHistory.push(rec);
        if (uniqueHistory.length >= 10) break;
      }

      return uniqueHistory.map((rec) => {
        const catalogAnime =
          catalogMap[rec.animeId] ||
          trendingAnime.find((a) => a.id === rec.animeId);
        const epNumber = rec.episodeNumber ?? rec.episode ?? 1;
        const hasWatchedTime =
          typeof rec.currentTime === 'number' && rec.currentTime >= 1;
        const computedPct =
          typeof rec.currentTime === 'number' &&
          typeof rec.duration === 'number' &&
          rec.duration > 0
            ? Math.max(
                hasWatchedTime ? 5 : 0,
                clampProgress((rec.currentTime / rec.duration) * 100)
              )
            : Math.max(hasWatchedTime ? 5 : 0, clampProgress(rec.progress));

        return {
          key: `hist-${rec.animeId}-${rec.season}-${epNumber}`,
          animeId: rec.animeId,
          season: rec.season || 1,
          episodeNumber: epNumber,
          title: catalogAnime ? getAnimeTitle(catalogAnime) : rec.title || `Anime #${rec.animeId}`,
          episodeLabel: formatContinueCardEpisodeLabel(
            rec,
            catalogAnime?.episodeDurationMinutes ?? 24
          ),
          imageUrl:
            catalogAnime?.anikuraPoster ||
            catalogAnime?.posterUrl ||
            rec.posterUrl ||
            catalogAnime?.heroUrl ||
            catalogAnime?.bannerImage ||
            rec.heroUrl,
          artTheme: catalogAnime?.artTheme ?? {
            from: '#111827',
            via: '#1f2937',
            to: '#000000',
            accent: '#0A84FF',
            motif: 'aurora',
          },
          progressPct: computedPct,
          resumeTime: rec.currentTime,
          isHistoryRecord: true,
          catalogAnime,
        };
      });
    }

    // Seed Up Next suggestions from saved Library first, then trending series
    const libraryEntries = libraryIds
      .map((id) => catalogMap[id])
      .filter((a): a is AnimeEntry => Boolean(a));
    const mergedSeeds = [
      ...libraryEntries,
      ...trendingAnime.filter((a) => !libraryIds.includes(a.id)),
    ].slice(0, 8);

    return mergedSeeds.map((anime) => ({
      key: `upnext-${anime.id}`,
      animeId: anime.id,
      season: 1,
      episodeNumber: 1,
      title: getAnimeTitle(anime),
      episodeLabel: formatContinueCardEpisodeLabel(
        { season: 1, episodeNumber: 1 },
        anime.episodeDurationMinutes ?? 24
      ),
      imageUrl: anime.bannerImage || anime.heroUrl || anime.posterUrl,
      artTheme: anime.artTheme,
      progressPct: 0,
      isHistoryRecord: false,
      catalogAnime: anime,
    }));
  })();

  if (!isAuthenticated) {
    return (
      <section aria-labelledby="heading-continue-watching">
        <div className="px-5 sm:px-8">
          <h2
            id="heading-continue-watching"
            className="mb-3.5 text-[22px] font-bold tracking-tight text-white sm:text-2xl"
          >
            Continue Watching
          </h2>
          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-white">
                Log in to save your watch progress.
              </p>
              <p className="mt-0.5 text-xs text-white/60">
                Sign in to sync watched episodes and resume right where you left off.
              </p>
            </div>
            <button
              type="button"
              onClick={() => requestAuth('/')}
              className="min-h-[40px] shrink-0 rounded-full bg-white px-5 py-2 text-xs font-bold text-black transition hover:bg-neutral-200 active:scale-[0.98]"
            >
              Log In
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (cards.length === 0) return null;

  return (
    <section aria-labelledby="heading-continue-watching" ref={menuContainerRef}>
      <div>
        <Link
          to="/continue-watching"
          className="group mb-3.5 inline-flex items-center gap-1 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <h2
            id="heading-continue-watching"
            className="text-[22px] font-bold tracking-tight text-gray-900 sm:text-2xl dark:text-white"
          >
            Continue Watching
          </h2>
          <ChevronRight
            className="h-5 w-5 text-gray-500 transition-transform group-hover:translate-x-0.5 group-hover:text-gray-900 dark:text-gray-400 dark:group-hover:text-white"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
        {cards.map((card) => {
          const isMenuOpen = openMenuKey === card.key;
          return (
            <div
              key={card.key}
              className="relative min-w-0"
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/12 bg-[#1C1C1E]">
                <button
                  type="button"
                  onClick={() =>
                    openPlayer(
                      card.animeId,
                      card.season,
                      card.episodeNumber,
                      card.resumeTime
                    )
                  }
                  aria-label={`Continue watching ${card.catalogAnime ? getAnimeTitle(card.catalogAnime) : card.title} ${card.episodeLabel}`}
                  className="group block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  {card.catalogAnime ? (
                    <TmdbPosterArtwork
                      anime={card.catalogAnime}
                      fallbackImageUrl={card.imageUrl}
                      alt={getAnimeTitle(card.catalogAnime)}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <ArtworkDisplay
                      imageUrl={card.imageUrl}
                      alt={card.title}
                      artTheme={card.artTheme}
                      variant="poster"
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent"
                  />

                  <div className="absolute right-11 bottom-3.5 left-3.5 text-left">
                    <div className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-white/90">
                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-white text-black">
                        <ArrowUpRight className="h-3 w-3 stroke-[2.7]" aria-hidden="true" />
                      </span>
                      <span className="truncate tabular-nums">{card.episodeLabel}</span>
                    </div>
                  </div>
                </button>

                {/* Options trigger button */}
                <button
                  type="button"
                  aria-label={`Options for ${card.catalogAnime ? getAnimeTitle(card.catalogAnime) : card.title}`}
                  aria-expanded={isMenuOpen}
                  onClick={() =>
                    setOpenMenuKey((prev) => (prev === card.key ? null : card.key))
                  }
                  className="absolute right-2.5 bottom-2.5 flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>

                {card.progressPct > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 bottom-1.5 left-3.5 h-[3px] overflow-hidden rounded-full bg-white/25"
                  >
                    <div
                      className="h-full rounded-full bg-white"
                      style={{ width: `${card.progressPct}%` }}
                    />
                  </div>
                )}
              </div>

              <p className="mt-2 line-clamp-2 break-words text-sm font-semibold leading-snug text-white">
                {card.catalogAnime ? (
                  <AnimeTitleText anime={card.catalogAnime} />
                ) : (
                  card.title
                )}
              </p>
              <AnimatePresence>
                {isMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    role="menu"
                    className="liquid-glass-surface absolute right-2 bottom-12 z-40 w-52 overflow-hidden rounded-2xl py-1.5 shadow-2xl"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuKey(null);
                        openPlayer(
                          card.animeId,
                          card.season,
                          card.episodeNumber,
                          card.resumeTime
                        );
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>
                        {card.isHistoryRecord ? 'Resume Episode' : 'Play Episode 1'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuKey(null);
                        navigate(`/anime/${card.animeId}`, {
                          state: card.catalogAnime ? { anime: card.catalogAnime } : undefined,
                        });
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <Info className="h-3.5 w-3.5" />
                      <span>Go to Details</span>
                    </button>
                    {card.isHistoryRecord ? (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuKey(null);
                          removeHistoryItem(
                            card.animeId,
                            card.season,
                            card.episodeNumber
                          );
                        }}
                        className="flex w-full items-center gap-2.5 border-t border-white/10 px-4 py-2.5 text-left text-xs font-semibold text-red-400 hover:bg-white/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove from Continue</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuKey(null);
                          toggleLibrary(
                            card.animeId,
                            card.catalogAnime ? getAnimeTitle(card.catalogAnime) : card.title
                          );
                        }}
                        className="flex w-full items-center gap-2.5 border-t border-white/10 px-4 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Save to Library</span>
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function HomeTop10Grid({ items }: { items: AnimeEntry[] }) {
  const getAnimeTitle = useAnimeTitleResolver();
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="heading-top-10">
      <div>
        <Link
          to="/category?type=top10&title=Top+10"
          className="group mb-3.5 inline-flex items-center gap-1 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <h2
            id="heading-top-10"
            className="text-[22px] font-bold tracking-tight text-gray-900 sm:text-2xl dark:text-white"
          >
            Top 10
          </h2>
          <ChevronRight
            className="h-5 w-5 text-gray-500 transition-transform group-hover:translate-x-0.5 group-hover:text-gray-900 dark:text-gray-400 dark:group-hover:text-white"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {items.slice(0, 10).map((show, idx) => {
          const rank = idx + 1;
          return (
            <motion.div
              key={`top10-${show.id}`}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              className="min-w-0"
            >
              <Link
                to={`/anime/${show.id}`}
                state={{ anime: show }}
                aria-label={`#${rank} ${getAnimeTitle(show)}, ${show.genre}`}
                className="group relative block aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/12 bg-[#1C1C1E] focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <TmdbPosterArtwork
                  anime={show}
                  fallbackImageUrl={show.posterUrl}
                  alt={getAnimeTitle(show)}
                  className="transition-transform duration-300 group-hover:scale-[1.03]"
                />

                {/* Top-left contrast scrim & bold solid rank numeral */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 h-20 w-20 bg-[radial-gradient(circle_at_top_left,rgba(0,0,0,0.68),transparent_72%)]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 left-2.5 text-[34px] leading-none font-black tracking-tighter text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] sm:text-[40px]"
                >
                  {rank}
                </span>

              </Link>
              <p className="mt-2 line-clamp-2 break-words text-sm font-semibold leading-snug text-white">
                <AnimeTitleText anime={show} />
              </p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-white/60">
                {show.genre}
              </p>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

export function HomeComingSoonSection({ items, onRefresh }: { items: AnimeEntry[]; onRefresh?: () => void }) {
  const getAnimeTitle = useAnimeTitleResolver();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="heading-coming-soon">
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2 id="heading-coming-soon" className="text-[22px] font-bold tracking-tight text-white sm:text-2xl">
          Coming Soon
        </h2>
        {onRefresh && (
          <button type="button" onClick={onRefresh} className="shrink-0 text-xs font-semibold text-white/60 hover:text-white">
            Refresh
          </button>
        )}
      </div>
      <div className="scrollbar-hide flex gap-3 overflow-x-auto pb-2">
        {items.map((item) => (
          <Link
            key={`coming-soon-${item.id}`}
            to={`/anime/${item.id}`}
            state={{ anime: item }}
            aria-label={`${getAnimeTitle(item)}, Coming soon`}
            className="group w-32 shrink-0 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-40"
          >
            <div className="relative aspect-[2/3] overflow-hidden rounded-[14px] border border-white/10 bg-[#1C1C1E] sm:rounded-2xl">
              <TmdbPosterArtwork
                anime={item}
                fallbackImageUrl={item.posterUrl}
                alt={getAnimeTitle(item)}
                title={item.posterUrl ? undefined : getAnimeTitle(item)}
                className="transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-1 text-[10px] font-bold text-white ring-1 ring-white/20">
                Coming soon
              </span>
            </div>
            <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-white">
              <AnimeTitleText anime={item} />
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-white/60">
              {item.upcoming?.releaseDateLabel || 'Release date TBA'}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}

interface HomePosterGridProps {
  id: string;
  title: string;
  to: string;
  items: AnimeEntry[];
}

export function HomePosterGrid({
  id,
  title,
  to,
  items,
}: HomePosterGridProps) {
  const getAnimeTitle = useAnimeTitleResolver();
  if (items.length === 0) return null;

  const typeParam = id.includes('tv') ? 'tv' : id.includes('movies') ? 'movies' : id.includes('genre') || id.includes('comedy') || id.includes('fantasy') || id.includes('action') || id.includes('drama') || id.includes('sci-fi') ? 'genre' : 'all';
  const genreName = id.includes('comedy') ? 'Comedy' : id.includes('fantasy') ? 'Fantasy' : id.includes('action') ? 'Action' : id.includes('drama') ? 'Drama' : id.includes('sci-fi') ? 'Sci-Fi' : title;
  const targetPath = to || `/category?type=${typeParam}&title=${encodeURIComponent(title)}&genre=${encodeURIComponent(genreName)}`;

  return (
    <section aria-labelledby={id}>
      <div>
        <Link
          to={targetPath}
          className="group mb-3.5 inline-flex items-center gap-1 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <h2
            id={id}
            className="text-[22px] font-bold tracking-tight text-gray-900 sm:text-2xl dark:text-white"
          >
            {title}
          </h2>
          <ChevronRight
            className="h-5 w-5 text-gray-500 transition-transform group-hover:translate-x-0.5 group-hover:text-gray-900 dark:text-gray-400 dark:group-hover:text-white"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {items.map((item) => (
          <motion.div
            key={`${id}-${item.id}`}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            className="min-w-0"
          >
            <Link
              to={`/anime/${item.id}`}
              state={{ anime: item }}
              aria-label={getAnimeTitle(item)}
              className="group block text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <div className="aspect-[2/3] w-full overflow-hidden rounded-[14px] border border-white/10 bg-[#1C1C1E] sm:rounded-2xl">
                <TmdbPosterArtwork
                  anime={item}
                  fallbackImageUrl={item.posterUrl}
                  alt={getAnimeTitle(item)}
                  title={item.posterUrl ? undefined : getAnimeTitle(item)}
                  className="transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <p className="mt-2 line-clamp-2 break-words text-sm font-semibold leading-snug text-white">
                <AnimeTitleText anime={item} />
              </p>
              <p className="truncate text-[11px] font-medium text-white/60">
                {item.genre || item.categoryLabel || 'Anime'}
              </p>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
