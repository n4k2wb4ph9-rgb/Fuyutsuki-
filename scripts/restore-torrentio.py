#!/usr/bin/env python3
from pathlib import Path
import base64
ROOT = Path('.')
parts = [ROOT / f'scripts/tor_b64_{i}.txt' for i in range(3)]
if not all(p.exists() for p in parts):
    raise SystemExit('missing b64 parts')
raw = base64.b64decode(''.join(p.read_text().strip() for p in parts))
dest = ROOT / 'lib/stream-providers/torrentio.ts'
dest.write_bytes(raw)
(ROOT / 'scripts' / 'torrentio.ts').write_bytes(raw)
print('restored', len(raw), 'bytes')
