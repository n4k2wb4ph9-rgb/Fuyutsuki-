import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { fetchAnimeById } from '../api/anilist';
import type { AnimeEntry } from '../types/anime';
import { ArtworkDisplay } from './ArtworkDisplay';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from './AnimeTitleText';
import { ContinueWatchingCard } from './ContinueWatchingCard';
import { AnimeCoverTrigger } from './AnimeCoverTrigger';
import { useAppState } from '../context/AppStateContext';
import { deriveContinueWatchingItems } from '../utils/continueWatchingData';

export function HomeContinueWatchingCarousel() {
  const {
    isAuthenticated,
    requestAuth,
    watchHistory,
    watchedEpisodes,
    catalogMap,
    trendingAnime,
    registerEntries,
  } = useAppState();
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const attemptedHydrateIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isAuthenticated || watchHistory.length === 0) return;
    const toFetch = Array.from(
      new Set(
        watchHistory
          .map((rec) => rec.animeId)
          .filter((id) => {
            if (!id || catalogMap[id] || attemptedHydrateIdsRef.current.has(id)) {
              return false;
            }
            const num = Number(id);
            return Number.isInteger(num) && num > 0;
          })
      )
    ).slice(0, 12);

    if (toFetch.length === 0) return;
    const controller = new AbortController();
    toFetch.forEach((id) => {
      attemptedHydrateIdsRef.current.add(id);
      fetchAnimeById(Number(id), controller.signal)
        .then((entry) => {
          if (!controller.signal.aborted && entry) {
            registerEntries([entry]);
          }
        })
        .catch(() => {});
    });
    return () => controller.abort();
  }, [isAuthenticated, watchHistory, catalogMap, registerEntries]);

  useEffect(() => {
    if (!openMenuKey) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-cw-card-menu]')) return;
      setOpenMenuKey(null);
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

  const cards = useMemo(() => {
    if (!isAuthenticated) return [];
    return deriveContinueWatchingItems({
      watchHistory,
      watchedEpisodes,
      catalogMap,
      trendingAnime,
      limit: 12,
    });
  }, [isAuthenticated, watchHistory, watchedEpisodes, catalogMap, trendingAnime]);

  if (!isAuthenticated) {
    return (
      <section aria-labelledby="heading-continue-watching" className="px-4 sm:px-8">
        <h2
          id="heading-continue-watching"
          className="text-2xl font-bold tracking-tight text-white"
        >
          Continue watching
        </h2>
        <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 bg-[#0A0A0A] px-5 py-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-white">
              Sign in to save your watch progress.
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Sync watched episodes and pick up right where you left off.
            </p>
          </div>
          <button
            type="button"
            onClick={() => requestAuth('/')}
            className="min-h-[44px] shrink-0 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black transition hover:bg-gray-200 active:scale-[0.98]"
          >
            Sign in
          </button>
        </div>
      </section>
    );
  }

  if (cards.length === 0) return null;

  return (
    <section
      aria-labelledby="heading-continue-watching"
      ref={menuContainerRef}
      data-testid="home-continue-watching"
    >
      <div className="px-5 sm:px-8">
        <Link
          to="/continue-watching"
          className="group inline-flex min-h-[44px] items-center gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <h2
            id="heading-continue-watching"
            className="text-[22px] font-bold tracking-tight text-white sm:text-2xl"
          >
            Continue watching
          </h2>
          <ChevronRight
            className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="scrollbar-hide mt-2.5 flex gap-3 overflow-x-auto px-5 pb-3 sm:gap-4 sm:px-8">
        {cards.map((card) => (
          <div
            key={card.key}
            className="w-[268px] shrink-0 sm:w-[312px] lg:w-[352px]"
          >
            <ContinueWatchingCard
              item={card}
              compact
              isMenuOpen={openMenuKey === card.key}
              onToggleMenu={() =>
                setOpenMenuKey((prev) => (prev === card.key ? null : card.key))
              }
              onCloseMenu={() => setOpenMenuKey(null)}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function HomeTop10Carousel({ items }: { items: AnimeEntry[] }) {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="heading-top-10">
      <div className="px-5 sm:px-8">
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

      <div className="scrollbar-hide flex gap-3 overflow-x-auto px-5 pb-2 sm:gap-3.5 sm:px-8">
        {items.slice(0, 10).map((show, idx) => {
          const rank = idx + 1;
          return (
            <motion.div
              key={`top10-${show.id}`}
              whileHover={{ scale: 1.035, y: -2 }}
              whileTap={{ scale: 0.965 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="w-[146px] shrink-0 sm:w-[172px]"
            >
              <AnimeCoverTrigger
                anime={show}
                onActivate={() => navigate(`/anime/${show.id}`, { state: { anime: show } })}
                ariaLabel={`#${rank} ${getAnimeTitle(show)}, ${show.genre}`}
                className="group relative block aspect-[2/3] w-full overflow-hidden rounded-[18px] border border-white/12 bg-[#0A0A0A] shadow-[0_12px_28px_rgba(0,0,0,0.52)] ring-1 ring-white/10 ring-inset transition-shadow duration-300 hover:shadow-[0_18px_36px_rgba(0,0,0,0.72)]"
              >
                <ArtworkDisplay
                  imageUrl={show.posterUrl}
                  alt={getAnimeTitle(show)}
                  anime={show}
                  artTheme={show.artTheme}
                  variant="poster"
                  className="transition-transform duration-500 ease-out group-hover:scale-[1.035]"
                />

                {/* Top-left contrast scrim & bold solid rank numeral */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 h-20 w-20 bg-[radial-gradient(circle_at_top_left,rgba(0,0,0,0.72),transparent_72%)]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 left-2.5 text-[34px] leading-none font-black tracking-tighter text-white tabular-nums drop-shadow-[0_2px_10px_rgba(0,0,0,0.88)] sm:text-[40px]"
                >
                  {rank}
                </span>

                {/* Bottom atmospheric scrim + centered title & genre */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/70 via-32% to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[17px]"
                  style={{ boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.16)' }}
                />
                <div className="absolute right-2.5 bottom-2.5 left-2.5 text-center">
                  <p className="line-clamp-2 text-[13px] leading-tight font-bold tracking-tight text-white drop-shadow">
                    <AnimeTitleText anime={show} />
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-white/65">
                    {show.genre}
                  </p>
                </div>
              </AnimeCoverTrigger>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

interface HomePosterCarouselProps {
  id: string;
  title: string;
  to: string;
  items: AnimeEntry[];
}

export function HomePosterCarousel({
  id,
  title,
  to,
  items,
}: HomePosterCarouselProps) {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  if (items.length === 0) return null;

  const typeParam = id.includes('tv') ? 'tv' : id.includes('movies') ? 'movies' : id.includes('genre') || id.includes('comedy') || id.includes('fantasy') || id.includes('action') || id.includes('drama') || id.includes('sci-fi') ? 'genre' : 'all';
  const genreName = id.includes('comedy') ? 'Comedy' : id.includes('fantasy') ? 'Fantasy' : id.includes('action') ? 'Action' : id.includes('drama') ? 'Drama' : id.includes('sci-fi') ? 'Sci-Fi' : title;
  const targetPath = to || `/category?type=${typeParam}&title=${encodeURIComponent(title)}&genre=${encodeURIComponent(genreName)}`;

  return (
    <section aria-labelledby={id}>
      <div className="px-5 sm:px-8">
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

      <div className="scrollbar-hide flex gap-3 overflow-x-auto px-5 pb-2 sm:gap-3.5 sm:px-8">
        {items.map((item) => (
          <motion.div
            key={`${id}-${item.id}`}
            whileHover={{ scale: 1.035, y: -2 }}
            whileTap={{ scale: 0.965 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="w-[138px] shrink-0 sm:w-[164px]"
          >
            <AnimeCoverTrigger
              anime={item}
              onActivate={() => navigate(`/anime/${item.id}`, { state: { anime: item } })}
              ariaLabel={getAnimeTitle(item)}
              className="group block text-left"
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[16px] border border-white/10 bg-[#0A0A0A] shadow-[0_10px_24px_rgba(0,0,0,0.45)] ring-1 ring-white/8 ring-inset transition-shadow duration-300 group-hover:shadow-[0_16px_34px_rgba(0,0,0,0.68)] sm:rounded-[18px]">
                <ArtworkDisplay
                  imageUrl={item.posterUrl}
                  alt={getAnimeTitle(item)}
                  title={item.posterUrl ? undefined : getAnimeTitle(item)}
                  anime={item}
                  artTheme={item.artTheme}
                  variant="poster"
                  className="transition-transform duration-500 ease-out group-hover:scale-[1.035]"
                />
                {item.isUpcoming && (
                  <span className="absolute top-2 left-2 rounded-full bg-black/80 px-2 py-1 text-[10px] font-bold text-white backdrop-blur">
                    Coming soon
                  </span>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[15px] sm:rounded-[17px]"
                  style={{ boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.14)' }}
                />
              </div>
              <p className="mt-2 truncate text-[13px] font-semibold tracking-tight text-white/95">
                <AnimeTitleText anime={item} />
              </p>
              <p className="truncate text-[11px] font-medium text-white/55">
                {item.isUpcoming
                  ? item.upcoming?.releaseDateLabel || 'Release date TBA'
                  : item.genre || item.categoryLabel || 'Anime'}
              </p>
            </AnimeCoverTrigger>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
