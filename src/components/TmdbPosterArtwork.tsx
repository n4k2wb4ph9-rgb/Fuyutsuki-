import { useEffect, useRef, useState } from 'react';
import type { AnimeEntry } from '../types/anime';
import { useResolvedAnimeArtwork } from '../hooks/useResolvedAnimeArtwork';
import { ArtworkDisplay } from './ArtworkDisplay';

interface TmdbPosterArtworkProps {
  anime: AnimeEntry;
  alt: string;
  fallbackImageUrl?: string;
  title?: string;
  className?: string;
}

/** Load TMDB poster art only as carousel cards approach the viewport. */
export function TmdbPosterArtwork({
  anime,
  alt,
  fallbackImageUrl,
  title,
  className = '',
}: TmdbPosterArtworkProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [shouldResolve, setShouldResolve] = useState(false);
  const artwork = useResolvedAnimeArtwork(shouldResolve ? anime : undefined);

  useEffect(() => {
    const node = wrapperRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldResolve(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setShouldResolve(true);
        observer.disconnect();
      },
      { rootMargin: '350px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const tmdbPosterUrl = artwork.posterUrl || artwork.heroUrl || undefined;
  return (
    <div ref={wrapperRef} className="h-full w-full">
      <ArtworkDisplay
        imageUrl={tmdbPosterUrl || fallbackImageUrl}
        preferredPosterUrl={tmdbPosterUrl}
        alt={alt}
        title={tmdbPosterUrl ? undefined : title}
        anime={anime}
        artTheme={anime.artTheme}
        variant="poster"
        className={className}
      />
    </div>
  );
}
