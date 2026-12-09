import { useRef, useState } from 'react';
import { Play, Pause, Plus, RotateCcw, Captions, Volume2 } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import {
  DEFAULT_PREVIEW_TEXT,
  EDGE_STYLE_OPTIONS,
  SUBTITLE_EDGE_COLORS,
  SUBTITLE_FONTS,
  SUBTITLE_PRESETS,
  SUBTITLE_TEXT_COLORS,
  WEIGHT_OPTIONS,
  applySubtitlePreset,
  computeSubtitlePreviewStyle,
  formatHeightLabel,
} from '../../utils/settingsData';
import {
  SettingsRangeSlider,
  SettingsRow,
  SettingsSection,
  SettingsSwitch,
} from './SettingsPrimitives';

export function SubtitlesTab() {
  const {
    settings,
    updateSettings,
    updateSubtitles,
    resetSubtitleStyle,
    playUiFeedbackSound,
    showToast,
  } = useAppState();

  const [previewBg, setPreviewBg] = useState<'black' | 'white'>('black');
  const [controlsUp, setControlsUp] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sub = settings.subtitles;
  const previewStyle = computeSubtitlePreviewStyle(sub, 13.5);
  const bottomOffsetPx = (controlsUp ? 52 : 14) + Math.round(sub.heightOffset * 1.6);

  const handleFontUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rawName = file.name.replace(/\.(ttf|otf|woff2?|eot)$/i, '');
    const safeName = rawName.replace(/[^a-zA-Z0-9_-]/g, '') || 'CustomFont';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSubtitles({
          font: 'custom',
          customFontName: safeName,
          customFontDataUrl: reader.result,
          preset: 'custom',
        });
        showToast(`Loaded custom font "${rawName}"`);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
        Subtitles
      </h2>

      {/* Sticky Live Preview Box */}
      <div className="sticky top-0 z-10 -mx-1 bg-gray-100/95 px-1 pt-1 pb-3 backdrop-blur-md dark:bg-[#0A0A0C]/95">
        <div
          data-testid="subtitle-live-preview"
          className={`relative flex h-40 w-full items-end justify-center overflow-hidden rounded-2xl border border-black/15 transition-colors sm:h-48 dark:border-white/10 ${
            previewBg === 'black' ? 'bg-black' : 'bg-[#F8FAFC]'
          }`}
        >
          {/* Optional Mock Controls Overlay when "Controls up" is active */}
          {controlsUp && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pt-6 pb-2.5">
              <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-white/25">
                <div className="h-full w-2/5 rounded-full bg-[#F472B6]" />
              </div>
              <div className="flex items-center justify-between text-white/90">
                <div className="flex items-center gap-3">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <Volume2 className="h-3.5 w-3.5" />
                  <span className="font-mono text-[10px] tabular-nums">08:42 / 23:40</span>
                </div>
                <Captions className="h-3.5 w-3.5 text-[#F472B6]" />
              </div>
            </div>
          )}

          {/* Live Caption Text */}
          <div
            style={{ bottom: `${bottomOffsetPx}px` }}
            className={`relative z-20 max-w-[90%] text-center transition-all duration-150 ${
              settings.subtitlesEnabled ? 'opacity-100' : 'opacity-35'
            }`}
          >
            <span data-testid="subtitle-preview-span" style={previewStyle}>
              {sub.previewText || DEFAULT_PREVIEW_TEXT}
            </span>
          </div>
        </div>

        {/* Preview Controls Row (Black | White) and (Playing | Controls up) */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
          <div
            role="group"
            aria-label="Preview backdrop colour"
            className="inline-flex rounded-full border border-black/10 bg-white p-1 dark:border-white/10 dark:bg-[#141416]"
          >
            <button
              type="button"
              onClick={() => setPreviewBg('black')}
              className={`min-h-[34px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                previewBg === 'black'
                  ? 'bg-gray-900 text-white dark:bg-zinc-800 dark:text-white'
                  : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              Black
            </button>
            <button
              type="button"
              onClick={() => setPreviewBg('white')}
              className={`min-h-[34px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                previewBg === 'white'
                  ? 'bg-gray-900 text-white dark:bg-zinc-800 dark:text-white'
                  : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              White
            </button>
          </div>

          <div
            role="group"
            aria-label="Preview player overlay state"
            className="inline-flex rounded-full border border-black/10 bg-white p-1 dark:border-white/10 dark:bg-[#141416]"
          >
            <button
              type="button"
              onClick={() => setControlsUp(false)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                !controlsUp
                  ? 'bg-gray-900 text-white dark:bg-zinc-800 dark:text-white'
                  : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              {!controlsUp && <Pause className="hidden" aria-hidden="true" />}
              <span>Playing</span>
            </button>
            <button
              type="button"
              onClick={() => setControlsUp(true)}
              className={`min-h-[34px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                controlsUp
                  ? 'bg-gray-900 text-white dark:bg-zinc-800 dark:text-white'
                  : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              Controls up
            </button>
          </div>
        </div>
      </div>

      {/* Presets */}
      <SettingsSection title="Presets">
        <div className="grid grid-cols-2 gap-2.5 p-3.5 sm:grid-cols-3">
          {SUBTITLE_PRESETS.map((preset) => {
            const active = sub.preset === preset.id;
            const sampleStyle = computeSubtitlePreviewStyle(
              { ...sub, ...preset.patch },
              16
            );
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  playUiFeedbackSound();
                  updateSubtitles(applySubtitlePreset(sub, preset.id));
                  showToast(`Applied "${preset.name}" subtitle preset`);
                }}
                aria-pressed={active}
                className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border p-3 transition-colors ${
                  active
                    ? 'border-[#F472B6] bg-[#F472B6]/14'
                    : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.06] dark:border-white/10 dark:bg-zinc-900/60 dark:hover:bg-zinc-800/80'
                }`}
              >
                <span style={sampleStyle}>Aa</span>
                <span className="text-xs font-medium text-gray-700 dark:text-zinc-300">
                  {preset.name}
                </span>
              </button>
            );
          })}
        </div>
      </SettingsSection>

      {/* Text Section */}
      <SettingsSection title="Text">
        <div className="space-y-3 px-4 py-3.5">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">Font</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {SUBTITLE_FONTS.map((fontOption) => {
              const active = sub.font === fontOption.id;
              return (
                <button
                  key={fontOption.id}
                  type="button"
                  onClick={() => {
                    playUiFeedbackSound();
                    updateSubtitles({ font: fontOption.id, preset: 'custom' });
                  }}
                  aria-pressed={active}
                  className={`flex min-h-[76px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? 'border-[#F472B6] bg-[#F472B6]/14'
                      : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.06] dark:border-white/10 dark:bg-zinc-900/60 dark:hover:bg-zinc-800/80'
                  }`}
                >
                  <span
                    className="text-xl font-bold text-gray-900 dark:text-white"
                    style={{ fontFamily: fontOption.fontFamily }}
                  >
                    Aa
                  </span>
                  <span className="text-xs font-medium text-gray-600 dark:text-zinc-400">
                    {fontOption.name}
                  </span>
                </button>
              );
            })}

            {/* Upload a font button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`flex min-h-[76px] flex-col items-start justify-between rounded-xl border border-dashed p-3 text-left transition-colors ${
                sub.font === 'custom' && sub.customFontName
                  ? 'border-[#F472B6] bg-[#F472B6]/14'
                  : 'border-black/20 hover:bg-black/[0.04] dark:border-white/20 dark:hover:bg-white/[0.04]'
              }`}
            >
              <Plus className="h-5 w-5 text-gray-500 dark:text-zinc-400" aria-hidden="true" />
              <span className="text-xs font-medium text-gray-600 dark:text-zinc-400">
                {sub.customFontName ? sub.customFontName : 'Upload a font'}
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              aria-label="Upload custom subtitle font"
              onChange={handleFontUpload}
              className="hidden"
            />
          </div>
          <p className="text-xs text-gray-600 dark:text-zinc-400">
            Uploaded fonts stay on this device.
          </p>
        </div>

        <SettingsRangeSlider
          id="subtitle-size-slider"
          label="Size"
          valueLabel={`${sub.sizePercent}%`}
          value={sub.sizePercent}
          min={50}
          max={200}
          step={5}
          onChange={(sizePercent) =>
            updateSubtitles({ sizePercent, preset: 'custom' })
          }
        />

        {/* Weight Segmented Pills */}
        <div className="space-y-2.5 px-4 py-3.5">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">
            Weight
          </p>
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-black/10 bg-black/[0.03] p-1.5 dark:border-white/10 dark:bg-zinc-900/70">
            {WEIGHT_OPTIONS.map((w) => {
              const active = sub.weight === w.value;
              return (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => {
                    playUiFeedbackSound();
                    updateSubtitles({ weight: w.value, preset: 'custom' });
                  }}
                  aria-pressed={active}
                  className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border border-black/15 bg-white text-gray-900 shadow-sm dark:border-white/20 dark:bg-zinc-800 dark:text-white'
                      : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>

        <SettingsRow label="Italic">
          <SettingsSwitch
            label="Italic subtitles"
            checked={sub.italic}
            onChange={(italic) => updateSubtitles({ italic, preset: 'custom' })}
          />
        </SettingsRow>

        <SettingsRangeSlider
          id="subtitle-letter-spacing"
          label="Letter spacing"
          valueLabel={
            sub.letterSpacing > 0
              ? `+${sub.letterSpacing}`
              : String(sub.letterSpacing)
          }
          value={sub.letterSpacing}
          min={-2}
          max={6}
          step={0.5}
          onChange={(letterSpacing) =>
            updateSubtitles({ letterSpacing, preset: 'custom' })
          }
        />

        {/* Text colour */}
        <div className="space-y-3 px-4 py-3.5">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">
            Text colour
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {SUBTITLE_TEXT_COLORS.map((hex) => {
              const active = sub.textColor.toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Text colour ${hex}`}
                  aria-pressed={active}
                  onClick={() => {
                    playUiFeedbackSound();
                    updateSubtitles({ textColor: hex, preset: 'custom' });
                  }}
                  className={`h-9 w-9 rounded-full transition-transform hover:scale-105 ${
                    active
                      ? 'ring-2 ring-gray-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-[#121214]'
                      : 'ring-1 ring-black/20 dark:ring-white/20'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <label
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full ring-1 ring-black/20 transition-transform hover:scale-105 dark:ring-white/30"
              style={{
                background:
                  'conic-gradient(from 0deg, #ef4444, #eab308, #22c55e, #06b6d4, #6366f1, #ec4899, #ef4444)',
              }}
              title="Custom text colour"
            >
              <span className="h-6 w-6 rounded-full bg-white dark:bg-[#121214]" />
              <input
                type="color"
                aria-label="Custom subtitle text colour"
                value={sub.textColor}
                onChange={(e) =>
                  updateSubtitles({ textColor: e.target.value, preset: 'custom' })
                }
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </SettingsSection>

      {/* Edge Section */}
      <SettingsSection title="Edge">
        <div className="space-y-2.5 px-4 py-3.5">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">
            Style
          </p>
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-black/10 bg-black/[0.03] p-1.5 dark:border-white/10 dark:bg-zinc-900/70">
            {EDGE_STYLE_OPTIONS.map((opt) => {
              const active = sub.edgeStyle === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    playUiFeedbackSound();
                    updateSubtitles({ edgeStyle: opt.value, preset: 'custom' });
                  }}
                  aria-pressed={active}
                  className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border border-black/15 bg-white text-gray-900 shadow-sm dark:border-white/20 dark:bg-zinc-800 dark:text-white'
                      : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 px-4 py-3.5">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">
            Edge colour
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {SUBTITLE_EDGE_COLORS.map((hex) => {
              const active = sub.edgeColor.toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Edge colour ${hex}`}
                  aria-pressed={active}
                  onClick={() => {
                    playUiFeedbackSound();
                    updateSubtitles({ edgeColor: hex, preset: 'custom' });
                  }}
                  className={`h-9 w-9 rounded-full transition-transform hover:scale-105 ${
                    active
                      ? 'ring-2 ring-gray-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-[#121214]'
                      : 'ring-1 ring-black/20 dark:ring-white/20'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <label
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full ring-1 ring-black/20 transition-transform hover:scale-105 dark:ring-white/30"
              style={{
                background:
                  'conic-gradient(from 0deg, #ef4444, #eab308, #22c55e, #06b6d4, #6366f1, #ec4899, #ef4444)',
              }}
              title="Custom edge colour"
            >
              <span className="h-6 w-6 rounded-full bg-[#121214]" />
              <input
                type="color"
                aria-label="Custom subtitle edge colour"
                value={sub.edgeColor}
                onChange={(e) =>
                  updateSubtitles({ edgeColor: e.target.value, preset: 'custom' })
                }
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <SettingsRangeSlider
          id="subtitle-edge-thickness"
          label="Thickness"
          valueLabel={`${sub.edgeThickness.toFixed(1)}px`}
          value={sub.edgeThickness}
          min={0}
          max={5}
          step={0.5}
          onChange={(edgeThickness) =>
            updateSubtitles({ edgeThickness, preset: 'custom' })
          }
        />
      </SettingsSection>

      {/* Background Section */}
      <SettingsSection title="Background">
        <SettingsRangeSlider
          id="subtitle-box-opacity"
          label="Box opacity"
          valueLabel={sub.boxOpacity === 0 ? 'Off' : `${sub.boxOpacity}%`}
          value={sub.boxOpacity}
          min={0}
          max={100}
          step={5}
          onChange={(boxOpacity) =>
            updateSubtitles({ boxOpacity, preset: 'custom' })
          }
        />
      </SettingsSection>

      {/* Placement and timing */}
      <SettingsSection title="Placement and timing">
        <SettingsRow
          label="Show subtitles"
          description="Turn captions on by default when an episode has them."
        >
          <SettingsSwitch
            label="Show subtitles"
            checked={settings.subtitlesEnabled}
            onChange={(subtitlesEnabled) => updateSettings({ subtitlesEnabled })}
          />
        </SettingsRow>

        <SettingsRangeSlider
          id="subtitle-height"
          label="Height"
          valueLabel={formatHeightLabel(sub.heightOffset)}
          description="Lift captions off faces and on-screen text."
          value={sub.heightOffset}
          min={0}
          max={40}
          step={2}
          onChange={(heightOffset) => updateSubtitles({ heightOffset })}
        />

        <SettingsRangeSlider
          id="subtitle-delay"
          label="Delay"
          valueLabel={`${sub.delaySeconds > 0 ? `+${sub.delaySeconds}` : sub.delaySeconds}s`}
          description="Positive shows captions later. Fine-tune per episode with [ and ] while watching."
          value={sub.delaySeconds}
          min={-5}
          max={5}
          step={0.5}
          onChange={(delaySeconds) => updateSubtitles({ delaySeconds })}
        />
      </SettingsSection>

      {/* Preview text + Reset */}
      <div className="space-y-3">
        <SettingsSection title="Preview text">
          <div className="p-3.5">
            <label htmlFor="subtitle-preview-text" className="sr-only">
              Preview text
            </label>
            <textarea
              id="subtitle-preview-text"
              rows={2}
              value={sub.previewText}
              onChange={(e) => updateSubtitles({ previewText: e.target.value })}
              className="w-full resize-none rounded-xl border border-black/15 bg-black/[0.03] px-3.5 py-2.5 text-sm font-medium text-gray-900 focus:border-[#0A84FF] focus:outline-none dark:border-white/15 dark:bg-zinc-900/70 dark:text-white"
            />
          </div>
        </SettingsSection>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              playUiFeedbackSound();
              resetSubtitleStyle();
            }}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-gray-900 transition-colors hover:bg-black/5 dark:border-white/15 dark:bg-[#121214] dark:text-white dark:hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset subtitle style</span>
          </button>
        </div>
      </div>
    </div>
  );
}
