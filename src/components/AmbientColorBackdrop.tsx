import { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  deriveProfilePaletteFromHex,
  parseHexColor,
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
  const pTop = parseHexColor(palette.topGlow) || { r: 15, g: 25, b: 50 };
  const pMid = parseHexColor(palette.midGlow) || { r: 10, g: 15, b: 35 };
  const pBot = parseHexColor(palette.bottomBg) || { r: 5, g: 10, b: 20 };
  const pDeep = parseHexColor(palette.deepBg) || { r: 0, g: 0, b: 0 };

  const aTop = (0.2 + strength * 0.55).toFixed(3);
  const aMid = (0.16 + strength * 0.48).toFixed(3);
  const aBot = (0.1 + strength * 0.38).toFixed(3);
  const aDeep = (0.05 + strength * 0.25).toFixed(3);

  return `linear-gradient(to bottom,
    rgba(${pTop.r}, ${pTop.g}, ${pTop.b}, ${aTop}) 0%,
    rgba(${pMid.r}, ${pMid.g}, ${pMid.b}, ${aMid}) 36%,
    rgba(${pBot.r}, ${pBot.g}, ${pBot.b}, ${aBot}) 68%,
    rgba(${pDeep.r}, ${pDeep.g}, ${pDeep.b}, ${aDeep}) 100%)`;
}

function intensityOverlay(fullPage: boolean, strength: number): string {
  // Higher strength → lighter black veil; lower → deeper fade to black (less abrupt color)
  const top = 0.08 + (1 - strength) * 0.18;
  const mid = 0.18 + (1 - strength) * 0.32;
  const low = fullPage
    ? 0.28 + (1 - strength) * 0.35
    : 0.55 + (1 - strength) * 0.35;
  const end = fullPage ? 0.38 + (1 - strength) * 0.32 : 0.96 + (1 - strength) * 0.04;
  return `linear-gradient(to bottom,
    rgba(0,0,0,${top.toFixed(3)}) 0%,
    rgba(0,0,0,${mid.toFixed(3)}) 34%,
    rgba(0,0,0,${low.toFixed(3)}) 68%,
    rgba(0,0,0,${end.toFixed(3)}) 100%)`;
}

interface BackdropSlot {
  url: string;
  palette: ProfileColorPalette;
  hasLoadedImage: boolean;
}

interface SlotViewProps {
  slot: BackdropSlot;
  isActive: boolean;
  strength: number;
  fullPage: boolean;
  gradient?: string;
  reduceMotion: boolean;
}

function SlotView({
  slot,
  isActive,
  strength,
  fullPage,
  gradient,
  reduceMotion,
}: SlotViewProps) {
  const blurOpacity = 0.22 + strength * 0.58;
  const saturate = 1 + strength * 0.38;
  const brightness = 0.32 + (1 - strength) * 0.12;

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0"
      style={{
        opacity: isActive ? 1 : 0,
        transition: reduceMotion
          ? 'none'
          : 'opacity 1200ms cubic-bezier(0.16, 1, 0.3, 1)',
        willChange: 'opacity',
      }}
    >
      {/* 1. Deep tonal palette wash */}
      <div
        className="absolute inset-0"
        style={{
          background: paletteGradient(slot.palette, strength),
        }}
      />

      {/* 2. Hardware-accelerated blurred artwork layer */}
      {slot.url && (
        <img
          src={slot.url}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full scale-125 object-cover object-top"
          style={{
            filter: `blur(85px) saturate(${saturate.toFixed(2)}) brightness(${brightness.toFixed(2)})`,
            opacity: slot.hasLoadedImage ? blurOpacity : 0,
            transition: reduceMotion ? 'none' : 'opacity 800ms ease-out',
            transform: 'translate3d(0, 0, 0)',
            willChange: 'opacity, transform',
          }}
        />
      )}

      {/* 3. Dark atmospheric veil for maximum typography contrast */}
      <div
        className="absolute inset-0"
        style={{
          background: gradient || intensityOverlay(fullPage, strength),
        }}
      />
    </div>
  );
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
  const reduceMotion = Boolean(useReducedMotion());
  const strength = clampIntensity(intensity) / 100;

  const currentPalette = useMemo(
    () => deriveProfilePaletteFromHex(colorHex),
    [colorHex]
  );
  const cleanUrl = (imageUrl || '').trim();

  // Dual-slot crossfade state: slotA and slotB smoothly interpolate
  const [slotA, setSlotA] = useState<BackdropSlot>(() => ({
    url: cleanUrl,
    palette: currentPalette,
    hasLoadedImage: false,
  }));
  const [slotB, setSlotB] = useState<BackdropSlot>(() => ({
    url: '',
    palette: currentPalette,
    hasLoadedImage: false,
  }));
  const [activeSlot, setActiveSlot] = useState<'A' | 'B'>('A');
  const [mounted, setMounted] = useState(false);

  // Smooth fade-in on initial page mount
  useEffect(() => {
    // Trigger smooth fade-in after initial DOM attachment
    const raf = requestAnimationFrame(() => {
      setMounted(true);
    });

    if (slotA.url) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = slotA.url;
      if (img.complete) {
        setSlotA((prev) => ({ ...prev, hasLoadedImage: true }));
      } else {
        img.onload = () => {
          setSlotA((prev) => ({ ...prev, hasLoadedImage: true }));
        };
      }
    }

    return () => cancelAnimationFrame(raf);
  }, [slotA.url]);

  // Seamless crossfade when imageUrl or colorHex updates
  const activeSlotRef = useRef(activeSlot);
  activeSlotRef.current = activeSlot;
  const slotARef = useRef(slotA);
  slotARef.current = slotA;
  const slotBRef = useRef(slotB);
  slotBRef.current = slotB;

  useEffect(() => {
    if (!mounted) return;

    const currentActiveData =
      activeSlotRef.current === 'A' ? slotARef.current : slotBRef.current;

    // Check if the target is already active
    if (
      currentActiveData.url === cleanUrl &&
      currentActiveData.palette.sourceHex === currentPalette.sourceHex
    ) {
      return;
    }

    const targetSlot = activeSlotRef.current === 'A' ? 'B' : 'A';
    let cancelled = false;

    const activate = (hasLoaded: boolean) => {
      if (cancelled) return;
      if (targetSlot === 'B') {
        setSlotB({
          url: cleanUrl,
          palette: currentPalette,
          hasLoadedImage: hasLoaded,
        });
      } else {
        setSlotA({
          url: cleanUrl,
          palette: currentPalette,
          hasLoadedImage: hasLoaded,
        });
      }
      setActiveSlot(targetSlot);
    };

    if (!cleanUrl) {
      // Color-only transition: instantly ready to crossfade
      activate(false);
      return;
    }

    // Preload incoming image so crossfade never flashes black
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = cleanUrl;

    if (img.complete && img.naturalWidth > 0) {
      activate(true);
    } else {
      img.onload = () => activate(true);
      img.onerror = () => activate(false);
    }

    return () => {
      cancelled = true;
    };
  }, [cleanUrl, currentPalette, mounted]);

  if (!enabled || strength <= 0.01) return null;

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      data-full-page={fullPage ? 'true' : 'false'}
      data-intensity={Math.round(strength * 100)}
      className={`pointer-events-none z-0 overflow-hidden ${
        fullPage
          ? 'fixed inset-0'
          : 'absolute inset-x-0 top-0 h-[1350px] sm:h-[1450px]'
      }`}
    >
      <SlotView
        slot={slotA}
        isActive={mounted && activeSlot === 'A'}
        strength={strength}
        fullPage={fullPage}
        gradient={gradient}
        reduceMotion={reduceMotion}
      />
      <SlotView
        slot={slotB}
        isActive={mounted && activeSlot === 'B'}
        strength={strength}
        fullPage={fullPage}
        gradient={gradient}
        reduceMotion={reduceMotion}
      />
    </div>
  );
}
