import { useState } from 'react';
import { ChevronRight, Keyboard, X } from 'lucide-react';
import { useAppState, type SettingsTab } from '../../context/AppStateContext';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  type Anime4KMode,
  type KeyboardShortcutsMap,
  type StreamServerPreference,
} from '../../utils/settingsData';
import {
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from './SettingsPrimitives';

const SERVER_OPTIONS: Array<{ value: StreamServerPreference; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'anikoto', label: 'Anikoto' },
  { value: 'animee', label: 'Animee' },
  { value: 'acuanime', label: 'AcuAnime' },
  { value: 'stremio', label: 'PenguPlay' },
  { value: 'torrentio', label: 'Torrentio' },
  { value: 'fallback', label: 'Fallback HLS' },
];

const SHORTCUT_FIELDS: Array<{
  key: keyof KeyboardShortcutsMap;
  label: string;
}> = [
  { key: 'playPause', label: 'Play / Pause' },
  { key: 'seekBack', label: 'Rewind' },
  { key: 'seekForward', label: 'Fast Forward' },
  { key: 'fullscreen', label: 'Toggle Fullscreen' },
  { key: 'mute', label: 'Mute Audio' },
  { key: 'subtitlesToggle', label: 'Toggle Captions' },
  { key: 'subDelayMinus', label: 'Subtitle Delay -0.5s' },
  { key: 'subDelayPlus', label: 'Subtitle Delay +0.5s' },
  { key: 'nextEpisode', label: 'Next Episode' },
];

export function PlaybackTab({
  onSwitchTab,
}: {
  onSwitchTab: (tab: SettingsTab) => void;
}) {
  const { settings, updateSettings, playUiFeedbackSound, showToast } = useAppState();
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [draftShortcuts, setDraftShortcuts] = useState<KeyboardShortcutsMap>(
    settings.keyboardShortcuts
  );

  const openShortcuts = () => {
    setDraftShortcuts(settings.keyboardShortcuts);
    setShortcutsModalOpen(true);
  };

  const handleSaveShortcuts = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ keyboardShortcuts: draftShortcuts });
    setShortcutsModalOpen(false);
    showToast('Saved keyboard shortcuts');
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
        Playback
      </h2>

      {/* Stream & audio */}
      <SettingsSection title="Stream & audio">
        <SettingsRow
          label="Default audio"
          description="Preferred track for anime (Western titles play in English)."
          stacked
        >
          <SettingsSelect<'SUB' | 'DUB'>
            label="Default audio"
            value={settings.defaultAudio}
            options={[
              { value: 'SUB', label: 'Japanese (Sub)' },
              { value: 'DUB', label: 'English (Dub)' },
            ]}
            onChange={(defaultAudio) => {
              updateSettings({ defaultAudio });
              showToast(
                defaultAudio === 'SUB'
                  ? 'Default audio set to Japanese (Sub)'
                  : 'Default audio set to English (Dub)'
              );
            }}
          />
        </SettingsRow>

        <SettingsRow
          label="Preferred server (Sub)"
          description="Sticky server for Japanese audio; falls back to Auto if unavailable."
        >
          <SettingsSelect<StreamServerPreference>
            label="Preferred server (Sub)"
            value={settings.preferredServerSub}
            options={SERVER_OPTIONS}
            onChange={(preferredServerSub) =>
              updateSettings({ preferredServerSub })
            }
          />
        </SettingsRow>

        <SettingsRow
          label="Preferred server (Dub)"
          description="Sticky server for English audio; falls back to Auto if unavailable."
        >
          <SettingsSelect<StreamServerPreference>
            label="Preferred server (Dub)"
            value={settings.preferredServerDub}
            options={SERVER_OPTIONS}
            onChange={(preferredServerDub) =>
              updateSettings({ preferredServerDub })
            }
          />
        </SettingsRow>

        <SettingsRow
          label="Volume boost"
          description="Amplify quiet audio tracks above 100%."
        >
          <SettingsSelect<number>
            label="Volume boost"
            value={settings.volumeBoost}
            options={[
              { value: 100, label: '100%' },
              { value: 125, label: '125%' },
              { value: 150, label: '150%' },
              { value: 175, label: '175%' },
              { value: 200, label: '200%' },
            ]}
            onChange={(volumeBoost) => updateSettings({ volumeBoost })}
          />
        </SettingsRow>

        <SettingsRow
          label="Anime4K upscale"
          description="Disabled on this device for stability. Use desktop for Anime4K."
        >
          <SettingsSelect<Anime4KMode>
            label="Anime4K upscale"
            value={settings.anime4kUpscale}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'mode-a', label: 'Mode A (Fast)' },
              { value: 'mode-b', label: 'Mode B (HQ)' },
            ]}
            onChange={(anime4kUpscale) => updateSettings({ anime4kUpscale })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* Episode behavior */}
      <SettingsSection title="Episode behavior">
        <SettingsRow
          label="Autoplay next episode"
          description="Automatically start the next episode when the current one finishes."
        >
          <SettingsSwitch
            label="Autoplay next episode"
            checked={settings.autoplayNext}
            onChange={(autoplayNext) => updateSettings({ autoplayNext })}
          />
        </SettingsRow>

        <SettingsRow
          label="Auto skip opening & ending"
          description="Jump past opening and ending sequences automatically when marked."
        >
          <SettingsSwitch
            label="Auto skip opening & ending"
            checked={settings.autoSkipIntro}
            onChange={(autoSkipIntro) => updateSettings({ autoSkipIntro })}
          />
        </SettingsRow>

        <SettingsRow
          label="Seek step"
          description={`How far rewind/forward jumps for buttons and keyboard seek. Double-tap jumps ${settings.seekStepSeconds * 2} seconds.`}
        >
          <SettingsSelect<number>
            label="Seek step"
            value={settings.seekStepSeconds}
            options={[
              { value: 5, label: '5 seconds' },
              { value: 10, label: '10 seconds' },
              { value: 15, label: '15 seconds' },
              { value: 30, label: '30 seconds' },
            ]}
            onChange={(seekStepSeconds) => updateSettings({ seekStepSeconds })}
          />
        </SettingsRow>

        <SettingsRow
          label="Show filler episodes"
          description="When off, non-canon filler episodes are hidden in lists and skipped on autoplay."
        >
          <SettingsSwitch
            label="Show filler episodes"
            checked={settings.showFillerEpisodes}
            onChange={(showFillerEpisodes) =>
              updateSettings({ showFillerEpisodes })
            }
          />
        </SettingsRow>
      </SettingsSection>

      {/* Subtitles Link Card */}
      <SettingsSection title="Subtitles">
        <SettingsRow
          label="Subtitle style"
          description="Font, size, colours, edges and position, with a live preview."
        >
          <button
            type="button"
            onClick={() => {
              playUiFeedbackSound();
              onSwitchTab('subtitles');
            }}
            className="min-h-[40px] rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            Customize
          </button>
        </SettingsRow>
      </SettingsSection>

      {/* Keyboard shortcuts */}
      <SettingsSection>
        <SettingsRow
          label="Keyboard shortcuts"
          description="Customize player and navigation hotkeys."
        >
          <button
            type="button"
            onClick={openShortcuts}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            <span>Customize</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </SettingsRow>
      </SettingsSection>

      {/* Keyboard Shortcuts Modal */}
      {shortcutsModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShortcutsModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Customize keyboard shortcuts"
            onSubmit={handleSaveShortcuts}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#121214] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-pink-400" />
                <h3 className="text-base font-bold">Keyboard shortcuts</h3>
              </div>
              <button
                type="button"
                aria-label="Close keyboard shortcuts"
                onClick={() => setShortcutsModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {SHORTCUT_FIELDS.map(({ key, label }) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/35 px-3 py-2"
                >
                  <label
                    htmlFor={`shortcut-${key}`}
                    className="text-xs font-medium text-zinc-200"
                  >
                    {label}
                  </label>
                  <input
                    id={`shortcut-${key}`}
                    type="text"
                    value={draftShortcuts[key]}
                    onChange={(e) =>
                      setDraftShortcuts((prev) => ({
                        ...prev,
                        [key]: e.target.value,
                      }))
                    }
                    className="h-8 w-28 rounded-lg border border-white/15 bg-zinc-900 px-2.5 text-center font-mono text-xs text-white focus:border-[#0A84FF] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setDraftShortcuts({ ...DEFAULT_KEYBOARD_SHORTCUTS })}
                className="min-h-[40px] rounded-xl px-3 text-xs font-semibold text-zinc-400 hover:text-white"
              >
                Reset defaults
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShortcutsModalOpen(false)}
                  className="min-h-[40px] rounded-xl border border-white/15 px-3.5 text-xs font-semibold hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200"
                >
                  Save
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
