import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ExternalLink, Play, X } from 'lucide-react';
import { fetchAnimeById } from '../api/anilist';
import { fetchTmdbDetailArtwork } from '../api/tmdbArtwork';
import { isUnreleasedStatus } from '../utils/seasonMedia';
import { fetchMalAnimeTrailers } from '../api/animeTrailers';
import { useAppState } from '../context/AppStateContext';
import type { TrailerItem } from '../types/anime';
import { mergeUniqueTrailers } from '../utils/trailers';
import { extractYouTubeEmbedUrl } from '../utils/reviewsStorage';

interface TrailersLocationState {
  trailers?: TrailerItem[];
  title?: string;
  fallbackPosterUrl?: string;
  animeId?: string;
  seasonNumber?: number;
  mediaFormat?: string;
  malId?: number;
  tmdbId?: number;
}

function getTrailerChannelName(trailer: TrailerItem): string {
  const extended = trailer as TrailerItem & { channel?: string; author?: string };
  if (extended.channel) return extended.channel;
  if (extended.author) return extended.author;
  if (trailer.site) return trailer.site;
  return 'Fuyutsuki';
}

function getTrailerMetaLine(trailer: TrailerItem): string {
  const parts: string[] = [];
  parts.push(trailer.type || 'Trailer');
  if (trailer.duration) parts.push(trailer.duration);
  return parts.join(' · ');
}

function TrailerRowThumb({
  src,
  fallbackSrc,
  alt,
}: {
  src?: string;
  fallbackSrc?: string;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);
  const [activeSrc, setActiveSrc] = useState(src || fallbackSrc);

  useEffect(() => {
    setActiveSrc(src || fallbackSrc);
    setFailed(false);
  }, [src, fallbackSrc]);

  if (!activeSrc || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg border border-white/10 bg-[#0A0A0A]">
        <Play className="h-5 w-5 text-white/50" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        if (activeSrc.includes('maxresdefault.jpg')) {
          setActiveSrc(activeSrc.replace('maxresdefault.jpg', 'hqdefault.jpg'));
        } else if (fallbackSrc && activeSrc !== fallbackSrc) {
          setActiveSrc(fallbackSrc);
        } else {
          setFailed(true);
        }
      }}
      className={`h-full w-full object-cover object-center ${
        activeSrc.includes('hqdefault.jpg') ? 'scale-[1.35]' : ''
      }`}
    />
  );
}

export function TrailersPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { getAnimeById, registerEntries } = useAppState();

  const routeState = (location.state as TrailersLocationState | null) ?? null;
  const cachedAnime = getAnimeById(routeState?.animeId || id);
  const [trailers, setTrailers] = useState<TrailerItem[]>(
    routeState?.trailers && routeState.trailers.length > 0
      ? routeState.trailers
      : (cachedAnime.trailers ?? [])
  );
  const [fallbackPosterUrl, setFallbackPosterUrl] = useState<string | undefined>(
    routeState?.fallbackPosterUrl || cachedAnime.posterUrl
  );
  const [loading, setLoading] = useState<boolean>(
    !(routeState?.trailers && routeState.trailers.length > 0)
  );
  const [activeTrailer, setActiveTrailer] = useState<TrailerItem | null>(null);

  useEffect(() => {
    const targetId = routeState?.animeId || id;
    if (!targetId) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let mounted = true;
    const numericId = Number(targetId);
    const hasNumeric = Number.isInteger(numericId) && numericId > 0;
    const initialTrailers = routeState?.trailers ?? cachedAnime.trailers ?? [];
    if (initialTrailers.length > 0) setTrailers(initialTrailers);

    async function loadAllVideos() {
      if (initialTrailers.length === 0) setLoading(true);
      try {
        let entry = cachedAnime;
        if (hasNumeric && (entry.title === 'Unknown Anime' || !entry.tmdbId)) {
          const fetched = await fetchAnimeById(numericId, controller.signal);
          if (!mounted) return;
          entry = fetched;
          registerEntries([fetched]);
          if (!fallbackPosterUrl) setFallbackPosterUrl(fetched.posterUrl);
        }

        const isMovie =
          (routeState?.mediaFormat || entry.mediaFormat) === 'MOVIE';
        const seasonNumber = routeState?.seasonNumber ?? 1;
        const [tmdbRes, malRes] = await Promise.all([
          (entry.isUpcoming || isUnreleasedStatus(entry.status))
            ? Promise.resolve(null)
            : fetchTmdbDetailArtwork({
            mediaType: isMovie ? 'movie' : 'tv',
            tmdbId: routeState?.tmdbId ?? entry.tmdbId,
            kitsuId: entry.kitsuId,
            malId: routeState?.malId ?? entry.malId,
            anilistId: hasNumeric ? numericId : entry.anilistId,
            title: routeState?.title || entry.title,
            nativeTitle: entry.nativeTitle,
            year: entry.releaseYear,
            seasonNumber: isMovie ? undefined : seasonNumber,
            signal: controller.signal,
          }).catch(() => null),
          (routeState?.malId ?? entry.malId)
            ? fetchMalAnimeTrailers((routeState?.malId ?? entry.malId)!, {
                signal: controller.signal,
              }).catch(() => [])
            : Promise.resolve([]),
        ]);

        if (!mounted || controller.signal.aborted) return;

        const tmdbVideos: TrailerItem[] =
          tmdbRes && tmdbRes.ok
            ? tmdbRes.videos.map((v) => ({
                id: `tmdb-${v.key}`,
                key: v.key,
                site: v.site,
                title: v.name,
                type: v.type,
                duration: v.duration,
                official: v.official,
                publishedAt: v.published_at ?? undefined,
                thumbnailUrl: v.thumbnailUrl,
                url: `https://www.youtube.com/watch?v=${encodeURIComponent(v.key)}`,
              }))
            : [];

        const merged = mergeUniqueTrailers(
          tmdbVideos,
          initialTrailers,
          malRes,
          entry.trailers
        );
        if (merged.length > 0) setTrailers(merged);
      } catch {
        // Keep route state trailers cleanly
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadAllVideos();

    return () => {
      mounted = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, routeState?.animeId, routeState?.seasonNumber]);

  useEffect(() => {
    if (!activeTrailer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveTrailer(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTrailer]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (id) {
      navigate(`/anime/${id}`);
    } else {
      navigate('/');
    }
  };

  const handleOpenTrailer = (trailer: TrailerItem) => {
    if (extractYouTubeEmbedUrl(trailer.url)) {
      setActiveTrailer(trailer);
      return;
    }
    if (trailer.url) {
      window.location.href = trailer.url;
    }
  };

  const activeEmbedUrl = activeTrailer
    ? extractYouTubeEmbedUrl(activeTrailer.url)
    : null;

  return (
    <div className="min-h-screen bg-black pb-20 text-white">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-black/95 px-4 backdrop-blur-md sm:px-8">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-white/35 hover:bg-white/10"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <h1 className="truncate px-3 text-center text-base font-bold tracking-tight text-white">
          Trailers
        </h1>

        <div className="h-10 w-10 shrink-0" aria-hidden="true" />
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-2 sm:px-8">
        {loading && trailers.length === 0 ? (
          <div className="divide-y divide-white/10" aria-label="Loading trailers">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex items-start gap-3.5 py-3.5">
                <div className="aspect-video w-28 shrink-0 animate-pulse rounded-lg border border-white/10 bg-[#0A0A0A]" />
                <div className="flex-1 space-y-2 pt-0.5">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-[#0A0A0A]" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-[#0A0A0A]" />
                  <div className="h-3 w-1/4 animate-pulse rounded bg-[#0A0A0A]" />
                </div>
              </div>
            ))}
          </div>
        ) : trailers.length === 0 ? (
          <div className="my-12 rounded-xl border border-white/10 bg-[#0A0A0A] px-6 py-12 text-center">
            <p className="text-sm font-semibold text-white">
              No trailers or videos available yet.
            </p>
            <button
              type="button"
              onClick={handleBack}
              className="mt-4 rounded-lg border border-white/15 bg-[#111111] px-5 py-2 text-xs font-bold tracking-wider text-white uppercase transition-colors hover:bg-white hover:text-black"
            >
              Back to Title
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-white/10" aria-label="All trailers and videos">
            {trailers.map((trailer) => (
              <li key={trailer.id}>
                <button
                  type="button"
                  onClick={() => handleOpenTrailer(trailer)}
                  className="group flex w-full items-start gap-3.5 py-3.5 text-left transition-colors hover:bg-white/[0.03]"
                >
                  <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0A0A0A] sm:w-36">
                    <TrailerRowThumb
                      src={trailer.thumbnailUrl}
                      fallbackSrc={fallbackPosterUrl}
                      alt={trailer.title}
                    />
                  </div>

                  <div className="min-w-0 flex-1 pt-0.5">
                    <h2 className="line-clamp-2 text-sm leading-snug font-bold text-white group-hover:underline sm:text-[15px]">
                      {trailer.title}
                    </h2>
                    <p className="mt-1 truncate text-xs font-medium text-white/75">
                      {getTrailerChannelName(trailer)}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-gray-400 tabular-nums">
                      {getTrailerMetaLine(trailer)}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      <AnimatePresence>
        {activeTrailer && activeEmbedUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-label={activeTrailer.title}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
            onClick={() => setActiveTrailer(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl overflow-hidden rounded-2xl border border-white/12 bg-[#0A0A0A]"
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
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/12 bg-[#111111] px-3 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-black"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>YouTube</span>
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
    </div>
  );
}
