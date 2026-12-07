#!/usr/bin/env python3
"""Install Torrentio P2P fallback. Reads scripts/torrentio-files/."""
from pathlib import Path
import shutil
import sys

ROOT = Path('.')
FILES = Path(__file__).resolve().parent / 'torrentio-files'
if not FILES.exists():
    FILES = ROOT / 'scripts' / 'torrentio-files'

def copy(name, dest):
    src = FILES / name
    if not src.exists():
        print(f'missing {src}', file=sys.stderr)
        sys.exit(1)
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dest)
    print('copied', dest)

copy('torrentio.ts', ROOT / 'lib/stream-providers/torrentio.ts')
copy('types.ts', ROOT / 'lib/stream-providers/types.ts')
copy('index.ts', ROOT / 'lib/stream-providers/index.ts')
copy('stream.ts', ROOT / 'src/api/stream.ts')
copy('env.example', ROOT / '.env.example')

player = ROOT / 'src/components/AppleTVPlayer.tsx'
pt = player.read_text()
if 'stream.isP2P || magnet' not in pt:
    old = """  // Attach Safari native <video> for /play/ links or HLS.js + /api/proxy on non-Safari browsers
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
"""
    new = (FILES / 'player-p2p-insert.txt').read_text()
    if old not in pt:
        print('player header not found', file=sys.stderr)
        sys.exit(1)
    pt = pt.replace(old, new, 1)

old_banner = """            <p className=\"truncate text-[11px] font-semibold uppercase tracking-widest text-white/65\">
              {title}
              {stream?.providerName ? ` · ${stream.providerName}` : ''}
            </p>"""
new_banner = """            <p className=\"truncate text-[11px] font-semibold uppercase tracking-widest text-white/65\">
              {title}
              {stream?.providerName ? ` · ${stream.providerName}` : ''}
              {stream?.isP2P ? ' · P2P' : ''}
            </p>
            {stream?.isP2P && (
              <p className=\"mt-0.5 truncate text-[10px] font-medium text-amber-300/90\">
                P2P stream — may buffer
              </p>
            )}"""
if 'P2P stream' not in pt:
    if old_banner not in pt:
        print('banner not found', file=sys.stderr)
        sys.exit(1)
    pt = pt.replace(old_banner, new_banner, 1)
player.write_text(pt)
print('player OK')
print('ALL DONE')
