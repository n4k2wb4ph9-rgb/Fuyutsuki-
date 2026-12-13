#!/usr/bin/env python3
"""Always restore src/data/mockData.ts so Render prebuild never fails."""
from pathlib import Path

md = Path('src/data/mockData.ts')
md.parent.mkdir(parents=True, exist_ok=True)
content = (
    '/**\n'
    ' * Compatibility barrel for anime domain types + empty catalog.\n'
    ' * Keep this file present — package.json prebuild and many imports require it.\n'
    ' * Canonical definitions live in src/types/anime.ts.\n'
    ' */\n'
    "export * from '../types/anime';\n"
    "export { default } from '../types/anime';\n"
)
if not md.exists() or 'export * from' not in md.read_text():
    md.write_text(content)
    print('restored mockData.ts')
else:
    print('mockData.ts ok')

# types file must exist too
anime = Path('src/types/anime.ts')
if not anime.exists():
    raise SystemExit('FATAL: src/types/anime.ts missing')
print('anime types ok')
