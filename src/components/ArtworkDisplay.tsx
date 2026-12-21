import { useEffect, useMemo, useState } from 'react';
import type { ArtTheme } from '../data/mockData';
import { useAppState } from '../context/AppStateContext';
import {
  fetchAnikuraCatalog,
  isAnikuraArtworkUrl,
  resolveAnikuraBannerUrl,
  resolveAnikuraPosterUrl,
} from '../services/anikuraCatalog';
import {
  getAnimeArtworkUrl,
  getAnimeDisplayTitle,
  type AnimePresentationSource,
} from '../utils/animePresentation';

const DEFAULT_ART_THEME: ArtTheme = {
  from: '#0f172a',
  via: '#1e1b4b',
  to: '#09090b',
  accent: '#0A84FF',
  motif: 'aurora',
};

interface ArtworkDisplayProps {
  imageUrl?: string;
  alt: string;
  title?: string;
  anime?: AnimePresentationSource;
  artTheme?: ArtTheme;
  className?: string;
  variant?: 'poster' | 'landscape' | 'hero';
  /** Prevent a poster from ever being promoted into the full-bleed detail backdrop. */
  strictWideArtwork?: boolean;
  onError?: () => void;
  onLoad?: () => void;
}

export function ArtworkDisplay({
  imageUrl,
  alt,
  title,
  anime,
  artTheme = DEFAULT_ART_THEME,
  className = '',
  variant = 'poster',
  strictWideArtwork = false,
  onError,
  onLoad,
}: ArtworkDisplayProps) {
  const { settings } = useAppState();
  const safeTheme = artTheme ?? DEFAULT_ART_THEME;
  const lookupKey = useMemo(
    () =>
      JSON.stringify([
        anime?.id || '',
        anime?.anikuraId || '',
        anime?.malId || '',
        anime?.anilistId || '',
        anime?.kitsuId || '',
        anime?.tmdbId || '',
        anime?.title || '',
      ]),
    [
      anime?.id,
      anime?.anikuraId,
      anime?.malId,
      anime?.anilistId,
      anime?.kitsuId,
      anime?.tmdbId,
      anime?.title,
    ]
  );
  const [resolvedAnikuraPoster, setResolvedAnikuraPoster] = useState<{
    key: string;
    url: string;
  } | null>(null);
  const [resolvedAnikuraBanner, setResolvedAnikuraBanner] = useState<{
    key: string;
    url: string;
  } | null>(null);
  const anikuraPoster =
    (variant === 'poster' && isAnikuraArtworkUrl(anime?.anikuraPoster, 'poster')
      ? anime?.anikuraPoster
      : undefined) ||
    (resolvedAnikuraPoster?.key === lookupKey &&
    isAnikuraArtworkUrl(resolvedAnikuraPoster.url, 'poster')
      ? resolvedAnikuraPoster.url
      : undefined);
  const anikuraBannerResolved =
    (resolvedAnikuraBanner?.key === lookupKey && resolvedAnikuraBanner.url) ||
    resolveAnikuraBannerUrl({
      id: anime?.anikuraId || '',
      anikuraId: anime?.anikuraId,
      banner: anime?.anikuraBanner,
    });

  useEffect(() => {
    const needsPoster = variant === 'poster' && !anikuraPoster;
    const hasAnikuraBanner =
      isAnikuraArtworkUrl(anime?.anikuraBanner, 'banner') ||
      (resolvedAnikuraBanner?.key === lookupKey &&
        isAnikuraArtworkUrl(resolvedAnikuraBanner.url, 'banner'));
    const needsBanner = variant === 'hero' && strictWideArtwork && !hasAnikuraBanner;
    if (!anime || (!needsPoster && !needsBanner)) return;
    const numericId = /^\d+$/.test(anime.id || '') ? Number(anime.id) : undefined;
    const controller = new AbortController();
    fetchAnikuraCatalog(
      {
        id: anime.anikuraId,
        anikuraId: anime.anikuraId,
        malId: anime.malId,
        anilistId: anime.anilistId || numericId,
        kitsuId: anime.kitsuId,
        tmdbId: anime.tmdbId,
        title: anime.title,
      },
      { signal: controller.signal }
    )
      .then((metadata) => {
        if (controller.signal.aborted || !metadata) return;
        if (needsPoster) {
          const poster = resolveAnikuraPosterUrl(metadata);
          if (poster) setResolvedAnikuraPoster({ key: lookupKey, url: poster });
        }
        if (needsBanner) {
          const banner = resolveAnikuraBannerUrl(metadata);
          if (banner) {
            setResolvedAnikuraBanner({ key: lookupKey, url: banner });
            if (typeof console !== 'undefined') {
              console.log('[Anikura] hero banner resolved', banner);
            }
          }
        }
      })
      .catch(() => {
        // Existing poster artwork remains available if Anikura is offline.
      });
    return () => controller.abort();
  }, [
    variant,
    anikuraPoster,
    lookupKey,
    anime?.id,
    anime?.anikuraId,
    anime?.malId,
    anime?.anilistId,
    anime?.kitsuId,
    anime?.tmdbId,
    anime?.title,
  ]);

  const imageIsLandscapeFallback = Boolean(
    imageUrl && (imageUrl === anime?.bannerImage || imageUrl === anime?.heroUrl)
  );
  const isTmdbPoster = (url?: string) => Boolean(url && /image\.tmdb\.org\/t\/p\//i.test(url));
  const cardAnime = anime && isTmdbPoster(anime.posterUrl)
    ? { ...anime, posterUrl: undefined }
    : anime;
  const selectedImageUrl =
    variant === 'poster'
      ? anime?.anilistPoster ||
        anikuraPoster ||
        getAnimeArtworkUrl(
          cardAnime,
          settings.artworkStyle,
          'poster',
          imageIsLandscapeFallback || isTmdbPoster(imageUrl) ? undefined : imageUrl
        )
      : strictWideArtwork && variant === 'hero'
        ? (() => {
            // Prefer explicit hero URL (TMDB first poster, AIO, AniList, Anikura).
            // Do NOT require Anikura host — that blocked all TMDB heroes.
            const candidates = [imageUrl, anikuraBannerResolved].filter(
              (url): url is string => typeof url === 'string' && Boolean(url.trim())
            );
            return candidates[0];
          })()
        : getAnimeArtworkUrl(anime, settings.artworkStyle, variant, imageUrl);
  const displayTitle = anime
    ? getAnimeDisplayTitle(anime, settings.titleLanguage)
    : title;
  const knownAnimeTitles = [
    anime?.title,
    anime?.englishTitle,
    anime?.romajiTitle,
    anime?.nativeTitle,
  ].filter((value): value is string => Boolean(value?.trim()));
  const isAnimeTitle = (value?: string) =>
    Boolean(value && knownAnimeTitles.some((known) => known.trim() === value.trim()));
  const displayAlt = isAnimeTitle(alt) ? displayTitle || alt : alt;
  const fallbackTitle = isAnimeTitle(title) ? displayTitle : title || displayTitle;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    if (strictWideArtwork && variant === 'hero' && isAnikuraArtworkUrl(selectedImageUrl, 'banner')) {
      console.log('[Anikura] hero banner resolved', selectedImageUrl);
    }
  }, [selectedImageUrl, strictWideArtwork, variant]);

  if (selectedImageUrl && !imgFailed) {
    return (
      <img
        src={selectedImageUrl}
        alt={displayAlt}
        referrerPolicy="no-referrer"
        onLoad={(event) => {
          // Portrait TMDB key art (e.g. Erased red poster) is allowed for heroes.
          // Only reject broken 1x1 / tracking pixels.
          if (
            strictWideArtwork &&
            variant === 'hero' &&
            event.currentTarget.naturalWidth > 0 &&
            event.currentTarget.naturalHeight > 0 &&
            event.currentTarget.naturalWidth < 64 &&
            event.currentTarget.naturalHeight < 64
          ) {
            setImgFailed(true);
            onError?.();
            return;
          }
          onLoad?.();
        }}
        onError={() => {
          setImgFailed(true);
          onError?.();
        }}
        className={`${variant === 'poster' ? 'aspect-[2/3] object-cover' : 'object-cover'} h-full w-full ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
      style={{
        background:
          strictWideArtwork && variant === 'hero'
            ? '#000000'
            : `radial-gradient(circle at 65% 24%, ${safeTheme.accent}44 0%, transparent 55%), linear-gradient(160deg, ${safeTheme.from} 0%, ${safeTheme.via} 52%, ${safeTheme.to} 100%)`,
      }}
      aria-label={fallbackTitle || displayAlt}
    >
      {/* Atmospheric geometric cinema vector layer */}
      <svg
        viewBox={variant === 'poster' ? '0 0 300 450' : '0 0 480 270'}
        className={`absolute inset-0 h-full w-full opacity-55 ${strictWideArtwork && variant === 'hero' ? 'hidden' : ''}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`glow-${safeTheme.motif}-${safeTheme.accent.replace('#', '')}`} cx="50%" cy="40%" r="55%">
            <stop offset="0%" stopColor={safeTheme.accent} stopOpacity="0.6" />
            <stop offset="100%" stopColor={safeTheme.accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill={`url(#glow-${safeTheme.motif}-${safeTheme.accent.replace('#', '')})`}
        />
        {safeTheme.motif === 'blades' && (
          <g stroke={safeTheme.accent} strokeWidth="1.5" fill="none" opacity="0.65">
            <path d="M40 360 L220 60 L235 72 L75 370 Z" fill={`${safeTheme.accent}18`} />
            <path d="M120 400 L270 110" strokeOpacity="0.4" />
            <circle cx="150" cy="180" r="78" strokeOpacity="0.25" />
          </g>
        )}
        {safeTheme.motif === 'eclipse' && (
          <g fill="none" stroke={safeTheme.accent}>
            <circle cx="150" cy="165" r="76" strokeWidth="2.5" strokeOpacity="0.7" />
            <circle cx="150" cy="165" r="54" strokeWidth="1" strokeDasharray="6 6" strokeOpacity="0.45" />
            <circle cx="150" cy="165" r="36" fill="#000000" stroke="none" />
          </g>
        )}
        {safeTheme.motif === 'cyber' && (
          <g stroke={safeTheme.accent} strokeWidth="1.2" fill="none" opacity="0.55">
            <path d="M20 90 H280 M20 180 H280 M75 20 V420 M225 20 V420" strokeOpacity="0.2" />
            <polygon points="150,75 225,185 150,295 75,185" fill={`${safeTheme.accent}16`} />
          </g>
        )}
        {safeTheme.motif === 'prism' && (
          <g stroke={safeTheme.accent} strokeWidth="1.4" fill="none" opacity="0.6">
            <polygon points="150,65 245,250 55,250" fill={`${safeTheme.accent}14`} />
            <polygon points="150,105 215,230 85,230" strokeOpacity="0.45" />
          </g>
        )}
        {(safeTheme.motif === 'portal' ||
          safeTheme.motif === 'titan' ||
          safeTheme.motif === 'crown' ||
          safeTheme.motif === 'aurora') && (
          <g stroke={safeTheme.accent} strokeWidth="1.5" fill="none" opacity="0.55">
            <circle cx="150" cy="170" r="82" strokeOpacity="0.4" />
            <circle cx="150" cy="170" r="58" strokeOpacity="0.65" />
            <path d="M150 60 V280 M40 170 H260" strokeOpacity="0.22" />
          </g>
        )}
      </svg>

      {fallbackTitle && variant === 'poster' && (
        <div className="relative z-10 flex h-full flex-col justify-end bg-gradient-to-t from-black/85 via-transparent to-black/20 p-4">
          <div className="pb-5">
            <p className="text-lg font-black uppercase leading-tight tracking-tight text-white/95 drop-shadow">
              {fallbackTitle}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
