#!/usr/bin/env python3
"""Always restore src/data/mockData.ts so Render prebuild never fails."""
from pathlib import Path

CONTENT = (
    '/**\n'
    ' * Compatibility barrel for anime domain types + empty catalog.\n'
    ' * Keep this file present — package.json prebuild and many imports require it.\n'
    ' * Canonical definitions live in src/types/anime.ts.\n'
    ' * DO NOT DELETE — Render builds fail without it.\n'
    ' */\n'
    "export * from '../types/anime';\n"
    "export { default } from '../types/anime';\n"
)

md = Path('src/data/mockData.ts')
md.parent.mkdir(parents=True, exist_ok=True)
if not md.exists() or 'export * from' not in md.read_text(encoding='utf-8', errors='ignore'):
    md.write_text(CONTENT)
    print('restored mockData.ts')
else:
    print('mockData.ts ok')

anime = Path('src/types/anime.ts')
if not anime.exists():
    raise SystemExit('FATAL: src/types/anime.ts missing')
print('anime types ok')
