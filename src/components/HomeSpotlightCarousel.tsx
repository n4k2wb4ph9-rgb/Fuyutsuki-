import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Tv } from 'lucide-react';
import type { AnimeEntry } from '../types/anime';
import { ArtworkDisplay } from './ArtworkDisplay';
import { HeroTitle } from './HeroTitle';
import { AnimeCoverTrigger } from './AnimeCoverTrigger';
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
  const navigate = useNavigate();
  const { settings } = useAppState();
  const displayTitle = getAnimeDisplayTitle(anime, settings.titleLanguage);
  const logoUrl = useAnimeTitleLogo(anime);
  const [logoFailed, setLogoFailed] = useState(false);

  const callout = deriveSpotlightCallout(anime, index, categoryLabel);

  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className="w-[300px] shrink-0 sm:w-[340px]"
    >
      <AnimeCoverTrigger
        anime={anime}
        onActivate={() => navigate(`/anime/${anime.id}`, { state: { anime } })}
        ariaLabel={`${displayTitle} — ${callout.callout}`}
        className="group relative block aspect-[2/3] w-full overflow-hidden rounded-[22px] border border-white/12 bg-[#0A0A0A] text-left shadow-[0_20px_48px_rgba(0,0,0,0.68)] ring-1 ring-white/10 ring-inset transition-shadow duration-300 hover:shadow-[0_26px_58px_rgba(0,0,0,0.82)]"
      >
        <ArtworkDisplay
          imageUrl={anime.posterUrl || anime.heroUrl || anime.bannerImage}
          alt={displayTitle}
          anime={anime}
          artTheme={anime.artTheme}
          variant="poster"
          className="h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.035]"
        />

        {/* Deep cinematic bottom gradient scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/75 via-44% to-transparent"
        />

        {/* Hairline Apple TV top inner specular highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[21px]"
          style={{ boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.2)' }}
        />

        {/* Editorial Bottom-Left Content Lockup */}
        <div className="absolute right-5 bottom-5 left-5 flex flex-col items-start text-left sm:right-6 sm:bottom-6 sm:left-6">
          <span className="mb-2 text-[11px] font-semibold tracking-[0.12em] text-white/75 uppercase">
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

          <div className="mt-2.5 flex items-center gap-2 text-[13px] font-medium tracking-tight text-white/85">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/14 text-white backdrop-blur-sm">
              <Tv className="h-3 w-3" aria-hidden="true" />
            </span>
            <span className="truncate">{callout.metaLine}</span>
          </div>

          <p className="mt-1.5 text-[15px] font-semibold tracking-tight text-white">
            {callout.callout}
          </p>
        </div>
      </AnimeCoverTrigger>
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
