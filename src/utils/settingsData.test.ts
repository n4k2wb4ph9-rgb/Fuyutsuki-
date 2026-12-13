import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_SUBTITLE_STYLE,
  PALETTE_PRESETS,
  ACCENT_COLOR_SWATCHES,
  SUBTITLE_PRESETS,
  applySubtitlePreset,
  buildEdgeShadow,
  computeSubtitlePreviewStyle,
  formatHeightLabel,
  mergeSettingsWithDefaults,
} from './settingsData';

test('mergeSettingsWithDefaults preserves defaults when partial or legacy storage is loaded', () => {
  const legacy = {
    theme: 'light',
    autoplayNext: false,
  };
  const merged = mergeSettingsWithDefaults(legacy);
  assert.equal(merged.theme, 'light');
  assert.equal(merged.autoplayNext, false);
  assert.equal(merged.seekStepSeconds, DEFAULT_APP_SETTINGS.seekStepSeconds);
  assert.equal(merged.dynamicAmbientColors, true);
  assert.equal(merged.subtitles.preset, 'anikura');
  assert.equal(merged.keyboardShortcuts.playPause, 'Space / K');
  assert.equal(merged.ambientColorIntensity, 55);
  assert.equal(merged.dynamicAmbientColors, true);
});

test('mergeSettingsWithDefaults clamps artwork color intensity and defaults invalid values', () => {
  assert.equal(mergeSettingsWithDefaults({ ambientColorIntensity: -20 }).ambientColorIntensity, 0);
  assert.equal(mergeSettingsWithDefaults({ ambientColorIntensity: 140 }).ambientColorIntensity, 100);
  assert.equal(mergeSettingsWithDefaults({ ambientColorIntensity: 'invalid' }).ambientColorIntensity, 55);
  assert.equal(mergeSettingsWithDefaults({ ambientColorIntensity: null }).ambientColorIntensity, 55);
  assert.equal(mergeSettingsWithDefaults({ ambientColorIntensity: Number.NaN }).ambientColorIntensity, 55);
});

test('dynamic ambient colors default on and can be disabled persistently', () => {
  assert.equal(DEFAULT_APP_SETTINGS.dynamicAmbientColors, true);
  assert.equal(mergeSettingsWithDefaults({ dynamicAmbientColors: false }).dynamicAmbientColors, false);
  assert.equal(mergeSettingsWithDefaults({ dynamicAmbientColors: 'off' }).dynamicAmbientColors, true);
});

test('applySubtitlePreset updates font, colors, edge, and background opacity cleanly', () => {
  const yellow = applySubtitlePreset(DEFAULT_SUBTITLE_STYLE, 'yellow');
  assert.equal(yellow.preset, 'yellow');
  assert.equal(yellow.textColor, '#FDE047');
  assert.equal(yellow.edgeStyle, 'drop-shadow');

  const classicBox = applySubtitlePreset(DEFAULT_SUBTITLE_STYLE, 'classic-box');
  assert.equal(classicBox.boxOpacity, 75);
  assert.equal(classicBox.edgeStyle, 'none');

  const cinema = applySubtitlePreset(DEFAULT_SUBTITLE_STYLE, 'cinema');
  assert.equal(cinema.font, 'serif');
  assert.equal(cinema.italic, true);
});

test('computeSubtitlePreviewStyle returns accurate inline styling values', () => {
  const style = computeSubtitlePreviewStyle({
    ...DEFAULT_SUBTITLE_STYLE,
    sizePercent: 150,
    weight: 800,
    italic: true,
    letterSpacing: 2,
    textColor: '#FDE047',
    boxOpacity: 60,
    edgeStyle: 'outline',
    edgeColor: '#1E3A8A',
    edgeThickness: 2,
  });

  assert.equal(style.fontSize, '21px');
  assert.equal(style.fontWeight, 800);
  assert.equal(style.fontStyle, 'italic');
  assert.equal(style.letterSpacing, '2px');
  assert.equal(style.color, '#FDE047');
  assert.equal(style.backgroundColor, 'rgba(0, 0, 0, 0.60)');
  assert.ok(typeof style.textShadow === 'string' && style.textShadow.includes('#1E3A8A'));
});

test('buildEdgeShadow returns none when edge style is none or thickness is zero', () => {
  assert.equal(buildEdgeShadow('none', '#000000', 2), 'none');
  assert.equal(buildEdgeShadow('outline', '#000000', 0), 'none');
  assert.notEqual(buildEdgeShadow('soft-glow', '#000000', 2), 'none');
});

test('palette presets and accent swatches include required options', () => {
  assert.equal(PALETTE_PRESETS.length, 25);
  assert.equal(PALETTE_PRESETS[0].id, 'anikura');
  assert.equal(PALETTE_PRESETS[0].locked, false);
  assert.equal(ACCENT_COLOR_SWATCHES.length, 28);
  assert.equal(SUBTITLE_PRESETS.length, 6);
  assert.equal(formatHeightLabel(0), 'Bottom');
  assert.equal(formatHeightLabel(20), 'Elevated');
});
