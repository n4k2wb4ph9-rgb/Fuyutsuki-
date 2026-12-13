import { useState } from 'react';
import { Check, Lock } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import {
  ACCENT_COLOR_SWATCHES,
  PALETTE_PRESETS,
  SUBTITLE_FONTS,
  type ProfileNameFontId,
  type SoundVolumeMode,
  type ThemePreference,
} from '../../utils/settingsData';
import { useUsernameFont } from '../../utils/fontLoader';
import {
  SettingsRangeSlider,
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
  { value: 'Abril Fatface', label: 'Abril Fatface' },
  { value: 'Alegreya', label: 'Alegreya' },
  { value: 'Alfa Slab One', label: 'Alfa Slab One' },
  { value: 'Amatic SC', label: 'Amatic SC' },
  { value: 'Anton', label: 'Anton' },
  { value: 'Archivo', label: 'Archivo' },
  { value: 'Archivo Black', label: 'Archivo Black' },
  { value: 'Arimo', label: 'Arimo' },
  { value: 'Arvo', label: 'Arvo' },
  { value: 'Asap', label: 'Asap' },
  { value: 'Barlow', label: 'Barlow' },
  { value: 'Barlow Condensed', label: 'Barlow Condensed' },
  { value: 'Bebas Neue', label: 'Bebas Neue' },
  { value: 'Bitter', label: 'Bitter' },
  { value: 'Bodoni Moda', label: 'Bodoni Moda' },
  { value: 'Bree Serif', label: 'Bree Serif' },
  { value: 'Cabin', label: 'Cabin' },
  { value: 'Cairo', label: 'Cairo' },
  { value: 'Cardo', label: 'Cardo' },
  { value: 'Catamaran', label: 'Catamaran' },
  { value: 'Caveat', label: 'Caveat' },
  { value: 'Chakra Petch', label: 'Chakra Petch' },
  { value: 'Cinzel', label: 'Cinzel' },
  { value: 'Comfortaa', label: 'Comfortaa' },
  { value: 'Cormorant Garamond', label: 'Cormorant Garamond' },
  { value: 'Crimson Text', label: 'Crimson Text' },
  { value: 'Dancing Script', label: 'Dancing Script' },
  { value: 'DM Mono', label: 'DM Mono' },
  { value: 'DM Sans', label: 'DM Sans' },
  { value: 'DM Serif Display', label: 'DM Serif Display' },
  { value: 'Dosis', label: 'Dosis' },
  { value: 'EB Garamond', label: 'EB Garamond' },
  { value: 'Exo 2', label: 'Exo 2' },
  { value: 'Figtree', label: 'Figtree' },
  { value: 'Fira Code', label: 'Fira Code' },
  { value: 'Fira Sans', label: 'Fira Sans' },
  { value: 'Fjalla One', label: 'Fjalla One' },
  { value: 'Great Vibes', label: 'Great Vibes' },
  { value: 'Heebo', label: 'Heebo' },
  { value: 'Hind', label: 'Hind' },
  { value: 'IBM Plex Mono', label: 'IBM Plex Mono' },
  { value: 'IBM Plex Sans', label: 'IBM Plex Sans' },
  { value: 'IBM Plex Serif', label: 'IBM Plex Serif' },
  { value: 'Inconsolata', label: 'Inconsolata' },
  { value: 'Josefin Sans', label: 'Josefin Sans' },
  { value: 'Jost', label: 'Jost' },
  { value: 'Karla', label: 'Karla' },
  { value: 'Lobster', label: 'Lobster' },
  { value: 'Lora', label: 'Lora' },
  { value: 'Manrope', label: 'Manrope' },
  { value: 'Merriweather', label: 'Merriweather' },
  { value: 'Merriweather Sans', label: 'Merriweather Sans' },
  { value: 'M PLUS Rounded 1c', label: 'M PLUS Rounded 1c' },
  { value: 'Mulish', label: 'Mulish' },
  { value: 'Nanum Gothic', label: 'Nanum Gothic' },
  { value: 'Newsreader', label: 'Newsreader' },
  { value: 'Noto Sans', label: 'Noto Sans' },
  { value: 'Noto Sans JP', label: 'Noto Sans JP' },
  { value: 'Noto Serif', label: 'Noto Serif' },
  { value: 'Nunito', label: 'Nunito' },
  { value: 'Orbitron', label: 'Orbitron' },
  { value: 'Oswald', label: 'Oswald' },
  { value: 'Outfit', label: 'Outfit' },
  { value: 'Pacifico', label: 'Pacifico' },
  { value: 'Permanent Marker', label: 'Permanent Marker' },
  { value: 'Philosopher', label: 'Philosopher' },
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans' },
  { value: 'PT Sans', label: 'PT Sans' },
  { value: 'PT Serif', label: 'PT Serif' },
  { value: 'Quicksand', label: 'Quicksand' },
  { value: 'Rajdhani', label: 'Rajdhani' },
  { value: 'Raleway', label: 'Raleway' },
  { value: 'Red Hat Display', label: 'Red Hat Display' },
  { value: 'Righteous', label: 'Righteous' },
  { value: 'Roboto Condensed', label: 'Roboto Condensed' },
  { value: 'Roboto Mono', label: 'Roboto Mono' },
  { value: 'Roboto Slab', label: 'Roboto Slab' },
  { value: 'Rock Salt', label: 'Rock Salt' },
  { value: 'Rubik', label: 'Rubik' },
  { value: 'Russo One', label: 'Russo One' },
  { value: 'Sacramento', label: 'Sacramento' },
  { value: 'Saira Condensed', label: 'Saira Condensed' },
  { value: 'Satisfy', label: 'Satisfy' },
  { value: 'Signika', label: 'Signika' },
  { value: 'Slabo 27px', label: 'Slabo 27px' },
  { value: 'Sora', label: 'Sora' },
  { value: 'Source Code Pro', label: 'Source Code Pro' },
  { value: 'Source Sans 3', label: 'Source Sans 3' },
  { value: 'Space Grotesk', label: 'Space Grotesk' },
  { value: 'Space Mono', label: 'Space Mono' },
  { value: 'Spectral', label: 'Spectral' },
  { value: 'Teko', label: 'Teko' },
  { value: 'Titillium Web', label: 'Titillium Web' },
  { value: 'Ubuntu', label: 'Ubuntu' },
  { value: 'Ubuntu Mono', label: 'Ubuntu Mono' },
  { value: 'Urbanist', label: 'Urbanist' },
  { value: 'Varela Round', label: 'Varela Round' },
  { value: 'Work Sans', label: 'Work Sans' },
  { value: 'Yanone Kaffeesatz', label: 'Yanone Kaffeesatz' },
  { value: 'Zilla Slab', label: 'Zilla Slab' },
];

export function AppearanceTab() {
  const {
    settings,
    userProfile,
    isAuthenticated,
    updateSettings,
    updateUserProfile,
    playUiFeedbackSound,
    showToast,
  } = useAppState();
  const { fontStack } = useUsernameFont(userProfile.usernameFont);
  const [customFontName, setCustomFontName] = useState(
    userProfile.usernameFont || ''
  );
  const [isCustomFontEditorOpen, setCustomFontEditorOpen] = useState(
    () => !PROFILE_NAME_FONTS.some((font) => font.value === userProfile.usernameFont)
  );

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
        <SettingsRow
          label="Dynamic artwork colors"
          description="Blend anime artwork colors into the Home, anime, and profile backgrounds."
        >
          <SettingsSwitch
            label="Dynamic artwork colors"
            checked={settings.dynamicAmbientColors}
            onChange={(dynamicAmbientColors) => {
              updateSettings({ dynamicAmbientColors });
              showToast(
                dynamicAmbientColors
                  ? 'Dynamic artwork colors enabled'
                  : 'Dynamic artwork colors disabled'
              );
            }}
          />
        </SettingsRow>
        <SettingsRow
          label="Full-page ambient backgrounds"
          description="Extend dynamic artwork colors behind the entire page instead of fading to black."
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
          description="How strongly anime artwork colors tint the background across Home, detail pages, and profiles. Lower is softer; higher is richer."
          value={settings.ambientColorIntensity}
          valueLabel={`${settings.ambientColorIntensity}%`}
          min={0}
          max={100}
          step={5}
          onChange={(ambientColorIntensity) =>
            updateSettings({ ambientColorIntensity })
          }
        />
      </SettingsSection>

      {isAuthenticated && (
      <SettingsSection title="Profile">
        <SettingsRow
          label="Profile ambient color"
          description="Choose the color that fades from your profile banner into the page. Clear it to match the anime artwork."
        >
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Profile ambient color"
              value={userProfile.profileAmbientColor || '#1E628E'}
              onChange={(event) =>
                updateUserProfile({ profileAmbientColor: event.target.value })
              }
              className="h-10 w-12 cursor-pointer rounded-lg border border-black/15 bg-transparent p-1 dark:border-white/15"
            />
            {userProfile.profileAmbientColor && (
              <button
                type="button"
                onClick={() => updateUserProfile({ profileAmbientColor: '' })}
                className="min-h-[40px] rounded-xl border border-black/15 px-3 text-xs font-medium text-gray-800 hover:bg-black/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
              >
                Auto
              </button>
            )}
          </div>
        </SettingsRow>
        <SettingsRow
          label="Name font"
          description="Choose from 100+ fonts or enter any Google Fonts family name."
        >
          <SettingsSelect
            label="Profile name font"
            value={
              PROFILE_NAME_FONTS.some((font) => font.value === userProfile.usernameFont)
                ? userProfile.usernameFont || ''
                : 'custom'
            }
            options={[
              ...PROFILE_NAME_FONTS,
              { value: 'custom', label: 'Custom Google Font…' },
            ]}
            onChange={(usernameFont) => {
              if (usernameFont === 'custom') {
                setCustomFontName(userProfile.usernameFont || '');
                setCustomFontEditorOpen(true);
                return;
              }
              setCustomFontEditorOpen(false);
              updateUserProfile({ usernameFont });
              showToast(
                usernameFont
                  ? `Profile name font set to ${usernameFont}`
                  : 'Profile name font reset'
              );
            }}
          />
        </SettingsRow>
        {isCustomFontEditorOpen && (
          <div className="space-y-2 px-4 pb-4">
            <label
              htmlFor="custom-profile-name-font"
              className="block text-xs font-medium text-gray-700 dark:text-zinc-300"
            >
              Google Fonts family name
            </label>
            <div className="flex gap-2">
              <input
                id="custom-profile-name-font"
                type="text"
                value={customFontName}
                onChange={(event) => setCustomFontName(event.target.value)}
                maxLength={60}
                placeholder="e.g. Bebas Neue"
                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-black/15 bg-black/5 px-3 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0A84FF] focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-white dark:placeholder:text-zinc-500"
              />
              <button
                type="button"
                disabled={
                  !/^[\p{L}\p{N} -]+$/u.test(customFontName.trim())
                }
                onClick={() => {
                  const usernameFont = customFontName.trim();
                  updateUserProfile({ usernameFont });
                  showToast(`Profile name font set to ${usernameFont}`);
                }}
                className="min-h-[40px] rounded-xl bg-gray-900 px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black"
              >
                Apply
              </button>
            </div>
          </div>
        )}
        <SettingsRow
          label="Name color"
          description="Pick any color for your profile name."
        >
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Profile name color"
              value={userProfile.usernameColor || '#FFFFFF'}
              onChange={(event) =>
                updateUserProfile({ usernameColor: event.target.value })
              }
              className="h-10 w-12 cursor-pointer rounded-lg border border-black/15 bg-transparent p-1 dark:border-white/15"
            />
            {userProfile.usernameColor && (
              <button
                type="button"
                onClick={() => updateUserProfile({ usernameColor: '' })}
                className="min-h-[40px] rounded-xl border border-black/15 px-3 text-xs font-medium text-gray-800 hover:bg-black/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
              >
                Reset
              </button>
            )}
          </div>
        </SettingsRow>
        <div className="px-4 pb-4">
          <p
            className="rounded-xl border border-black/10 bg-black/[0.04] px-4 py-3 text-lg font-bold text-gray-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            style={{
              fontFamily: fontStack,
              color: userProfile.usernameColor || undefined,
            }}
          >
            Your Profile Name
          </p>
        </div>
      </SettingsSection>
      )}

      <SettingsSection title="Artwork">
        <SettingsRangeSlider
          id="ambient-color-intensity-artwork"
          label="Artwork color intensity"
          valueLabel={`${settings.ambientColorIntensity}%`}
          description="Adjust how strongly artwork colors tint Home, Detail, and Profile backgrounds."
          value={settings.ambientColorIntensity}
          min={0}
          max={100}
          step={1}
          onChange={(ambientColorIntensity) => updateSettings({ ambientColorIntensity })}
        />
        <SettingsRow
          label="Dynamic artwork colors"
          description="Use each title’s artwork to tint the Home, Detail, and Profile backgrounds."
        >
          <SettingsSwitch
            label="Dynamic artwork colors"
            checked={settings.dynamicAmbientColors}
            onChange={(dynamicAmbientColors) => updateSettings({ dynamicAmbientColors })}
          />
        </SettingsRow>
      </SettingsSection>

      {isAuthenticated && (
      <SettingsSection title="Profile">
        <SettingsRow
          label="Profile name font"
          description="Choose the typeface used for your name on your profile page."
        >
          <SettingsSelect<ProfileNameFontId>
            label="Profile name font"
            value={settings.profileNameFont}
            options={SUBTITLE_FONTS.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(profileNameFont) => updateSettings({ profileNameFont })}
          />
        </SettingsRow>
      </SettingsSection>
      )}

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
        footer="Your name in comments and Community, and your My Fuyu stats. Separate from your site theme."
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
