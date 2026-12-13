#!/usr/bin/env python3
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
md.write_text(CONTENT)
print('ensured mockData.ts')
if not Path('src/types/anime.ts').exists():
    raise SystemExit('FATAL: src/types/anime.ts missing')
