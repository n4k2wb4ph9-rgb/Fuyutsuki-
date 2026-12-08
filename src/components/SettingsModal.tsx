import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Search,
  UserCircle2,
  Palette,
  PlayCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { useAppState, type SettingsTab } from '../context/AppStateContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof UserCircle2 }> = [
  { id: 'account', label: 'Profile', icon: UserCircle2 },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'playback', label: 'Playback', icon: PlayCircle },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
];

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-black/10 bg-black/[0.04] px-4 py-3.5 dark:border-white/10 dark:bg-white/[0.04]">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-[#0A84FF]' : 'bg-black/20 dark:bg-white/20'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsModal() {
  const {
    isSettingsOpen,
    closeSettings,
    settingsTab,
    openSettings,
    settings,
    updateSettings,
    userProfile,
    updateDisplayName,
    showToast,
  } = useAppState();

  const { isInstallable, isInstalled, isIOS } = usePWAInstall();
  const canShowPwaRow = !isInstalled && (isInstallable || isIOS);

  const [navSearch, setNavSearch] = useState('');
  const [nameInput, setNameInput] = useState(userProfile.name);

  useEffect(() => {
    setNameInput(userProfile.name);
  }, [userProfile.name]);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSettings();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSettingsOpen, closeSettings]);

  const visibleTabs = TABS.filter((t) =>
    t.label.toLowerCase().includes(navSearch.trim().toLowerCase())
  );

  return (
    <AnimatePresence>
      {isSettingsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={closeSettings}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label="Settings"
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-surface flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl shadow-2xl md:h-[520px] md:flex-row"
          >
            {/* Left Settings Sidebar */}
            <div className="border-b border-black/10 p-4 md:w-56 md:shrink-0 md:border-r md:border-b-0 dark:border-white/10">
              <div className="relative mb-3">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-gray-500 dark:text-gray-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Search"
                  aria-label="Search settings tabs"
                  className="h-9 w-full rounded-xl border border-black/10 bg-black/[0.04] pr-3 pl-8 text-xs font-medium placeholder-gray-500 focus:border-[#0A84FF] focus:outline-none dark:border-white/10 dark:bg-white/5 dark:placeholder-gray-400"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto md:flex-col">
                {visibleTabs.map(({ id, label, icon: Icon }) => {
                  const active = settingsTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => openSettings(id)}
                      className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors ${
                        active
                          ? 'bg-black/10 font-semibold text-gray-900 dark:bg-white/12 dark:text-white'
                          : 'text-gray-600 hover:bg-black/5 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/6 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Tab Content */}
            <div className="flex flex-1 flex-col overflow-y-auto p-6">
              <div className="flex items-center justify-between pb-5">
                <h2 className="text-xl font-bold tracking-tight capitalize">
                  {settingsTab === 'account' ? 'Profile' : settingsTab}
                </h2>
                <button
                  type="button"
                  onClick={closeSettings}
                  aria-label="Close settings"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/10 text-gray-600 transition-colors hover:bg-black/15 hover:text-gray-900 dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/20 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {settingsTab === 'account' && (
                <div className="space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      updateDisplayName(nameInput);
                    }}
                    className="rounded-2xl border border-black/10 bg-black/[0.04] p-4 dark:border-white/10 dark:bg-white/[0.04]"
                  >
                    <label
                      htmlFor="settings-display-name"
                      className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
                    >
                      Display Name
                    </label>
                    <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                      Stored locally on this device along with your lists and watch history.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <input
                        id="settings-display-name"
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Enter display name"
                        className="h-10 flex-1 rounded-xl border border-black/10 bg-white px-3 text-sm text-gray-900 focus:border-[#0A84FF] focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-[#0A84FF] px-4 text-xs font-bold text-white hover:bg-[#0A84FF]/90"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {settingsTab === 'appearance' && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-black/10 bg-black/[0.04] p-4 dark:border-white/10 dark:bg-white/[0.04]">
                    <p className="text-sm font-semibold">Theme</p>
                    <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                      Switch between pure OLED Dark Glass and clean Daylight Glass.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      {(['dark', 'light'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            updateSettings({ theme: mode });
                            showToast(
                              mode === 'dark'
                                ? 'Switched to OLED Dark theme'
                                : 'Switched to Light theme'
                            );
                          }}
                          className={`rounded-xl border py-2.5 text-xs font-semibold capitalize transition-colors ${
                            settings.theme === mode
                              ? 'border-[#0A84FF] bg-[#0A84FF]/15 text-[#0A84FF] dark:bg-[#0A84FF]/20 dark:text-white'
                              : 'border-black/10 bg-black/[0.04] text-gray-700 hover:bg-black/10 dark:border-white/10 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10'
                          }`}
                        >
                          {mode === 'dark' ? 'OLED Dark' : 'Light Mode'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <ToggleRow
                    label="Compact Grid Cards"
                    description="Show denser anime poster rows on Browse."
                    checked={settings.compactCards}
                    onChange={(compactCards) => updateSettings({ compactCards })}
                  />

                  <ToggleRow
                    label="Full-Page Ambient Colors"
                    description="Extend the blurred anime artwork colors across the entire anime detail page instead of fading to black."
                    checked={settings.fullPageAmbientColors}
                    onChange={(fullPageAmbientColors) => {
                      updateSettings({ fullPageAmbientColors });
                      showToast(
                        fullPageAmbientColors
                          ? 'Full-page ambient colors enabled'
                          : 'Full-page ambient colors disabled'
                      );
                    }}
                  />
                </div>
              )}

              {settingsTab === 'playback' && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-black/10 bg-black/[0.04] p-4 dark:border-white/10 dark:bg-white/[0.04]">
                    <p className="text-sm font-semibold">Default Audio Language</p>
                    <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                      Preferred stream track when launching any episode.
                    </p>
                    <div className="mt-3 flex gap-2">
                      {(['SUB', 'DUB'] as const).map((track) => (
                        <button
                          key={track}
                          type="button"
                          onClick={() => updateSettings({ defaultAudio: track })}
                          className={`flex-1 rounded-xl border py-2 text-xs font-bold transition-colors ${
                            settings.defaultAudio === track
                              ? 'border-[#0A84FF] bg-[#0A84FF]/15 text-[#0A84FF] dark:bg-[#0A84FF]/20 dark:text-white'
                              : 'border-black/10 bg-black/[0.04] text-gray-700 hover:bg-black/10 dark:border-white/10 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10'
                          }`}
                        >
                          {track === 'SUB' ? 'Japanese (Sub)' : 'English (Dub)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <ToggleRow
                    label="Autoplay Next Episode"
                    description="Automatically advance to the next episode when playback ends."
                    checked={settings.autoplayNext}
                    onChange={(autoplayNext) => updateSettings({ autoplayNext })}
                  />
                  <ToggleRow
                    label="Auto-Skip Opening & Ending"
                    description="Display skip intro control when intro timestamps are available."
                    checked={settings.autoSkipIntro}
                    onChange={(autoSkipIntro) => updateSettings({ autoSkipIntro })}
                  />
                  <ToggleRow
                    label="Closed Captions (CC) Enabled"
                    description="Display timed English subtitles in the player by default."
                    checked={settings.subtitlesEnabled}
                    onChange={(subtitlesEnabled) =>
                      updateSettings({ subtitlesEnabled })
                    }
                  />
                </div>
              )}

              {settingsTab === 'preferences' && (
                <div className="space-y-3">
                  {canShowPwaRow && (
                    <div className="flex items-center justify-between gap-4 rounded-2xl border border-black/10 bg-black/[0.04] p-4 dark:border-white/10 dark:bg-white/[0.04]">
                      <div>
                        <p className="text-sm font-semibold">Install App</p>
                        <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                          Install as a standalone app on your device.
                        </p>
                      </div>
                      <PWAInstallButton />
                    </div>
                  )}

                  <ToggleRow
                    label="Safe Mode Filter"
                    description="Exclude mature-rated Ecchi tags from Browse results."
                    checked={settings.matureFilter}
                    onChange={(matureFilter) => updateSettings({ matureFilter })}
                  />
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
