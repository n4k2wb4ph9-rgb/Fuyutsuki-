#!/usr/bin/env python3
from pathlib import Path

# LiquidGlassVideoPlayer
p = Path('src/components/LiquidGlassVideoPlayer.tsx')
if p.exists():
    t = p.read_text()
    old = '''  const seasonData =
    anime?.seasons.find((s) => s.seasonNumber === activePlayer?.season) ??
    anime?.seasons[0];'''
    new = '''  const seasonData =
    (anime?.seasons ?? []).find((s) => s.seasonNumber === activePlayer?.season) ??
    (anime?.seasons ?? [])[0];'''
    if old in t:
        p.write_text(t.replace(old, new, 1))
        print('LiquidGlassVideoPlayer')
    elif '(anime?.seasons ?? [])' in t:
        print('LiquidGlassVideoPlayer already patched')

# CastCrewPage
p = Path('src/pages/CastCrewPage.tsx')
if p.exists():
    t = p.read_text()
    t2 = t
    t2 = t2.replace(': cachedAnime.cast\n  );', ': (cachedAnime.cast ?? [])\n  );')
    t2 = t2.replace('cachedAnime.cast.length === 0', '(cachedAnime.cast ?? []).length === 0')
    t2 = t2.replace('setCast(entry.cast);', 'setCast(entry.cast ?? []);')
    if t2 != t:
        p.write_text(t2)
        print('CastCrewPage')

# PersonProfilePage
p = Path('src/pages/PersonProfilePage.tsx')
if p.exists():
    lines = p.read_text().splitlines()
    changed = False
    for i, line in enumerate(lines):
        if 'entry.cast' in line and '??' not in line and 'entry.cast?' not in line:
            lines[i] = line.replace('entry.cast', '(entry.cast ?? [])')
            changed = True
    if changed:
        p.write_text('\n'.join(lines) + '\n')
        print('PersonProfilePage')

# DetailPage
p = Path('src/pages/DetailPage.tsx')
if p.exists():
    t = p.read_text()
    t2 = t
    t2 = t2.replace(
        'setSelectedSeasonNum(base.seasons[0]?.seasonNumber ?? 1);',
        'setSelectedSeasonNum((base.seasons ?? [])[0]?.seasonNumber ?? 1);',
    )
    t2 = t2.replace(
        '...(detailed.seasons[0] ?? (base.seasons ?? [])[0]),',
        '...((detailed.seasons ?? [])[0] ?? (base.seasons ?? [])[0]),',
    )
    for prefix in ('base', 'detailed', 'fallbackAnime'):
        t2 = t2.replace(f'{prefix}.seasons[', f'({prefix}.seasons ?? [])[')
        t2 = t2.replace(f'{prefix}.seasons.find', f'({prefix}.seasons ?? []).find')
        t2 = t2.replace(f'{prefix}.seasons.map', f'({prefix}.seasons ?? []).map')
        t2 = t2.replace(f'{prefix}.seasons.length', f'({prefix}.seasons ?? []).length')
        t2 = t2.replace(f'{prefix}.seasons.some', f'({prefix}.seasons ?? []).some')
        t2 = t2.replace(f'{prefix}.seasons.filter', f'({prefix}.seasons ?? []).filter')
        t2 = t2.replace(f'(({prefix}.seasons ?? []) ?? [])', f'({prefix}.seasons ?? [])')
    if t2 != t:
        p.write_text(t2)
        print('DetailPage')

# searchGrouping
p = Path('src/utils/searchGrouping.ts')
if p.exists():
    t = p.read_text()
    t2 = t
    for prefix in ('item', 'child'):
        t2 = t2.replace(f'{prefix}.seasons[', f'({prefix}.seasons ?? [])[')
        t2 = t2.replace(f'{prefix}.seasons.find', f'({prefix}.seasons ?? []).find')
        t2 = t2.replace(f'{prefix}.seasons.map', f'({prefix}.seasons ?? []).map')
        t2 = t2.replace(f'{prefix}.seasons.length', f'({prefix}.seasons ?? []).length')
        t2 = t2.replace(f'{prefix}.seasons.filter', f'({prefix}.seasons ?? []).filter')
        t2 = t2.replace(f'(({prefix}.seasons ?? []) ?? [])', f'({prefix}.seasons ?? [])')
    if t2 != t:
        p.write_text(t2)
        print('searchGrouping')

# seasonMedia
p = Path('src/utils/seasonMedia.ts')
if p.exists():
    t = p.read_text()
    t2 = t
    for prefix in ('entry', 'baseAnime'):
        t2 = t2.replace(f'{prefix}.seasons[', f'({prefix}.seasons ?? [])[')
        t2 = t2.replace(f'{prefix}.seasons.find', f'({prefix}.seasons ?? []).find')
        t2 = t2.replace(f'{prefix}.seasons.map', f'({prefix}.seasons ?? []).map')
        t2 = t2.replace(f'{prefix}.seasons.length', f'({prefix}.seasons ?? []).length')
        t2 = t2.replace(f'{prefix}.seasons.filter', f'({prefix}.seasons ?? []).filter')
        t2 = t2.replace(f'{prefix}.seasons.slice', f'({prefix}.seasons ?? []).slice')
        t2 = t2.replace(f'(({prefix}.seasons ?? []) ?? [])', f'({prefix}.seasons ?? [])')
    t2 = t2.replace('if (baseAnime.seasons.length > 0)', 'if ((baseAnime.seasons ?? []).length > 0)')
    lines = t2.splitlines()
    for i, line in enumerate(lines):
        if line.strip() == 'cast,' and i > 480:
            lines[i] = line.replace('cast,', 'cast: cast ?? [],')
            break
    t2 = '\n'.join(lines) + '\n'
    if t2 != t:
        p.write_text(t2)
        print('seasonMedia')

if not Path('src/data/mockData.ts').exists():
    raise SystemExit('src/data/mockData.ts is missing')
print('DONE')
