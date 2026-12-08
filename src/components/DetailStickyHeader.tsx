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
          className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-black/50 backdrop-blur-md will-change-transform"
        >
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={onBack}
              aria-label="Go back"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <ChevronLeft className="h-5 w-5 -translate-x-[1px] stroke-[2.3]" aria-hidden="true" />
            </motion.button>

            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.36, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-w-0 flex-1 items-center justify-center px-2"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${logoUrl || ''}:${title}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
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
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={onToggleList}
              aria-label={inList ? `Remove ${title} from List` : `Add ${title} to List`}
              aria-pressed={inList}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                inList
                  ? 'bg-[#0A84FF]/25 text-[#0A84FF] ring-1 ring-[#0A84FF]/60 hover:bg-[#0A84FF]/35'
                  : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {inList ? (
                  <motion.span
                    key="checked"
                    initial={{ opacity: 0, scale: 0.6, rotate: -25 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.6, rotate: 25 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center justify-center"
                  >
                    <Check className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="plus"
                    initial={{ opacity: 0, scale: 0.6, rotate: 25 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.6, rotate: -25 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center justify-center"
                  >
                    <Plus className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </motion.header>
      )}
    </AnimatePresence>
  );
}
