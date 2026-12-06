import { useEffect, useState } from 'react';
import type { ArtTheme } from '../data/mockData';

interface ArtworkDisplayProps {
  imageUrl?: string;
  alt: string;
  title?: string;
  artTheme: ArtTheme;
  className?: string;
  variant?: 'poster' | 'landscape' | 'hero';
  onError?: () => void;
}

export function ArtworkDisplay({
  imageUrl,
  alt,
  title,
  artTheme,
  className = '',
  variant = 'poster',
  onError,
}: ArtworkDisplayProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => {
          setImgFailed(true);
          onError?.();
        }}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
      style={{
        background: `radial-gradient(circle at 65% 24%, ${artTheme.accent}44 0%, transparent 55%), linear-gradient(160deg, ${artTheme.from} 0%, ${artTheme.via} 52%, ${artTheme.to} 100%)`,
      }}
      aria-label={alt}
    >
      {/* Atmospheric geometric cinema vector layer */}
      <svg
        viewBox={variant === 'poster' ? '0 0 300 450' : '0 0 480 270'}
        className="absolute inset-0 h-full w-full opacity-55"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`glow-${artTheme.motif}-${artTheme.accent.replace('#', '')}`} cx="50%" cy="40%" r="55%">
            <stop offset="0%" stopColor={artTheme.accent} stopOpacity="0.6" />
            <stop offset="100%" stopColor={artTheme.accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill={`url(#glow-${artTheme.motif}-${artTheme.accent.replace('#', '')})`}
        />
        {artTheme.motif === 'blades' && (
          <g stroke={artTheme.accent} strokeWidth="1.5" fill="none" opacity="0.65">
            <path d="M40 360 L220 60 L235 72 L75 370 Z" fill={`${artTheme.accent}18`} />
            <path d="M120 400 L270 110" strokeOpacity="0.4" />
            <circle cx="150" cy="180" r="78" strokeOpacity="0.25" />
          </g>
        )}
        {artTheme.motif === 'eclipse' && (
          <g fill="none" stroke={artTheme.accent}>
            <circle cx="150" cy="165" r="76" strokeWidth="2.5" strokeOpacity="0.7" />
            <circle cx="150" cy="165" r="54" strokeWidth="1" strokeDasharray="6 6" strokeOpacity="0.45" />
            <circle cx="150" cy="165" r="36" fill="#000000" stroke="none" />
          </g>
        )}
        {artTheme.motif === 'cyber' && (
          <g stroke={artTheme.accent} strokeWidth="1.2" fill="none" opacity="0.55">
            <path d="M20 90 H280 M20 180 H280 M75 20 V420 M225 20 V420" strokeOpacity="0.2" />
            <polygon points="150,75 225,185 150,295 75,185" fill={`${artTheme.accent}16`} />
          </g>
        )}
        {artTheme.motif === 'prism' && (
          <g stroke={artTheme.accent} strokeWidth="1.4" fill="none" opacity="0.6">
            <polygon points="150,65 245,250 55,250" fill={`${artTheme.accent}14`} />
            <polygon points="150,105 215,230 85,230" strokeOpacity="0.45" />
          </g>
        )}
        {(artTheme.motif === 'portal' ||
          artTheme.motif === 'titan' ||
          artTheme.motif === 'crown' ||
          artTheme.motif === 'aurora') && (
          <g stroke={artTheme.accent} strokeWidth="1.5" fill="none" opacity="0.55">
            <circle cx="150" cy="170" r="82" strokeOpacity="0.4" />
            <circle cx="150" cy="170" r="58" strokeOpacity="0.65" />
            <path d="M150 60 V280 M40 170 H260" strokeOpacity="0.22" />
          </g>
        )}
      </svg>

      {title && variant === 'poster' && (
        <div className="relative z-10 flex h-full flex-col justify-end bg-gradient-to-t from-black/85 via-transparent to-black/20 p-4">
          <div className="pb-5">
            <p className="text-lg font-black uppercase leading-tight tracking-tight text-white/95 drop-shadow">
              {title}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
