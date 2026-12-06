import { useEffect, useState } from 'react';

interface HeroTitleProps {
  title: string;
  logoUrl?: string | null;
  logoAspectRatio?: number;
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
  loading = false,
  align = 'center',
  maxHeightClassName = 'max-h-[96px] sm:max-h-[124px]',
  textClassName = 'text-5xl md:text-7xl',
  onLogoError,
}: HeroTitleProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl, title]);

  const showLogo = Boolean(logoUrl && !failed);
  const alignClasses =
    align === 'left' ? 'mr-auto items-start text-left' : 'mx-auto items-center text-center';

  if (showLogo && logoUrl) {
    return (
      <div className={`flex w-full ${alignClasses}`}>
        <img
          src={logoUrl}
          alt={title}
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => {
            setFailed(true);
            onLogoError?.();
          }}
          style={
            logoAspectRatio && Number.isFinite(logoAspectRatio) && logoAspectRatio > 0
              ? { aspectRatio: String(logoAspectRatio) }
              : undefined
          }
          className={`${maxHeightClassName} w-auto max-w-[82%] object-contain drop-shadow-[0_6px_28px_rgba(0,0,0,0.95)] transition-opacity duration-200 ${
            align === 'center' ? 'mx-auto' : 'mr-auto'
          }`}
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
