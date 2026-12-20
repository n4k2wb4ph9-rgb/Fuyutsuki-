import { useMemo, type MouseEvent as ReactMouseEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Play, SkipForward } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { getAnimeArtworkUrl, getAnimeDisplayTitle } from '../utils/animePresentation';

export function ContinuePlayingMiniPlayer() {
  const {
    activePlayer,
    openPlayer,
    watchHistory,
    getAnimeById,
    settings,
  } = useAppState();

  const last = useMemo(() => {
    if (!watchHistory?.length) return null;
    const sorted = [...watchHistory].sort(
      (a, b) => (b.watchedAt || 0) - (a.watchedAt || 0)
    );
    return sorted[0] ?? null;
  }, [watchHistory]);

  const anime = last ? getAnimeById(last.animeId) : undefined;

  const title = useMemo(() => {
    if (anime) return getAnimeDisplayTitle(anime, settings.titleLanguage);
    return last?.title || last?.episodeTitle || 'Continue watching';
  }, [anime, last, settings.titleLanguage]);

  const thumb = useMemo(() => {
    if (anime) {
      return (
        getAnimeArtworkUrl(anime, settings.artworkStyle, 'poster') ||
        anime.posterUrl ||
        anime.heroUrl ||
        last?.posterUrl ||
        last?.heroUrl
      );
    }
    return last?.posterUrl || last?.heroUrl;
  }, [anime, last, settings.artworkStyle]);

  const season = Math.max(1, Math.floor(last?.season || 1));
  const episodeNumber = Math.max(
    1,
    Math.floor(last?.episodeNumber || last?.episode || 1)
  );
  const subtitle = `S${season} E${episodeNumber}`;

  const totalEpisodes = Math.max(
    1,
    anime?.totalEpisodes || anime?.episodes || 24
  );
  const hasNext = episodeNumber < totalEpisodes;
  const visible = Boolean(last && !activePlayer);

  const resumeSeconds =
    typeof last?.currentTime === 'number' && last.currentTime >= 1
      ? Math.floor(last.currentTime)
      : undefined;

  const handleOpen = () => {
    if (!last) return;
    openPlayer(last.animeId, season, episodeNumber, resumeSeconds);
  };

  const handlePlay = (e: ReactMouseEvent) => {
    e.stopPropagation();
    handleOpen();
  };

  const handleNext = (e: ReactMouseEvent) => {
    e.stopPropagation();
    if (!last || !hasNext) return;
    openPlayer(last.animeId, season, episodeNumber + 1);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`${last!.animeId}-s${season}-e${episodeNumber}`}
          layout
          initial={{ y: 24, opacity: 0, scale: 0.97 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 16, opacity: 0, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
          className="fixed left-3 right-3 z-40"
          style={{
            bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5.5rem)',
          }}
        >
          <button
            type="button"
            onClick={handleOpen}
            aria-label={`Continue ${title}, ${subtitle}`}
            className="mx-auto flex w-full max-w-[420px] items-center gap-3 rounded-full border border-white/10 bg-[#1c1c1e]/70 px-2.5 py-2 backdrop-blur-2xl transition-transform active:scale-[0.98]"
            style={{
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,0.12), 0 10px 28px rgba(0,0,0,0.5)',
            }}
          >
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-white/10">
              {thumb ? (
                <img
                  src={thumb}
                  alt=""
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[10px] text-white/40">
                  ▶
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-[13px] font-bold leading-tight text-white">
                {title}
              </p>
              <p className="truncate text-[11px] font-medium text-white/50">
                {subtitle}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <span
                role="button"
                tabIndex={0}
                onClick={handlePlay}
                onKeyDown={(e: ReactKeyboardEvent) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handlePlay(e as unknown as ReactMouseEvent);
                  }
                }}
                aria-label="Play"
                className="flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 active:scale-95"
              >
                <Play className="h-5 w-5 fill-current" strokeWidth={2.5} />
              </span>
              <span
                role="button"
                tabIndex={0}
                onClick={handleNext}
                onKeyDown={(e: ReactKeyboardEvent) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleNext(e as unknown as ReactMouseEvent);
                  }
                }}
                aria-label="Next episode"
                aria-disabled={!hasNext}
                className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors active:scale-95 ${
                  hasNext
                    ? 'text-white hover:bg-white/10'
                    : 'pointer-events-none text-white/25'
                }`}
              >
                <SkipForward className="h-5 w-5 fill-current" strokeWidth={2.5} />
              </span>
            </div>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
