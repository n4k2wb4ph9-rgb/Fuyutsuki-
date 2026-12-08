import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, Plus, Check, Bell, ChevronDown } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { WATCH_STATUS_LABELS, type WatchStatus } from '../utils/catalog';

const STATUS_OPTIONS: WatchStatus[] = [
  'watching',
  'planToWatch',
  'completed',
  'paused',
  'dropped',
];

export function WatchListControls({
  animeId,
  animeTitle,
  compact = false,
}: {
  animeId: string;
  animeTitle: string;
  compact?: boolean;
}) {
  const {
    isFavorite,
    toggleFavorite,
    isFollowing,
    toggleFollow,
    getWatchStatus,
    setWatchStatus,
  } = useAppState();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fav = isFavorite(animeId);
  const following = isFollowing(animeId);
  const currentStatus = getWatchStatus(animeId);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  return (
    <div ref={containerRef} className="relative flex items-center gap-2.5">
      {/* Heart Favorites Button */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => toggleFavorite(animeId, animeTitle)}
        aria-pressed={fav}
        aria-label={
          fav
            ? `Remove ${animeTitle} from Favorites`
            : `Add ${animeTitle} to Favorites`
        }
        title={fav ? 'Favorited' : 'Add to Favorites'}
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border backdrop-blur-xl transition-colors ${
          fav
            ? 'border-[#FF2D55]/60 bg-[#FF2D55]/25 text-[#FF2D55]'
            : 'border-white/15 bg-black/50 text-white hover:bg-black/70'
        }`}
      >
        <Heart className={`h-5 w-5 ${fav ? 'fill-current' : ''}`} />
      </motion.button>

      {/* Add to List Dropdown (+ / Status) */}
      <div className="relative">
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-label={`Set watch list status for ${animeTitle}`}
          title={
            currentStatus
              ? `List: ${WATCH_STATUS_LABELS[currentStatus]}`
              : 'Add to Watch List'
          }
          className={`flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-full border backdrop-blur-xl transition-colors ${
            compact || !currentStatus ? 'w-12' : 'px-4'
          } ${
            currentStatus
              ? 'border-[#0A84FF]/60 bg-[#0A84FF]/25 text-[#0A84FF]'
              : 'border-white/15 bg-black/50 text-white hover:bg-black/70'
          }`}
        >
          {currentStatus ? (
            <>
              <Check className="h-4 w-4 shrink-0" />
              {!compact && (
                <>
                  <span className="text-xs font-bold whitespace-nowrap">
                    {WATCH_STATUS_LABELS[currentStatus]}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </>
          ) : (
            <Plus className="h-5 w-5" />
          )}
        </motion.button>

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              role="menu"
              aria-label="Watch list status options"
              className="liquid-glass-surface absolute bottom-14 left-1/2 z-40 w-48 -translate-x-1/2 overflow-hidden rounded-2xl py-1.5 text-left shadow-2xl"
            >
              <p className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Add to List
              </p>
              {STATUS_OPTIONS.map((status) => {
                const selected = currentStatus === status;
                return (
                  <button
                    key={status}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setWatchStatus(animeId, status, animeTitle);
                      setMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-black/5 dark:hover:bg-white/10 ${
                      selected ? 'text-[#0A84FF]' : ''
                    }`}
                  >
                    <span>{WATCH_STATUS_LABELS[status]}</span>
                    {selected && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
              {currentStatus && (
                <button
                  type="button"
                  onClick={() => {
                    setWatchStatus(animeId, null, animeTitle);
                    setMenuOpen(false);
                  }}
                  className="mt-1 w-full border-t border-black/10 px-3.5 py-2 text-left text-xs font-semibold text-red-500 hover:bg-black/5 dark:border-white/10 dark:text-red-400 dark:hover:bg-white/10"
                >
                  Remove from List
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Follow Bell Button */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => toggleFollow(animeId, animeTitle)}
        aria-pressed={following}
        aria-label={
          following
            ? `Unfollow ${animeTitle}`
            : `Follow ${animeTitle}`
        }
        title={following ? 'Following' : 'Follow'}
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border backdrop-blur-xl transition-colors ${
          following
            ? 'border-[#0A84FF]/60 bg-[#0A84FF]/25 text-[#0A84FF]'
            : 'border-white/15 bg-black/50 text-white hover:bg-black/70'
        }`}
      >
        <Bell className={`h-5 w-5 ${following ? 'fill-current' : ''}`} />
      </motion.button>
    </div>
  );
}
