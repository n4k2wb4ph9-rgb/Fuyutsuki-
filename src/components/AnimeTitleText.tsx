import { useCallback } from 'react';
import type { AnimeTitleSource } from '../utils/animePresentation';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { useAppState } from '../context/AppStateContext';

export function useAnimeTitleResolver() {
  const { settings } = useAppState();
  return useCallback(
    (anime: AnimeTitleSource) => getAnimeDisplayTitle(anime, settings.titleLanguage),
    [settings.titleLanguage]
  );
}

export function AnimeTitleText({
  anime,
  className,
}: {
  anime: AnimeTitleSource;
  className?: string;
}) {
  const { settings } = useAppState();
  return (
    <span className={className}>
      {getAnimeDisplayTitle(anime, settings.titleLanguage)}
    </span>
  );
}
