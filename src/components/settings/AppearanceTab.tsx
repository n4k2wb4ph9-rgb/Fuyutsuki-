import { Check } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import {
  ACCENT_COLOR_SWATCHES,
  PALETTE_PRESETS,
  type SoundVolumeMode,
  type ThemePreference,
} from '../../utils/settingsData';
import {
  SettingsRangeSlider,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from './SettingsPrimitives';

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

export function AppearanceTab() {
  const {
    settings,
    updateSettings,
    playUiFeedbackSound,
    showToast,
  } = useAppState();

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-white">
        Appearance
      </h2>

      {/* Accent color — 7-column grid (28 swatches across 4 rows) */}
      <SettingsSection
        title="Accent color"
        description="Your name in comments and Community, and your Fuyutsuki stats. Separate from your site theme."
      >
        <div className="grid grid-cols-7 gap-3 p-4">
          {ACCENT_COLOR_SWATCHES.map((swatch) => {
            const isSelected =
              settings.accentColor.toUpperCase() === swatch.hex.toUpperCase();
            const lightSwatch = isLightHex(swatch.hex);

            return (
              <button
                key={swatch.id}
                type="button"
                aria-label={`${swatch.label} accent color`}
                aria-pressed={isSelected}
                onClick={() => {
                  playUiFeedbackSound();
                  updateSettings({ accentColor: swatch.hex });
                  showToast(`Accent color set to ${swatch.label}`);
                }}
                className={`relative mx-auto flex aspect-square w-full max-w-[44px] items-center justify-center rounded-lg transition-transform hover:scale-105 active:scale-95 ${
                  isSelected
                    ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0A0A0A]'
                    : 'ring-1 ring-white/10'
                }`}
                style={{ backgroundColor: swatch.hex }}
              >
                {isSelected && (
                  <Check
                    className={`h-4 w-4 stroke-[3] ${
                      lightSwatch ? 'text-black' : 'text-white'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </SettingsSection>

      {/* Palette — 3-column mini UI preview grid (all selectable live) */}
      <SettingsSection
        title="Palette"
        description="Choose a color palette applied across Fuyutsuki."
      >
        <div className="grid grid-cols-3 gap-3 p-4">
          {PALETTE_PRESETS.map((palette) => {
            const isSelected = settings.palette === palette.id;
            return (
              <button
                key={palette.id}
                type="button"
                onClick={() => {
                  playUiFeedbackSound();
                  updateSettings({ palette: palette.id });
                  showToast(`Applied ${palette.name} palette`);
                }}
                aria-label={`${palette.name} palette`}
                aria-pressed={isSelected}
                className="group flex flex-col items-center gap-1.5 text-center focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <div
                  className={`relative aspect-[16/10] w-full overflow-hidden rounded-xl p-[4px] transition-transform group-hover:scale-[1.02] group-active:scale-95 ${
                    isSelected
                      ? 'ring-2 ring-white'
                      : 'ring-1 ring-white/10'
                  }`}
                  style={{ background: palette.glowGradient }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-35"
                    style={{
                      background: `radial-gradient(circle at 85% 85%, ${palette.dotColor}66 0%, transparent 65%)`,
                    }}
                  />
                  {/* Mini dark window preview */}
                  <div className="relative flex h-full w-full overflow-hidden rounded-[8px] bg-[#0A0A0A]/95 p-1.5 shadow-inner">
                    <div className="flex w-[22%] flex-col items-center border-r border-white/10 pr-1 pt-0.5">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: palette.dotColor }}
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between pl-1.5 py-0.5">
                      <div className="space-y-0.5">
                        <div className="h-1 w-3/4 rounded-full bg-white/30" />
                        <div className="h-1 w-full rounded-full bg-white/15" />
                      </div>
                      <div className="flex items-center justify-between gap-1 rounded-full bg-white/10 px-1 py-0.5">
                        <div className="h-0.5 w-2/3 rounded-full bg-white/25" />
                        <span
                          className="h-1 w-1 rounded-full"
                          style={{ backgroundColor: palette.dotColor }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    isSelected ? 'font-semibold text-white' : 'text-gray-400'
                  }`}
                >
                  {palette.name}
                </span>
              </button>
            );
          })}
        </div>
      </SettingsSection>

      {/* Theme & Ambient */}
      <SettingsSection title="Theme">
        <SettingsRow
          label="Site theme"
          description="System follows your device appearance."
        >
          <SettingsSelect<ThemePreference>
            label="Site theme"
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

        <SettingsRow
          label="Dynamic artwork colors"
          description="Blend anime artwork colors into Home, detail, and profile backgrounds."
        >
          <SettingsSwitch
            label="Dynamic artwork colors"
            checked={settings.dynamicAmbientColors}
            onChange={(dynamicAmbientColors) =>
              updateSettings({ dynamicAmbientColors })
            }
          />
        </SettingsRow>

        <SettingsRow
          label="Full-page ambient backgrounds"
          description="Extend artwork tint behind the entire page instead of fading to black."
        >
          <SettingsSwitch
            label="Full-page ambient backgrounds"
            checked={settings.fullPageAmbientColors}
            onChange={(fullPageAmbientColors) =>
              updateSettings({ fullPageAmbientColors })
            }
          />
        </SettingsRow>

        <SettingsRangeSlider
          id="ambient-color-intensity"
          label="Artwork color intensity"
          valueLabel={`${settings.ambientColorIntensity}%`}
          value={settings.ambientColorIntensity}
          min={0}
          max={100}
          step={5}
          onChange={(ambientColorIntensity) =>
            updateSettings({ ambientColorIntensity })
          }
        />
      </SettingsSection>

      {/* Sounds */}
      <SettingsSection title="Sounds">
        <SettingsRow
          label="Sound effects"
          description="Subtle feedback sounds when toggling controls."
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
    </div>
  );
}
