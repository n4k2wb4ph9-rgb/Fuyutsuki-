import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';

export type BrowseEntityType = 'Anime' | 'Studios' | 'Staff' | 'Characters';

export const BROWSE_ENTITY_OPTIONS: readonly BrowseEntityType[] = [
  'Anime',
  'Studios',
  'Staff',
  'Characters',
] as const;

export const FILTER_GENRE_OPTIONS: readonly string[] = [
  'All genres',
  'Action',
  'Fantasy',
  'Adventure',
  'Drama',
  'Comedy',
  'Supernatural',
  'Romance',
  'Mystery',
  'Psychological',
  'Slice of Life',
  'Sci-Fi',
  'Thriller',
  'Ecchi',
  'Sports',
  'Shounen',
  'Horror',
  'Mecha',
  'Historical',
  'Magic',
  'Demons',
  'School',
  'Military',
  'Seinen',
  'Super Power',
  'Isekai',
  'Shoujo',
  'Martial Arts',
  'Vampire',
  'Music',
  'Cars',
  'Harem',
  'Kids',
  'Space',
  'Game',
  'Parody',
  'Police',
  'Samurai',
  'Shoujo Ai',
  'Shounen Ai',
  'Josei',
] as const;

interface BrowseFilterPopoverProps {
  selectedBrowse: BrowseEntityType;
  selectedGenre: string;
  onSelectBrowse: (browse: BrowseEntityType) => void;
  onSelectGenre: (genre: string) => void;
  showBrowseRow?: boolean;
  triggerLabel?: string;
}

type ActiveSubmenu = 'root' | 'browse' | 'genre';

export function BrowseFilterPopover({
  selectedBrowse,
  selectedGenre,
  onSelectBrowse,
  onSelectGenre,
  showBrowseRow = true,
  triggerLabel = 'Open filters',
}: BrowseFilterPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [submenu, setSubmenu] = useState<ActiveSubmenu>('root');
  const containerRef = useRef<HTMLDivElement>(null);

  const hasActiveFilter =
    (showBrowseRow && selectedBrowse !== 'Anime') ||
    (selectedGenre !== 'All genres' && selectedGenre !== 'All');

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setSubmenu('root');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (submenu !== 'root') {
          setSubmenu('root');
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, submenu]);

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (!next) setSubmenu('root');
      return next;
    });
  };

  const displayGenreLabel =
    selectedGenre === 'All' ? 'All genres' : selectedGenre;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={triggerLabel}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-white/70 active:scale-95 ${
          isOpen || hasActiveFilter
            ? 'border-white/25 bg-white/15 text-white'
            : 'border-white/10 bg-[#161616] text-gray-300 hover:bg-white/10 hover:text-white'
        }`}
      >
        <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
        {hasActiveFilter && !isOpen && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-white"
          />
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="menu"
            aria-label="Filters"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute top-12 right-0 z-50 w-[264px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#1C1C1E] shadow-2xl"
          >
            <AnimatePresence mode="wait" initial={false}>
              {submenu === 'root' && (
                <motion.div
                  key="filter-root"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.14 }}
                  className="p-2"
                >
                  <div className="px-3 pt-1.5 pb-2">
                    <p className="text-xs font-medium text-gray-400">Filters</p>
                  </div>

                  <div className="space-y-0.5">
                    {showBrowseRow && (
                      <button
                        type="button"
                        onClick={() => setSubmenu('browse')}
                        className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-white/[0.08] active:bg-white/12"
                      >
                        <span className="font-medium text-white">Browse</span>
                        <span className="flex items-center gap-1 text-sm text-gray-400">
                          <span className="max-w-[110px] truncate">
                            {selectedBrowse}
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSubmenu('genre')}
                      className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-white/[0.08] active:bg-white/12"
                    >
                      <span className="font-medium text-white">Genre</span>
                      <span className="flex items-center gap-1 text-sm text-gray-400">
                        <span className="max-w-[110px] truncate">
                          {displayGenreLabel}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </span>
                    </button>
                  </div>
                </motion.div>
              )}

              {submenu === 'browse' && (
                <motion.div
                  key="filter-browse"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.14 }}
                  className="p-2"
                >
                  <button
                    type="button"
                    onClick={() => setSubmenu('root')}
                    className="mb-1 flex min-h-[38px] w-full items-center gap-1.5 rounded-xl px-2 text-left text-xs font-medium text-gray-400 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Browse</span>
                  </button>

                  <div className="space-y-0.5">
                    {BROWSE_ENTITY_OPTIONS.map((option) => {
                      const active = selectedBrowse === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            onSelectBrowse(option);
                            setSubmenu('root');
                            setIsOpen(false);
                          }}
                          className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                            active
                              ? 'bg-white/10 font-semibold text-white'
                              : 'font-medium text-gray-200 hover:bg-white/[0.07] hover:text-white'
                          }`}
                        >
                          <span>{option}</span>
                          {active && (
                            <Check className="h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {submenu === 'genre' && (
                <motion.div
                  key="filter-genre"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.14 }}
                  className="p-2"
                >
                  <button
                    type="button"
                    onClick={() => setSubmenu('root')}
                    className="mb-1 flex min-h-[38px] w-full items-center gap-1.5 rounded-xl px-2 text-left text-xs font-medium text-gray-400 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Genre</span>
                  </button>

                  <div className="liquid-glass-scrollbar max-h-[55vh] space-y-0.5 overflow-y-auto pr-0.5">
                    {FILTER_GENRE_OPTIONS.map((genre) => {
                      const active =
                        displayGenreLabel.toLowerCase() === genre.toLowerCase();
                      return (
                        <button
                          key={genre}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            onSelectGenre(genre);
                            setSubmenu('root');
                            setIsOpen(false);
                          }}
                          className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                            active
                              ? 'bg-white/10 font-semibold text-white'
                              : 'font-medium text-gray-200 hover:bg-white/[0.07] hover:text-white'
                          }`}
                        >
                          <span className="truncate">{genre}</span>
                          {active && (
                            <Check className="h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
