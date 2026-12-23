import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  ChevronRight,
  Copy,
  ExternalLink,
  MoreHorizontal,
  X,
} from 'lucide-react';
import type { TrailerItem } from '../types/anime';
import { extractYouTubeEmbedUrl } from '../utils/reviewsStorage';

export interface TrailersCarouselProps {
  trailers: TrailerItem[];
  fallbackPosterUrl?: string;
  loading?: boolean;
  onCopyUrl: (url?: string, title?: string) => void;
  trailersPageTo?: string;
  trailersRouteState?: Record<string, unknown>;
}

function formatVideoMeta(trailer: TrailerItem): string {
  const parts: string[] = [];
  if (trailer.type) parts.push(trailer.type);
  parts.push(trailer.duration || 'Duration unavailable');
  if (trailer.publishedAt) {
    const parsed = Date.parse(trailer.publishedAt);
    if (Number.isFinite(parsed)) {
      parts.push(
        new Date(parsed).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        }),
      );
    }
  }
  return parts.join(' · ');
}

interface TrailerThumbnailProps {
  primarySrc?: string;
  fallbackPosterUrl?: string;
  alt: string;
}

function TrailerThumbnail({
  primarySrc,
  fallbackPosterUrl,
  alt,
}: TrailerThumbnailProps) {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [activeSrc, setActiveSrc] = useState(primarySrc);

  useEffect(() => {
    setActiveSrc(primarySrc);
    setPrimaryFailed(false);
    setPosterFailed(false);
  }, [primarySrc, fallbackPosterUrl]);

  const showPrimary = Boolean(activeSrc && !primaryFailed);
  const showBlurredPoster = Boolean(!showPrimary && fallbackPosterUrl && !posterFailed);
  const isHqDefault = Boolean(activeSrc?.includes('hqdefault.jpg'));

  if (showPrimary) {
    return (
      <img
        src={activeSrc}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          if (activeSrc?.includes('maxresdefault.jpg')) {
            setActiveSrc(activeSrc.replace('maxresdefault.jpg', 'hqdefault.jpg'));
          } else {
            setPrimaryFailed(true);
          }
        }}
        className={`absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 ease-out ${
          isHqDefault ? 'scale-[1.35] group-hover:scale-[1.4]' : 'group-hover:scale-[1.03]'
        }`}
      />
    );
  }

  if (showBlurredPoster) {
    return (
      <img
        src={fallbackPosterUrl}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setPosterFailed(true)}
        className="absolute inset-0 h-full w-full scale-110 object-cover object-center blur-lg brightness-75"
      />
    );
  }

  return (
    <div
      aria-label={alt}
      className="absolute inset-0 bg-gradient-to-br from-zinc-800 via-zinc-900 to-black"
    />
  );
}

export function TrailersCarousel({
  trailers,
  fallbackPosterUrl,
  loading = false,
  onCopyUrl,
  trailersPageTo,
  trailersRouteState,
}: TrailersCarouselProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [activeTrailer, setActiveTrailer] = useState<TrailerItem | null>(null);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!activeTrailer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveTrailer(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTrailer]);

  if (!loading && trailers.length === 0) return null;

  const activeEmbedUrl = activeTrailer
    ? extractYouTubeEmbedUrl(activeTrailer.url)
    : null;

  const handleOpenTrailer = (trailer: TrailerItem) => {
    const embedUrl = extractYouTubeEmbedUrl(trailer.url);
    if (embedUrl) {
      setActiveTrailer(trailer);
      return;
    }
    if (trailer.url) {
      window.location.href = trailer.url;
    }
  };

  return (
    <>
      <section aria-labelledby="heading-trailers" className="mt-8 text-left">
        {trailersPageTo ? (
          <Link
            to={trailersPageTo}
            state={trailersRouteState}
            className="group mb-3.5 inline-flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-white"
          >
            <h2
              id="heading-trailers"
              className="text-xl font-bold tracking-tight text-white group-hover:underline"
            >
              Trailers
            </h2>
            <ChevronRight
              className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
              aria-hidden="true"
            />
          </Link>
        ) : (
          <h2
            id="heading-trailers"
            className="mb-3.5 flex items-center gap-1 text-xl font-bold tracking-tight text-white"
          >
            <span>Trailers</span>
            <ChevronRight className="h-5 w-5 text-gray-400" aria-hidden="true" />
          </h2>
        )}

        <div className="scrollbar-hidden -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8">
          {loading
            ? Array.from({ length: 2 }).map((_, idx) => (
                <div
                  key={`trailer-skeleton-${idx}`}
                  aria-hidden="true"
                  className="aspect-video w-[280px] shrink-0 snap-start overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]"
                >
                  <div className="h-full w-full animate-pulse bg-gradient-to-t from-black via-white/[0.03] to-transparent" />
                </div>
              ))
            : trailers.map((trailer, index) => {
            const menuOpen = openMenuId === trailer.id;
            const thumbnail = trailer.thumbnailUrl || fallbackPosterUrl;
            const metaLabel = formatVideoMeta(trailer);
            const canEmbed = Boolean(extractYouTubeEmbedUrl(trailer.url));

            return (
              <motion.div
                key={trailer.id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: shouldReduceMotion ? 0 : Math.min(index * 0.05, 0.25),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="relative w-[280px] shrink-0 snap-start text-left"
              >
                <div className="group relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                  {canEmbed ? (
                    <button
                      type="button"
                      onClick={() => handleOpenTrailer(trailer)}
                      aria-label={`Watch ${trailer.title}`}
                      className="block h-full w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/80"
                    >
                      <TrailerThumbnail
                        primarySrc={thumbnail}
                        fallbackPosterUrl={fallbackPosterUrl}
                        alt={trailer.title}
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 via-45% to-transparent" />

                      <div className="absolute right-11 bottom-3 left-3.5 min-w-0">
                        <p className="truncate text-base font-bold tracking-tight text-white">
                          {trailer.title}
                        </p>
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-white">
                          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-white text-black">
                            <ArrowUpRight className="h-3 w-3 stroke-[2.6]" aria-hidden="true" />
                          </span>
                          <span className="truncate tabular-nums text-white/90">{metaLabel}</span>
                        </div>
                      </div>
                    </button>
                  ) : (
                    <a
                      href={trailer.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Watch ${trailer.title}`}
                      className="block h-full w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/80"
                    >
                      <TrailerThumbnail
                        primarySrc={thumbnail}
                        fallbackPosterUrl={fallbackPosterUrl}
                        alt={trailer.title}
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 via-45% to-transparent" />

                      <div className="absolute right-11 bottom-3 left-3.5 min-w-0">
                        <p className="truncate text-base font-bold tracking-tight text-white">
                          {trailer.title}
                        </p>
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-white">
                          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-white text-black">
                            <ArrowUpRight className="h-3 w-3 stroke-[2.6]" aria-hidden="true" />
                          </span>
                          <span className="truncate tabular-nums text-white/90">{metaLabel}</span>
                        </div>
                      </div>
                    </a>
                  )}

                  <button
                    type="button"
                    data-detail-menu
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setOpenMenuId(menuOpen ? null : trailer.id);
                    }}
                    aria-label={`${trailer.title} options`}
                    aria-expanded={menuOpen}
                    className="absolute right-2.5 bottom-2 z-20 flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white/80"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      data-detail-menu
                      role="menu"
                      className="liquid-glass-surface absolute right-2 bottom-11 z-30 w-44 overflow-hidden rounded-xl py-1 shadow-xl"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          handleOpenTrailer(trailer);
                        }}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                        <span>Watch Trailer</span>
                      </button>
                      {trailer.url && (
                        <a
                          href={trailer.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          role="menuitem"
                          onClick={() => setOpenMenuId(null)}
                          className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10"
                        >
                          <ExternalLink className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                          <span>Open on YouTube</span>
                        </a>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          onCopyUrl(trailer.url, trailer.title);
                        }}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-[#0A84FF] hover:bg-white/10"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Trailer Link</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </section>

      <AnimatePresence>
        {activeTrailer && activeEmbedUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label={activeTrailer.title}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
            onClick={() => setActiveTrailer(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl overflow-hidden rounded-2xl border border-white/12 bg-[#0A0A0A] shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                <h3 className="truncate text-sm font-bold text-white sm:text-base">
                  {activeTrailer.title}
                </h3>
                <div className="flex items-center gap-2">
                  {activeTrailer.url && (
                    <a
                      href={activeTrailer.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-[#111111] px-3 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-black"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>External</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTrailer(null)}
                    aria-label="Close trailer player"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white transition-colors hover:bg-white hover:text-black"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="relative aspect-video w-full bg-black">
                <iframe
                  src={activeEmbedUrl}
                  title={activeTrailer.title}
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="absolute inset-0 h-full w-full border-0"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
