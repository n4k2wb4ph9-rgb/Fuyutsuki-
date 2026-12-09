#!/usr/bin/env python3
import base64, zlib
from pathlib import Path

def load(prefix, n):
    return ''.join(Path(f'scripts/{prefix}{i}').read_text().strip() for i in range(n))

def write(path, zb64):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(zlib.decompress(base64.b64decode(zb64)))
    print('wrote', path, Path(path).stat().st_size)

write('src/components/AuthModal.tsx', load('am', 3))
write('src/context/AppStateContext.tsx', load('as', 4))
write('server.ts', load('sv', 4))

assert 'Sakura' not in Path('src/components/AuthModal.tsx').read_text()
assert 'signUpWithEmail' in Path('src/context/AppStateContext.tsx').read_text()
assert '/api/auth/signup' in Path('server.ts').read_text()
gi = Path('.gitignore')
g = gi.read_text() if gi.exists() else ''
if 'data/' not in g:
    gi.write_text(g.rstrip() + '\n\n# Auth user store\ndata/\n')
print('COMPLETE')
