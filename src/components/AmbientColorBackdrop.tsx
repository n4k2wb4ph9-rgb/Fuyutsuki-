import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export interface AmbientColorBackdropProps {
  imageUrl?: string | null;
  intensity?: number;
  enabled?: boolean;
  className?: string;
  fullPage?: boolean;
  testId?: string;
  onError?: () => void;
}

const clampIntensity = (value: number) => Math.max(0, Math.min(100, Number.isFinite(value) ? value : 55));

/** A soft artwork-derived tint layer. Kept separate so artwork changes can crossfade smoothly. */
export function AmbientColorBackdrop({
  imageUrl,
  intensity = 55,
  enabled = true,
  className = '',
  fullPage = false,
  testId,
  onError,
}: AmbientColorBackdropProps) {
  const reducedMotion = useReducedMotion();
  const amount = clampIntensity(intensity) / 100;
  if (!enabled || amount === 0 || !imageUrl) return null;

  const blur = 38 + amount * 34;
  const imageOpacity = 0.08 + amount * 0.29;
  const saturation = 1 + amount * 0.48;
  const brightness = 0.62 - amount * 0.22;
  const veilOpacity = 0.18 + amount * 0.2;

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <AnimatePresence initial={false} mode="sync">
        <motion.img
          key={imageUrl}
          src={imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={onError}
          initial={{ opacity: 0 }}
          animate={{ opacity: imageOpacity }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 1, ease: 'easeInOut' }}
          className={`absolute inset-0 h-full w-full scale-125 object-cover ${fullPage ? 'object-center' : 'object-top'}`}
          style={{
            filter: `blur(${blur}px) saturate(${saturation}) brightness(${brightness})`,
            transition: 'filter 350ms ease, opacity 350ms ease',
          }}
        />
      </AnimatePresence>
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(to bottom, rgba(0,0,0,${veilOpacity * 0.18}) 0%, rgba(0,0,0,${veilOpacity}) 100%)` }}
      />
    </div>
  );
}
