import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Captions,
  Contrast,
  Lock,
  PlayCircle,
  SlidersHorizontal,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAppState, type SettingsTab } from '../context/AppStateContext';
import { AccountTab } from './settings/AccountTab';
import { AppearanceTab } from './settings/AppearanceTab';
import { PlaybackTab } from './settings/PlaybackTab';
import { SubtitlesTab } from './settings/SubtitlesTab';
import { PreferencesTab } from './settings/PreferencesTab';

const SETTINGS_TABS: Array<{
  id: SettingsTab;
  label: string;
  icon: typeof UserCircle2;
}> = [
  { id: 'account', label: 'Account', icon: UserCircle2 },
  { id: 'appearance', label: 'Appearance', icon: Contrast },
  { id: 'playback', label: 'Playback', icon: PlayCircle },
  { id: 'subtitles', label: 'Subtitles', icon: Captions },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
];

export function SettingsScreen({
  activeTab,
  onTabChange,
  onClose,
}: {
  activeTab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  onClose: () => void;
}) {
  const { playUiFeedbackSound, isAuthenticated } = useAppState();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-50 flex flex-col bg-gray-100 text-gray-900 dark:bg-[#0A0A0C] dark:text-white"
    >
      {/* Top Header + Horizontal Icon Tab Bar */}
      <header className="shrink-0 border-b border-black/10 bg-gray-100/95 backdrop-blur-md dark:border-white/10 dark:bg-[#0A0A0C]/95">
        <div className="mx-auto w-full max-w-3xl px-4 pt-[max(env(safe-area-inset-top),0.75rem)] sm:px-6 sm:pt-4">
          <div className="flex items-center justify-between gap-4 pb-3">
            <h1 className="text-xl font-bold tracking-tight text-gray-900 dark:text-white">
              Settings
            </h1>
            <button
              type="button"
              onClick={() => {
                playUiFeedbackSound();
                onClose();
              }}
              aria-label="Close settings"
              className="flex h-11 w-11 items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-black/10 hover:text-gray-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav
            aria-label="Settings sections"
            role="tablist"
            className="scrollbar-hide -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-3"
          >
            {SETTINGS_TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              const isLocked = id === 'account' && !isAuthenticated;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={isLocked ? `${label} (Sign in required)` : label}
                  onClick={() => {
                    playUiFeedbackSound();
                    onTabChange(id);
                  }}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-gray-900 text-white dark:bg-white/14 dark:text-white'
                      : 'text-gray-600 hover:bg-black/5 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/8 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                  {isLocked && (
                    <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Scrollable Content Area */}
      <main className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-[max(env(safe-area-inset-bottom),4rem)] sm:px-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'account' && <AccountTab />}
              {activeTab === 'appearance' && <AppearanceTab />}
              {activeTab === 'playback' && (
                <PlaybackTab onSwitchTab={onTabChange} />
              )}
              {activeTab === 'subtitles' && <SubtitlesTab />}
              {activeTab === 'preferences' && <PreferencesTab />}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

export function SettingsModal() {
  const { isSettingsOpen, closeSettings, settingsTab, openSettings } =
    useAppState();

  useEffect(() => {
    if (!isSettingsOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSettings();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSettingsOpen, closeSettings]);

  return (
    <AnimatePresence>
      {isSettingsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50"
        >
          <SettingsScreen
            activeTab={settingsTab}
            onTabChange={(tab) => openSettings(tab)}
            onClose={closeSettings}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SettingsRouteView() {
  const navigate = useNavigate();
  const { settingsTab, openSettings, closeSettings } = useAppState();

  useEffect(() => {
    // Keep route sync without trapping body overflow twice
    return () => closeSettings();
  }, [closeSettings]);

  return (
    <SettingsScreen
      activeTab={settingsTab}
      onTabChange={(tab) => openSettings(tab)}
      onClose={() => {
        closeSettings();
        navigate(-1);
      }}
    />
  );
}
