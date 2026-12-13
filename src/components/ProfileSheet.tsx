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
    isAuthenticated,
    requestAuth,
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
  const displayName = isAuthenticated ? userProfile.name : 'Guest';

  return (
    <AnimatePresence>
      {isProfileOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xl"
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
            className="profile-sheet-clear-glass w-full max-w-sm rounded-3xl p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-base font-bold tracking-tight text-white">
                  {displayName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h2
                    className="text-lg font-bold tracking-tight"
                    style={{
                      fontFamily: isAuthenticated ? fontStack : undefined,
                      color: isAuthenticated
                        ? userProfile.usernameColor || undefined
                        : undefined,
                    }}
                  >
                    {displayName}
                  </h2>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {isAuthenticated
                      ? `Signed in${userProfile.provider ? ` · ${userProfile.provider}` : ''}`
                      : 'Sign in to access your library & profile'}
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

            {isAuthenticated && (
              <div className="mt-5 grid grid-cols-3 gap-2.5">
                <div className="profile-sheet-glass-tile rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
                    <Layers className="h-3.5 w-3.5 text-[#0A84FF]" />
                    <span>Library</span>
                  </div>
                  <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight">{libraryIds.length}</p>
                </div>
                <div className="profile-sheet-glass-tile rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
                    <Heart className="h-3.5 w-3.5 text-[#FF2D55]" />
                    <span>Favorites</span>
                  </div>
                  <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight">{favoriteIds.length}</p>
                </div>
                <div className="profile-sheet-glass-tile rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
                    <Tv className="h-3.5 w-3.5 text-[#0A84FF]" />
                    <span>Watched</span>
                  </div>
                  <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight">{watchedCount}</p>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  if (!isAuthenticated) {
                    requestAuth('/profile');
                  } else {
                    navigate('/profile');
                  }
                }}
                className="profile-sheet-glass-control flex-1 min-h-[44px] rounded-2xl px-4 py-2.5 text-xs font-bold"
              >
                View Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  if (!isAuthenticated) {
                    requestAuth('/my');
                  } else {
                    navigate('/my');
                  }
                }}
                className="profile-sheet-glass-control min-h-[44px] rounded-2xl px-4 py-2.5 text-xs font-semibold"
              >
                My Library
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  openSettings();
                }}
                aria-label="Open settings"
                className="profile-sheet-glass-control flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="profile-sheet-glass-control flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold active:scale-[0.98]"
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
                  className="profile-sheet-glass-control flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold active:scale-[0.98]"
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
