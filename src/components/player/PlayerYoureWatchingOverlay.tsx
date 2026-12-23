import { AnimatePresence, motion } from 'framer-motion';

export interface PlayerYoureWatchingOverlayProps {
  visible: boolean;
  title: string;
  logoUrl?: string;
  seasonNumber: number;
  episodeNumber: number;
  episodeTitle: string;
  episodeDescription?: string;
}

export function PlayerYoureWatchingOverlay({
  visible,
  title,
  logoUrl,
  seasonNumber,
  episodeNumber,
  episodeTitle,
  episodeDescription,
}: PlayerYoureWatchingOverlayProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="player-youre-watching"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute bottom-10 left-6 z-[46] max-w-[38vw] min-w-[210px] sm:left-8"
        >
          <p className="text-sm font-medium text-white/70">You&apos;re watching</p>

          <div className="mt-2.5">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="max-h-[76px] w-auto max-w-[260px] object-contain object-left drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] sm:max-h-[90px]"
              />
            ) : (
              <p className="text-2xl font-bold leading-tight tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                {title}
              </p>
            )}
          </div>

          <p className="mt-3 text-sm font-semibold text-white/90">
            S{seasonNumber} E{episodeNumber}
          </p>
          <h2 className="mt-0.5 text-2xl font-bold leading-tight tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] sm:text-3xl">
            {episodeTitle}
          </h2>
          {episodeDescription && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-white/75">
              {episodeDescription}
            </p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
