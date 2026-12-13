import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Tv, Layers, Heart, Settings, LogIn, LogOut } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useUsernameFont } from '../utils/fontLoader';

export function ProfileSheet() {
  const navigate = useNavigate();
  const {
    isProfileOpen,
    setProfileOpen,
    libraryIds,
    favoriteIds,
    watchedEpisodes,
    watchHistory,
    userProfile,
    openSettings,
    setAuthOpen,
    signOut,
  } = useAppState();
  const { fontStack } = useUsernameFont(userProfile.usernameFont);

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
            aria-label="Local Profile"
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-surface w-full max-w-sm rounded-3xl p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-base font-bold tracking-tight text-white">
                  {userProfile.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h2
                    className="text-lg font-bold tracking-tight"
                    style={{
                      fontFamily: fontStack,
                      color: userProfile.usernameColor || undefined,
                    }}
                  >
                    {userProfile.name}
                  </h2>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {userProfile.signedIn
                      ? `Signed in${userProfile.provider ? ` · ${userProfile.provider}` : ''}`
                      : 'Saved locally on this device'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile"
                className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-black/5 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-black/10 bg-black/[0.04] p-3.5 dark:border-[#2C2C2E] dark:bg-[#1C1C1E]/80">
                <div className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
                  <Layers className="h-3.5 w-3.5 text-[#0A84FF]" />
                  <span>Library</span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight">{libraryIds.length}</p>
              </div>
              <div className="rounded-2xl border border-black/10 bg-black/[0.04] p-3.5 dark:border-[#2C2C2E] dark:bg-[#1C1C1E]/80">
                <div className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
                  <Heart className="h-3.5 w-3.5 text-[#FF2D55]" />
                  <span>Favorites</span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight">{favoriteIds.length}</p>
              </div>
              <div className="rounded-2xl border border-black/10 bg-black/[0.04] p-3.5 dark:border-[#2C2C2E] dark:bg-[#1C1C1E]/80">
                <div className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
                  <Tv className="h-3.5 w-3.5 text-[#0A84FF]" />
                  <span>Watched</span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight">{watchedCount}</p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/profile');
                }}
                className="flex-1 min-h-[44px] rounded-2xl bg-gray-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200"
              >
                View Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/my');
                }}
                className="min-h-[44px] rounded-2xl border border-black/15 bg-black/[0.06] px-4 py-2.5 text-xs font-semibold hover:bg-black/10 dark:border-white/15 dark:bg-white/10 dark:hover:bg-white/15"
              >
                My Library
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  openSettings('account');
                }}
                aria-label="Open settings"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-black/15 bg-black/[0.06] px-3.5 py-2.5 text-xs font-semibold hover:bg-black/10 dark:border-white/15 dark:bg-white/10 dark:hover:bg-white/15"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3">
              {userProfile.signedIn ? (
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-white/10 text-sm font-semibold text-white transition-transform hover:bg-white/15 active:scale-[0.98]"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setAuthOpen(true);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0A84FF] text-sm font-semibold text-white transition-transform hover:brightness-110 active:scale-[0.98]"
                >
                  <LogIn className="h-4 w-4" />
                  Sign in
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
