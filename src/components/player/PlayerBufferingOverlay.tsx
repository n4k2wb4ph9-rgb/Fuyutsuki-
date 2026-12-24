import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';

export interface PlayerBufferingOverlayProps {
  visible: boolean;
  /** True for initial episode load / source switch; false for mid-episode stalls */
  isInitialLoad?: boolean;
  /** Monotonic 0..100 progress driven by real player events */
  progress?: number;
  title: string;
  logoUrl?: string;
  backdropUrl?: string;
  onBack?: () => void;
  backLabel?: string;
}

const SKIP_FLASH_THRESHOLD_MS = 280;
const MIN_DISPLAY_DURATION_MS = 400;
const STALL_INDICATOR_DELAY_MS = 500;
const COMPLETE_GLOW_DURATION_MS = 280;

export function PlayerBufferingOverlay({
  visible,
  isInitialLoad = true,
  progress = 0,
  title,
  logoUrl,
  backdropUrl,
  onBack,
  backLabel = 'Back',
}: PlayerBufferingOverlayProps) {
  const prefersReducedMotion = useReducedMotion();

  // Delayed/gated visibility so quick loads (<280ms) never flash the full screen,
  // and once shown, it stays for at least 400ms before fading out cleanly.
  const [renderedFull, setRenderedFull] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [stallVisible, setStallVisible] = useState(false);

  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const shownAtRef = useRef<number>(0);
  const displayProgressRef = useRef<number>(0);

  // Never allow displayed progress to go backwards during a load cycle
  const clampedTarget = Math.max(0, Math.min(100, progress));
  if (visible && isInitialLoad) {
    displayProgressRef.current = Math.max(displayProgressRef.current, clampedTarget);
  }
  const activeProgress = completing ? 100 : displayProgressRef.current;

  useEffect(() => {
    const clearTimers = () => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (stallTimerRef.current !== null) {
        window.clearTimeout(stallTimerRef.current);
        stallTimerRef.current = null;
      }
    };

    if (visible && isInitialLoad) {
      setStallVisible(false);
      setCompleting(false);
      if (!renderedFull && showTimerRef.current === null) {
        showTimerRef.current = window.setTimeout(() => {
          showTimerRef.current = null;
          shownAtRef.current = Date.now();
          setRenderedFull(true);
        }, SKIP_FLASH_THRESHOLD_MS);
      }
    } else if (!visible && renderedFull) {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      // Show 100% completion glow briefly, respecting min display duration
      const elapsed = Date.now() - shownAtRef.current;
      const minWait = Math.max(0, MIN_DISPLAY_DURATION_MS - elapsed);
      setCompleting(true);
      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null;
        setRenderedFull(false);
        setCompleting(false);
        displayProgressRef.current = 0;
      }, Math.max(minWait, COMPLETE_GLOW_DURATION_MS));
    } else if (!visible && !renderedFull) {
      clearTimers();
      setStallVisible(false);
      setCompleting(false);
      displayProgressRef.current = 0;
    } else if (visible && !isInitialLoad) {
      // Mid-episode stall: wait 500ms before showing a small subtle spinner
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (!renderedFull && stallTimerRef.current === null) {
        stallTimerRef.current = window.setTimeout(() => {
          stallTimerRef.current = null;
          setStallVisible(true);
        }, STALL_INDICATOR_DELAY_MS);
      }
    }

    return clearTimers;
  }, [visible, isInitialLoad, renderedFull]);

  const clipInsetRight = `${Math.max(0, Math.min(100, 100 - activeProgress)).toFixed(1)}%`;

  return (
    <>
      {/* Full-bleed initial loading overlay with two-layer logo clip-path reveal */}
      <AnimatePresence>
        {renderedFull && (
          <motion.div
            key="player-buffering-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.16 : 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto absolute inset-0 z-[45] flex flex-col items-center justify-center overflow-hidden bg-black"
            aria-live="polite"
            aria-label={`Loading ${title}`}
          >
            {/* Full-bleed darkened backdrop with very slow GPU zoom */}
            {backdropUrl && (
              <motion.img
                src={backdropUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                initial={{ scale: prefersReducedMotion ? 1.04 : 1.02 }}
                animate={{ scale: prefersReducedMotion ? 1.04 : 1.12 }}
                transition={{ duration: 18, ease: 'linear' }}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 will-change-transform"
                style={{ filter: 'blur(18px)' }}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-black/80"
            />

            {/* Top-right circular frosted back button (safe-area aware) */}
            {onBack && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onBack();
                }}
                aria-label={backLabel}
                style={{
                  top: 'max(1.25rem, env(safe-area-inset-top))',
                  right: 'max(1.5rem, env(safe-area-inset-right))',
                }}
                className="absolute z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-transform hover:bg-black/75 active:scale-95"
              >
                <ArrowLeft className="h-5 w-5" strokeWidth={2} />
              </button>
            )}

            {/* Centered two-layer stacked logo / title reveal */}
            <div className="relative z-10 flex max-w-lg flex-col items-center px-8 text-center">
              <div
                className="relative inline-grid place-items-center"
                style={{
                  transform:
                    completing && !prefersReducedMotion ? 'scale(1.03)' : 'scale(1)',
                  transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {logoUrl ? (
                  <>
                    {/* Base layer: dim grayscale */}
                    <img
                      src={logoUrl}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="col-start-1 row-start-1 max-h-24 w-auto max-w-[320px] object-contain opacity-25 sm:max-h-28"
                      style={{ filter: 'grayscale(1) brightness(0.75)' }}
                    />
                    {/* Reveal layer: full color clipped left→right */}
                    <img
                      src={logoUrl}
                      alt={title}
                      referrerPolicy="no-referrer"
                      className="col-start-1 row-start-1 max-h-24 w-auto max-w-[320px] object-contain will-change-[clip-path,opacity] sm:max-h-28"
                      style={{
                        clipPath: `inset(0 ${clipInsetRight} 0 0)`,
                        filter: completing
                          ? 'brightness(1.2) drop-shadow(0 0 18px rgba(255,255,255,0.55))'
                          : 'drop-shadow(0 6px 24px rgba(0,0,0,0.85))',
                        transition: prefersReducedMotion
                          ? 'opacity 200ms ease'
                          : 'clip-path 380ms cubic-bezier(0.22, 1, 0.36, 1), filter 260ms ease',
                      }}
                    />
                  </>
                ) : (
                  <>
                    <span
                      aria-hidden="true"
                      className="col-start-1 row-start-1 text-3xl font-bold tracking-tight text-white/25 sm:text-4xl"
                    >
                      {title}
                    </span>
                    <h2
                      className="col-start-1 row-start-1 text-3xl font-bold tracking-tight text-white will-change-[clip-path] sm:text-4xl"
                      style={{
                        clipPath: `inset(0 ${clipInsetRight} 0 0)`,
                        filter: completing
                          ? 'brightness(1.2) drop-shadow(0 0 16px rgba(255,255,255,0.5))'
                          : 'drop-shadow(0 4px 20px rgba(0,0,0,0.85))',
                        transition: prefersReducedMotion
                          ? 'opacity 200ms ease'
                          : 'clip-path 380ms cubic-bezier(0.22, 1, 0.36, 1), filter 260ms ease',
                      }}
                    >
                      {title}
                    </h2>
                  </>
                )}
              </div>

              {/* Thin GPU-composited progress hairline */}
              <div className="mt-5 h-[2px] w-44 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full w-full origin-left rounded-full bg-white will-change-transform"
                  style={{
                    transform: `scaleX(${Math.max(0.04, activeProgress / 100)})`,
                    opacity: completing ? 1 : 0.9,
                    transition: prefersReducedMotion
                      ? 'opacity 200ms ease'
                      : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </div>

              <motion.p
                initial={{ opacity: 0.6 }}
                animate={
                  prefersReducedMotion || completing
                    ? { opacity: completing ? 1 : 0.8 }
                    : { opacity: [0.5, 0.95, 0.5] }
                }
                transition={{
                  duration: 1.5,
                  repeat: prefersReducedMotion || completing ? 0 : Infinity,
                  ease: 'easeInOut',
                }}
                className="mt-3 text-xs font-semibold tracking-wide text-white/85"
              >
                {completing ? 'Ready' : 'Buffering…'}
              </motion.p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle delayed mid-episode stall indicator (after 500ms) */}
      <AnimatePresence>
        {stallVisible && !renderedFull && (
          <motion.div
            key="player-stall-indicator"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.18 }}
            role="status"
            aria-label="Buffering"
            className="pointer-events-none absolute top-1/2 left-1/2 z-[42] flex -translate-x-1/2 -translate-y-1/2 items-center gap-2.5 rounded-full border border-white/15 bg-black/70 px-4 py-2 backdrop-blur-md"
          >
            <span
              className={`h-4 w-4 rounded-full border-2 border-white/25 border-t-white ${
                prefersReducedMotion ? '' : 'animate-spin'
              }`}
            />
            <span className="text-xs font-semibold tracking-wide text-white/90">
              Buffering…
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
