#!/usr/bin/env python3
from pathlib import Path
p = Path('src/utils/profileData.ts')
t = p.read_text()
old = 'export function buildSimilarTasteItemsexport function buildSimilarTasteItems'
if old in t:
    p.write_text(t.replace(old, 'export function buildSimilarTasteItems', 1))
    print('fixed')
elif 'export function buildSimilarTasteItems(pool' in t:
    print('already ok')
else:
    raise SystemExit('function missing')
