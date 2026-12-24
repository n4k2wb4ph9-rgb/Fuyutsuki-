import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { useAppState } from '../context/AppStateContext';
import { useLongPress } from '../hooks/useLongPress';
import type { AnimeEntry } from '../types/anime';

export interface AnimeCoverTriggerProps {
  anime: AnimeEntry;
  onActivate: () => void;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
  disabled?: boolean;
}

/**
 * Interactive cover container replacing `<a href>` for long-press collectible card triggers.
 * Blocks iOS link preview / text selection callouts, opens the card on 500ms press or right-click,
 * and preserves normal tap / Enter / Space navigation.
 */
export function AnimeCoverTrigger({
  anime,
  onActivate,
  className = '',
  ariaLabel,
  children,
  disabled = false,
}: AnimeCoverTriggerProps) {
  const { openCollectibleCard, anyModalOpen } = useAppState();
  const longPressDisabled = disabled || anyModalOpen || !anime?.id;

  const { bind, shouldSuppressClick } = useLongPress({
    disabled: longPressDisabled,
    onLongPress: (el) => {
      openCollectibleCard(anime, el);
    },
  });

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (shouldSuppressClick()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onActivate();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onActivate();
    }
  };

  const accessibleLabel = ariaLabel
    ? `${ariaLabel}. Long press for collectible card.`
    : `${anime.title || 'Anime'}. Long press for collectible card.`;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={accessibleLabel}
      className={`no-cover-callout cursor-pointer focus-visible:outline-2 focus-visible:outline-white/75 ${className}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      {...bind}
    >
      {children}
    </div>
  );
}
