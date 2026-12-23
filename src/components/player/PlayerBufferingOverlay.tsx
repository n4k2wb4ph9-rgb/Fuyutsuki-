import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';

export interface PlayerBufferingOverlayProps {
  visible: boolean;
  title: string;
  logoUrl?: string;
  backdropUrl?: string;
  onBack?: () => void;
  backLabel?: string;
}

export function PlayerBufferingOverlay({
  visible,
  title,
  logoUrl,
  backdropUrl,
  onBack,
  backLabel = 'Back',
}: PlayerBufferingOverlayProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="player-buffering-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto absolute inset-0 z-[45] flex flex-col items-center justify-center overflow-hidden bg-black"
        >
          {/* Full-bleed dark blurred backdrop */}
          {backdropUrl && (
            <img
              src={backdropUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-black/55"
          />

          {/* Top-right circular frosted back button */}
          {onBack && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onBack();
              }}
              aria-label={backLabel}
              className="absolute top-5 right-6 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md transition-transform hover:bg-black/70 active:scale-95"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={2} />
            </button>
          )}

          {/* Centered transparent logo or bold title + Buffering... */}
          <div className="relative z-10 flex max-w-lg flex-col items-center px-8 text-center">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="max-h-24 w-auto max-w-[320px] object-contain drop-shadow-[0_6px_24px_rgba(0,0,0,0.8)] sm:max-h-28"
              />
            ) : (
              <h2 className="text-3xl font-bold tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)] sm:text-4xl">
                {title}
              </h2>
            )}

            <motion.p
              initial={{ opacity: 0.55 }}
              animate={{ opacity: [0.55, 1, 0.55] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              className="mt-4 text-sm font-semibold tracking-wide text-white"
            >
              Buffering...
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
