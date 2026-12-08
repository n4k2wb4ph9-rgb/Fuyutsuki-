#!/usr/bin/env python3
"""Install Torrentio + BitPlay from scripts/bitplay-bundle.part*"""
import base64, io, tarfile, shutil, sys
from pathlib import Path

ROOT = Path('.')
part1 = ROOT / 'scripts' / 'bitplay-bundle.part1'
part2 = ROOT / 'scripts' / 'bitplay-bundle.part2'
if not part1.exists() or not part2.exists():
    sys.exit('missing scripts/bitplay-bundle.part1/part2')

raw = base64.b64decode((part1.read_text().strip() + part2.read_text().strip()))
FILES = ROOT / 'scripts' / 'bitplay-files'
FILES.mkdir(parents=True, exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(raw), mode='r:gz') as tar:
    tar.extractall(FILES)
print('extracted', [p.name for p in FILES.iterdir()])

def copy(name, dest):
    src = FILES / name
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dest)
    print('copied', dest)

copy('torrentio.ts', ROOT / 'lib/stream-providers/torrentio.ts')
copy('types.ts', ROOT / 'lib/stream-providers/types.ts')
copy('index.ts', ROOT / 'lib/stream-providers/index.ts')
copy('stream.ts', ROOT / 'src/api/stream.ts')
copy('server.ts', ROOT / 'server.ts')
copy('env.example', ROOT / '.env.example')

player = ROOT / 'src/components/AppleTVPlayer.tsx'
pt = player.read_text()

if 'bitplayRefreshRef' not in pt:
    if 'const [retryNonce, setRetryNonce] = useState(0);' not in pt:
        sys.exit('retryNonce not found')
    pt = pt.replace(
        'const [retryNonce, setRetryNonce] = useState(0);',
        "const [retryNonce, setRetryNonce] = useState(0);\n  const bitplayRefreshRef = useRef(0);",
        1,
    )

if 'bitplayRefreshRef.current = 0' not in pt:
    pt = pt.replace(
        'hasAppliedInitialSeekRef.current = false;\n\n    resolveStreamClient(',
        'hasAppliedInitialSeekRef.current = false;\n    bitplayRefreshRef.current = 0;\n\n    resolveStreamClient(',
        1,
    )

if 'BitPlay sessions expire' not in pt:
    old_err = """        onError={(e) => {
          const vid = e.currentTarget;
          if (nativeFallbackUrlRef.current) {
            const fallbackUrl = nativeFallbackUrlRef.current;
            nativeFallbackUrlRef.current = null;
            if (stream?.providerId === 'acuanime') {
              vid.crossOrigin = 'anonymous';
            } else {
              vid.removeAttribute('crossorigin');
            }
            setNativeVideoUrl(fallbackUrl);
            return;
          }
          if (stream && !resolutionError) {
            setResolutionError({
              name: 'StreamResolutionError',
              code: 'UPSTREAM_ERROR',
              message: `${stream.providerName} failed during playback — try another source.`,
              attemptedProviders: [stream.providerId],
              canRetrySkipFirst: provider === 'auto' && !skipFirstAttempt,
              details: {},
            });
          }
        }}"""
    new_err = (FILES / 'player-onerror.txt').read_text()
    if old_err not in pt:
        sys.exit('player onError block not found')
    pt = pt.replace(old_err, new_err, 1)

player.write_text(pt)
print('player OK')

cat = ROOT / 'src/utils/catalog.ts'
if cat.exists():
    c = cat.read_text()
    if 'export export function formatSeasonYear' in c:
        cat.write_text(c.replace('export export function formatSeasonYear', 'export function formatSeasonYear'))
        print('catalog fixed')

print('ALL DONE')
