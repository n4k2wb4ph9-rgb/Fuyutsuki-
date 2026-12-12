import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  DEFAULT_PLAYER_SUBTITLE_APPEARANCE,
  SUBTITLE_FONT_OPTIONS,
  SUBTITLE_SWATCH_COLORS,
  type LanguageGroup,
  type PlayerSubtitleAppearance,
  type PlayerSubtitleFontId,
} from '../utils/subtitleParser';

export interface SubtitleSettingsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  languageGroups: LanguageGroup[];
  selectedTrackId: string | null;
  onSelectTrack: (trackId: string | null) => void;
  appearance: PlayerSubtitleAppearance;
  onChangeAppearance: (patch: Partial<PlayerSubtitleAppearance>) => void;
  onResetAppearance: () => void;
}

export function SubtitleSettingsOverlay({
  isOpen,
  onClose,
  languageGroups,
  selectedTrackId,
  onSelectTrack,
  appearance,
  onChangeAppearance,
  onResetAppearance,
}: SubtitleSettingsOverlayProps) {
  const activeTrackGroup = useMemo(() => {
    if (!selectedTrackId) return null;
    return (
      languageGroups.find((g) =>
        g.tracks.some((t) => t.id === selectedTrackId)
      ) ?? null
    );
  }, [languageGroups, selectedTrackId]);

  const [browsedLanguage, setBrowsedLanguage] = useState<string>(
    activeTrackGroup?.language ?? languageGroups[0]?.language ?? 'English'
  );

  useEffect(() => {
    if (activeTrackGroup?.language) {
      setBrowsedLanguage(activeTrackGroup.language);
    } else if (
      languageGroups.length > 0 &&
      !languageGroups.some((g) => g.language === browsedLanguage)
    ) {
      setBrowsedLanguage(languageGroups[0].language);
    }
  }, [activeTrackGroup, languageGroups, browsedLanguage]);

  const currentTracks = useMemo(() => {
    const group =
      languageGroups.find((g) => g.language === browsedLanguage) ??
      languageGroups[0];
    return group?.tracks ?? [];
  }, [languageGroups, browsedLanguage]);

  const adjustDelay = (delta: number) => {
    const next = Number((appearance.delaySeconds + delta).toFixed(1));
    onChangeAppearance({ delaySeconds: Math.max(-30, Math.min(30, next)) });
  };

  const adjustFontSize = (delta: number) => {
    const next = Math.max(12, Math.min(48, appearance.fontSizePx + delta));
    onChangeAppearance({ fontSizePx: next });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="absolute inset-0 z-50 flex items-start justify-center bg-black/45 px-3 pt-4 pb-3 sm:px-6 sm:pt-8"
          role="dialog"
          aria-modal="true"
          aria-label="Subtitles"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="@container flex max-h-[68%] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-zinc-950/92 text-white shadow-2xl backdrop-blur-xl sm:max-h-[62%]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 sm:px-6">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold tracking-tight text-white">
                  Subtitles
                </h2>
                <span className="text-xs font-medium text-white/55">
                  {selectedTrackId
                    ? activeTrackGroup?.language ?? browsedLanguage
                    : 'Off'}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close subtitles drawer"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/85 transition-colors hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 3-Column Apple TV / VidHub Body */}
            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-white/10 overflow-y-auto @md:grid-cols-12 @md:divide-x @md:divide-y-0 @md:overflow-hidden">
              {/* Column 1: Languages */}
              <div className="flex flex-col p-3.5 @md:col-span-3 @md:overflow-y-auto">
                <p className="mb-2.5 px-2 text-xs font-semibold uppercase tracking-wider text-white/45">
                  Languages
                </p>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectTrack(null)}
                    aria-pressed={selectedTrackId === null}
                    className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors ${
                      selectedTrackId === null
                        ? 'bg-white text-black'
                        : 'bg-white/5 text-white/85 hover:bg-white/12'
                    }`}
                  >
                    <span>None</span>
                    {selectedTrackId === null && <Check className="h-4 w-4 shrink-0" />}
                  </button>

                  {languageGroups.map((group) => {
                    const isLanguageFocused = browsedLanguage === group.language;
                    const isPlayingThisLanguage =
                      activeTrackGroup?.language === group.language;

                    return (
                      <button
                        key={group.language}
                        type="button"
                        onClick={() => {
                          setBrowsedLanguage(group.language);
                          if (
                            !isPlayingThisLanguage &&
                            group.tracks[0]
                          ) {
                            onSelectTrack(group.tracks[0].id);
                          }
                        }}
                        aria-pressed={isLanguageFocused}
                        className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors ${
                          isLanguageFocused
                            ? 'bg-white/20 text-white ring-1 ring-white/30'
                            : 'bg-white/5 text-white/80 hover:bg-white/12'
                        }`}
                      >
                        <span className="truncate">{group.language}</span>
                        <span
                          className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                            isPlayingThisLanguage
                              ? 'bg-white text-black'
                              : 'bg-white/15 text-white/85'
                          }`}
                        >
                          {group.count}
                        </span>
                      </button>
                    );
                  })}

                  {languageGroups.length === 0 && (
                    <p className="px-2 py-3 text-xs text-white/45">
                      No subtitle tracks available for this source.
                    </p>
                  )}
                </div>
              </div>

              {/* Column 2: Subtitles */}
              <div className="flex flex-col p-3.5 @md:col-span-4 @md:overflow-y-auto">
                <p className="mb-2.5 px-2 text-xs font-semibold uppercase tracking-wider text-white/45">
                  Subtitles
                </p>
                <div className="space-y-2">
                  {currentTracks.map((track) => {
                    const isSelected = selectedTrackId === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => onSelectTrack(track.id)}
                        aria-pressed={isSelected}
                        className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all ${
                          isSelected
                            ? 'bg-white text-black shadow-lg'
                            : 'bg-white/6 text-white hover:bg-white/12'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                isSelected
                                  ? 'bg-black/10 text-black'
                                  : 'bg-white/12 text-white/75'
                              }`}
                            >
                              {track.providerBadge}
                            </span>
                            <span className="truncate text-sm font-semibold">
                              {track.normalizedLanguage}
                            </span>
                          </div>
                          <p
                            className={`mt-0.5 truncate text-[11px] font-medium tabular-nums ${
                              isSelected ? 'text-black/65' : 'text-white/50'
                            }`}
                          >
                            {track.label && track.label !== track.normalizedLanguage
                              ? `${track.label} · `
                              : ''}
                            #{track.trackCode}
                          </p>
                        </div>
                        {isSelected && <Check className="h-4 w-4 shrink-0" />}
                      </button>
                    );
                  })}

                  {currentTracks.length === 0 && (
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-center text-xs text-white/50">
                      Select a language to view available tracks.
                    </div>
                  )}
                </div>
              </div>

              {/* Column 3: Style */}
              <div className="flex flex-col p-3.5 @md:col-span-5 @md:overflow-y-auto">
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/45">
                    Style
                  </p>
                  <button
                    type="button"
                    onClick={onResetAppearance}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset appearance</span>
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  {/* 1. Delay */}
                  <div className="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
                    <span className="font-medium text-white/85">Delay</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => adjustDelay(-0.1)}
                        aria-label="Decrease subtitle delay"
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/12 hover:bg-white/22"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[52px] text-center font-semibold tabular-nums">
                        {appearance.delaySeconds >= 0 ? '+' : ''}
                        {appearance.delaySeconds.toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustDelay(0.1)}
                        aria-label="Increase subtitle delay"
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/12 hover:bg-white/22"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 2. Font */}
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-white/6 px-3 py-2">
                    <label htmlFor="sub-font-select" className="font-medium text-white/85">
                      Font
                    </label>
                    <select
                      id="sub-font-select"
                      aria-label="Font"
                      value={appearance.font}
                      onChange={(e) =>
                        onChangeAppearance({
                          font: e.target.value as PlayerSubtitleFontId,
                        })
                      }
                      className="rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white focus:outline-none"
                    >
                      {SUBTITLE_FONT_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 3. Font Size & 4. Bold */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white/6 px-3 py-2">
                    <span className="font-medium text-white/85">Font Size</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => adjustFontSize(-1)}
                        aria-label="Decrease font size"
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/12 hover:bg-white/22"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[42px] text-center font-semibold tabular-nums">
                        {appearance.fontSizePx}sp
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustFontSize(1)}
                        aria-label="Increase font size"
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/12 hover:bg-white/22"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeAppearance({ bold: !appearance.bold })}
                        aria-label="Bold"
                        aria-pressed={appearance.bold}
                        className={`ml-1 rounded-lg px-2.5 py-1 font-bold transition-colors ${
                          appearance.bold
                            ? 'bg-white text-black'
                            : 'bg-white/12 text-white/80 hover:bg-white/22'
                        }`}
                      >
                        Bold
                      </button>
                    </div>
                  </div>

                  {/* 5. Color */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white/6 px-3 py-2">
                    <span className="font-medium text-white/85">Color</span>
                    <div className="flex items-center gap-1.5">
                      {SUBTITLE_SWATCH_COLORS.map((swatch) => {
                        const active =
                          appearance.textColor.toUpperCase() ===
                          swatch.hex.toUpperCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() =>
                              onChangeAppearance({ textColor: swatch.hex })
                            }
                            aria-label={`Color: ${swatch.label}`}
                            aria-pressed={active}
                            style={{ backgroundColor: swatch.hex }}
                            className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
                              active
                                ? 'scale-110 border-white ring-2 ring-white/80'
                                : 'border-white/30'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* 6. Text Opacity */}
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-white/6 px-3 py-2">
                    <span className="font-medium text-white/85">Text Opacity</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        aria-label="Text Opacity"
                        min={10}
                        max={100}
                        value={appearance.textOpacity}
                        onChange={(e) =>
                          onChangeAppearance({ textOpacity: Number(e.target.value) })
                        }
                        className="w-24 accent-white"
                      />
                      <span className="w-9 text-right tabular-nums text-white/75">
                        {appearance.textOpacity}%
                      </span>
                    </div>
                  </div>

                  {/* 7. Background Color */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white/6 px-3 py-2">
                    <span className="font-medium text-white/85">Background Color</span>
                    <div className="flex items-center gap-1.5">
                      {SUBTITLE_SWATCH_COLORS.map((swatch) => {
                        const active =
                          appearance.backgroundColor.toUpperCase() ===
                          swatch.hex.toUpperCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() =>
                              onChangeAppearance({ backgroundColor: swatch.hex })
                            }
                            aria-label={`Background Color: ${swatch.label}`}
                            aria-pressed={active}
                            style={{ backgroundColor: swatch.hex }}
                            className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
                              active
                                ? 'scale-110 border-white ring-2 ring-white/80'
                                : 'border-white/30'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* 8. Background opacity & 9. Corner roundness */}
                  <div className="space-y-2 rounded-xl bg-white/6 px-3 py-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-white/85">
                        Background opacity
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          aria-label="Background opacity"
                          min={0}
                          max={100}
                          value={appearance.backgroundOpacity}
                          onChange={(e) =>
                            onChangeAppearance({
                              backgroundOpacity: Number(e.target.value),
                            })
                          }
                          className="w-24 accent-white"
                        />
                        <span className="w-9 text-right tabular-nums text-white/75">
                          {appearance.backgroundOpacity}%
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-white/85">
                        Corner roundness
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          aria-label="Corner roundness"
                          min={0}
                          max={24}
                          value={appearance.cornerRadiusPx}
                          onChange={(e) =>
                            onChangeAppearance({
                              cornerRadiusPx: Number(e.target.value),
                            })
                          }
                          className="w-24 accent-white"
                        />
                        <span className="w-9 text-right tabular-nums text-white/75">
                          {appearance.cornerRadiusPx}px
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 10. Outline, 11. Outline Color & 12. Drop shadow */}
                  <div className="space-y-2 rounded-xl bg-white/6 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeAppearance({
                              outlineEnabled: !appearance.outlineEnabled,
                            })
                          }
                          aria-label="Outline"
                          aria-pressed={appearance.outlineEnabled}
                          className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                            appearance.outlineEnabled
                              ? 'bg-white text-black'
                              : 'bg-white/12 text-white/80 hover:bg-white/22'
                          }`}
                        >
                          Outline
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeAppearance({
                              dropShadowEnabled: !appearance.dropShadowEnabled,
                            })
                          }
                          aria-label="Drop shadow"
                          aria-pressed={appearance.dropShadowEnabled}
                          className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                            appearance.dropShadowEnabled
                              ? 'bg-white text-black'
                              : 'bg-white/12 text-white/80 hover:bg-white/22'
                          }`}
                        >
                          Drop shadow
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {SUBTITLE_SWATCH_COLORS.slice(0, 4).map((swatch) => {
                          const active =
                            appearance.outlineColor.toUpperCase() ===
                            swatch.hex.toUpperCase();
                          return (
                            <button
                              key={swatch.hex}
                              type="button"
                              onClick={() =>
                                onChangeAppearance({ outlineColor: swatch.hex })
                              }
                              aria-label={`Outline Color: ${swatch.label}`}
                              aria-pressed={active}
                              style={{ backgroundColor: swatch.hex }}
                              className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                                active
                                  ? 'scale-110 border-white ring-2 ring-white/80'
                                  : 'border-white/30'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 13. Bottom Offset */}
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-white/6 px-3 py-2">
                    <span className="font-medium text-white/85">Bottom Offset</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        aria-label="Bottom Offset"
                        min={0}
                        max={160}
                        value={appearance.bottomOffsetPx}
                        onChange={(e) =>
                          onChangeAppearance({
                            bottomOffsetPx: Number(e.target.value),
                          })
                        }
                        className="w-24 accent-white"
                      />
                      <span className="w-10 text-right tabular-nums text-white/75">
                        {appearance.bottomOffsetPx}px
                      </span>
                    </div>
                  </div>

                  {/* 14. Auto Sync */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white/6 px-3 py-2">
                    <span className="font-medium text-white/85">Auto Sync</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeAppearance({
                            autoSyncReload: !appearance.autoSyncReload,
                          })
                        }
                        aria-pressed={appearance.autoSyncReload}
                        className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                          appearance.autoSyncReload
                            ? 'bg-white text-black'
                            : 'bg-white/12 text-white/80 hover:bg-white/22'
                        }`}
                      >
                        Reload
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeAppearance({
                            autoSyncCapture: !appearance.autoSyncCapture,
                          })
                        }
                        aria-pressed={appearance.autoSyncCapture}
                        className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                          appearance.autoSyncCapture
                            ? 'bg-white text-black'
                            : 'bg-white/12 text-white/80 hover:bg-white/22'
                        }`}
                      >
                        Capture
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export { DEFAULT_PLAYER_SUBTITLE_APPEARANCE };
