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
import { PWAInstallButton } from './PWAInstallButton';

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof UserCircle2 }> = [
  { id: 'account', label: 'Account', icon: UserCircle2 },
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
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="mt-0.5 text-xs text-gray-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-[#0A84FF]' : 'bg-white/20'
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
    signInUser,
    signOutUser,
    showToast,
  } = useAppState();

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
            className="liquid-glass-surface flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl text-white shadow-2xl md:h-[520px] md:flex-row"
          >
            {/* Left Settings Sidebar */}
            <div className="border-b border-white/10 p-4 md:w-56 md:shrink-0 md:border-r md:border-b-0">
              <div className="relative mb-3">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-gray-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Search"
                  aria-label="Search settings tabs"
                  className="h-9 w-full rounded-xl border border-white/10 bg-white/5 pr-3 pl-8 text-xs font-medium placeholder-gray-400 focus:border-[#0A84FF] focus:outline-none"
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
                          ? 'bg-white/12 font-semibold text-white'
                          : 'text-gray-400 hover:bg-white/6 hover:text-white'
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
                  {settingsTab}
                </h2>
                <button
                  type="button"
                  onClick={closeSettings}
                  aria-label="Close settings"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-gray-300 transition-colors hover:bg-white/20 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {settingsTab === 'account' && (
                <div className="space-y-4">
                  <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-sm font-semibold">
                        {userProfile.signedIn
                          ? `Signed in as ${userProfile.name}`
                          : "You're not signed in"}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-400">
                        {userProfile.signedIn
                          ? `@${userProfile.handle} · ${userProfile.tier} Membership`
                          : 'Sign in to sync your lists, watch history, and forum threads.'}
                      </p>
                    </div>
                    {userProfile.signedIn ? (
                      <button
                        type="button"
                        onClick={signOutUser}
                        className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/20"
                      >
                        Sign out
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => signInUser(nameInput || 'GG')}
                        className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-black hover:bg-gray-200"
                      >
                        Sign in
                      </button>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      signInUser(nameInput);
                    }}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                  >
                    <label
                      htmlFor="settings-display-name"
                      className="block text-xs font-semibold text-gray-300"
                    >
                      Display Name
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        id="settings-display-name"
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Enter username"
                        className="h-10 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-white focus:border-[#0A84FF] focus:outline-none"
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
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <p className="text-sm font-semibold">Theme</p>
                    <p className="mt-0.5 text-xs text-gray-400">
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
                              ? 'border-[#0A84FF] bg-[#0A84FF]/20 text-white'
                              : 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10'
                          }`}
                        >
                          {mode === 'dark' ? 'OLED Dark' : 'Light Mode'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <ToggleRow
                    label="Compact Grid Cards"
                    description="Show denser anime poster rows on Browse and Library screens."
                    checked={settings.compactCards}
                    onChange={(compactCards) => updateSettings({ compactCards })}
                  />
                </div>
              )}

              {settingsTab === 'playback' && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <p className="text-sm font-semibold">Default Audio Language</p>
                    <p className="mt-0.5 text-xs text-gray-400">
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
                              ? 'border-[#0A84FF] bg-[#0A84FF]/20 text-white'
                              : 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10'
                          }`}
                        >
                          {track === 'SUB' ? 'Japanese (Sub)' : 'English (Dub)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <ToggleRow
                    label="Autoplay Next Episode"
                    description="Automatically queue the next episode when playback reaches the end."
                    checked={settings.autoplayNext}
                    onChange={(autoplayNext) => updateSettings({ autoplayNext })}
                  />
                  <ToggleRow
                    label="Auto-Skip Opening & Ending"
                    description="Automatically offer or trigger intro skip during episodes."
                    checked={settings.autoSkipIntro}
                    onChange={(autoSkipIntro) => updateSettings({ autoSkipIntro })}
                  />
                  <ToggleRow
                    label="Closed Captions (CC) Enabled"
                    description="Display timed subtitles in the player by default."
                    checked={settings.subtitlesEnabled}
                    onChange={(subtitlesEnabled) =>
                      updateSettings({ subtitlesEnabled })
                    }
                  />
                </div>
              )}

              {settingsTab === 'preferences' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <div>
                      <p className="text-sm font-semibold">Install Anikura PWA</p>
                      <p className="mt-0.5 text-xs text-gray-400">
                        Install as a standalone native app on your device for offline support.
                      </p>
                    </div>
                    <PWAInstallButton />
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <label
                      htmlFor="default-landing-select"
                      className="block text-sm font-semibold"
                    >
                      Default Landing Route
                    </label>
                    <select
                      id="default-landing-select"
                      value={settings.defaultLanding}
                      onChange={(e) =>
                        updateSettings({
                          defaultLanding: e.target.value as
                            | '/'
                            | '/discover'
                            | '/browse'
                            | '/schedule',
                        })
                      }
                      className="mt-2 h-10 w-full rounded-xl border border-white/10 bg-black/50 px-3 text-sm text-white focus:border-[#0A84FF] focus:outline-none"
                    >
                      <option value="/">Home Showcase</option>
                      <option value="/discover">Discover Feed</option>
                      <option value="/browse">Browse Catalog</option>
                      <option value="/schedule">Airing Schedule</option>
                    </select>
                  </div>

                  <ToggleRow
                    label="Blur Episode & Review Spoilers"
                    description="Hide ||spoiler|| blocks in comments and reviews until clicked."
                    checked={settings.blurSpoilers}
                    onChange={(blurSpoilers) => updateSettings({ blurSpoilers })}
                  />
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
