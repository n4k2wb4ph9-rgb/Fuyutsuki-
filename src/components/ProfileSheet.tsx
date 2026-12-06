import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle2, Tv, Layers, Sparkles, Heart, Settings } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

export function ProfileSheet() {
  const navigate = useNavigate();
  const {
    isProfileOpen,
    setProfileOpen,
    libraryIds,
    favoriteIds,
    watchedEpisodes,
    watchHistory,
    offerAccepted,
    acceptOffer,
    userProfile,
    openSettings,
  } = useAppState();

  useEffect(() => {
    if (!isProfileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isProfileOpen, setProfileOpen]);

  const watchedCount =
    Object.values(watchedEpisodes).filter(Boolean).length + watchHistory.length;

  return (
    <AnimatePresence>
      {isProfileOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={() => setProfileOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label="Account Profile"
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-surface w-full max-w-md rounded-3xl p-6 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-base font-bold tracking-tight text-white">
                  {userProfile.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-white">
                    {userProfile.name}
                  </h2>
                  <p className="text-xs text-gray-400">
                    {userProfile.tier} · Dolby Vision &amp; Atmos
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close account modal"
                className="liquid-glass flex h-10 w-10 items-center justify-center rounded-full text-gray-300 transition-colors hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]/80 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <Layers className="h-3.5 w-3.5 text-[#0A84FF]" />
                  <span>Library</span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight text-white">
                  {libraryIds.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]/80 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <Heart className="h-3.5 w-3.5 text-[#FF2D55]" />
                  <span>Favorites</span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight text-white">
                  {favoriteIds.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]/80 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <Tv className="h-3.5 w-3.5 text-[#0A84FF]" />
                  <span>Watched</span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight text-white">
                  {watchedCount}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]/80 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-[#0A84FF]" />
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Apple TV+ Anime Pass
                    </p>
                    <p className="text-xs text-gray-400">
                      {offerAccepted
                        ? '3 months free active'
                        : 'Eligible for 3 months free'}
                    </p>
                  </div>
                </div>
                {offerAccepted ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-[#0A84FF]">
                    <CheckCircle2 className="h-4 w-4" />
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={acceptOffer}
                    className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition-transform hover:scale-105"
                  >
                    Activate
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/my');
                }}
                className="flex-1 rounded-2xl bg-white py-2.5 text-xs font-bold text-black hover:bg-gray-200"
              >
                Open My Library
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  openSettings('account');
                }}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Settings</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
