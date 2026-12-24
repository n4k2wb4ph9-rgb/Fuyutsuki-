import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { useAppState, type SettingsTab } from '../context/AppStateContext';
import { AccountTab } from './settings/AccountTab';
import { AppearanceTab } from './settings/AppearanceTab';
import { PlaybackTab } from './settings/PlaybackTab';
import { SubtitlesTab } from './settings/SubtitlesTab';
import { NotificationsTab } from './settings/NotificationsTab';
import { PreferencesTab } from './settings/PreferencesTab';

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: 'account', label: 'Account' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'playback', label: 'Playback' },
  { id: 'subtitles', label: 'Subtitles' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'preferences', label: 'Preferences' },
];

interface SearchableSettingEntry {
  tab: SettingsTab;
  tabLabel: string;
  label: string;
  keywords: string;
}

const SEARCHABLE_SETTINGS: SearchableSettingEntry[] = [
  { tab: 'account', tabLabel: 'Account', label: 'Profile & banner', keywords: 'banner avatar name handle username profile' },
  { tab: 'account', tabLabel: 'Account', label: 'Sign-in providers', keywords: 'google apple x sign out login oauth' },
  { tab: 'account', tabLabel: 'Account', label: 'List sync (AniList, MAL)', keywords: 'anilist myanimelist mal sync xml import overwrite' },
  { tab: 'account', tabLabel: 'Account', label: 'Privacy & safety', keywords: 'visibility public friends private blocked muted' },
  { tab: 'account', tabLabel: 'Account', label: 'Security', keywords: 'email password sign out everywhere all sessions' },
  { tab: 'account', tabLabel: 'Account', label: 'Data & account', keywords: 'download json export delete account' },
  { tab: 'appearance', tabLabel: 'Appearance', label: 'Accent color', keywords: 'accent color swatch stats comments' },
  { tab: 'appearance', tabLabel: 'Appearance', label: 'Palette', keywords: 'palette theme glow mono sakura fuyutsuki' },
  { tab: 'appearance', tabLabel: 'Appearance', label: 'Site theme & ambient', keywords: 'dark light system dynamic artwork ambient sound' },
  { tab: 'playback', tabLabel: 'Playback', label: 'Default audio', keywords: 'audio sub dub japanese english' },
  { tab: 'playback', tabLabel: 'Playback', label: 'Preferred server', keywords: 'server provider auto acuanime penguplay anikoto' },
  { tab: 'playback', tabLabel: 'Playback', label: 'Autoplay next episode', keywords: 'autoplay next episode ended' },
  { tab: 'playback', tabLabel: 'Playback', label: 'Auto skip opening & ending', keywords: 'skip opening ending op ed aniskip intro' },
  { tab: 'playback', tabLabel: 'Playback', label: 'Skip length', keywords: 'seek step rewind forward seconds' },
  { tab: 'playback', tabLabel: 'Playback', label: 'Show filler episodes', keywords: 'filler canon skip hide' },
  { tab: 'playback', tabLabel: 'Playback', label: 'Keyboard shortcuts', keywords: 'hotkey keyboard controls space arrow' },
  { tab: 'subtitles', tabLabel: 'Subtitles', label: 'Live subtitle preview', keywords: 'preview white black background captions' },
  { tab: 'subtitles', tabLabel: 'Subtitles', label: 'Font & custom upload', keywords: 'font sans serif mono rounded casual impact upload ttf otf woff' },
  { tab: 'subtitles', tabLabel: 'Subtitles', label: 'Size, weight, italic, spacing', keywords: 'size weight bold italic letter spacing text color' },
  { tab: 'subtitles', tabLabel: 'Subtitles', label: 'Edge & background box', keywords: 'outline glow drop shadow edge color thickness box opacity' },
  { tab: 'subtitles', tabLabel: 'Subtitles', label: 'Height & timing delay', keywords: 'height bottom offset position delay timing sync' },
  { tab: 'notifications', tabLabel: 'Notifications', label: 'New episodes for followed shows', keywords: 'alerts episodes airing followed' },
  { tab: 'notifications', tabLabel: 'Notifications', label: 'Replies, likes, mentions', keywords: 'social comments notifications' },
  { tab: 'notifications', tabLabel: 'Notifications', label: 'App & feature updates', keywords: 'updates announcements release notes' },
  { tab: 'notifications', tabLabel: 'Notifications', label: 'Episode reminder timing', keywords: 'reminder air time 15 min 1 hour' },
  { tab: 'notifications', tabLabel: 'Notifications', label: 'Mark all read / Clear', keywords: 'clear inbox unread dot' },
  { tab: 'preferences', tabLabel: 'Preferences', label: 'Language', keywords: 'language english japanese spanish french' },
  { tab: 'preferences', tabLabel: 'Preferences', label: 'Start page', keywords: 'default home tab start page launch' },
  { tab: 'preferences', tabLabel: 'Preferences', label: 'Hide mature / NSFW content', keywords: 'mature nsfw safe mode ecchi' },
  { tab: 'preferences', tabLabel: 'Preferences', label: 'Autoplay trailers/previews', keywords: 'trailers previews hero clips' },
  { tab: 'preferences', tabLabel: 'Preferences', label: 'Reduce motion / animations', keywords: 'reduce motion accessibility animations' },
  { tab: 'preferences', tabLabel: 'Preferences', label: 'Clear local cache / Reset', keywords: 'clear cache reset defaults device' },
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
  const { playUiFeedbackSound } = useAppState();
  const [searchQuery, setSearchQuery] = useState('');

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return SEARCHABLE_SETTINGS.filter(
      (entry) =>
        entry.label.toLowerCase().includes(q) ||
        entry.tabLabel.toLowerCase().includes(q) ||
        entry.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const hasSearch = searchQuery.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      {/* Top Bar: Crisp Search Input + X Close */}
      <header className="shrink-0 border-b border-white/10 bg-black/95 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-2xl px-4 pt-[max(env(safe-area-inset-top),0.875rem)] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-white/12 bg-[#111111] px-4 focus-within:border-white/35">
              <Search className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search settings"
                aria-label="Search settings"
                className="w-full min-w-0 bg-transparent text-sm text-white placeholder-gray-400 focus:outline-none"
              />
              {hasSearch && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear settings search"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                playUiFeedbackSound();
                onClose();
              }}
              aria-label="Close settings"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-[#111111] text-white transition-colors hover:border-white/25 hover:bg-white/10 active:scale-95"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* 6-Tab Bar */}
          {!hasSearch && (
            <nav
              aria-label="Settings sections"
              role="tablist"
              className="mt-3 flex flex-wrap items-center gap-1.5"
            >
              {SETTINGS_TABS.map(({ id, label }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      playUiFeedbackSound();
                      onTabChange(id);
                    }}
                    className={`relative min-h-[36px] shrink-0 rounded-lg px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors ${
                      active
                        ? 'font-semibold text-white'
                        : 'font-medium text-gray-400 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-tab-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-lg border border-white/15 bg-white/10"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      {/* Scrollable Content Area */}
      <main className="liquid-glass-scrollbar flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-2xl px-4 py-5 pb-[max(env(safe-area-inset-bottom),4rem)]">
          {hasSearch ? (
            <div className="space-y-3">
              <p className="text-xs font-medium text-gray-400">
                {searchResults.length === 0
                  ? 'No matching settings'
                  : `${searchResults.length} matching setting${searchResults.length === 1 ? '' : 's'}`}
              </p>
              {searchResults.length > 0 && (
                <div className="divide-y divide-white/[0.08] overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                  {searchResults.map((entry) => (
                    <button
                      key={`${entry.tab}-${entry.label}`}
                      type="button"
                      onClick={() => {
                        playUiFeedbackSound();
                        setSearchQuery('');
                        onTabChange(entry.tab);
                      }}
                      className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.06]"
                    >
                      <span className="text-sm font-semibold text-white">
                        {entry.label}
                      </span>
                      <span className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-300">
                        {entry.tabLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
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
                {activeTab === 'notifications' && <NotificationsTab />}
                {activeTab === 'preferences' && <PreferencesTab />}
              </motion.div>
            </AnimatePresence>
          )}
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
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 18 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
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
