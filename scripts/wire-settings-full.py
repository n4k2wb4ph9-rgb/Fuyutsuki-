#!/usr/bin/env python3
"""Wire AppState to full settings schema used by Settings tabs."""
from pathlib import Path
import re

# ---- settingsData: add anikoto to stream server preference ----
sd = Path('src/utils/settingsData.ts')
st = sd.read_text()
if "| 'anikoto'" not in st.split('StreamServerPreference')[1][:200]:
    st = st.replace(
        "export type StreamServerPreference =\n  | 'auto'\n  | 'animee'\n  | 'acuanime'\n  | 'stremio'\n  | 'torrentio'\n  | 'fallback';",
        "export type StreamServerPreference =\n  | 'auto'\n  | 'anikoto'\n  | 'animee'\n  | 'acuanime'\n  | 'stremio'\n  | 'torrentio'\n  | 'fallback';",
        1,
    )
    sd.write_text(st)
    print('settingsData: anikoto server option')
else:
    print('settingsData: anikoto already present')

# ---- AppStateContext major wire-up ----
ap = Path('src/context/AppStateContext.tsx')
at = ap.read_text()

# 1) Imports
if "mergeSettingsWithDefaults" not in at:
    # Add after existing imports block - find a stable import
    insert = "import {\n  DEFAULT_APP_SETTINGS,\n  mergeSettingsWithDefaults,\n  type AppSettingsState,\n  type SettingsTab,\n} from '../utils/settingsData';\n"
    # Prefer after first import group
    if "from '../utils/settingsData'" not in at:
        # insert after catalog import or similar
        m = re.search(r"(import .+ from '\.\./utils/catalog';\n)", at)
        if m:
            at = at.replace(m.group(1), m.group(1) + insert, 1)
        else:
            # after react import
            at = at.replace(
                "import React,",
                insert + "import React,",
                1,
            )
    print('imports added')

# Remove local incomplete AppSettingsState and SettingsTab if present
at = re.sub(
    r"export interface AppSettingsState \{[\s\S]*?\n\}\n\n",
    "",
    at,
    count=1,
)
at = re.sub(
    r"export type SettingsTab = '[^']+'(?: \| '[^']+')*;\n",
    "",
    at,
    count=1,
)
# Re-export types for consumers
if "export type { AppSettingsState" not in at and "export type { AppSettingsState," not in at:
    # after imports from settingsData, add re-export
    if "from '../utils/settingsData';" in at:
        at = at.replace(
            "from '../utils/settingsData';",
            "from '../utils/settingsData';\nexport type { AppSettingsState, SettingsTab } from '../utils/settingsData';",
            1,
        )

# Expand UserProfileState
old_profile = """export interface UserProfileState {
  name: string;
  email?: string;
  provider?: AuthProviderId;
  signedIn?: boolean;
  signedInAt?: number;
}"""
new_profile = """export interface UserProfileState {
  name: string;
  handle?: string;
  email?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  provider?: AuthProviderId;
  signedIn?: boolean;
  signedInAt?: number;
}"""
if old_profile in at:
    at = at.replace(old_profile, new_profile, 1)
    print('UserProfileState expanded')
elif 'avatarUrl?:' not in at:
    at = at.replace(
        "export interface UserProfileState {\n  name: string;\n  email?: string;",
        "export interface UserProfileState {\n  name: string;\n  handle?: string;\n  email?: string;\n  avatarUrl?: string;\n  bannerUrl?: string;",
        1,
    )
    print('UserProfileState soft expand')

# Add context methods to interface if missing
if 'playUiFeedbackSound' not in at:
    at = at.replace(
        'showToast: (message: string) => void;',
        'showToast: (message: string) => void;\n  playUiFeedbackSound: () => void;\n  updateUserProfile: (partial: Partial<UserProfileState>) => void;',
        1,
    )
    print('context interface: sound + updateUserProfile')

# DEFAULT_SETTINGS -> use DEFAULT_APP_SETTINGS via merge
at = re.sub(
    r"const DEFAULT_SETTINGS: AppSettingsState = \{[\s\S]*?\n\};",
    "/* settings defaults live in utils/settingsData DEFAULT_APP_SETTINGS */",
    at,
    count=1,
)

old_default_profile = """const DEFAULT_PROFILE: UserProfileState = {
  name: 'Profile',
  signedIn: false,
};"""
new_default_profile = """const DEFAULT_PROFILE: UserProfileState = {
  name: 'Profile',
  handle: 'anikura_member',
  email: undefined,
  avatarUrl: '',
  bannerUrl: 'meadow',
  signedIn: false,
};"""
if old_default_profile in at:
    at = at.replace(old_default_profile, new_default_profile, 1)

# settings useState initializer
old_settings_init = re.search(
    r"const \[settings, setSettings\] = useState<AppSettingsState>\(\(\) => \(\{[\s\S]*?\}\)\);",
    at,
)
if old_settings_init:
    at = at.replace(
        old_settings_init.group(0),
        "const [settings, setSettings] = useState<AppSettingsState>(() =>\n    mergeSettingsWithDefaults(readRecord<unknown>(STORAGE_KEYS.settings))\n  );",
        1,
    )
    print('settings init via mergeSettingsWithDefaults')
elif 'mergeSettingsWithDefaults' not in at.split('useState<AppSettingsState>')[1][:200]:
    print('WARN: settings init pattern not found')

# Theme effect - support system + CSS vars
old_theme = """  useEffect(() => {
    writeStorage(STORAGE_KEYS.settings, settings);
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.add('theme-light');
      root.classList.remove('dark');
    } else {
      root.classList.remove('theme-light');
      root.classList.add('dark');
    }
  }, [settings]);"""

new_theme = """  useEffect(() => {
    writeStorage(STORAGE_KEYS.settings, settings);
    const root = document.documentElement;

    const preferLight =
      settings.theme === 'light' ||
      (settings.theme === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: light)').matches);

    if (preferLight) {
      root.classList.add('theme-light');
      root.classList.remove('dark');
    } else {
      root.classList.remove('theme-light');
      root.classList.add('dark');
    }

    // Accent + palette CSS variables for Liquid Glass surfaces
    root.style.setProperty('--anikura-accent', settings.accentColor || '#FFFFFF');
    root.style.setProperty('--anikura-accent-rgb', hexToRgbCss(settings.accentColor || '#FFFFFF'));
    root.dataset.palette = settings.palette || 'anikura';
    root.dataset.titleLanguage = settings.titleLanguage || 'english';
    root.dataset.artworkStyle = settings.artworkStyle || 'international';
  }, [settings]);"""

if old_theme in at:
    at = at.replace(old_theme, new_theme, 1)
    print('theme effect expanded')
else:
    print('WARN: theme effect not exact match')

# Add hexToRgbCss helper near top of file after storage helpers if missing
if 'function hexToRgbCss' not in at:
    helper = '''
function hexToRgbCss(hex: string): string {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '255, 255, 255';
  const n = parseInt(full, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}
'''
    # insert before AppStateProvider
    at = at.replace(
        'export function AppStateProvider',
        helper + '\nexport function AppStateProvider',
        1,
    )

# Implement playUiFeedbackSound + updateUserProfile before updateSettings
if 'const playUiFeedbackSound' not in at:
    block = '''
  const playUiFeedbackSound = useCallback(() => {
    try {
      if (!settings.soundEffects) return;
      if (settings.soundVolume === 'off') return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 760;
      const vol = settings.soundVolume === 'quiet' ? 0.03 : 0.07;
      gain.gain.value = vol;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
      osc.stop(ctx.currentTime + 0.09);
      window.setTimeout(() => {
        void ctx.close();
      }, 120);
    } catch {
      // ignore autoplay / audio restrictions
    }
  }, [settings.soundEffects, settings.soundVolume]);

  const updateUserProfile = useCallback((partial: Partial<UserProfileState>) => {
    setUserProfile((prev) => {
      const next = { ...prev, ...partial };
      writeStorage(STORAGE_KEYS.profile, next);
      return next;
    });
  }, []);

'''
    at = at.replace(
        '  const updateSettings = useCallback((partial: Partial<AppSettingsState>) => {',
        block + '  const updateSettings = useCallback((partial: Partial<AppSettingsState>) => {',
        1,
    )
    print('playUiFeedbackSound + updateUserProfile added')

# updateSettings should deep-merge subtitles + keyboardShortcuts
old_upd = '''  const updateSettings = useCallback((partial: Partial<AppSettingsState>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);'''
new_upd = '''  const updateSettings = useCallback((partial: Partial<AppSettingsState>) => {
    setSettings((prev) => {
      const next = {
        ...prev,
        ...partial,
        subtitles: partial.subtitles
          ? { ...prev.subtitles, ...partial.subtitles }
          : prev.subtitles,
        keyboardShortcuts: partial.keyboardShortcuts
          ? { ...prev.keyboardShortcuts, ...partial.keyboardShortcuts }
          : prev.keyboardShortcuts,
      };
      return next;
    });
  }, []);'''
if old_upd in at:
    at = at.replace(old_upd, new_upd, 1)
    print('updateSettings deep-merge')

# toggleTheme should cycle dark/light (and respect system as dark default)
old_tt = '''  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);'''
new_tt = '''  const toggleTheme = useCallback(() => {
    setSettings((prev) => {
      const nextTheme = prev.theme === 'light' ? 'dark' : 'light';
      return { ...prev, theme: nextTheme };
    });
  }, []);'''
if old_tt in at:
    at = at.replace(old_tt, new_tt, 1)

# Provide values in context value object
if 'playUiFeedbackSound,' not in at.split('value={{')[-1] if 'value={{' in at else '':
    pass
# safer: replace showToast, in value with showToast, playUiFeedbackSound, updateUserProfile
if 'playUiFeedbackSound,' not in at:
    # might still need in provider value
    at = at.replace(
        'showToast,\n',
        'showToast,\n        playUiFeedbackSound,\n        updateUserProfile,\n',
        1,
    )
    print('provider value: added sound + profile')

# signOut should also reset profile fields and call existing signOut logic
# AccountTab uses updateUserProfile for soft sign-out; improve handleSignOut by documenting - leave AccountTab for now
# Wire AccountTab to call signOut for real auth

ap.write_text(at)
print('AppState written', len(at))

# ---- AccountTab: real sign-out + link to auth modal ----
ac = Path('src/components/settings/AccountTab.tsx')
act = ac.read_text()
if 'signOut,' not in act:
    act = act.replace(
        '''  const {
    userProfile,
    updateUserProfile,
    settings,
    updateSettings,
    closeSettings,
    showToast,
  } = useAppState();''',
        '''  const {
    userProfile,
    updateUserProfile,
    settings,
    updateSettings,
    closeSettings,
    showToast,
    signOut,
    setAuthOpen,
  } = useAppState();''',
        1,
    )
    act = act.replace(
        '''  const handleSignOut = () => {
    writeLinkedAccounts({
      google: null,
      anilist: null,
      mal: null,
      kitsu: null,
    });
    updateUserProfile({
      name: 'Guest',
      handle: 'guest',
      email: 'guest@anikura.club',
      avatarUrl: '',
    });
    showToast('Signed out of linked tracker sessions on this device');
  };''',
        '''  const handleSignOut = async () => {
    writeLinkedAccounts({
      google: null,
      anilist: null,
      mal: null,
      kitsu: null,
    });
    try {
      await signOut();
    } catch {
      // still clear local profile
    }
    updateUserProfile({
      name: 'Guest',
      handle: 'guest',
      email: undefined,
      avatarUrl: '',
      bannerUrl: 'meadow',
      signedIn: false,
      provider: undefined,
    });
    showToast('Signed out');
  };''',
        1,
    )
    ac.write_text(act)
    print('AccountTab: real signOut')
else:
    print('AccountTab already has signOut')

# ---- Pass subtitle style + volume boost into player pages ----
for path in ['src/components/LiquidGlassVideoPlayer.tsx', 'src/pages/WatchPage.tsx']:
    p = Path(path)
    if not p.exists():
        continue
    t = p.read_text()
    if 'subtitleStyle={settings.subtitles}' not in t and 'subtitlesEnabled={settings.subtitlesEnabled}' in t:
        t = t.replace(
            'subtitlesEnabled={settings.subtitlesEnabled}',
            'subtitlesEnabled={settings.subtitlesEnabled}\n          subtitleStyle={settings.subtitles}\n          volumeBoost={settings.volumeBoost}',
            1,
        )
        p.write_text(t)
        print(f'{path}: subtitleStyle + volumeBoost props')

# AppleTVPlayer - accept optional subtitleStyle / volumeBoost without breaking
atp = Path('src/components/AppleTVPlayer.tsx')
if atp.exists():
    t = atp.read_text()
    if 'subtitleStyle?' not in t and 'subtitlesEnabled' in t:
        # soft: if props interface exists
        if 'subtitlesEnabled?: boolean' in t and 'subtitleStyle?:' not in t:
            t = t.replace(
                'subtitlesEnabled?: boolean;',
                'subtitlesEnabled?: boolean;\n  subtitleStyle?: import(\'../utils/settingsData\').SubtitleStyleSettings;\n  volumeBoost?: number;',
                1,
            )
            atp.write_text(t)
            print('AppleTVPlayer: optional subtitle props')

print('DONE')
