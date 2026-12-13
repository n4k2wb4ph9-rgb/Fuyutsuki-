import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export interface AmbientColorBackdropProps {
  imageUrl?: string | null;
  intensity?: number;
  enabled?: boolean;
  className?: string;
  fullPage?: boolean;
  testId?: string;
  onError?: () => void;
  colorGradient?: string;
  gradientOpacity?: number;
  colorHex?: string;
  gradient?: string;
}

const clampIntensity = (value: number) =>
  Math.max(0, Math.min(100, Number.isFinite(value) ? value : 55));

/** Artwork tint layer with load-aware crossfades (the previous image stays until its successor is ready). */
export function AmbientColorBackdrop({
  imageUrl,
  intensity = 55,
  enabled = true,
  className = '',
  fullPage = false,
  testId,
  onError,
  colorGradient,
  gradientOpacity,
  colorHex,
  gradient,
}: AmbientColorBackdropProps) {
  const reducedMotion = useReducedMotion();
  const amount = clampIntensity(intensity) / 100;
  const [loadedImage, setLoadedImage] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const desiredImageRef = useRef<string | null>(imageUrl?.trim() || null);
  desiredImageRef.current = imageUrl?.trim() || null;

  useEffect(() => {
    const next = imageUrl?.trim() || null;
    if (!enabled || amount === 0) {
      setPendingImage(null);
      setLoadedImage(null);
      return;
    }
    if (!next) {
      setPendingImage(null);
      setLoadedImage(null);
      return;
    }
    if (next !== loadedImage) setPendingImage(next);
    else setPendingImage(null);
  }, [imageUrl, enabled, amount, loadedImage]);

  const active = enabled;
  const duration = reducedMotion ? 0.01 : 0.95;
  const blur = 38 + amount * 30;
  const imageOpacity = amount * 0.36;
  const saturation = 1 + amount * 0.28;
  const brightness = 0.72 - amount * 0.18;
  const veilOpacity = 0.08 + amount * 0.24;
  const resolvedGradient =
    colorGradient || gradient || (colorHex ? `linear-gradient(to bottom, ${colorHex}66 0%, ${colorHex}22 55%, transparent 100%)` : undefined);
  const hasAmbientSource = amount > 0 && Boolean(imageUrl || resolvedGradient || loadedImage);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {pendingImage && (
        <img
          src={pendingImage}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="hidden"
          onLoad={() => {
            if (desiredImageRef.current !== pendingImage) return;
            setLoadedImage(pendingImage);
            setPendingImage(null);
          }}
          onError={() => {
            if (desiredImageRef.current !== pendingImage) return;
            setPendingImage(null);
            onError?.();
          }}
        />
      )}

      <AnimatePresence initial={false} mode="sync">
        {loadedImage && (
          <motion.img
            key={`image:${loadedImage}`}
            src={loadedImage}
            alt=""
            referrerPolicy="no-referrer"
            initial={{ opacity: 0 }}
            animate={{ opacity: imageOpacity }}
            exit={{ opacity: 0 }}
            transition={{ duration, ease: 'easeInOut' }}
            className={`absolute inset-0 h-full w-full scale-125 object-cover ${fullPage ? 'object-center' : 'object-top'}`}
            style={{
              filter: `blur(${blur}px) saturate(${saturation}) brightness(${brightness})`,
              transition: `filter ${duration}s ease, opacity ${duration}s ease`,
            }}
          />
        )}
        {resolvedGradient && (
          <motion.div
            key={`gradient:${resolvedGradient}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: gradientOpacity ?? amount }}
            exit={{ opacity: 0 }}
            transition={{ duration, ease: 'easeInOut' }}
            className="absolute inset-0"
            style={{ background: resolvedGradient }}
          />
        )}
      </AnimatePresence>

      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: hasAmbientSource ? veilOpacity : 0 }}
        transition={{ duration, ease: 'easeInOut' }}
        style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.08), rgba(0,0,0,0.78))' }}
      />
    </div>
  );
}
