import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { buildAmbientBackdropGradient } from '../utils/detailFormatters';
import {
  deriveProfilePaletteFromHex,
  type ProfileColorPalette,
} from '../utils/profileColor';

interface AmbientColorBackdropProps {
  enabled: boolean;
  imageUrl?: string;
  fullPage?: boolean;
  colorHex?: string;
  gradient?: string;
  testId?: string;
}

function paletteGradient(palette: ProfileColorPalette): string {
  return `linear-gradient(to bottom, ${palette.topGlow} 0%, ${palette.midGlow} 38%, ${palette.bottomBg} 70%, ${palette.deepBg} 100%)`;
}

export function AmbientColorBackdrop({
  enabled,
  imageUrl,
  fullPage = false,
  colorHex,
  gradient,
  testId = 'ambient-color-background',
}: AmbientColorBackdropProps) {
  const reduceMotion = useReducedMotion();
  const [loadedImage, setLoadedImage] = useState('');
  const [failedImage, setFailedImage] = useState('');

  useEffect(() => {
    setLoadedImage('');
    setFailedImage('');
  }, [imageUrl]);

  if (!enabled) return null;

  const fallbackPalette = deriveProfilePaletteFromHex(colorHex);
  const imageIsVisible = Boolean(imageUrl && loadedImage === imageUrl);

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      data-full-page={fullPage ? 'true' : 'false'}
      className={`pointer-events-none z-0 overflow-hidden ${
        fullPage ? 'fixed inset-0' : 'absolute inset-x-0 top-0 h-[1350px] sm:h-[1450px]'
      }`}
    >
      <div className="absolute inset-0" style={{ background: paletteGradient(fallbackPalette) }} />
      {imageUrl && failedImage !== imageUrl && (
        <motion.img
          key={imageUrl}
          src={imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          onLoad={() => setLoadedImage(imageUrl)}
          onError={() => setFailedImage(imageUrl)}
          initial={{ opacity: 0 }}
          animate={{ opacity: imageIsVisible ? 0.9 : 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.6, ease: 'easeOut' }}
          className="absolute inset-0 h-full w-full scale-125 object-cover object-top blur-[90px] saturate-[1.45] brightness-[0.42]"
        />
      )}
      <div
        className="absolute inset-0"
        style={{ background: gradient || buildAmbientBackdropGradient(fullPage) }}
      />
    </div>
  );
}
