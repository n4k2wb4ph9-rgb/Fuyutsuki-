#!/usr/bin/env python3
from pathlib import Path
ROOT = Path('.')
parts = sorted(ROOT.glob('scripts/src_part_*.txt'))
if not parts:
    raise SystemExit('no parts')
text = ''.join(p.read_text() for p in parts)
(ROOT / 'lib/stream-providers/torrentio.ts').write_text(text)
(ROOT / 'scripts' / 'torrentio.ts').write_text(text)
print('restored', len(text))
