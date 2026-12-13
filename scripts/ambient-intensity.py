#!/usr/bin/env python3
"""Add ambientColorIntensity setting, smoother AmbientColorBackdrop, Settings slider."""
from pathlib import Path
import re

# ---- settingsData.ts ----
sd = Path('src/utils/settingsData.ts')
st = sd.read_text()

if 'ambientColorIntensity' not in st:
    st = st.replace(
        '  dynamicAmbientColors: boolean;\n  fullPageAmbientColors: boolean;',
        '  dynamicAmbientColors: boolean;\n  fullPageAmbientColors: boolean;\n  /** 0–100 how strong artwork colors tint backgrounds */\n  ambientColorIntensity: number;',
        1,
    )
    st = st.replace(
        '  dynamicAmbientColors: true,\n  fullPageAmbientColors: false,',
        '  dynamicAmbientColors: true,\n  fullPageAmbientColors: false,\n  ambientColorIntensity: 55,',
        1,
    )
    # merge helper
    st = st.replace(
        '''    fullPageAmbientColors:
      typeof obj.fullPageAmbientColors === 'boolean'
        ? obj.fullPageAmbientColors
        : DEFAULT_APP_SETTINGS.fullPageAmbientColors,''',
        '''    fullPageAmbientColors:
      typeof obj.fullPageAmbientColors === 'boolean'
        ? obj.fullPageAmbientColors
        : DEFAULT_APP_SETTINGS.fullPageAmbientColors,
    ambientColorIntensity: (() => {
      const raw = obj.ambientColorIntensity;
      if (typeof raw !== 'number' || !Number.isFinite(raw)) {
        return DEFAULT_APP_SETTINGS.ambientColorIntensity;
      }
      return Math.max(0, Math.min(100, Math.round(raw)));
    })(),''',
        1,
    )
    sd.write_text(st)
    print('settingsData intensity added')
else:
    print('settingsData already has intensity')

# ---- AmbientColorBackdrop smoother + intensity ----
ab = Path('src/components/AmbientColorBackdrop.tsx')
ab.write_text('''import { useEffect, useMemo, useState } from \'react\';
import { motion, useReducedMotion } from \'framer-motion\';
import { buildAmbientBackdropGradient } from \'../utils/detailFormatters\';
import {
  deriveProfilePaletteFromHex,
  type ProfileColorPalette,
} from \'../utils/profileColor\';

interface AmbientColorBackdropProps {
  enabled: boolean;
  imageUrl?: string;
  fullPage?: boolean;
  colorHex?: string;
  gradient?: string;
  /** 0–100 strength of artwork tint (default 55) */
  intensity?: number;
  testId?: string;
}

function clampIntensity(value?: number): number {
  if (typeof value !== \'number\' || !Number.isFinite(value)) return 55;
  return Math.max(0, Math.min(100, value));
}

function paletteGradient(palette: ProfileColorPalette, strength: number): string {
  // strength 0 → nearly transparent tints; 1 → full palette
  const aTop = (0.22 + strength * 0.55).toFixed(3);
  const aMid = (0.18 + strength * 0.5).toFixed(3);
  const aBot = (0.12 + strength * 0.4).toFixed(3);
  return `linear-gradient(to bottom,
    color-mix(in srgb, ${palette.topGlow} ${Math.round(strength * 70 + 10)}%, transparent) 0%,
    color-mix(in srgb, ${palette.midGlow} ${Math.round(strength * 60 + 8)}%, transparent) 36%,
    color-mix(in srgb, ${palette.bottomBg} ${Math.round(strength * 45 + 5)}%, transparent) 68%,
    color-mix(in srgb, ${palette.deepBg} ${Math.round(strength * 30)}%, transparent) 100%)`;
}

function intensityOverlay(fullPage: boolean, strength: number): string {
  // Higher strength → lighter black veil; lower → deeper fade to black (less abrupt color)
  const top = 0.1 + (1 - strength) * 0.2;
  const mid = 0.2 + (1 - strength) * 0.35;
  const low = fullPage
    ? 0.28 + (1 - strength) * 0.35
    : 0.55 + (1 - strength) * 0.35;
  const end = fullPage ? 0.4 + (1 - strength) * 0.35 : 0.92 + (1 - strength) * 0.08;
  return `linear-gradient(to bottom,
    rgba(0,0,0,${top.toFixed(3)}) 0%,
    rgba(0,0,0,${mid.toFixed(3)}) 34%,
    rgba(0,0,0,${low.toFixed(3)}) 68%,
    rgba(0,0,0,${end.toFixed(3)}) 100%)`;
}

export function AmbientColorBackdrop({
  enabled,
  imageUrl,
  fullPage = false,
  colorHex,
  gradient,
  intensity = 55,
  testId = \'ambient-color-background\',
}: AmbientColorBackdropProps) {
  const reduceMotion = useReducedMotion();
  const strength = clampIntensity(intensity) / 100;

  // Crossfade: keep previous image until the next one loads
  const [displayUrl, setDisplayUrl] = useState(imageUrl || \'\');
  const [pendingUrl, setPendingUrl] = useState(\'\');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const next = imageUrl?.trim() || \'\';
    if (!next) {
      setDisplayUrl(\'\');
      setPendingUrl(\'\');
      setVisible(false);
      return;
    }
    if (next === displayUrl) {
      setVisible(true);
      return;
    }
    setPendingUrl(next);
  }, [imageUrl, displayUrl]);

  const fallbackPalette = useMemo(
    () => deriveProfilePaletteFromHex(colorHex),
    [colorHex]
  );

  if (!enabled || strength <= 0.01) return null;

  const blurOpacity = 0.25 + strength * 0.55; // max ~0.8 instead of harsh 0.9
  const saturate = 1 + strength * 0.35; // softer saturation
  const brightness = 0.32 + (1 - strength) * 0.12;
  const duration = reduceMotion ? 0 : 1.05;

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      data-full-page={fullPage ? \'true\' : \'false\'}
      data-intensity={Math.round(strength * 100)}
      className={`pointer-events-none z-0 overflow-hidden ${
        fullPage ? \'fixed inset-0\' : \'absolute inset-x-0 top-0 h-[1350px] sm:h-[1450px]\'
      }`}
    >
      {/* Soft palette wash — intensity-scaled */}
      <motion.div
        key={colorHex || \'palette\'}
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration, ease: \'easeInOut\' }}
        style={{ background: paletteGradient(fallbackPalette, strength) }}
      />

      {/* Artwork blur layer with crossfade */}
      {displayUrl && (
        <motion.img
          key={`show-${displayUrl}`}
          src={displayUrl}
          alt=""
          referrerPolicy="no-referrer"
          initial={{ opacity: 0 }}
          animate={{ opacity: visible ? blurOpacity : 0 }}
          transition={{ duration, ease: \'easeInOut\' }}
          className="absolute inset-0 h-full w-full scale-125 object-cover object-top"
          style={{
            filter: `blur(100px) saturate(${saturate.toFixed(2)}) brightness(${brightness.toFixed(2)})`,
          }}
        />
      )}

      {/* Preload next image off-screen, swap when ready */}
      {pendingUrl && pendingUrl !== displayUrl && (
        <img
          src={pendingUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute h-0 w-0 opacity-0"
          onLoad={() => {
            setDisplayUrl(pendingUrl);
            setPendingUrl(\'\');
            setVisible(true);
          }}
          onError={() => setPendingUrl(\'\')}
        />
      )}

      {/* Soft black veil so colors never cut off abruptly */}
      <div
        className="absolute inset-0"
        style={{ background: gradient || intensityOverlay(fullPage, strength) }}
      />
    </div>
  );
}
''')
print('AmbientColorBackdrop rewritten')

# ---- Wire intensity into Home / Detail / Profile ----
for path, needle, insert in [
    (
        'src/pages/HomePage.tsx',
        '''      <AmbientColorBackdrop
        enabled={settings.dynamicAmbientColors}
        imageUrl={effectiveHeroBackdropUrl}
        fullPage={settings.fullPageAmbientColors}
        colorHex={activeAnime?.coverColor || activeAnime?.artTheme.accent}
        testId="home-ambient-background"
      />''',
        '''      <AmbientColorBackdrop
        enabled={settings.dynamicAmbientColors}
        imageUrl={effectiveHeroBackdropUrl}
        fullPage={settings.fullPageAmbientColors}
        colorHex={activeAnime?.coverColor || activeAnime?.artTheme.accent}
        intensity={settings.ambientColorIntensity}
        testId="home-ambient-background"
      />''',
    ),
    (
        'src/pages/DetailPage.tsx',
        '''      <AmbientColorBackdrop
        enabled={dynamicAmbientColors}
        imageUrl={ambientImageUrl}
        fullPage={fullPageAmbient}
        colorHex={anime.coverColor || anime.artTheme.accent}
        gradient={buildAmbientBackdropGradient(fullPageAmbient)}
        testId="detail-ambient-background"
      />''',
        '''      <AmbientColorBackdrop
        enabled={dynamicAmbientColors}
        imageUrl={ambientImageUrl}
        fullPage={fullPageAmbient}
        colorHex={anime.coverColor || anime.artTheme.accent}
        intensity={settings.ambientColorIntensity}
        gradient={buildAmbientBackdropGradient(fullPageAmbient)}
        testId="detail-ambient-background"
      />''',
    ),
]:
    p = Path(path)
    t = p.read_text()
    if 'intensity={settings.ambientColorIntensity}' in t:
        print(path, 'already wired')
        continue
    if needle in t:
        p.write_text(t.replace(needle, insert, 1))
        print(path, 'wired')
    else:
        print(path, 'NEEDLE MISSING')

# Profile AmbientColorBackdrop
pp = Path('src/pages/Profile.tsx')
pt = pp.read_text()
if 'intensity={settings.ambientColorIntensity}' not in pt:
    # find AmbientColorBackdrop block
    m = re.search(
        r'<AmbientColorBackdrop\n[\s\S]*?testId="profile-ambient-background"\n\s*/>',
        pt,
    )
    if not m:
        m = re.search(r'<AmbientColorBackdrop[\s\S]*?/>', pt)
    if m:
        block = m.group(0)
        if 'intensity=' not in block:
            new_block = block.replace(
                'enabled={dynamicAmbientColors}',
                'enabled={dynamicAmbientColors}\n        intensity={settings.ambientColorIntensity}',
                1,
            )
            pt = pt.replace(block, new_block, 1)
            pp.write_text(pt)
            print('Profile intensity wired')
        else:
            print('Profile already intensity')
    else:
        print('Profile AmbientColorBackdrop not found')
else:
    print('Profile already intensity')

# ---- AppearanceTab slider ----
ap = Path('src/components/settings/AppearanceTab.tsx')
at = ap.read_text()

if 'SettingsRangeSlider' not in at:
    # add import
    at = at.replace(
        'SettingsSwitch,',
        'SettingsSwitch,\n  SettingsRangeSlider,',
        1,
    )
    if 'SettingsRangeSlider' not in at:
        at = re.sub(
            r"from '\./SettingsPrimitives';",
            "from './SettingsPrimitives';",
            at,
            count=1,
        )
        # try broader import line
        if 'SettingsRangeSlider' not in at.split('SettingsPrimitives')[0]:
            at = at.replace(
                "} from './SettingsPrimitives';",
                "  SettingsRangeSlider,\n} from './SettingsPrimitives';",
                1,
            )

if 'ambient-color-intensity' not in at and 'ambientColorIntensity' not in at:
    slider = '''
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
'''
    # insert after full-page ambient row section ends - after fullPageAmbientColors SettingsRow
    marker = '''            onChange={(fullPageAmbientColors) =>
              updateSettings({ fullPageAmbientColors })
            }
          />
        </SettingsRow>
      </SettingsSection>'''
    if marker in at:
        at = at.replace(
            marker,
            '''            onChange={(fullPageAmbientColors) =>
              updateSettings({ fullPageAmbientColors })
            }
          />
        </SettingsRow>'''
            + slider
            + '''      </SettingsSection>''',
            1,
        )
        print('AppearanceTab slider added')
    else:
        print('AppearanceTab marker missing')
else:
    print('AppearanceTab slider exists')

ap.write_text(at)

# Soften Profile hero mist when intensity is low - scale palette opacity via CSS var
# Set CSS var from AppState when settings change
ctx = Path('src/context/AppStateContext.tsx')
ct = ctx.read_text()
if '--anikura-ambient-intensity' not in ct:
    ct = ct.replace(
        "root.style.setProperty('--anikura-accent', settings.accentColor || '#FFFFFF');",
        "root.style.setProperty('--anikura-accent', settings.accentColor || '#FFFFFF');\n    root.style.setProperty('--anikura-ambient-intensity', String((settings.ambientColorIntensity ?? 55) / 100));",
        1,
    )
    ctx.write_text(ct)
    print('CSS var ambient intensity')

# ensure mockData
md = Path('src/data/mockData.ts')
if not md.exists():
    md.parent.mkdir(parents=True, exist_ok=True)
    md.write_text("export * from '../types/anime';\nexport { default } from '../types/anime';\n")

print('DONE')
