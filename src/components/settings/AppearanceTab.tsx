import { Check, Lock } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import {
  ACCENT_COLOR_SWATCHES,
  PALETTE_PRESETS,
  type SoundVolumeMode,
  type ThemePreference,
} from '../../utils/settingsData';
import { useUsernameFont } from '../../utils/fontLoader';
import {
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from './SettingsPrimitives';

const PROFILE_NAME_FONTS = [
  { value: '', label: 'System default' },
  { value: 'Inter', label: 'Inter' },
  { value: 'Roboto', label: 'Roboto' },
  { value: 'Open Sans', label: 'Open Sans' },
  { value: 'Lato', label: 'Lato' },
  { value: 'Montserrat', label: 'Montserrat' },
  { value: 'Poppins', label: 'Poppins' },
  { value: 'Nunito Sans', label: 'Nunito Sans' },
  { value: 'Playfair Display', label: 'Playfair Display' },
];

export function AppearanceTab() {
  const {
    settings,
    userProfile,
    updateSettings,
    updateUserProfile,
    playUiFeedbackSound,
    showToast,
  } = useAppState();
  const { fontStack } = useUsernameFont(userProfile.usernameFont);

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
        Appearance
      </h2>

      {/* Theme */}
      <SettingsSection title="Appearance">
        <SettingsRow
          label="Theme"
          description="System follows your device."
        >
          <SettingsSelect<ThemePreference>
            label="Theme"
            value={settings.theme}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
              { value: 'system', label: 'System' },
            ]}
            onChange={(theme) => {
              updateSettings({ theme });
              showToast(
                theme === 'system'
                  ? 'Theme follows system appearance'
                  : `Switched to ${theme === 'dark' ? 'Dark' : 'Light'} theme`
              );
            }}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Profile">
        <SettingsRow
          label="Name font"
          description="Choose the font used for your name on your profile."
        >
          <SettingsSelect
            label="Profile name font"
            value={userProfile.usernameFont || ''}
            options={PROFILE_NAME_FONTS}
            onChange={(usernameFont) => {
              updateUserProfile({ usernameFont });
              showToast(
                usernameFont
                  ? `Profile name font set to ${usernameFont}`
                  : 'Profile name font reset'
              );
            }}
          />
        </SettingsRow>
        <div className="px-4 pb-4">
          <p
            className="rounded-xl border border-black/10 bg-black/[0.04] px-4 py-3 text-lg font-bold text-gray-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            style={{ fontFamily: fontStack }}
          >
            Your Profile Name
          </p>
        </div>
      </SettingsSection>

      {/* Sounds */}
      <SettingsSection title="Sounds">
        <SettingsRow
          label="Sound effects"
          description="Small sounds when you send, react, save or toggle something."
        >
          <SettingsSwitch
            label="Sound effects"
            checked={settings.soundEffects}
            onChange={(soundEffects) => updateSettings({ soundEffects })}
          />
        </SettingsRow>

        <SettingsRow label="Volume">
          <SettingsSelect<SoundVolumeMode>
            label="Sound volume"
            value={settings.soundVolume}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'quiet', label: 'Quiet' },
              { value: 'off', label: 'Off' },
            ]}
            onChange={(soundVolume) => updateSettings({ soundVolume })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* Palette Grid */}
      <SettingsSection
        title="Palette"
        footer="A color look on top of Light or Dark. Locked ones are in the Store."
      >
        <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-4">
          {PALETTE_PRESETS.map((palette) => {
            const isSelected = settings.palette === palette.id;
            return (
              <button
                key={palette.id}
                type="button"
                onClick={() => {
                  playUiFeedbackSound();
                  if (palette.locked) {
                    showToast(`${palette.name} palette is unlocked in the Store`);
                    return;
                  }
                  updateSettings({ palette: palette.id });
                  showToast(`Applied ${palette.name} palette`);
                }}
                aria-label={`${palette.name} palette${palette.locked ? ' (locked in Store)' : ''}`}
                aria-pressed={isSelected}
                className="group flex flex-col items-center gap-2 text-center focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <div
                  className={`relative aspect-[16/10] w-full overflow-hidden rounded-2xl p-[5px] transition-transform group-hover:scale-[1.02] group-active:scale-95 ${
                    isSelected
                      ? 'ring-2 ring-gray-900 dark:ring-white'
                      : 'ring-1 ring-black/10 dark:ring-white/15'
                  }`}
                  style={{ background: palette.glowGradient }}
                >
                  {/* Subtle ambient glow bleed behind mini UI */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-35"
                    style={{
                      background: `radial-gradient(circle at 85% 85%, ${palette.dotColor}55 0%, transparent 62%)`,
                    }}
                  />
                  {/* Inner Dark Mini UI Preview matching screenshots */}
                  <div className="relative flex h-full w-full overflow-hidden rounded-[11px] bg-[#121215]/95 p-2 shadow-inner">
                    {/* Left Mini Sidebar */}
                    <div className="flex w-[22%] flex-col items-center border-r border-white/10 pr-1.5 pt-1">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: palette.dotColor }}
                      />
                    </div>
                    {/* Right Mini Card Content */}
                    <div className="flex flex-1 flex-col justify-between pl-2 py-1">
                      <div className="space-y-1">
                        <div className="h-1.5 w-3/4 rounded-full bg-white/25" />
                        <div className="h-1.5 w-full rounded-full bg-white/15" />
                        <div className="h-1.5 w-2/3 rounded-full bg-white/15" />
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-full bg-white/8 px-1.5 py-0.5">
                        <div className="h-1 w-2/3 rounded-full bg-white/20" />
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: palette.dotColor }}
                        />
                      </div>
                    </div>
                  </div>

                  {palette.locked && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-lg border border-white/20 bg-black/75 text-white backdrop-blur-sm"
                    >
                      <Lock className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <span
                  className={`text-xs font-medium ${
                    isSelected
                      ? 'font-semibold text-gray-900 dark:text-white'
                      : 'text-gray-600 dark:text-zinc-300'
                  }`}
                >
                  {palette.name}
                </span>
              </button>
            );
          })}
        </div>
      </SettingsSection>

      {/* Accent colour Grid */}
      <SettingsSection
        title="Accent colour"
        footer="Your name in comments and Community, and your My Anikura stats. Separate from your site theme."
      >
        <div className="grid grid-cols-7 gap-3 p-4 sm:gap-4">
          {ACCENT_COLOR_SWATCHES.map((swatch) => {
            const isSelected =
              settings.accentColor.toUpperCase() === swatch.hex.toUpperCase();
            return (
              <button
                key={swatch.id}
                type="button"
                aria-label={`${swatch.label} accent colour${swatch.locked ? ' (locked in Store)' : ''}`}
                aria-pressed={isSelected}
                onClick={() => {
                  playUiFeedbackSound();
                  if (swatch.locked) {
                    showToast(`${swatch.label} accent is unlocked in the Store`);
                    return;
                  }
                  updateSettings({ accentColor: swatch.hex });
                  showToast(`Accent colour set to ${swatch.label}`);
                }}
                className={`relative mx-auto flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95 sm:h-11 sm:w-11 ${
                  isSelected
                    ? 'ring-2 ring-gray-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-[#121214]'
                    : 'ring-1 ring-black/15 dark:ring-white/15'
                }`}
                style={{ backgroundColor: swatch.hex }}
              >
                {isSelected && (
                  <Check
                    className={`h-4 w-4 stroke-[2.8] ${
                      swatch.hex === '#FFFFFF' || swatch.hex === '#E5E7EB' || swatch.hex === '#F9A8D4'
                        ? 'text-black'
                        : 'text-white'
                    }`}
                  />
                )}
                {!isSelected && swatch.locked && (
                  <Lock className="h-3.5 w-3.5 text-black/75" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </SettingsSection>
    </div>
  );
}
