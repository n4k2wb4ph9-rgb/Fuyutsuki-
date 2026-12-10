#!/usr/bin/env python3
from pathlib import Path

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

p = Path('src/pages/CastCrewPage.tsx')
if p.exists():
    t = p.read_text()
    t = t.replace(': cachedAnime.cast\n  );', ': (cachedAnime.cast ?? [])\n  );')
    t = t.replace('cachedAnime.cast.length === 0', '(cachedAnime.cast ?? []).length === 0')
    t = t.replace('setCast(entry.cast);', 'setCast(entry.cast ?? []);')
    p.write_text(t)
    print('CastCrewPage')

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

def guard_prop(path: str, names: list[str]) -> None:
    p = Path(path)
    if not p.exists():
        return
    t = p.read_text()
    orig = t
    for name in names:
        # Avoid double-wrapping
        t = t.replace(f'({name} ?? [])', f'@@KEEP_{name}@@')
        t = t.replace(name, f'({name} ?? [])')
        t = t.replace(f'@@KEEP_{name}@@', f'({name} ?? [])')
        t = t.replace(f'(({name} ?? []) ?? [])', f'({name} ?? [])')
    if t != orig:
        p.write_text(t)
        print(path)

guard_prop('src/pages/DetailPage.tsx', ['fallbackAnime.seasons', 'base.seasons', 'detailed.seasons'])
guard_prop('src/utils/searchGrouping.ts', ['item.seasons', 'child.seasons'])
guard_prop('src/utils/seasonMedia.ts', ['entry.seasons', 'baseAnime.seasons'])

p = Path('src/utils/seasonMedia.ts')
if p.exists():
    lines = p.read_text().splitlines()
    for i, line in enumerate(lines):
        if line.strip() == 'cast,' and i > 480:
            lines[i] = line.replace('cast,', 'cast: cast ?? [],')
            p.write_text('\n'.join(lines) + '\n')
            print('seasonMedia cast')
            break

# Ensure mockData exists
if not Path('src/data/mockData.ts').exists():
    raise SystemExit('src/data/mockData.ts missing — restore before deploy')
print('DONE')
