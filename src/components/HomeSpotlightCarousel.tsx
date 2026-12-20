import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Tv } from 'lucide-react';
import type { AnimeEntry } from '../data/mockData';
import { ArtworkDisplay } from './ArtworkDisplay';
import { HeroTitle } from './HeroTitle';
import { useAppState } from '../context/AppStateContext';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { fetchAioMeta } from '../api/aioMeta';
import { deriveSpotlightCallout } from '../utils/homeCarousels';

interface SpotlightCardProps {
  anime: AnimeEntry;
  index: number;
  categoryLabel: string;
}

function SpotlightCard({ anime, index, categoryLabel }: SpotlightCardProps) {
  const { settings } = useAppState();
  const displayTitle = getAnimeDisplayTitle(anime, settings.titleLanguage);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLogoUrl(null);
    setLogoFailed(false);

    fetchAioMeta(anime.id, {
      title: anime.title,
      type: anime.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (controller.signal.aborted) return;
        const candidate = meta?.logo?.trim();
        if (candidate && candidate !== anime.posterUrl) {
          setLogoUrl(candidate);
        }
      })
      .catch(() => {
        // Fallback to clean display typography
      });

    return () => controller.abort();
  }, [anime.id, anime.title, anime.mediaFormat, anime.posterUrl]);

  const callout = deriveSpotlightCallout(anime, index, categoryLabel);

  return (
    <motion.div
      whileHover={{ scale: 1.015 }}
      whileTap={{ scale: 0.985 }}
      className="w-[300px] shrink-0 sm:w-[340px]"
    >
      <Link
        to={`/anime/${anime.id}`}
        state={{ anime }}
        aria-label={`${displayTitle} — ${callout.callout}`}
        className="group relative block aspect-[2/3] w-full overflow-hidden rounded-[22px] border border-white/14 bg-[#141416] text-left shadow-[0_18px_42px_rgba(0,0,0,0.65)] focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
      >
        <ArtworkDisplay
          imageUrl={anime.posterUrl || anime.heroUrl || anime.bannerImage}
          alt={displayTitle}
          anime={anime}
          artTheme={anime.artTheme}
          variant="poster"
          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
        />

        {/* Deep cinematic bottom gradient scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/78 via-45% to-transparent"
        />

        {/* Editorial Bottom-Left Content Lockup */}
        <div className="absolute right-5 bottom-5 left-5 flex flex-col items-start text-left sm:right-6 sm:bottom-6 sm:left-6">
          <span className="mb-2.5 inline-flex items-center rounded-full border border-white/16 bg-white/16 px-3 py-1 text-[12px] font-semibold tracking-tight text-white backdrop-blur-md">
            {callout.kicker}
          </span>

          <HeroTitle
            title={displayTitle}
            logoUrl={!logoFailed ? logoUrl : null}
            mediaFormat={anime.mediaFormat || anime.rawFormat}
            align="left"
            maxHeightClassName="max-h-[52px] sm:max-h-[60px]"
            textClassName="text-3xl sm:text-4xl"
            onLogoError={() => setLogoFailed(true)}
          />

          <div className="mt-2 flex items-center gap-2 text-[13px] font-semibold tracking-tight text-white/95">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/18 text-white">
              <Tv className="h-3 w-3" aria-hidden="true" />
            </span>
            <span className="truncate">{callout.metaLine}</span>
          </div>

          <p className="mt-1.5 text-[15px] font-bold tracking-tight text-white">
            {callout.callout}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}

interface HomeSpotlightCarouselProps {
  id: string;
  title: string;
  categoryLabel: string;
  seeAllTo?: string;
  items: AnimeEntry[];
}

export function HomeSpotlightCarousel({
  id,
  title,
  categoryLabel,
  seeAllTo,
  items,
}: HomeSpotlightCarouselProps) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby={id}>
      <div className="px-5 sm:px-8">
        {seeAllTo ? (
          <Link
            to={seeAllTo}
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
        ) : (
          <h2
            id={id}
            className="mb-3.5 text-[22px] font-bold tracking-tight text-gray-900 sm:text-2xl dark:text-white"
          >
            {title}
          </h2>
        )}
      </div>

      <div className="scrollbar-hide flex gap-3.5 overflow-x-auto px-5 pb-2 sm:gap-4 sm:px-8">
        {items.map((anime, index) => (
          <SpotlightCard
            key={`${id}-${anime.id}`}
            anime={anime}
            index={index}
            categoryLabel={categoryLabel}
          />
        ))}
      </div>
    </section>
  );
}
