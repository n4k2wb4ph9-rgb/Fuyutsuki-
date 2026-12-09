import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowDownCircle,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Mic2,
  MoreHorizontal,
  Music,
  Play,
  Plus,
  Shuffle,
  Star,
  X,
} from 'lucide-react';
import {
  PLAYLIST_GRADIENT_PRESETS,
  type PlaylistGradientPreset,
} from '../../utils/libraryData';

/** Apple Music-style beamed note beside list bars (Playlists / My Lists) */
export function PlaylistsMenuIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 7h8" />
      <path d="M3 11.5h6" />
      <path d="M3 16h5" />
      <path d="M14 16V6.5l6-1.5v9.5" />
      <circle cx="12" cy="16.5" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="15" r="2.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Apple Music-style stacked album cards (Albums / Series) */
export function SeriesStackIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M7.5 4h9" />
      <path d="M5.5 7h13" />
      <rect x="4" y="10" width="16" height="10.5" rx="2.2" />
    </svg>
  );
}

export function StudiosMicIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return <Mic2 className={className} strokeWidth={1.9} aria-hidden="true" />;
}

export function EpisodesNoteIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return <Music className={className} strokeWidth={1.9} aria-hidden="true" />;
}

export function DownloadedCircleIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return <ArrowDownCircle className={className} strokeWidth={1.9} aria-hidden="true" />;
}

/** Add-to-list / create icon matching the left half of IMG_5639's top-right pill */
export function AddListIcon({ className = 'h-[19px] w-[19px]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="6.5" cy="7" r="2.5" />
      <path d="M6.5 5.8v2.4M5.3 7h2.4" />
      <path d="M12 7h8" />
      <path d="M4 12.5h16" />
      <path d="M4 18h16" />
    </svg>
  );
}

/** White square tile with centered crimson star (matches IMG_5640 & IMG_5644) */
export function FavoriteStarTile({
  size = 'md',
}: {
  size?: 'sm' | 'md';
}) {
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-[#F2F2F7] ${
        size === 'sm' ? 'rounded-lg' : 'rounded-xl'
      }`}
    >
      <Star
        className={`${
          size === 'sm' ? 'h-7 w-7' : 'h-20 w-20 sm:h-24 sm:w-24'
        } fill-[#FF2D55] text-[#FF2D55]`}
        aria-hidden="true"
      />
    </div>
  );
}

/** Soft blurred gradient square tile with top-left title text (matches IMG_5640 & IMG_5644) */
export function PlaylistGradientTile({
  title,
  gradient,
  size = 'md',
}: {
  title: string;
  gradient: PlaylistGradientPreset;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      className={`relative h-full w-full overflow-hidden ${
        size === 'sm' ? 'rounded-lg p-1.5' : 'rounded-xl p-3.5'
      }`}
      style={{
        background: gradient.background,
        color: gradient.textColor,
      }}
    >
      <p
        className={`line-clamp-3 break-words font-semibold tracking-tight ${
          size === 'sm' ? 'text-[7.5px] leading-[1.2]' : 'text-sm leading-tight sm:text-base'
        }`}
      >
        {title}
      </p>
    </div>
  );
}

export interface LibraryMenuRowProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}

export function LibraryMenuRow({ icon, label, onClick }: LibraryMenuRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[54px] w-full items-center justify-between gap-4 px-1 py-2 text-left transition-colors hover:bg-white/[0.04] active:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
    >
      <span className="flex items-center gap-4">
        <span className="flex w-7 shrink-0 items-center justify-center text-white">
          {icon}
        </span>
        <span className="text-[18px] font-medium tracking-tight text-white">
          {label}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-white/35" aria-hidden="true" />
    </button>
  );
}

interface LibrarySubHeaderProps {
  title: string;
  subtitle?: string;
  centeredTitle?: string;
  backFallback?: string;
  showCreateButton?: boolean;
  onCreateClick?: () => void;
  showSortButton?: boolean;
  onSortClick?: () => void;
  sortLabel?: string;
  showMoreButton?: boolean;
  onMoreClick?: () => void;
  moreMenuContent?: React.ReactNode;
  sortMenuContent?: React.ReactNode;
}

export function LibrarySubHeader({
  title,
  subtitle,
  centeredTitle,
  backFallback = '/library',
  showCreateButton = false,
  onCreateClick,
  showSortButton = false,
  onSortClick,
  sortLabel = 'Sort options',
  showMoreButton = false,
  onMoreClick,
  moreMenuContent,
  sortMenuContent,
}: LibrarySubHeaderProps) {
  const navigate = useNavigate();

  const hasPillGroup = showCreateButton || (showSortButton && showMoreButton);

  return (
    <header className="mx-auto max-w-5xl px-4 pt-[max(env(safe-area-inset-top),0.85rem)] pb-2 sm:px-8 sm:pt-5">
      <div className="relative flex min-h-[46px] items-center justify-between gap-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() =>
            window.history.length > 1 ? navigate(-1) : navigate(backFallback)
          }
          aria-label="Go Back"
          className="liquid-glass-ios26-button flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.4]" aria-hidden="true" />
        </motion.button>

        {centeredTitle && (
          <h1 className="pointer-events-none absolute inset-x-16 truncate text-center text-[19px] font-bold tracking-tight text-white">
            {centeredTitle}
          </h1>
        )}

        <div className="relative flex items-center gap-2">
          {hasPillGroup ? (
            <>
              <div className="liquid-glass-ios26-pill flex items-center gap-0.5 rounded-full px-1.5 py-1">
                {showCreateButton && (
                  <button
                    type="button"
                    onClick={onCreateClick}
                    aria-label="Create new list"
                    className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <Plus className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
                  </button>
                )}
                {showSortButton && (
                  <button
                    type="button"
                    onClick={onSortClick}
                    aria-label={sortLabel}
                    className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <ListFilter className="h-[19px] w-[19px]" aria-hidden="true" />
                  </button>
                )}
                {!showCreateButton && showMoreButton && (
                  <button
                    type="button"
                    onClick={onMoreClick}
                    aria-label="More options"
                    className="flex h-9 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {showCreateButton && showMoreButton && (
                <button
                  type="button"
                  onClick={onMoreClick}
                  aria-label="More options"
                  className="liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </>
          ) : (
            showSortButton && (
              <button
                type="button"
                onClick={onSortClick}
                aria-label={sortLabel}
                className="liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <ListFilter className="h-[19px] w-[19px]" aria-hidden="true" />
              </button>
            )
          )}

          {sortMenuContent}
          {moreMenuContent}
        </div>
      </div>

      {!centeredTitle && (
        <div className="mt-3">
          <h1 className="text-[34px] font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-xs font-medium text-gray-400">{subtitle}</p>
          )}
        </div>
      )}
    </header>
  );
}

export function LibraryPlayShuffleBar({
  onPlay,
  onShuffle,
  disabled = false,
}: {
  onPlay: () => void;
  onShuffle: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-3.5">
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        disabled={disabled}
        onClick={onPlay}
        className="flex h-12 items-center justify-center gap-2 rounded-full bg-white/12 text-[16px] font-bold text-white transition-colors hover:bg-white/18 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
      >
        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
        <span>Play</span>
      </motion.button>

      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        disabled={disabled}
        onClick={onShuffle}
        className="flex h-12 items-center justify-center gap-2 rounded-full bg-white/12 text-[16px] font-bold text-white transition-colors hover:bg-white/18 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
      >
        <Shuffle className="h-4 w-4" aria-hidden="true" />
        <span>Shuffle</span>
      </motion.button>
    </div>
  );
}

export function CreateListModal({
  isOpen,
  onClose,
  onCreate,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, gradientId: string) => void;
}) {
  const [name, setName] = useState('');
  const [gradientId, setGradientId] = useState(PLAYLIST_GRADIENT_PRESETS[0].id);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onCreate(clean, gradientId);
    setName('');
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            role="dialog"
            aria-modal="true"
            aria-label="Create New List"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#1C1C1E] p-5 text-white shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold tracking-tight">New List</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close new list modal"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="new-list-name-input"
                  className="mb-1.5 block text-xs font-semibold text-gray-400"
                >
                  List Title
                </label>
                <input
                  id="new-list-name-input"
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Late Night Shonen"
                  className="h-11 w-full rounded-xl border border-white/15 bg-black/60 px-3.5 text-sm font-medium text-white placeholder:text-gray-500 focus:border-[#0A84FF] focus:outline-none"
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-gray-400">Cover Style</p>
                <div className="grid grid-cols-6 gap-2">
                  {PLAYLIST_GRADIENT_PRESETS.map((preset) => {
                    const selected = preset.id === gradientId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setGradientId(preset.id)}
                        aria-label={`Select ${preset.label} style`}
                        aria-pressed={selected}
                        className={`h-10 rounded-lg transition-transform ${
                          selected ? 'scale-105 ring-2 ring-white' : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ background: preset.background }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-full bg-white/10 px-4 text-xs font-bold text-white hover:bg-white/20"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!name.trim()}
                  className="h-10 rounded-full bg-white px-5 text-xs font-bold text-black disabled:opacity-40"
                >
                  Create List
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
