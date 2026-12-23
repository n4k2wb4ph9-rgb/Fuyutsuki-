import { AnimatePresence, motion } from 'framer-motion';
import type { ContentWarningItem } from '../../utils/playerMetadata';

export interface PlayerContentWarningsProps {
  visible: boolean;
  warnings: ContentWarningItem[];
}

export function PlayerContentWarnings({
  visible,
  warnings,
}: PlayerContentWarningsProps) {
  if (warnings.length === 0) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="player-content-warnings"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute top-6 left-6 z-[38] flex items-stretch gap-3"
          aria-label="Content advisories"
        >
          <span
            aria-hidden="true"
            className="w-0.5 shrink-0 rounded-full bg-white/80"
          />
          <ul className="flex flex-col gap-1.5 py-0.5">
            {warnings.map((item) => (
              <li
                key={item.label}
                className="text-sm leading-tight drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]"
              >
                <span className="font-bold text-white">{item.label}</span>
                <span className="mx-1.5 text-white/60">·</span>
                <span className="font-normal text-white/75">{item.severity}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
