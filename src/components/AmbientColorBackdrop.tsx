import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ambientHexGradient, getAmbientColorLevels } from '../utils/ambientColor';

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
  const { amount, imageOpacity, gradientOpacity: scaledGradientOpacity } = getAmbientColorLevels(intensity);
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
  const resolvedGradient = colorGradient || gradient || ambientHexGradient(colorHex);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden ${className}`}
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
              filter: 'blur(56px) saturate(1.2) brightness(0.8)',
              transition: `filter ${duration}s ease, opacity ${duration}s ease`,
            }}
          />
        )}
        {resolvedGradient && (
          <motion.div
            key={`gradient:${resolvedGradient}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: gradientOpacity ?? scaledGradientOpacity }}
            exit={{ opacity: 0 }}
            transition={{ duration, ease: 'easeInOut' }}
            className="absolute inset-0"
            style={{ background: resolvedGradient }}
          />
        )}
      </AnimatePresence>

    </div>
  );
}
