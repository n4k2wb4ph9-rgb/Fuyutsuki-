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
  logoUrl?: string;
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
    watchHistory,
    catalogMap,
    trendingAnime,
    libraryIds,
    openPlayer,
    removeHistoryItem,
    toggleLibrary,
  } = useAppState();
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});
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

    const resolveValidLogo = (anime?: AnimeEntry): string | undefined => {
      const logo = anime?.logoUrl?.trim();
      if (!logo) return undefined;
      const posters = [anime?.posterUrl, anime?.anikuraPoster, anime?.anilistPoster]
        .map((u) => u?.trim())
        .filter((u): u is string => Boolean(u));
      return posters.includes(logo) ? undefined : logo;
    };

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
            catalogAnime?.anikuraBanner ||
            catalogAnime?.bannerImage ||
            catalogAnime?.heroUrl ||
            rec.heroUrl ||
            catalogAnime?.anikuraPoster ||
            catalogAnime?.posterUrl ||
            rec.posterUrl,
          logoUrl: resolveValidLogo(catalogAnime),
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
      imageUrl:
        anime.anikuraBanner ||
        anime.bannerImage ||
        anime.heroUrl ||
        anime.posterUrl,
      logoUrl: resolveValidLogo(anime),
      artTheme: anime.artTheme,
      progressPct: 0,
      isHistoryRecord: false,
      catalogAnime: anime,
    }));
  })();

  if (cards.length === 0) return null;

  return (
    <section aria-labelledby="heading-continue-watching" ref={menuContainerRef}>
      <div className="px-4 sm:px-6">
        <Link
          to="/continue-watching"
          className="group mb-3 inline-flex items-center gap-1 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <h2
            id="heading-continue-watching"
            className="text-[28px] leading-tight font-bold tracking-tight text-white"
          >
            Continue Watching
          </h2>
          <ChevronRight
            className="h-6 w-6 text-white/60 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hidden px-4 pb-2 sm:px-6">
        {cards.map((card, index) => {
          const isMenuOpen = openMenuKey === card.key;
          const displayTitle = card.catalogAnime
            ? getAnimeTitle(card.catalogAnime)
            : card.title;
          const showLogo = Boolean(card.logoUrl && !failedLogos[card.logoUrl]);

          return (
            <motion.div
              key={card.key}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.24) }}
              className="relative w-[72vw] max-w-[360px] shrink-0 snap-start"
            >
              <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-zinc-900">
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
                  aria-label={`Continue watching ${displayTitle} ${card.episodeLabel}`}
                  className="group block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <ArtworkDisplay
                    imageUrl={card.imageUrl}
                    alt={displayTitle}
                    anime={card.catalogAnime}
                    artTheme={card.artTheme}
                    variant="landscape"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 to-transparent"
                  />

                  {showLogo && card.logoUrl ? (
                    <div className="pointer-events-none absolute inset-x-4 bottom-10 flex justify-center">
                      <img
                        src={card.logoUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedLogos((prev) => ({
                            ...prev,
                            [card.logoUrl!]: true,
                          }))
                        }
                        className="max-h-12 max-w-[70%] object-contain drop-shadow-lg"
                      />
                    </div>
                  ) : (
                    <p className="pointer-events-none absolute right-11 bottom-9 left-3.5 truncate text-left text-[15px] font-extrabold tracking-tight text-white drop-shadow">
                      {card.catalogAnime ? (
                        <AnimeTitleText anime={card.catalogAnime} />
                      ) : (
                        card.title
                      )}
                    </p>
                  )}

                  <div className="pointer-events-none absolute right-11 bottom-2.5 left-3.5 flex items-center gap-1.5 text-[13px] font-semibold text-white/90">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-white/90 text-black">
                      <ArrowUpRight className="h-3 w-3 stroke-[2.7]" aria-hidden="true" />
                    </span>
                    <span className="truncate tabular-nums">{card.episodeLabel}</span>
                  </div>
                </button>

                {/* Options trigger button */}
                <button
                  type="button"
                  aria-label={`Options for ${displayTitle}`}
                  aria-expanded={isMenuOpen}
                  onClick={() =>
                    setOpenMenuKey((prev) => (prev === card.key ? null : card.key))
                  }
                  className="absolute right-2 bottom-1.5 z-20 flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>

                {card.progressPct > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 bottom-1 left-3.5 h-[2.5px] overflow-hidden rounded-full bg-white/20"
                  >
                    <div
                      className="h-full rounded-full bg-white/90"
                      style={{ width: `${card.progressPct}%` }}
                    />
                  </div>
                )}
              </div>

              <AnimatePresence>
                {isMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    role="menu"
                    className="liquid-glass-surface absolute right-2 bottom-11 z-40 w-52 overflow-hidden rounded-2xl py-1.5 shadow-2xl"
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
                          toggleLibrary(card.animeId, displayTitle);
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
            </motion.div>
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
      <div className="px-4 sm:px-6">
        <Link
          to="/category?type=top10&title=Top+10"
          className="group mb-3 inline-flex items-center gap-1 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <h2
            id="heading-top-10"
            className="text-[28px] leading-tight font-bold tracking-tight text-white"
          >
            Top 10
          </h2>
          <ChevronRight
            className="h-6 w-6 text-white/60 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory scrollbar-hidden px-4 pt-1 pb-2 sm:px-6">
        {items.slice(0, 10).map((show, idx) => {
          const rank = idx + 1;
          const posterSrc = show.anikuraPoster || show.posterUrl || show.anilistPoster;
          const displayTitle = getAnimeTitle(show);

          return (
            <motion.div
              key={`top10-${show.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(idx * 0.035, 0.28) }}
              whileTap={{ scale: 0.96 }}
              className="w-[150px] shrink-0 snap-start"
            >
              <Link
                to={`/anime/${show.id}`}
                state={{ anime: show }}
                aria-label={`#${rank} ${displayTitle}, ${show.genre}`}
                className="group relative block aspect-[2/3] w-full focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <div className="relative h-full w-full overflow-hidden rounded-xl bg-zinc-900">
                  <ArtworkDisplay
                    imageUrl={posterSrc}
                    alt={displayTitle}
                    title={posterSrc ? undefined : displayTitle}
                    anime={show}
                    artTheme={show.artTheme}
                    variant="poster"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 h-20 w-24 bg-[radial-gradient(circle_at_top_left,rgba(0,0,0,0.65),transparent_72%)]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 via-black/30 to-transparent"
                  />

                  <p className="pointer-events-none absolute inset-x-2 bottom-2.5 text-center text-sm font-semibold text-white drop-shadow">
                    Anime
                  </p>
                </div>

                {/* Large rank number sitting slightly over the top-left poster edge */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-2 -left-1.5 z-10 leading-[0.82] font-black tracking-tighter text-white drop-shadow-2xl select-none tabular-nums ${
                    rank >= 10 ? 'text-[56px]' : 'text-[64px]'
                  }`}
                >
                  {rank}
                </span>
              </Link>
            </motion.div>
          );
        })}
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

  const typeParam = id.includes('tv')
    ? 'tv'
    : id.includes('movies')
      ? 'movies'
      : id.includes('genre') ||
          id.includes('comedy') ||
          id.includes('fantasy') ||
          id.includes('action') ||
          id.includes('drama') ||
          id.includes('sci-fi')
        ? 'genre'
        : 'all';
  const genreName = id.includes('comedy')
    ? 'Comedy'
    : id.includes('fantasy')
      ? 'Fantasy'
      : id.includes('action')
        ? 'Action'
        : id.includes('drama')
          ? 'Drama'
          : id.includes('sci-fi')
            ? 'Sci-Fi'
            : title;
  const targetPath =
    to ||
    `/category?type=${typeParam}&title=${encodeURIComponent(title)}&genre=${encodeURIComponent(genreName)}`;

  return (
    <section aria-labelledby={id}>
      <div className="px-4 sm:px-6">
        <Link
          to={targetPath}
          className="group mb-3 inline-flex items-center gap-1 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <h2
            id={id}
            className="text-[28px] leading-tight font-bold tracking-tight text-white"
          >
            {title}
          </h2>
          <ChevronRight
            className="h-6 w-6 text-white/60 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hidden px-4 pb-2 sm:px-6">
        {items.map((item, idx) => {
          const posterSrc = item.anikuraPoster || item.posterUrl || item.anilistPoster;
          const displayTitle = getAnimeTitle(item);
          return (
            <motion.div
              key={`${id}-${item.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.24) }}
              whileTap={{ scale: 0.96 }}
              className="w-[135px] shrink-0 snap-start"
            >
              <Link
                to={`/anime/${item.id}`}
                state={{ anime: item }}
                aria-label={displayTitle}
                className="group block aspect-[2/3] w-full overflow-hidden rounded-xl bg-zinc-900 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <ArtworkDisplay
                  imageUrl={posterSrc}
                  alt={displayTitle}
                  title={posterSrc ? undefined : displayTitle}
                  anime={item}
                  artTheme={item.artTheme}
                  variant="poster"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
