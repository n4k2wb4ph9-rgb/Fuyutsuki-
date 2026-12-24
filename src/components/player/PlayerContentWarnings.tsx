import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { ContentWarningItem } from '../../utils/playerMetadata';

export interface PlayerContentWarningsProps {
  visible: boolean;
  /** Real age certification from metadata (e.g. "TV-14", "PG-13") */
  ageRating?: string;
  /** Verified per-title advisory rows (from override JSON or tag-only whitelist) */
  warnings: ContentWarningItem[];
  /** Honest fallback text when neither overrides, tags, nor age rating exist */
  fallbackText?: string;
}

export function PlayerContentWarnings({
  visible,
  ageRating,
  warnings,
  fallbackText,
}: PlayerContentWarningsProps) {
  const prefersReducedMotion = useReducedMotion();
  const normalizedRating =
    ageRating && ageRating.trim() && !/^(nr|n\/a|unknown|tbd)$/i.test(ageRating.trim())
      ? ageRating.trim()
      : undefined;

  const hasRows = warnings.length > 0 || Boolean(normalizedRating) || Boolean(fallbackText);
  if (!hasRows) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="player-content-warnings"
          data-testid="player-content-advisories"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.16 : 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute z-[38] flex items-stretch gap-3"
          style={{
            top: 'max(1.5rem, env(safe-area-inset-top))',
            left: 'max(1.5rem, env(safe-area-inset-left))',
          }}
          aria-label="Content advisories"
        >
          {/* Thin vertical line draws in from top via GPU scaleY (~200ms) */}
          <motion.span
            aria-hidden="true"
            initial={prefersReducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="w-0.5 origin-top shrink-0 rounded-full bg-white/85"
          />
          <ul className="flex flex-col gap-1.5 py-0.5">
            {normalizedRating && (
              <motion.li
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.24,
                  delay: prefersReducedMotion ? 0 : 0.18,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="text-sm leading-tight drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]"
              >
                <span className="font-bold tracking-wide text-white">
                  {normalizedRating}
                </span>
              </motion.li>
            )}
            {warnings.map((item, idx) => (
              <motion.li
                key={item.label}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.24,
                  delay: prefersReducedMotion
                    ? 0
                    : 0.22 + (idx + (normalizedRating ? 1 : 0)) * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="text-sm leading-tight drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]"
              >
                <span className="font-bold text-white">{item.label}</span>
                {item.severity && (
                  <>
                    <span className="mx-1.5 text-white/60">·</span>
                    <span className="font-normal text-white/80">{item.severity}</span>
                  </>
                )}
              </motion.li>
            ))}
            {warnings.length === 0 && !normalizedRating && fallbackText && (
              <motion.li
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.24,
                  delay: prefersReducedMotion ? 0 : 0.2,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="text-xs font-medium text-white/65 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]"
              >
                {fallbackText}
              </motion.li>
            )}
          </ul>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
