import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Tv } from 'lucide-react';
import type { AnimeEntry } from '../types/anime';
import { TmdbPosterArtwork } from './TmdbPosterArtwork';
import { HeroTitle } from './HeroTitle';
import { useAppState } from '../context/AppStateContext';
import { useAnimeTitleLogo } from '../hooks/useAnimeTitleLogo';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { deriveSpotlightCallout } from '../utils/homeCarousels';

interface SpotlightCardProps {
  anime: AnimeEntry;
  index: number;
  categoryLabel: string;
}

function SpotlightCard({ anime, index, categoryLabel }: SpotlightCardProps) {
  const { settings } = useAppState();
  const displayTitle = getAnimeDisplayTitle(anime, settings.titleLanguage);
  const logoUrl = useAnimeTitleLogo(anime);
  const [logoFailed, setLogoFailed] = useState(false);

  const callout = deriveSpotlightCallout(anime, index, categoryLabel);

  return (
    <motion.div
      whileHover={{ scale: 1.015 }}
      whileTap={{ scale: 0.985 }}
      className="w-[min(82vw,320px)] shrink-0 snap-start"
    >
      <Link
        to={`/anime/${anime.id}`}
        state={{ anime }}
        aria-label={`${displayTitle} — ${callout.callout}`}
        className="group relative block aspect-[2/3] w-full overflow-hidden rounded-[22px] border border-white/14 bg-[#141416] text-left shadow-[0_18px_42px_rgba(0,0,0,0.65)] focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
      >
        <TmdbPosterArtwork
          anime={anime}
          fallbackImageUrl={anime.posterUrl || anime.heroUrl || anime.bannerImage}
          alt={displayTitle}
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
            <span className="min-w-0 flex-1 truncate">{callout.metaLine}</span>
          </div>

          <p className="mt-1.5 line-clamp-2 break-words text-[15px] font-bold tracking-tight text-white">
            {callout.callout}
          </p>
        </div>
      </Link>
      <p className="mt-2 line-clamp-2 break-words text-sm font-semibold leading-snug text-white">
        {displayTitle}
      </p>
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
      <div>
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

      <div className="scrollbar-hide flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-3 pr-1">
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
