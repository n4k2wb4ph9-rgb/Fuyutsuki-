import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallButton } from '../PWAInstallButton';
import type {
  ArtworkStylePreference,
  InterfaceLanguage,
  ScoringFormat,
  TitleLanguagePreference,
} from '../../utils/settingsData';
import {
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from './SettingsPrimitives';

export function PreferencesTab() {
  const {
    settings,
    updateSettings,
    resetAllSettings,
    clearAppCache,
    playUiFeedbackSound,
    showToast,
  } = useAppState();
  const { isInstallable, isInstalled, isIOS } = usePWAInstall();
  const canShowPwaRow = !isInstalled && (isInstallable || isIOS);

  const [sponsorModalOpen, setSponsorModalOpen] = useState(false);

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
        Preferences
      </h2>

      {/* Browsing & language */}
      <SettingsSection title="Browsing & language">
        <SettingsRow label="Language" stacked>
          <SettingsSelect<InterfaceLanguage>
            label="Language"
            value={settings.language}
            options={[
              { value: 'en-US', label: 'English (United States)' },
              { value: 'ja-JP', label: '日本語 (Japanese)' },
              { value: 'es-ES', label: 'Español (Spanish)' },
              { value: 'fr-FR', label: 'Français (French)' },
            ]}
            onChange={(language) => {
              updateSettings({ language });
              showToast('Updated language preference');
            }}
          />
        </SettingsRow>

        <SettingsRow
          label="Autoplay hero clips"
          description="Play video previews automatically on the home hero and series info pages."
        >
          <SettingsSwitch
            label="Autoplay hero clips"
            checked={settings.autoplayHeroClips}
            onChange={(autoplayHeroClips) =>
              updateSettings({ autoplayHeroClips })
            }
          />
        </SettingsRow>

        <SettingsRow
          label="Preview & trailer sound"
          description="Play audio on home hero banners, card hover previews, and series info modals."
        >
          <SettingsSwitch
            label="Preview & trailer sound"
            checked={settings.previewTrailerSound}
            onChange={(previewTrailerSound) =>
              updateSettings({ previewTrailerSound })
            }
          />
        </SettingsRow>

        <SettingsRow
          label="Title language"
          description="How anime titles are displayed across cards, lists, and the player."
        >
          <SettingsSelect<TitleLanguagePreference>
            label="Title language"
            value={settings.titleLanguage}
            options={[
              { value: 'english', label: 'English' },
              { value: 'romaji', label: 'Romaji' },
              { value: 'native', label: 'Native' },
            ]}
            onChange={(titleLanguage) => updateSettings({ titleLanguage })}
          />
        </SettingsRow>

        <SettingsRow
          label="Artwork style"
          description="Language preferred for posters, landscapes, and clearlogos."
        >
          <SettingsSelect<ArtworkStylePreference>
            label="Artwork style"
            value={settings.artworkStyle}
            options={[
              { value: 'international', label: 'International' },
              { value: 'japanese', label: 'Japanese' },
              { value: 'textless', label: 'Textless' },
            ]}
            onChange={(artworkStyle) => updateSettings({ artworkStyle })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* Watch list & progress */}
      <SettingsSection title="Watch list & progress">
        <SettingsRow
          label="Auto-track watched episodes"
          description="Automatically add shows to Watching and update your episode progress."
        >
          <SettingsSwitch
            label="Auto-track watched episodes"
            checked={settings.autoTrackWatched}
            onChange={(autoTrackWatched) => updateSettings({ autoTrackWatched })}
          />
        </SettingsRow>

        <SettingsRow
          label="Watched threshold"
          description="How much of an episode counts as completed for your list and history."
        >
          <SettingsSelect<number>
            label="Watched threshold"
            value={settings.watchedThreshold}
            options={[
              { value: 75, label: '75%' },
              { value: 85, label: '85%' },
              { value: 90, label: '90%' },
              { value: 95, label: '95%' },
            ]}
            onChange={(watchedThreshold) => updateSettings({ watchedThreshold })}
          />
        </SettingsRow>

        <SettingsRow
          label="Scoring format"
          description="How ratings are displayed across your lists."
        >
          <SettingsSelect<ScoringFormat>
            label="Scoring format"
            value={settings.scoringFormat}
            options={[
              { value: '10-pt', label: '10-pt' },
              { value: '100-pt', label: '100-pt' },
              { value: '5-star', label: '5-Star' },
              { value: 'smileys', label: 'Smileys' },
            ]}
            onChange={(scoringFormat) => updateSettings({ scoringFormat })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* Notifications */}
      <SettingsSection title="Notifications">
        <SettingsRow
          label="Achievements and levels"
          description="Tell me when I unlock an achievement or reach a new level."
        >
          <SettingsSwitch
            label="Achievements and levels"
            checked={settings.notifyAchievements}
            onChange={(notifyAchievements) =>
              updateSettings({ notifyAchievements })
            }
          />
        </SettingsRow>

        <SettingsRow
          label="Shop drops"
          description="Tell me when a new collection lands in the Shop."
        >
          <SettingsSwitch
            label="Shop drops"
            checked={settings.notifyShopDrops}
            onChange={(notifyShopDrops) => updateSettings({ notifyShopDrops })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* Content & App Install */}
      <SettingsSection title="Content & app">
        <SettingsRow
          label="Safe mode filter"
          description="Exclude mature-rated Ecchi tags from Browse results."
        >
          <SettingsSwitch
            label="Safe mode filter"
            checked={settings.matureFilter}
            onChange={(matureFilter) => updateSettings({ matureFilter })}
          />
        </SettingsRow>

        {canShowPwaRow && (
          <SettingsRow
            label="Install App"
            description="Install Anikura as a standalone app on your device."
          >
            <PWAInstallButton />
          </SettingsRow>
        )}
      </SettingsSection>

      {/* This device */}
      <SettingsSection title="This device">
        <SettingsRow
          label="Clear watch cache"
          description="Clear playback resume timestamps while keeping your saved library."
        >
          <button
            type="button"
            onClick={() => {
              playUiFeedbackSound();
              clearAppCache();
            }}
            className="min-h-[40px] rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            Clear Cache
          </button>
        </SettingsRow>

        <SettingsRow
          label="Reset this device"
          description="Restore default player, subtitle, shortcut and theme settings on this device."
        >
          <button
            type="button"
            onClick={() => {
              playUiFeedbackSound();
              resetAllSettings();
            }}
            className="min-h-[40px] rounded-xl border border-black/15 bg-black/5 px-4 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-red-500/15 hover:text-red-500 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:text-red-400"
          >
            Reset
          </button>
        </SettingsRow>
      </SettingsSection>

      {/* Advertise */}
      <SettingsSection title="Advertise">
        <SettingsRow
          label="Sponsor Anikura"
          description="Put your brand in front of anime fans: title sponsor, banners and pre-rolls."
        >
          <button
            type="button"
            onClick={() => setSponsorModalOpen(true)}
            className="min-h-[40px] whitespace-nowrap rounded-xl border border-black/15 bg-black/5 px-3.5 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            See options
          </button>
        </SettingsRow>
      </SettingsSection>

      {/* Sponsor Modal */}
      {sponsorModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSponsorModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sponsorship options"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#121214] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-pink-400" />
                <h3 className="text-base font-bold">Sponsor Anikura</h3>
              </div>
              <button
                type="button"
                aria-label="Close sponsor options"
                onClick={() => setSponsorModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl border border-white/10 bg-black/40 p-3.5">
                <p className="font-semibold text-white">Title Sponsorship</p>
                <p className="mt-1 text-zinc-400">
                  Featured placement across seasonal premieres and curated anime rows.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 p-3.5">
                <p className="font-semibold text-white">Display & Pre-roll Units</p>
                <p className="mt-1 text-zinc-400">
                  Clean, non-intrusive placements tailored for anime communities.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSponsorModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-white/15 px-3.5 text-xs font-semibold hover:bg-white/10"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setSponsorModalOpen(false);
                  showToast('Sponsorship inquiry link copied');
                }}
                className="min-h-[40px] rounded-xl bg-white px-4 text-xs font-bold text-black hover:bg-zinc-200"
              >
                Request media kit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
