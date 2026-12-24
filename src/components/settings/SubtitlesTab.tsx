import { useRef, useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import {
  DEFAULT_PREVIEW_TEXT,
  SUBTITLE_EDGE_COLORS,
  SUBTITLE_FONTS,
  SUBTITLE_TEXT_COLORS,
  WEIGHT_OPTIONS,
  computeSubtitlePreviewStyle,
  type SubtitleEdgeStyle,
  type SubtitleWeight,
} from '../../utils/settingsData';
import {
  SettingsActionButton,
  SettingsRangeSlider,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from './SettingsPrimitives';

const EDGE_DROPDOWN_OPTIONS: Array<{ value: SubtitleEdgeStyle; label: string }> = [
  { value: 'soft-glow', label: 'Soft glow' },
  { value: 'outline', label: 'Outline' },
  { value: 'drop-shadow', label: 'Drop shadow' },
  { value: 'none', label: 'None' },
];

async function registerFontFaceInBrowser(name: string, dataUrl: string): Promise<void> {
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  const face = new FontFace(name, `url(${dataUrl})`);
  const loaded = await face.load();
  document.fonts.add(loaded);
}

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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sub = settings.subtitles;
  const previewStyle = computeSubtitlePreviewStyle(sub, 16);
  const effectivePx = Math.round((16 * sub.sizePercent) / 100);
  const customFonts = sub.customFonts ?? (
    sub.customFontName && sub.customFontDataUrl
      ? [{ name: sub.customFontName, dataUrl: sub.customFontDataUrl }]
      : []
  );

  // Allow heightOffset 0..120px directly
  const clampedBottomOffset = Math.max(0, Math.min(120, sub.heightOffset));
  const previewBottomPx = 16 + Math.round(clampedBottomOffset * 0.65);

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast('Font file must be under 4 MB');
      return;
    }

    const rawName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').trim();
    const safeName = rawName.replace(/[^a-zA-Z0-9_-]/g, '') || 'CustomFont';

    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      try {
        await registerFontFaceInBrowser(safeName, dataUrl);
      } catch {
        // Still persist; CSS @font-face fallback will handle if supported
      }
      const nextCustomFonts = [
        ...customFonts.filter((f) => f.name !== safeName),
        { name: safeName, dataUrl },
      ];
      updateSubtitles({
        font: 'custom',
        customFontName: safeName,
        customFontDataUrl: dataUrl,
        customFonts: nextCustomFonts,
        preset: 'custom',
      });
      showToast(`Loaded font "${rawName}"`);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      {/* Live Subtitle Preview Box */}
      <div className="space-y-2.5">
        <div
          data-testid="subtitle-live-preview"
          className={`relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 transition-colors ${
            previewBg === 'black' ? 'bg-black' : 'bg-white'
          }`}
        >
          <div
            style={{ bottom: `${previewBottomPx}px` }}
            className={`absolute inset-x-0 flex justify-center px-4 text-center transition-all duration-150 ${
              settings.subtitlesEnabled ? 'opacity-100' : 'opacity-35'
            }`}
          >
            <span data-testid="subtitle-preview-span" style={previewStyle}>
              {sub.previewText || DEFAULT_PREVIEW_TEXT}
            </span>
          </div>
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              playUiFeedbackSound();
              setPreviewBg((prev) => (prev === 'black' ? 'white' : 'black'));
            }}
            className="min-h-[38px] rounded-lg border border-white/12 bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-white/25 hover:bg-white/10"
          >
            {previewBg === 'black' ? 'White background' : 'Black background'}
          </button>
        </div>
      </div>

      {/* Font & text */}
      <SettingsSection title="Font & text">
        <div className="space-y-3 p-4">
          <p className="text-sm font-semibold text-white">Font</p>
          <div className="grid grid-cols-2 gap-2.5">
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
                  className={`flex min-h-[76px] flex-col items-start justify-between rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-white/50 bg-white/10'
                      : 'border-white/10 bg-[#111111] hover:border-white/25'
                  }`}
                >
                  <span
                    className="text-2xl font-bold text-white"
                    style={{ fontFamily: fontOption.fontFamily }}
                  >
                    Aa
                  </span>
                  <span className="text-xs font-medium text-gray-400">
                    {fontOption.name}
                  </span>
                </button>
              );
            })}

            {customFonts.map((cf) => {
              const active = sub.font === 'custom' && sub.customFontName === cf.name;
              return (
                <button
                  key={cf.name}
                  type="button"
                  onClick={() => {
                    playUiFeedbackSound();
                    void registerFontFaceInBrowser(cf.name, cf.dataUrl);
                    updateSubtitles({
                      font: 'custom',
                      customFontName: cf.name,
                      customFontDataUrl: cf.dataUrl,
                      preset: 'custom',
                    });
                  }}
                  aria-pressed={active}
                  className={`flex min-h-[76px] flex-col items-start justify-between rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-white/50 bg-white/10'
                      : 'border-white/10 bg-[#111111] hover:border-white/25'
                  }`}
                >
                  <span
                    className="text-2xl font-bold text-white"
                    style={{ fontFamily: `'${cf.name}', sans-serif` }}
                  >
                    Aa
                  </span>
                  <span className="truncate max-w-full text-xs font-medium text-gray-400">
                    {cf.name}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[76px] flex-col items-start justify-between rounded-lg border border-dashed border-white/20 bg-[#0A0A0A] p-3 text-left transition-colors hover:border-white/40 hover:bg-[#111111]"
            >
              <Plus className="h-5 w-5 text-gray-400" aria-hidden="true" />
              <span className="text-xs font-medium text-gray-400">
                + Upload a font
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              aria-label="Upload custom subtitle font"
              onChange={(e) => void handleFontUpload(e)}
              className="hidden"
            />
          </div>
          <p className="text-xs text-gray-500">
            Uploaded fonts stay on this device.
          </p>
        </div>

        <SettingsRangeSlider
          id="subtitle-size-slider"
          label="Font size"
          valueLabel={`${sub.sizePercent}% (${effectivePx}px)`}
          value={effectivePx}
          min={12}
          max={48}
          step={1}
          onChange={(px) =>
            updateSubtitles({
              sizePercent: Math.round((px / 16) * 100),
              preset: 'custom',
            })
          }
        />

        <SettingsRow label="Weight">
          <SettingsSelect<SubtitleWeight>
            label="Weight"
            value={sub.weight}
            options={WEIGHT_OPTIONS}
            onChange={(weight) => updateSubtitles({ weight, preset: 'custom' })}
          />
        </SettingsRow>

        <SettingsRow label="Italic">
          <SettingsSwitch
            label="Italic"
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

        <div className="space-y-3 p-4">
          <p className="text-sm font-semibold text-white">Text color</p>
          <div className="flex flex-wrap items-center gap-3">
            {SUBTITLE_TEXT_COLORS.map((hex) => {
              const active = sub.textColor.toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Text color ${hex}`}
                  aria-pressed={active}
                  onClick={() => {
                    playUiFeedbackSound();
                    updateSubtitles({ textColor: hex, preset: 'custom' });
                  }}
                  className={`h-9 w-9 rounded-lg transition-transform hover:scale-105 ${
                    active
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0A0A0A]'
                      : 'ring-1 ring-white/20'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <label
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg ring-1 ring-white/25 transition-transform hover:scale-105"
              style={{
                background:
                  'conic-gradient(from 0deg, #ef4444, #eab308, #22c55e, #06b6d4, #6366f1, #ec4899, #ef4444)',
              }}
              title="Custom text color"
            >
              <span className="h-5 w-5 rounded-md bg-[#0A0A0A]" />
              <input
                type="color"
                aria-label="Custom subtitle text color"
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

      {/* Edge / Style */}
      <SettingsSection title="Edge / Style">
        <SettingsRow label="Style">
          <SettingsSelect<SubtitleEdgeStyle>
            label="Edge style"
            value={sub.edgeStyle === 'raised' ? 'drop-shadow' : sub.edgeStyle}
            options={EDGE_DROPDOWN_OPTIONS}
            onChange={(edgeStyle) =>
              updateSubtitles({ edgeStyle, preset: 'custom' })
            }
          />
        </SettingsRow>

        <div className="space-y-3 p-4">
          <p className="text-sm font-semibold text-white">Edge color</p>
          <div className="flex flex-wrap items-center gap-3">
            {SUBTITLE_EDGE_COLORS.map((hex) => {
              const active = sub.edgeColor.toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Edge color ${hex}`}
                  aria-pressed={active}
                  onClick={() => {
                    playUiFeedbackSound();
                    updateSubtitles({ edgeColor: hex, preset: 'custom' });
                  }}
                  className={`h-9 w-9 rounded-lg transition-transform hover:scale-105 ${
                    active
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0A0A0A]'
                      : 'ring-1 ring-white/20'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <label
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg ring-1 ring-white/25 transition-transform hover:scale-105"
              style={{
                background:
                  'conic-gradient(from 0deg, #ef4444, #eab308, #22c55e, #06b6d4, #6366f1, #ec4899, #ef4444)',
              }}
              title="Custom edge color"
            >
              <span className="h-5 w-5 rounded-md bg-[#0A0A0A]" />
              <input
                type="color"
                aria-label="Custom subtitle edge color"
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
          max={6}
          step={0.5}
          onChange={(edgeThickness) =>
            updateSubtitles({ edgeThickness, preset: 'custom' })
          }
        />
      </SettingsSection>

      {/* Background */}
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

      {/* Position and timing */}
      <SettingsSection title="Position and timing">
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
          valueLabel={clampedBottomOffset === 0 ? 'Bottom' : `${clampedBottomOffset}px`}
          description="Lift captions off faces and on-screen text."
          value={clampedBottomOffset}
          min={0}
          max={120}
          step={4}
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
          step={0.1}
          onChange={(delaySeconds) =>
            updateSubtitles({ delaySeconds: Number(delaySeconds.toFixed(1)) })
          }
        />
      </SettingsSection>

      <div className="flex justify-end">
        <SettingsActionButton
          onClick={() => {
            playUiFeedbackSound();
            resetSubtitleStyle();
          }}
        >
          <span className="inline-flex items-center gap-2">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset subtitle style</span>
          </span>
        </SettingsActionButton>
      </div>
    </div>
  );
}
