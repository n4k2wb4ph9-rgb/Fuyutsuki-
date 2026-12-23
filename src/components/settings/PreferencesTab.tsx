import { useAppState } from '../../context/AppStateContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallButton } from '../PWAInstallButton';
import type {
  ArtworkStylePreference,
  InterfaceLanguage,
  ScoringFormat,
  StartPageOption,
  TitleLanguagePreference,
} from '../../utils/settingsData';
import {
  SettingsActionButton,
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

  const handleClearLocalCache = () => {
    playUiFeedbackSound();
    try {
      const keepPrefixes = [
        'fuyutsuki_auth_token',
        'appletv_anime_library',
        'appletv_anime_watched',
        'appletv_anime_profile',
        'appletv_anime_settings',
        'fuyutsuki_read_notifications',
        'fuyutsuki_blocked_accounts',
        'fuyutsuki_muted_accounts',
      ];
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (key.includes('cache') || key.includes('metadata') || key.includes('artwork')) {
          if (!keepPrefixes.some((prefix) => key.startsWith(prefix))) {
            keysToRemove.push(key);
          }
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    clearAppCache();
    showToast('Cleared local caches safely');
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-white">
        Preferences
      </h2>

      {/* General */}
      <SettingsSection title="General">
        <SettingsRow label="Language" stacked>
          <SettingsSelect<InterfaceLanguage>
            label="Language"
            value={settings.language}
            options={[
              { value: 'en-US', label: 'English' },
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
          label="Default Home tab / Start page"
          description="Choose which page opens when launching Fuyutsuki."
          stacked
        >
          <SettingsSelect<StartPageOption>
            label="Start page"
            value={settings.startPage}
            options={[
              { value: '/', label: 'Home' },
              { value: '/discover', label: 'Discover' },
              { value: '/schedule', label: 'Schedule' },
              { value: '/my', label: 'My Fuyutsuki' },
            ]}
            onChange={(startPage) => updateSettings({ startPage })}
          />
        </SettingsRow>

        <SettingsRow
          label="Hide mature / NSFW content"
          description="Exclude mature-rated series from Browse and search results."
        >
          <SettingsSwitch
            label="Hide mature / NSFW content"
            checked={settings.matureFilter}
            onChange={(matureFilter) => updateSettings({ matureFilter })}
          />
        </SettingsRow>

        <SettingsRow
          label="Autoplay trailers/previews"
          description="Play video previews automatically on hero banners and detail pages."
        >
          <SettingsSwitch
            label="Autoplay trailers/previews"
            checked={settings.autoplayHeroClips}
            onChange={(autoplayHeroClips) =>
              updateSettings({ autoplayHeroClips })
            }
          />
        </SettingsRow>

        <SettingsRow
          label="Reduce motion / animations"
          description="Minimize transitions and motion effects across Fuyutsuki."
        >
          <SettingsSwitch
            label="Reduce motion / animations"
            checked={settings.reduceMotion}
            onChange={(reduceMotion) => updateSettings({ reduceMotion })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* Catalog & Artwork */}
      <SettingsSection title="Titles & artwork">
        <SettingsRow
          label="Title language"
          description="How anime titles appear across cards, lists, and the player."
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
          description="Preferred style for posters, landscapes, and logos."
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

        <SettingsRow
          label="Preview & trailer sound"
          description="Allow audio on hero clips and card hover previews."
        >
          <SettingsSwitch
            label="Preview & trailer sound"
            checked={settings.previewTrailerSound}
            onChange={(previewTrailerSound) =>
              updateSettings({ previewTrailerSound })
            }
          />
        </SettingsRow>
      </SettingsSection>

      {/* Watch list & progress */}
      <SettingsSection title="Watch list & progress">
        <SettingsRow
          label="Auto-track watched episodes"
          description="Automatically add shows to Watching and update progress."
        >
          <SettingsSwitch
            label="Auto-track watched episodes"
            checked={settings.autoTrackWatched}
            onChange={(autoTrackWatched) => updateSettings({ autoTrackWatched })}
          />
        </SettingsRow>

        <SettingsRow
          label="Watched threshold"
          description="Percentage required to mark an episode complete."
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

      {/* Device & cache */}
      <SettingsSection title="This device">
        {canShowPwaRow && (
          <SettingsRow
            label="Install App"
            description="Install Fuyutsuki as a standalone app on your device."
          >
            <PWAInstallButton />
          </SettingsRow>
        )}

        <SettingsRow
          label="Clear local cache"
          description="Safely clear non-auth metadata and playback caches without signing out."
        >
          <SettingsActionButton onClick={handleClearLocalCache}>
            Clear cache
          </SettingsActionButton>
        </SettingsRow>

        <SettingsRow
          label="Reset settings"
          description="Restore default appearance, playback, subtitle, and preference settings."
        >
          <SettingsActionButton
            variant="destructive"
            onClick={() => {
              playUiFeedbackSound();
              resetAllSettings();
            }}
          >
            Reset
          </SettingsActionButton>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
