import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronLeft, Plus } from 'lucide-react';

interface DetailStickyHeaderProps {
  visible: boolean;
  title: string;
  logoUrl?: string;
  inList: boolean;
  onBack: () => void;
  onToggleList: () => void;
}

export function DetailStickyHeader({
  visible,
  title,
  logoUrl,
  inList,
  onBack,
  onToggleList,
}: DetailStickyHeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.header
          key="detail-sticky-header"
          data-testid="detail-sticky-header"
          initial={{ opacity: 0, y: -64 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -56 }}
          transition={{
            y: { type: 'spring', stiffness: 260, damping: 28, mass: 0.85 },
            opacity: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
          }}
          className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-black/90 backdrop-blur-md will-change-transform"
        >
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              whileTap={{ scale: 0.94 }}
              onClick={onBack}
              aria-label="Go back"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-white/35 hover:bg-white/10"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </motion.button>

            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="flex min-w-0 flex-1 items-center justify-center px-2"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${logoUrl || ''}:${title}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex min-w-0 w-full items-center justify-center"
                >
                  {logoUrl && !logoFailed ? (
                    <img
                      src={logoUrl}
                      alt={title}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="max-h-7 w-auto max-w-[200px] border-0 bg-transparent object-contain sm:max-h-8 sm:max-w-[260px]"
                    />
                  ) : (
                    <p className="font-display-cinematic truncate text-center text-base font-semibold tracking-tight text-white sm:text-lg">
                      {title}
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.div>

            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              whileTap={{ scale: 0.94 }}
              onClick={onToggleList}
              aria-label={inList ? `Manage ${title} in List` : `Add ${title} to List`}
              aria-pressed={inList}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                inList
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 bg-black/55 text-white backdrop-blur-md hover:border-white/35 hover:bg-white/10'
              }`}
            >
              {inList ? (
                <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
              )}
            </motion.button>
          </div>
        </motion.header>
      )}
    </AnimatePresence>
  );
}
