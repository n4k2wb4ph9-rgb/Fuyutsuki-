import type { CSSProperties } from 'react';
import type { PlayerSubtitleAppearance } from './subtitleParser';

export type SettingsTab =
  | 'account'
  | 'appearance'
  | 'playback'
  | 'subtitles'
  | 'notifications'
  | 'preferences';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ProfileNameFontId = 'sans' | 'serif' | 'mono' | 'rounded' | 'casual' | 'condensed' | 'impact';
export type SoundVolumeMode = 'normal' | 'quiet' | 'off';
export type ProfileVisibility = 'public' | 'friends' | 'private';
export type EpisodeReminderTiming = 'air-time' | '15m' | '1h' | 'off';
export type StartPageOption = '/' | '/discover' | '/schedule' | '/my';
export type StreamServerPreference =
  | 'auto'
  | 'anikoto'
  | 'animee'
  | 'acuanime'
  | 'stremio'
  | 'torrentio'
  | 'fallback';
export type Anime4KMode = 'off' | 'mode-a' | 'mode-b';
export type InterfaceLanguage = 'en-US' | 'ja-JP' | 'es-ES' | 'fr-FR';
export type TitleLanguagePreference = 'english' | 'romaji' | 'native';
export type ArtworkStylePreference = 'international' | 'japanese' | 'textless';
export type ScoringFormat = '10-pt' | '100-pt' | '5-star' | 'smileys';
export type VideoOutputPreset =
  | 'native-edr'
  | 'sdr-tone-mapped'
  | 'compatibility'
  | 'custom';
export type ToneMappingMode =
  | 'auto'
  | 'bt.2390'
  | 'mobius'
  | 'reinhard'
  | 'hable'
  | 'gamma'
  | 'clip'
  | 'deband';

export interface VideoTuningSettings {
  outputPreset: VideoOutputPreset;
  hdrPeakDetection: boolean;
  toneMapping: ToneMappingMode;
  brightness?: number;
  contrast?: number;
  saturation?: number;
}

export type SubtitlePresetId =
  | 'anikura'
  | 'classic-box'
  | 'fansub'
  | 'yellow'
  | 'cinema'
  | 'large-clear'
  | 'custom';

export type SubtitleFontId =
  | 'sans'
  | 'serif'
  | 'mono'
  | 'rounded'
  | 'casual'
  | 'condensed'
  | 'impact'
  | 'custom';

export type SubtitleWeight = 400 | 500 | 600 | 700 | 800;

export type SubtitleEdgeStyle =
  | 'soft-glow'
  | 'outline'
  | 'drop-shadow'
  | 'raised'
  | 'none';

export interface CustomFontEntry {
  name: string;
  dataUrl: string;
}

export interface SubtitleStyleSettings {
  preset: SubtitlePresetId;
  font: SubtitleFontId;
  customFontName?: string;
  customFontDataUrl?: string;
  customFonts?: CustomFontEntry[];
  sizePercent: number;
  weight: SubtitleWeight;
  italic: boolean;
  letterSpacing: number;
  textColor: string;
  edgeStyle: SubtitleEdgeStyle;
  edgeColor: string;
  edgeThickness: number;
  boxOpacity: number;
  heightOffset: number;
  delaySeconds: number;
  previewText: string;
  playerAppearance?: PlayerSubtitleAppearance;
}

export interface KeyboardShortcutsMap {
  playPause: string;
  seekBack: string;
  seekForward: string;
  fullscreen: string;
  mute: string;
  subtitlesToggle: string;
  subDelayMinus: string;
  subDelayPlus: string;
  nextEpisode: string;
}

export interface AppSettingsState {
  theme: ThemePreference;
  profileNameFont: ProfileNameFontId;
  compactCards: boolean;
  dynamicAmbientColors: boolean;
  fullPageAmbientColors: boolean;
  /** 0–100 how strong artwork colors tint backgrounds */
  ambientColorIntensity: number;
  soundEffects: boolean;
  soundVolume: SoundVolumeMode;
  palette: string;
  accentColor: string;
  profileVisibility: ProfileVisibility;
  defaultAudio: 'SUB' | 'DUB';
  preferredServerSub: StreamServerPreference;
  preferredServerDub: StreamServerPreference;
  volumeBoost: number;
  anime4kUpscale: Anime4KMode;
  videoTuning: VideoTuningSettings;
  autoplayNext: boolean;
  autoSkipIntro: boolean;
  seekStepSeconds: number;
  playbackSpeed?: number;
  showFillerEpisodes: boolean;
  subtitlesEnabled: boolean;
  subtitles: SubtitleStyleSettings;
  keyboardShortcuts: KeyboardShortcutsMap;
  language: InterfaceLanguage;
  autoplayHeroClips: boolean;
  previewTrailerSound: boolean;
  titleLanguage: TitleLanguagePreference;
  artworkStyle: ArtworkStylePreference;
  autoTrackWatched: boolean;
  watchedThreshold: number;
  scoringFormat: ScoringFormat;
  notifyAchievements: boolean;
  notifyShopDrops: boolean;
  notifyNewEpisodes: boolean;
  notifySocial: boolean;
  notifyAppUpdates: boolean;
  episodeReminderTiming: EpisodeReminderTiming;
  reduceMotion: boolean;
  startPage: StartPageOption;
  matureFilter: boolean;
}

export interface PalettePreset {
  id: string;
  name: string;
  dotColor: string;
  glowGradient: string;
  surfaceTint: string;
  locked: boolean;
}

export interface AccentSwatch {
  id: string;
  label: string;
  hex: string;
  locked: boolean;
}

export interface SubtitlePresetDefinition {
  id: Exclude<SubtitlePresetId, 'custom'>;
  name: string;
  patch: Omit<
    SubtitleStyleSettings,
    | 'preset'
    | 'heightOffset'
    | 'delaySeconds'
    | 'previewText'
    | 'customFontName'
    | 'customFontDataUrl'
    | 'playerAppearance'
  >;
}

export const DEFAULT_PREVIEW_TEXT =
  "Don't look back. We're almost there.\nJust a little further, I promise.";

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleSettings = {
  preset: 'anikura',
  font: 'sans',
  sizePercent: 100,
  weight: 700,
  italic: false,
  letterSpacing: 1,
  textColor: '#FFFFFF',
  edgeStyle: 'soft-glow',
  edgeColor: '#000000',
  edgeThickness: 2.0,
  boxOpacity: 0,
  heightOffset: 0,
  delaySeconds: 0,
  previewText: DEFAULT_PREVIEW_TEXT,
};

export const DEFAULT_KEYBOARD_SHORTCUTS: KeyboardShortcutsMap = {
  playPause: 'Space / K',
  seekBack: 'ArrowLeft',
  seekForward: 'ArrowRight',
  fullscreen: 'F',
  mute: 'M',
  subtitlesToggle: 'C',
  subDelayMinus: '[',
  subDelayPlus: ']',
  nextEpisode: 'N',
};

export const DEFAULT_APP_SETTINGS: AppSettingsState = {
  theme: 'dark',
  profileNameFont: 'sans',
  compactCards: false,
  dynamicAmbientColors: true,
  fullPageAmbientColors: false,
  ambientColorIntensity: 55,
  soundEffects: true,
  soundVolume: 'normal',
  palette: 'anikura',
  accentColor: '#FFFFFF',
  profileVisibility: 'public',
  defaultAudio: 'SUB',
  preferredServerSub: 'auto',
  preferredServerDub: 'auto',
  volumeBoost: 100,
  anime4kUpscale: 'off',
  videoTuning: {
    outputPreset: 'native-edr',
    hdrPeakDetection: true,
    toneMapping: 'auto',
  },
  autoplayNext: true,
  autoSkipIntro: false,
  seekStepSeconds: 10,
  playbackSpeed: 1,
  showFillerEpisodes: true,
  subtitlesEnabled: true,
  subtitles: DEFAULT_SUBTITLE_STYLE,
  keyboardShortcuts: DEFAULT_KEYBOARD_SHORTCUTS,
  language: 'en-US',
  autoplayHeroClips: true,
  previewTrailerSound: false,
  titleLanguage: 'english',
  artworkStyle: 'international',
  autoTrackWatched: true,
  watchedThreshold: 85,
  scoringFormat: '10-pt',
  notifyAchievements: true,
  notifyShopDrops: true,
  notifyNewEpisodes: true,
  notifySocial: true,
  notifyAppUpdates: true,
  episodeReminderTiming: 'air-time',
  reduceMotion: false,
  startPage: '/',
  matureFilter: false,
};

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'anikura',
    name: 'Fuyutsuki',
    dotColor: '#F472B6',
    glowGradient: 'linear-gradient(135deg, #27272A 0%, #52525B 45%, #F4F4F5 100%)',
    surfaceTint: 'rgba(255, 255, 255, 0.08)',
    locked: false,
  },
  {
    id: 'bloom',
    name: 'Bloom',
    dotColor: '#F472B6',
    glowGradient: 'linear-gradient(135deg, #291321 0%, #9D174D 52%, #FBCFE8 100%)',
    surfaceTint: 'rgba(244, 114, 182, 0.14)',
    locked: true,
  },
  {
    id: 'akane',
    name: 'Akane',
    dotColor: '#FB7185',
    glowGradient: 'linear-gradient(135deg, #2C1018 0%, #BE123C 55%, #FDA4AF 100%)',
    surfaceTint: 'rgba(251, 113, 133, 0.14)',
    locked: false,
  },
  {
    id: 'ember',
    name: 'Ember',
    dotColor: '#FB923C',
    glowGradient: 'linear-gradient(135deg, #2B150E 0%, #C2410C 55%, #FED7AA 100%)',
    surfaceTint: 'rgba(251, 146, 60, 0.14)',
    locked: true,
  },
  {
    id: 'coral',
    name: 'Coral',
    dotColor: '#FB923C',
    glowGradient: 'linear-gradient(135deg, #2E1914 0%, #EA580C 52%, #FFEDD5 100%)',
    surfaceTint: 'rgba(251, 146, 60, 0.12)',
    locked: true,
  },
  {
    id: 'lantern',
    name: 'Lantern',
    dotColor: '#FBBF24',
    glowGradient: 'linear-gradient(135deg, #261C0A 0%, #B45309 55%, #FDE68A 100%)',
    surfaceTint: 'rgba(251, 191, 36, 0.13)',
    locked: false,
  },
  {
    id: 'yuzu',
    name: 'Yuzu',
    dotColor: '#FACC15',
    glowGradient: 'linear-gradient(135deg, #26250B 0%, #CA8A04 55%, #FEF08A 100%)',
    surfaceTint: 'rgba(250, 204, 21, 0.13)',
    locked: true,
  },
  {
    id: 'dune',
    name: 'Dune',
    dotColor: '#D6B88D',
    glowGradient: 'linear-gradient(135deg, #221E18 0%, #786B55 55%, #F5EFE6 100%)',
    surfaceTint: 'rgba(214, 184, 141, 0.12)',
    locked: true,
  },
  {
    id: 'matcha',
    name: 'Matcha',
    dotColor: '#86EFAC',
    glowGradient: 'linear-gradient(135deg, #132517 0%, #15803D 55%, #DCFCE7 100%)',
    surfaceTint: 'rgba(134, 239, 172, 0.12)',
    locked: true,
  },
  {
    id: 'forest',
    name: 'Forest',
    dotColor: '#4ADE80',
    glowGradient: 'linear-gradient(135deg, #0D231A 0%, #059669 55%, #A7F3D0 100%)',
    surfaceTint: 'rgba(74, 222, 128, 0.14)',
    locked: false,
  },
  {
    id: 'mint',
    name: 'Mint',
    dotColor: '#5EEAD4',
    glowGradient: 'linear-gradient(135deg, #0E2320 0%, #0D9488 55%, #CCFBF1 100%)',
    surfaceTint: 'rgba(94, 234, 212, 0.12)',
    locked: true,
  },
  {
    id: 'harbor',
    name: 'Harbor',
    dotColor: '#2DD4BF',
    glowGradient: 'linear-gradient(135deg, #0C2124 0%, #0F766E 55%, #99F6E4 100%)',
    surfaceTint: 'rgba(45, 212, 191, 0.12)',
    locked: true,
  },
  {
    id: 'lagoon',
    name: 'Lagoon',
    dotColor: '#38BDF8',
    glowGradient: 'linear-gradient(135deg, #0B1F29 0%, #0284C7 55%, #BAE6FD 100%)',
    surfaceTint: 'rgba(56, 189, 248, 0.14)',
    locked: true,
  },
  {
    id: 'sora',
    name: 'Sora',
    dotColor: '#60A5FA',
    glowGradient: 'linear-gradient(135deg, #0F1D33 0%, #2563EB 55%, #BFDBFE 100%)',
    surfaceTint: 'rgba(96, 165, 250, 0.15)',
    locked: false,
  },
  {
    id: 'royal',
    name: 'Royal',
    dotColor: '#818CF8',
    glowGradient: 'linear-gradient(135deg, #161838 0%, #4338CA 55%, #C7D2FE 100%)',
    surfaceTint: 'rgba(129, 140, 248, 0.14)',
    locked: true,
  },
  {
    id: 'ink',
    name: 'Ink',
    dotColor: '#A5B4FC',
    glowGradient: 'linear-gradient(135deg, #15172B 0%, #3730A3 55%, #E0E7FF 100%)',
    surfaceTint: 'rgba(165, 180, 252, 0.13)',
    locked: true,
  },
  {
    id: 'plum',
    name: 'Plum',
    dotColor: '#C084FC',
    glowGradient: 'linear-gradient(135deg, #241333 0%, #9333EA 55%, #E9D5FF 100%)',
    surfaceTint: 'rgba(192, 132, 252, 0.14)',
    locked: true,
  },
  {
    id: 'fog',
    name: 'Fog',
    dotColor: '#CBD5E1',
    glowGradient: 'linear-gradient(135deg, #181B20 0%, #475569 55%, #E2E8F0 100%)',
    surfaceTint: 'rgba(203, 213, 225, 0.11)',
    locked: true,
  },
  {
    id: 'mono',
    name: 'Mono',
    dotColor: '#F4F4F5',
    glowGradient: 'linear-gradient(135deg, #18181B 0%, #52525B 55%, #FFFFFF 100%)',
    surfaceTint: 'rgba(244, 244, 245, 0.1)',
    locked: false,
  },
  {
    id: 'sunset',
    name: 'Sunset',
    dotColor: '#FB7128',
    glowGradient: 'linear-gradient(135deg, #2D1214 0%, #EA580C 52%, #FED7AA 100%)',
    surfaceTint: 'rgba(251, 113, 40, 0.14)',
    locked: true,
  },
  {
    id: 'peach',
    name: 'Peach',
    dotColor: '#FDBA74',
    glowGradient: 'linear-gradient(135deg, #2E1A16 0%, #C2410C 52%, #FFEDD5 100%)',
    surfaceTint: 'rgba(253, 186, 116, 0.13)',
    locked: true,
  },
  {
    id: 'jade',
    name: 'Jade',
    dotColor: '#34D399',
    glowGradient: 'linear-gradient(135deg, #0C221A 0%, #059669 55%, #A7F3D0 100%)',
    surfaceTint: 'rgba(52, 211, 153, 0.14)',
    locked: true,
  },
  {
    id: 'cyber',
    name: 'Cyber',
    dotColor: '#22D3EE',
    glowGradient: 'linear-gradient(135deg, #09222B 0%, #0891B2 55%, #A5F3FC 100%)',
    surfaceTint: 'rgba(34, 211, 238, 0.15)',
    locked: true,
  },
  {
    id: 'lavender',
    name: 'Lavender',
    dotColor: '#C4B5FD',
    glowGradient: 'linear-gradient(135deg, #1E1730 0%, #7C3AED 55%, #DDD6FE 100%)',
    surfaceTint: 'rgba(196, 181, 253, 0.14)',
    locked: true,
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    dotColor: '#FACC15',
    glowGradient: 'linear-gradient(135deg, #1C1910 0%, #A16207 55%, #FEF08A 100%)',
    surfaceTint: 'rgba(250, 204, 21, 0.12)',
    locked: true,
  },
];

export const ACCENT_COLOR_SWATCHES: AccentSwatch[] = [
  { id: 'pure-white', label: 'White', hex: '#FFFFFF', locked: false },
  { id: 'sakura', label: 'Sakura Pink', hex: '#F9A8D4', locked: false },
  { id: 'rose-locked', label: 'Rose Pink', hex: '#F472B6', locked: true },
  { id: 'crimson', label: 'Crimson', hex: '#FB3758', locked: false },
  { id: 'vermilion', label: 'Vermilion', hex: '#EA580C', locked: true },
  { id: 'tangerine', label: 'Tangerine', hex: '#FB923C', locked: true },
  { id: 'amber', label: 'Amber Gold', hex: '#EAB354', locked: false },
  { id: 'sunflower', label: 'Sunflower', hex: '#FACC15', locked: true },
  { id: 'sand', label: 'Sand', hex: '#C6B08E', locked: true },
  { id: 'sage', label: 'Sage', hex: '#86EFAC', locked: true },
  { id: 'emerald', label: 'Emerald', hex: '#4ADE80', locked: false },
  { id: 'mint-green', label: 'Mint', hex: '#6EE7B7', locked: true },
  { id: 'teal', label: 'Teal', hex: '#2DD4BF', locked: true },
  { id: 'cyan-sky', label: 'Sky Cyan', hex: '#38BDF8', locked: true },
  { id: 'azure', label: 'Azure Blue', hex: '#60A5FA', locked: false },
  { id: 'cobalt', label: 'Cobalt', hex: '#4F46E5', locked: true },
  { id: 'periwinkle', label: 'Periwinkle', hex: '#818CF8', locked: true },
  { id: 'violet', label: 'Violet', hex: '#8B5CF6', locked: false },
  { id: 'orchid', label: 'Orchid', hex: '#C084FC', locked: true },
  { id: 'magenta', label: 'Magenta', hex: '#E879F9', locked: true },
  { id: 'slate', label: 'Cool Slate', hex: '#94A3B8', locked: true },
  { id: 'pearl', label: 'Pearl', hex: '#E5E7EB', locked: false },
  { id: 'flame', label: 'Flame Orange', hex: '#FB7128', locked: false },
  { id: 'peach', label: 'Peach', hex: '#FCA5A5', locked: true },
  { id: 'pine', label: 'Pine', hex: '#10B981', locked: true },
  { id: 'electric-cyan', label: 'Electric Cyan', hex: '#06B6D4', locked: true },
  { id: 'lilac', label: 'Lilac', hex: '#A78BFA', locked: true },
  { id: 'honey', label: 'Honey Gold', hex: '#FBBF24', locked: true },
];

export const SUBTITLE_FONTS: Array<{
  id: Exclude<SubtitleFontId, 'custom'>;
  name: string;
  fontFamily: string;
}> = [
  {
    id: 'sans',
    name: 'Sans',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif",
  },
  {
    id: 'serif',
    name: 'Serif',
    fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif",
  },
  {
    id: 'mono',
    name: 'Mono',
    fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  },
  {
    id: 'rounded',
    name: 'Rounded',
    fontFamily: "'SF Pro Rounded', 'Nunito', 'Quicksand', ui-rounded, sans-serif",
  },
  {
    id: 'casual',
    name: 'Casual',
    fontFamily: "'Comic Sans MS', 'Marker Felt', 'Trebuchet MS', cursive, sans-serif",
  },
  {
    id: 'condensed',
    name: 'Condensed',
    fontFamily: "'Barlow Condensed', 'Arial Narrow', 'Roboto Condensed', sans-serif",
  },
  {
    id: 'impact',
    name: 'Impact',
    fontFamily: "'Bebas Neue', Impact, 'Haettenschweiler', 'Arial Black', sans-serif",
  },
];

export const SUBTITLE_PRESETS: SubtitlePresetDefinition[] = [
  {
    id: 'anikura',
    name: 'Fuyutsuki',
    patch: {
      font: 'sans',
      sizePercent: 100,
      weight: 700,
      italic: false,
      letterSpacing: 1,
      textColor: '#FFFFFF',
      edgeStyle: 'soft-glow',
      edgeColor: '#000000',
      edgeThickness: 2.0,
      boxOpacity: 0,
    },
  },
  {
    id: 'classic-box',
    name: 'Classic box',
    patch: {
      font: 'sans',
      sizePercent: 100,
      weight: 600,
      italic: false,
      letterSpacing: 0,
      textColor: '#FFFFFF',
      edgeStyle: 'none',
      edgeColor: '#000000',
      edgeThickness: 0,
      boxOpacity: 75,
    },
  },
  {
    id: 'fansub',
    name: 'Fansub',
    patch: {
      font: 'rounded',
      sizePercent: 110,
      weight: 800,
      italic: false,
      letterSpacing: 0.5,
      textColor: '#FFFFFF',
      edgeStyle: 'outline',
      edgeColor: '#1E3A8A',
      edgeThickness: 2.5,
      boxOpacity: 0,
    },
  },
  {
    id: 'yellow',
    name: 'Yellow',
    patch: {
      font: 'sans',
      sizePercent: 105,
      weight: 700,
      italic: false,
      letterSpacing: 0,
      textColor: '#FDE047',
      edgeStyle: 'drop-shadow',
      edgeColor: '#000000',
      edgeThickness: 2.0,
      boxOpacity: 0,
    },
  },
  {
    id: 'cinema',
    name: 'Cinema',
    patch: {
      font: 'serif',
      sizePercent: 100,
      weight: 500,
      italic: true,
      letterSpacing: 0.5,
      textColor: '#F8FAFC',
      edgeStyle: 'drop-shadow',
      edgeColor: '#000000',
      edgeThickness: 1.5,
      boxOpacity: 0,
    },
  },
  {
    id: 'large-clear',
    name: 'Large & clear',
    patch: {
      font: 'sans',
      sizePercent: 135,
      weight: 700,
      italic: false,
      letterSpacing: 0.5,
      textColor: '#FFFFFF',
      edgeStyle: 'outline',
      edgeColor: '#000000',
      edgeThickness: 2.0,
      boxOpacity: 55,
    },
  },
];

export const SUBTITLE_TEXT_COLORS = [
  '#FFFFFF',
  '#F5E6C8',
  '#FDE047',
  '#7DD3FC',
  '#86EFAC',
  '#F9A8D4',
];

export const SUBTITLE_EDGE_COLORS = [
  '#000000',
  '#1E3A8A',
  '#4C1D95',
  '#FFFFFF',
];

export const WEIGHT_OPTIONS: Array<{ value: SubtitleWeight; label: string }> = [
  { value: 400, label: 'Regular' },
  { value: 500, label: 'Medium' },
  { value: 600, label: 'Semibold' },
  { value: 700, label: 'Bold' },
  { value: 800, label: 'Heavy' },
];

export const EDGE_STYLE_OPTIONS: Array<{ value: SubtitleEdgeStyle; label: string }> = [
  { value: 'soft-glow', label: 'Soft glow' },
  { value: 'outline', label: 'Outline' },
  { value: 'drop-shadow', label: 'Drop shadow' },
  { value: 'raised', label: 'Raised' },
  { value: 'none', label: 'None' },
];

export function resolveSubtitleFontFamily(sub: SubtitleStyleSettings): string {
  if (sub.font === 'custom' && sub.customFontName) {
    return `'${sub.customFontName}', ${SUBTITLE_FONTS[0].fontFamily}`;
  }
  return (
    SUBTITLE_FONTS.find((f) => f.id === sub.font)?.fontFamily ??
    SUBTITLE_FONTS[0].fontFamily
  );
}

export function buildEdgeShadow(
  edgeStyle: SubtitleEdgeStyle,
  edgeColor: string,
  thickness: number
): string {
  const t = Math.max(0, Number.isFinite(thickness) ? thickness : 0);
  if (edgeStyle === 'none' || t === 0) return 'none';
  if (edgeStyle === 'soft-glow') {
    return `0 0 ${Math.max(2, t * 2)}px ${edgeColor}, 0 1px ${Math.max(3, t * 3)}px rgba(0,0,0,0.85)`;
  }
  if (edgeStyle === 'drop-shadow') {
    return `${t}px ${t}px ${Math.max(1, t * 1.4)}px ${edgeColor}`;
  }
  if (edgeStyle === 'raised') {
    return `0 -1px 0 rgba(255,255,255,0.28), 0 ${Math.max(1, t)}px 0 ${edgeColor}, 0 ${t + 1.5}px 3px rgba(0,0,0,0.75)`;
  }
  // outline
  const offsets = [
    [-t, -t],
    [0, -t],
    [t, -t],
    [-t, 0],
    [t, 0],
    [-t, t],
    [0, t],
    [t, t],
  ];
  return offsets.map(([x, y]) => `${x}px ${y}px 0 ${edgeColor}`).join(', ');
}

export function computeSubtitlePreviewStyle(
  sub: SubtitleStyleSettings,
  baseFontSizePx = 14
): CSSProperties {
  const fontSizePx = Number(((baseFontSizePx * sub.sizePercent) / 100).toFixed(2));
  const opacityAlpha = Math.max(0, Math.min(1, sub.boxOpacity / 100));
  return {
    fontFamily: resolveSubtitleFontFamily(sub),
    fontSize: `${fontSizePx}px`,
    fontWeight: sub.weight,
    fontStyle: sub.italic ? 'italic' : 'normal',
    letterSpacing: `${sub.letterSpacing}px`,
    color: sub.textColor,
    textShadow: buildEdgeShadow(sub.edgeStyle, sub.edgeColor, sub.edgeThickness),
    backgroundColor: opacityAlpha > 0 ? `rgba(0, 0, 0, ${opacityAlpha.toFixed(2)})` : 'transparent',
    padding: opacityAlpha > 0 ? '4px 10px' : '2px 6px',
    borderRadius: opacityAlpha > 0 ? '6px' : '0px',
    lineHeight: 1.4,
    whiteSpace: 'pre-line',
  };
}

export function applySubtitlePreset(
  current: SubtitleStyleSettings,
  presetId: Exclude<SubtitlePresetId, 'custom'>
): SubtitleStyleSettings {
  const preset = SUBTITLE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return current;
  return {
    ...current,
    ...preset.patch,
    preset: presetId,
  };
}

export function formatHeightLabel(heightOffset: number): string {
  if (heightOffset <= 2) return 'Bottom';
  if (heightOffset <= 15) return 'Low';
  if (heightOffset <= 30) return 'Elevated';
  return 'High';
}

export function mergeSettingsWithDefaults(saved: unknown): AppSettingsState {
  const obj =
    saved && typeof saved === 'object' && !Array.isArray(saved)
      ? (saved as Partial<AppSettingsState>)
      : {};
  const rawSub =
    obj.subtitles && typeof obj.subtitles === 'object'
      ? (obj.subtitles as Partial<SubtitleStyleSettings>)
      : {};
  const rawKeys =
    obj.keyboardShortcuts && typeof obj.keyboardShortcuts === 'object'
      ? (obj.keyboardShortcuts as Partial<KeyboardShortcutsMap>)
      : {};

  const rawAmbientIntensity = obj.ambientColorIntensity;
  const ambientColorIntensity = typeof rawAmbientIntensity === 'number' && Number.isFinite(rawAmbientIntensity)
    ? Math.round(Math.max(0, Math.min(100, rawAmbientIntensity)))
    : DEFAULT_APP_SETTINGS.ambientColorIntensity;
  const dynamicAmbientColors = typeof obj.dynamicAmbientColors === 'boolean'
    ? obj.dynamicAmbientColors
    : DEFAULT_APP_SETTINGS.dynamicAmbientColors;

  return {
    ...DEFAULT_APP_SETTINGS,
    ...obj,
    dynamicAmbientColors,
    fullPageAmbientColors:
      typeof obj.fullPageAmbientColors === 'boolean'
        ? obj.fullPageAmbientColors
        : DEFAULT_APP_SETTINGS.fullPageAmbientColors,
    ambientColorIntensity,
    subtitles: {
      ...DEFAULT_SUBTITLE_STYLE,
      ...rawSub,
      customFonts: Array.isArray(rawSub.customFonts)
        ? rawSub.customFonts.filter(
            (f): f is CustomFontEntry =>
              Boolean(f && typeof f.name === 'string' && typeof f.dataUrl === 'string')
          )
        : undefined,
    },
    keyboardShortcuts: {
      ...DEFAULT_KEYBOARD_SHORTCUTS,
      ...rawKeys,
    },
    notifyNewEpisodes:
      typeof obj.notifyNewEpisodes === 'boolean'
        ? obj.notifyNewEpisodes
        : DEFAULT_APP_SETTINGS.notifyNewEpisodes,
    notifySocial:
      typeof obj.notifySocial === 'boolean'
        ? obj.notifySocial
        : DEFAULT_APP_SETTINGS.notifySocial,
    notifyAppUpdates:
      typeof obj.notifyAppUpdates === 'boolean'
        ? obj.notifyAppUpdates
        : DEFAULT_APP_SETTINGS.notifyAppUpdates,
    episodeReminderTiming:
      obj.episodeReminderTiming === 'air-time' ||
      obj.episodeReminderTiming === '15m' ||
      obj.episodeReminderTiming === '1h' ||
      obj.episodeReminderTiming === 'off'
        ? obj.episodeReminderTiming
        : DEFAULT_APP_SETTINGS.episodeReminderTiming,
    reduceMotion:
      typeof obj.reduceMotion === 'boolean'
        ? obj.reduceMotion
        : DEFAULT_APP_SETTINGS.reduceMotion,
    startPage:
      obj.startPage === '/' ||
      obj.startPage === '/discover' ||
      obj.startPage === '/schedule' ||
      obj.startPage === '/my'
        ? obj.startPage
        : DEFAULT_APP_SETTINGS.startPage,
    videoTuning: mergeVideoTuning(obj.videoTuning),
    playbackSpeed:
      typeof obj.playbackSpeed === 'number' &&
      Number.isFinite(obj.playbackSpeed) &&
      obj.playbackSpeed >= 0.25 &&
      obj.playbackSpeed <= 4
        ? obj.playbackSpeed
        : DEFAULT_APP_SETTINGS.playbackSpeed,
  };
}

export const DEFAULT_VIDEO_TUNING: VideoTuningSettings = {
  outputPreset: 'native-edr',
  hdrPeakDetection: true,
  toneMapping: 'auto',
};

export const VIDEO_OUTPUT_PRESETS: Array<{
  id: VideoOutputPreset;
  label: string;
  description: string;
}> = [
  {
    id: 'native-edr',
    label: 'Native EDR',
    description: 'Best for HDR-capable iPhones and iPads.',
  },
  {
    id: 'sdr-tone-mapped',
    label: 'SDR tone mapped',
    description: 'More predictable whites and blacks on SDR-style output.',
  },
  {
    id: 'compatibility',
    label: 'Compatibility',
    description: 'Closest to the older iOS MPV behavior.',
  },
  {
    id: 'custom',
    label: 'Custom',
    description: 'Use your advanced values below.',
  },
];

export const TONE_MAPPING_OPTIONS: Array<{
  id: ToneMappingMode;
  label: string;
}> = [
  { id: 'auto', label: 'Auto' },
  { id: 'bt.2390', label: 'BT.2390' },
  { id: 'mobius', label: 'Mobius' },
  { id: 'reinhard', label: 'Reinhard' },
  { id: 'hable', label: 'Hable' },
  { id: 'gamma', label: 'Gamma' },
  { id: 'clip', label: 'Clip' },
  { id: 'deband', label: 'Deband' },
];

const VALID_VIDEO_PRESETS = new Set<VideoOutputPreset>([
  'native-edr',
  'sdr-tone-mapped',
  'compatibility',
  'custom',
]);

const VALID_TONE_MAPPINGS = new Set<ToneMappingMode>([
  'auto',
  'bt.2390',
  'mobius',
  'reinhard',
  'hable',
  'gamma',
  'clip',
  'deband',
]);

function clampVideoPercent(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.round(Math.max(min, Math.min(max, val)));
}

export function mergeVideoTuning(raw: unknown): VideoTuningSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_VIDEO_TUNING };
  }
  const obj = raw as Partial<VideoTuningSettings>;
  const merged: VideoTuningSettings = {
    outputPreset:
      obj.outputPreset && VALID_VIDEO_PRESETS.has(obj.outputPreset)
        ? obj.outputPreset
        : DEFAULT_VIDEO_TUNING.outputPreset,
    hdrPeakDetection:
      typeof obj.hdrPeakDetection === 'boolean'
        ? obj.hdrPeakDetection
        : DEFAULT_VIDEO_TUNING.hdrPeakDetection,
    toneMapping:
      obj.toneMapping && VALID_TONE_MAPPINGS.has(obj.toneMapping)
        ? obj.toneMapping
        : DEFAULT_VIDEO_TUNING.toneMapping,
  };
  const brightness = clampVideoPercent(obj.brightness, 50, 150);
  const contrast = clampVideoPercent(obj.contrast, 50, 150);
  const saturation = clampVideoPercent(obj.saturation, 0, 200);
  if (brightness !== undefined) merged.brightness = brightness;
  if (contrast !== undefined) merged.contrast = contrast;
  if (saturation !== undefined) merged.saturation = saturation;
  return merged;
}

/**
 * Applies lightweight visual tone adjustments to HTML5 <video> output using
 * standard CSS filters (brightness, contrast, saturate).
 */
export function computeVideoTuningFilter(tuning: VideoTuningSettings): string | undefined {
  const userBrightness =
    typeof tuning.brightness === 'number' && Number.isFinite(tuning.brightness)
      ? Math.max(0.5, Math.min(1.5, tuning.brightness / 100))
      : 1;
  const userContrast =
    typeof tuning.contrast === 'number' && Number.isFinite(tuning.contrast)
      ? Math.max(0.5, Math.min(1.5, tuning.contrast / 100))
      : 1;
  const userSaturate =
    typeof tuning.saturation === 'number' && Number.isFinite(tuning.saturation)
      ? Math.max(0, Math.min(2, tuning.saturation / 100))
      : 1;

  let brightness = userBrightness;
  let contrast = userContrast;
  let saturate = userSaturate;

  if (tuning.outputPreset === 'sdr-tone-mapped') {
    brightness *= 0.99;
    contrast *= 0.96;
    saturate *= 0.97;
  } else if (tuning.outputPreset === 'compatibility') {
    contrast *= 1.02;
  }

  switch (tuning.toneMapping) {
    case 'bt.2390':
      contrast *= 1.03;
      break;
    case 'mobius':
      brightness *= 1.02;
      break;
    case 'reinhard':
      contrast *= 0.96;
      brightness *= 1.02;
      break;
    case 'hable':
      contrast *= 1.05;
      saturate *= 0.98;
      break;
    case 'gamma':
      brightness *= 1.04;
      break;
    case 'clip':
      contrast *= 1.06;
      break;
    case 'deband':
      contrast *= 0.98;
      saturate *= 1.02;
      break;
    case 'auto':
    default:
      break;
  }

  if (
    Math.abs(brightness - 1) < 0.001 &&
    Math.abs(contrast - 1) < 0.001 &&
    Math.abs(saturate - 1) < 0.001
  ) {
    return undefined;
  }

  return `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)})`;
}

