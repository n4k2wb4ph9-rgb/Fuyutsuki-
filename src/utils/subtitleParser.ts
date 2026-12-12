import type { CSSProperties } from 'react';
import type { SubtitleTrack } from '../api/stream';

export interface SubtitleCue {
  id: string;
  startSeconds: number;
  endSeconds: number;
  text: string;
}

export interface PlayerSubtitleTrack extends SubtitleTrack {
  id: string;
  normalizedLanguage: string;
  providerBadge: string;
  trackCode: string;
  resolvedUrl: string;
}

export interface LanguageGroup {
  language: string;
  count: number;
  tracks: PlayerSubtitleTrack[];
}

export type PlayerSubtitleFontId =
  | 'sans-serif'
  | 'serif'
  | 'monospace'
  | 'rounded'
  | 'casual'
  | 'arial-black';

export interface PlayerSubtitleAppearance {
  delaySeconds: number;
  font: PlayerSubtitleFontId;
  fontSizePx: number;
  bold: boolean;
  textColor: string;
  textOpacity: number; // 0..100
  backgroundColor: string;
  backgroundOpacity: number; // 0..100
  cornerRadiusPx: number;
  outlineEnabled: boolean;
  outlineColor: string;
  dropShadowEnabled: boolean;
  bottomOffsetPx: number;
  autoSyncReload: boolean;
  autoSyncCapture: boolean;
}

export const DEFAULT_PLAYER_SUBTITLE_APPEARANCE: PlayerSubtitleAppearance = {
  delaySeconds: 0,
  font: 'sans-serif',
  fontSizePx: 22,
  bold: true,
  textColor: '#FFFFFF',
  textOpacity: 100,
  backgroundColor: '#000000',
  backgroundOpacity: 35,
  cornerRadiusPx: 6,
  outlineEnabled: true,
  outlineColor: '#000000',
  dropShadowEnabled: true,
  bottomOffsetPx: 24,
  autoSyncReload: false,
  autoSyncCapture: false,
};

export const SUBTITLE_FONT_OPTIONS: Array<{
  id: PlayerSubtitleFontId;
  label: string;
  cssFamily: string;
}> = [
  {
    id: 'sans-serif',
    label: 'Sans-Serif',
    cssFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', sans-serif",
  },
  {
    id: 'serif',
    label: 'Serif',
    cssFamily: "'Playfair Display', Georgia, 'Times New Roman', serif",
  },
  {
    id: 'monospace',
    label: 'Monospace',
    cssFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  },
  {
    id: 'rounded',
    label: 'Rounded',
    cssFamily: "'SF Pro Rounded', 'Nunito', ui-rounded, sans-serif",
  },
  {
    id: 'casual',
    label: 'Casual',
    cssFamily: "'Trebuchet MS', 'Marker Felt', cursive, sans-serif",
  },
  {
    id: 'arial-black',
    label: 'Arial Black',
    cssFamily: "'Arial Black', Impact, 'Bebas Neue', sans-serif",
  },
];

export const SUBTITLE_SWATCH_COLORS: Array<{ label: string; hex: string }> = [
  { label: 'White', hex: '#FFFFFF' },
  { label: 'Yellow', hex: '#FDE047' },
  { label: 'Cyan', hex: '#22D3EE' },
  { label: 'Green', hex: '#4ADE80' },
  { label: 'Pink', hex: '#F472B6' },
  { label: 'Black', hex: '#000000' },
];

const LANGUAGE_ALIASES: Record<string, string> = {
  en: 'English',
  eng: 'English',
  english: 'English',
  es: 'Spanish',
  spa: 'Spanish',
  spanish: 'Spanish',
  espanol: 'Spanish',
  'español': 'Spanish',
  ja: 'Japanese',
  jp: 'Japanese',
  jpn: 'Japanese',
  japanese: 'Japanese',
  ar: 'Arabic',
  ara: 'Arabic',
  arabic: 'Arabic',
  fr: 'French',
  fre: 'French',
  fra: 'French',
  french: 'French',
  de: 'German',
  ger: 'German',
  deu: 'German',
  german: 'German',
  pt: 'Portuguese',
  por: 'Portuguese',
  portuguese: 'Portuguese',
  it: 'Italian',
  ita: 'Italian',
  italian: 'Italian',
  ko: 'Korean',
  kor: 'Korean',
  korean: 'Korean',
  zh: 'Chinese',
  chi: 'Chinese',
  zho: 'Chinese',
  chinese: 'Chinese',
};

export function getNormalizedLanguageName(rawLang?: string | null): string {
  const cleaned = (rawLang ?? '').trim();
  if (!cleaned) return 'English';
  const base = cleaned.split(/[-_(]/)[0]?.trim().toLowerCase() ?? '';
  if (LANGUAGE_ALIASES[cleaned.toLowerCase()]) {
    return LANGUAGE_ALIASES[cleaned.toLowerCase()];
  }
  if (LANGUAGE_ALIASES[base]) {
    return LANGUAGE_ALIASES[base];
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function extractTrackCode(track: SubtitleTrack, index: number): string {
  const source = `${track.label ?? ''} ${track.url ?? ''}`;
  const numMatch = /(\d{5,9})/.exec(source);
  if (numMatch) return numMatch[1];
  const hashSeed = Array.from(source).reduce(
    (acc, ch) => (acc * 33 + ch.charCodeAt(0)) % 900000,
    100000
  );
  return String(hashSeed + index);
}

export function groupSubtitlesByLanguage(
  tracks: PlayerSubtitleTrack[]
): LanguageGroup[] {
  const grouped = new Map<string, PlayerSubtitleTrack[]>();
  for (const track of tracks) {
    const lang = getNormalizedLanguageName(track.normalizedLanguage || track.lang);
    const list = grouped.get(lang) ?? [];
    list.push({ ...track, normalizedLanguage: lang });
    grouped.set(lang, list);
  }

  return Array.from(grouped.entries())
    .map(([language, items]) => ({
      language,
      count: items.length,
      tracks: items,
    }))
    .sort((a, b) => {
      if (a.language === 'English') return -1;
      if (b.language === 'English') return 1;
      return b.count - a.count || a.language.localeCompare(b.language);
    });
}

export function parseSubtitleTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.').split(/\s+/)[0] ?? '';
  if (!cleaned) return NaN;
  const parts = cleaned.split(':');
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    return Number.isFinite(mins) && Number.isFinite(secs) ? mins * 60 + secs : NaN;
  }
  if (parts.length === 3) {
    const hours = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    return Number.isFinite(hours) && Number.isFinite(mins) && Number.isFinite(secs)
      ? hours * 3600 + mins * 60 + secs
      : NaN;
  }
  return NaN;
}

export function stripSubtitleTags(rawText: string): string {
  return rawText
    .replace(/\{\\[^}]+\}/g, '') // ASS formatting overrides {\an8} etc.
    .replace(/<\/?(?:b|i|u|font|c|v|lang|ruby|rt)[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

export function parseSubtitleCues(rawContent: string): SubtitleCue[] {
  const normalized = rawContent
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (let blockIdx = 0; blockIdx < blocks.length; blockIdx += 1) {
    const lines = blocks[blockIdx]
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
    if (lines.length === 0) continue;

    // Skip WEBVTT / NOTE / STYLE / REGION headers
    const firstUpper = lines[0].trim().toUpperCase();
    if (
      firstUpper.startsWith('WEBVTT') ||
      firstUpper.startsWith('NOTE') ||
      firstUpper.startsWith('STYLE') ||
      firstUpper.startsWith('REGION')
    ) {
      continue;
    }

    const timingLineIdx = lines.findIndex((line) => line.includes('-->'));
    if (timingLineIdx === -1) continue;

    const timingLine = lines[timingLineIdx];
    const [rawStart, rawEndPart] = timingLine.split('-->');
    if (!rawStart || !rawEndPart) continue;

    const startSeconds = parseSubtitleTimestamp(rawStart);
    const endSeconds = parseSubtitleTimestamp(rawEndPart);
    if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || endSeconds <= startSeconds) {
      continue;
    }

    const bodyLines = lines.slice(timingLineIdx + 1);
    const text = stripSubtitleTags(bodyLines.join('\n'));
    if (!text) continue;

    cues.push({
      id: `cue-${cues.length}-${Math.round(startSeconds * 1000)}`,
      startSeconds,
      endSeconds,
      text,
    });
  }

  return cues.sort((a, b) => a.startSeconds - b.startSeconds);
}

export function findActiveSubtitleCue(
  cues: SubtitleCue[],
  currentTimeSeconds: number,
  delaySeconds = 0
): SubtitleCue | null {
  if (!Array.isArray(cues) || cues.length === 0 || !Number.isFinite(currentTimeSeconds)) {
    return null;
  }
  // Positive delay shows subtitles later, so compare against playback time minus delay
  const effectiveTime = currentTimeSeconds - delaySeconds;
  for (const cue of cues) {
    if (effectiveTime >= cue.startSeconds && effectiveTime <= cue.endSeconds) {
      return cue;
    }
  }
  return null;
}

function hexToRgba(hex: string, alphaPercent: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const alpha = Math.max(0, Math.min(1, alphaPercent / 100));
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
  }
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(2))})`;
}

export function buildCustomSubtitleStyle(
  appearance: PlayerSubtitleAppearance
): CSSProperties {
  const fontEntry =
    SUBTITLE_FONT_OPTIONS.find((f) => f.id === appearance.font) ??
    SUBTITLE_FONT_OPTIONS[0];

  const shadows: string[] = [];
  if (appearance.outlineEnabled) {
    const oc = appearance.outlineColor || '#000000';
    const px = 1.5;
    shadows.push(
      `${-px}px ${-px}px 0 ${oc}`,
      `0 ${-px}px 0 ${oc}`,
      `${px}px ${-px}px 0 ${oc}`,
      `${-px}px 0 0 ${oc}`,
      `${px}px 0 0 ${oc}`,
      `${-px}px ${px}px 0 ${oc}`,
      `0 ${px}px 0 ${oc}`,
      `${px}px ${px}px 0 ${oc}`
    );
  }
  if (appearance.dropShadowEnabled) {
    shadows.push('0 2px 6px rgba(0, 0, 0, 0.85)');
  }

  return {
    fontFamily: fontEntry.cssFamily,
    fontSize: `${appearance.fontSizePx}px`,
    fontWeight: appearance.bold ? 700 : 500,
    color: hexToRgba(appearance.textColor || '#FFFFFF', appearance.textOpacity),
    backgroundColor:
      appearance.backgroundOpacity > 0
        ? hexToRgba(appearance.backgroundColor || '#000000', appearance.backgroundOpacity)
        : 'transparent',
    borderRadius: `${appearance.cornerRadiusPx}px`,
    textShadow: shadows.length > 0 ? shadows.join(', ') : 'none',
    padding: appearance.backgroundOpacity > 0 ? '5px 14px' : '2px 8px',
    lineHeight: 1.38,
    whiteSpace: 'pre-line',
    textAlign: 'center',
  };
}
