import { useState } from 'react';
import { Keyboard, X } from 'lucide-react';
import { useAppState, type SettingsTab } from '../../context/AppStateContext';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  type KeyboardShortcutsMap,
  type StreamServerPreference,
} from '../../utils/settingsData';
import {
  SettingsActionButton,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from './SettingsPrimitives';

const SERVER_OPTIONS: Array<{ value: StreamServerPreference; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'acuanime', label: 'AcuAnime' },
  { value: 'stremio', label: 'PenguPlay' },
  { value: 'anikoto', label: 'AniKoto' },
  { value: 'animee', label: 'Animee' },
  { value: 'torrentio', label: 'Torrentio' },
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

  const handleSaveShortcuts = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ keyboardShortcuts: draftShortcuts });
    setShortcutsModalOpen(false);
    showToast('Saved keyboard shortcuts');
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-white">
        Playback
      </h2>

      {/* Stream & audio */}
      <SettingsSection title="Stream & audio">
        <SettingsRow
          label="Default audio"
          description="Which version plays first. Western titles always play in English."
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
          label="Preferred server"
          description="Tried first. If it's down, we pick another."
          stacked
        >
          <SettingsSelect<StreamServerPreference>
            label="Preferred server"
            value={
              settings.defaultAudio === 'DUB'
                ? settings.preferredServerDub
                : settings.preferredServerSub
            }
            options={SERVER_OPTIONS}
            onChange={(server) => {
              updateSettings({
                preferredServerSub: server,
                preferredServerDub: server,
              });
              const label =
                SERVER_OPTIONS.find((opt) => opt.value === server)?.label ?? server;
              showToast(`Preferred server set to ${label}`);
            }}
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
          description="Jump past opening and ending sequences when skip markers exist."
        >
          <SettingsSwitch
            label="Auto skip opening & ending"
            checked={settings.autoSkipIntro}
            onChange={(autoSkipIntro) => updateSettings({ autoSkipIntro })}
          />
        </SettingsRow>

        <SettingsRow
          label="Skip length"
          description="How far rewind, forward, and arrow keys jump. Double-tap always jumps 10 seconds."
          stacked
        >
          <SettingsSelect<number>
            label="Skip length"
            value={settings.seekStepSeconds}
            options={[
              { value: 5, label: '5 seconds' },
              { value: 10, label: '10 seconds' },
              { value: 15, label: '15 seconds' },
              { value: 30, label: '30 seconds' },
            ]}
            onChange={(seekStepSeconds) => {
              updateSettings({ seekStepSeconds });
              showToast(`Skip length set to ${seekStepSeconds}s`);
            }}
          />
        </SettingsRow>

        <SettingsRow
          label="Show filler episodes"
          description="When off, filler episodes are hidden and autoplay skips them."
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

      {/* Subtitles quick link */}
      <SettingsSection title="Subtitles">
        <SettingsRow
          label="Subtitle style"
          description="Customize fonts, colors, edges, box opacity, position, and timing."
        >
          <SettingsActionButton
            onClick={() => {
              playUiFeedbackSound();
              onSwitchTab('subtitles');
            }}
          >
            Customize
          </SettingsActionButton>
        </SettingsRow>
      </SettingsSection>

      {/* Keyboard shortcuts */}
      <SettingsSection title="Controls">
        <SettingsRow
          label="Keyboard shortcuts"
          description="Customize player hotkeys."
        >
          <SettingsActionButton
            onClick={() => {
              setDraftShortcuts(settings.keyboardShortcuts);
              setShortcutsModalOpen(true);
            }}
          >
            Customize
          </SettingsActionButton>
        </SettingsRow>
      </SettingsSection>

      {shortcutsModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShortcutsModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Customize keyboard shortcuts"
            onSubmit={handleSaveShortcuts}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-gray-300" />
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
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111111] px-3 py-2"
                >
                  <label
                    htmlFor={`shortcut-${key}`}
                    className="text-xs font-medium text-gray-300"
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
                    className="h-8 w-28 rounded-lg border border-white/12 bg-black px-2.5 text-center font-mono text-xs text-white focus:border-white/35 focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setDraftShortcuts({ ...DEFAULT_KEYBOARD_SHORTCUTS })}
                className="min-h-[38px] rounded-lg px-3 text-xs font-semibold text-gray-400 hover:text-white"
              >
                Reset defaults
              </button>
              <div className="flex gap-2">
                <SettingsActionButton onClick={() => setShortcutsModalOpen(false)}>
                  Cancel
                </SettingsActionButton>
                <button
                  type="submit"
                  className="min-h-[38px] rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-gray-200"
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
