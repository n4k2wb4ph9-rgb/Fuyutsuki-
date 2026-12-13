import { useEffect, useMemo, useState } from 'react';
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
  /** 0–100 strength of artwork tint (default 55) */
  intensity?: number;
  testId?: string;
}

function clampIntensity(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 55;
  return Math.max(0, Math.min(100, value));
}

function paletteGradient(palette: ProfileColorPalette, strength: number): string {
  // strength 0 → nearly transparent tints; 1 → full palette
  const aTop = (0.22 + strength * 0.55).toFixed(3);
  const aMid = (0.18 + strength * 0.5).toFixed(3);
  const aBot = (0.12 + strength * 0.4).toFixed(3);
  return `linear-gradient(to bottom,
    color-mix(in srgb, ${palette.topGlow} ${Math.round(strength * 70 + 10)}%, transparent) 0%,
    color-mix(in srgb, ${palette.midGlow} ${Math.round(strength * 60 + 8)}%, transparent) 36%,
    color-mix(in srgb, ${palette.bottomBg} ${Math.round(strength * 45 + 5)}%, transparent) 68%,
    color-mix(in srgb, ${palette.deepBg} ${Math.round(strength * 30)}%, transparent) 100%)`;
}

function intensityOverlay(fullPage: boolean, strength: number): string {
  // Higher strength → lighter black veil; lower → deeper fade to black (less abrupt color)
  const top = 0.1 + (1 - strength) * 0.2;
  const mid = 0.2 + (1 - strength) * 0.35;
  const low = fullPage
    ? 0.28 + (1 - strength) * 0.35
    : 0.55 + (1 - strength) * 0.35;
  const end = fullPage ? 0.4 + (1 - strength) * 0.35 : 0.92 + (1 - strength) * 0.08;
  return `linear-gradient(to bottom,
    rgba(0,0,0,${top.toFixed(3)}) 0%,
    rgba(0,0,0,${mid.toFixed(3)}) 34%,
    rgba(0,0,0,${low.toFixed(3)}) 68%,
    rgba(0,0,0,${end.toFixed(3)}) 100%)`;
}

export function AmbientColorBackdrop({
  enabled,
  imageUrl,
  fullPage = false,
  colorHex,
  gradient,
  intensity = 55,
  testId = 'ambient-color-background',
}: AmbientColorBackdropProps) {
  const reduceMotion = useReducedMotion();
  const strength = clampIntensity(intensity) / 100;

  // Crossfade: keep previous image until the next one loads
  const [displayUrl, setDisplayUrl] = useState(imageUrl || '');
  const [pendingUrl, setPendingUrl] = useState('');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const next = imageUrl?.trim() || '';
    if (!next) {
      setDisplayUrl('');
      setPendingUrl('');
      setVisible(false);
      return;
    }
    if (next === displayUrl) {
      setVisible(true);
      return;
    }
    setPendingUrl(next);
  }, [imageUrl, displayUrl]);

  const fallbackPalette = useMemo(
    () => deriveProfilePaletteFromHex(colorHex),
    [colorHex]
  );

  if (!enabled || strength <= 0.01) return null;

  const blurOpacity = 0.25 + strength * 0.55; // max ~0.8 instead of harsh 0.9
  const saturate = 1 + strength * 0.35; // softer saturation
  const brightness = 0.32 + (1 - strength) * 0.12;
  const duration = reduceMotion ? 0 : 1.05;

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      data-full-page={fullPage ? 'true' : 'false'}
      data-intensity={Math.round(strength * 100)}
      className={`pointer-events-none z-0 overflow-hidden ${
        fullPage ? 'fixed inset-0' : 'absolute inset-x-0 top-0 h-[1350px] sm:h-[1450px]'
      }`}
    >
      {/* Soft palette wash — intensity-scaled */}
      <motion.div
        key={colorHex || 'palette'}
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration, ease: 'easeInOut' }}
        style={{ background: paletteGradient(fallbackPalette, strength) }}
      />

      {/* Artwork blur layer with crossfade */}
      {displayUrl && (
        <motion.img
          key={`show-${displayUrl}`}
          src={displayUrl}
          alt=""
          referrerPolicy="no-referrer"
          initial={{ opacity: 0 }}
          animate={{ opacity: visible ? blurOpacity : 0 }}
          transition={{ duration, ease: 'easeInOut' }}
          className="absolute inset-0 h-full w-full scale-125 object-cover object-top"
          style={{
            filter: `blur(100px) saturate(${saturate.toFixed(2)}) brightness(${brightness.toFixed(2)})`,
          }}
        />
      )}

      {/* Preload next image off-screen, swap when ready */}
      {pendingUrl && pendingUrl !== displayUrl && (
        <img
          src={pendingUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute h-0 w-0 opacity-0"
          onLoad={() => {
            setDisplayUrl(pendingUrl);
            setPendingUrl('');
            setVisible(true);
          }}
          onError={() => setPendingUrl('')}
        />
      )}

      {/* Soft black veil so colors never cut off abruptly */}
      <div
        className="absolute inset-0"
        style={{ background: gradient || intensityOverlay(fullPage, strength) }}
      />
    </div>
  );
}
