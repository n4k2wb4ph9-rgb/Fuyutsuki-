import { useEffect, useRef, useState } from 'react';

interface HeroTitleProps {
  title: string;
  logoUrl?: string | null;
  logoAspectRatio?: number;
  mediaFormat?: string;
  loading?: boolean;
  align?: 'center' | 'left';
  maxHeightClassName?: string;
  textClassName?: string;
  onLogoError?: () => void;
}

export function HeroTitle({
  title,
  logoUrl,
  logoAspectRatio,
  mediaFormat,
  loading = false,
  align = 'center',
  maxHeightClassName = 'max-h-[96px] sm:max-h-[124px]',
  textClassName = 'text-5xl md:text-7xl',
  onLogoError,
}: HeroTitleProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setFailed(false);
    setLoaded(Boolean(imgRef.current?.complete && imgRef.current.naturalWidth > 0));
  }, [logoUrl, title]);

  const showLogo = Boolean(logoUrl && !failed);
  const normalizedFormat = mediaFormat?.trim().toUpperCase();
  const resolvedLogoAspectRatio = logoAspectRatio ??
    (normalizedFormat === 'MOVIE' || normalizedFormat === 'FILM' ? 1270 / 269 : 716 / 301);
  const alignClasses =
    align === 'left' ? 'mr-auto items-start text-left' : 'mx-auto items-center text-center';

  if (showLogo && logoUrl) {
    return (
      <div className={`flex w-full ${alignClasses}`}>
        <img
          ref={imgRef}
          src={logoUrl}
          alt={title}
          referrerPolicy="no-referrer"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setFailed(true);
            onLogoError?.();
          }}
          style={
            resolvedLogoAspectRatio && Number.isFinite(resolvedLogoAspectRatio) && resolvedLogoAspectRatio > 0
              ? { aspectRatio: String(resolvedLogoAspectRatio) }
              : undefined
          }
          className={`${maxHeightClassName} w-auto max-w-[82%] border-0 bg-transparent object-contain transition-opacity duration-500 ease-out ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${align === 'center' ? 'mx-auto' : 'mr-auto'}`}
        />
      </div>
    );
  }

  return (
    <span
      className={`font-display-bebas block max-w-3xl text-balance leading-[0.96] font-black uppercase tracking-wide text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.92)] transition-opacity duration-200 ${textClassName} ${
        align === 'left' ? 'text-left' : 'mx-auto text-center'
      } ${loading ? 'opacity-85' : 'opacity-100'}`}
    >
      {title}
    </span>
  );
}
