import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export interface PlayerYoureWatchingOverlayProps {
  visible: boolean;
  title: string;
  logoUrl?: string;
  isMovie?: boolean;
  seasonNumber: number;
  episodeNumber: number;
  episodeTitle: string;
  episodeDescription?: string;
}

/**
 * Shared left-side "You're watching" overlay shown both on the paused-idle
 * screen (>=10s paused with no input) and alongside right-side player panels.
 */
export function PlayerYoureWatchingOverlay({
  visible,
  title,
  logoUrl,
  isMovie = false,
  seasonNumber,
  episodeNumber,
  episodeTitle,
  episodeDescription,
}: PlayerYoureWatchingOverlayProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="player-youre-watching"
          data-testid="player-youre-watching"
          initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: prefersReducedMotion ? 0 : 8 }}
          transition={{ duration: prefersReducedMotion ? 0.16 : 0.28, ease: [0.16, 1, 0.3, 1] }}
          style={{
            bottom: 'max(2.5rem, env(safe-area-inset-bottom))',
            left: 'max(1.5rem, env(safe-area-inset-left))',
          }}
          className="pointer-events-none absolute z-[46] max-w-[38vw] min-w-[210px]"
        >
          <p className="text-sm font-medium text-white/75">You&apos;re watching</p>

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

          {!isMovie && (
            <p className="mt-3 text-sm font-semibold text-white/90">
              S{seasonNumber} E{episodeNumber}
            </p>
          )}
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
