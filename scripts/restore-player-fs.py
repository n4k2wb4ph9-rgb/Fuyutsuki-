#!/usr/bin/env python3
from pathlib import Path
parts = [Path(f'scripts/player_fs_{i}.txt').read_text() for i in range(6)]
text = ''.join(parts)
Path('src/components/AppleTVPlayer.tsx').write_text(text)
print('restored player', len(text))
assert 'webkitEnterFullscreen' in text
assert 'player-css-fullscreen' in text
css_extra = """

/* True fullscreen (Fullscreen API) */
.group:fullscreen,
.group:-webkit-full-screen {
  width: 100vw !important;
  height: 100vh !important;
  max-width: none !important;
  max-height: none !important;
  border-radius: 0 !important;
  border: none !important;
  aspect-ratio: auto !important;
}

/* CSS fallback fullscreen (iOS / blocked Fullscreen API) */
.player-css-fullscreen {
  position: fixed !important;
  inset: 0 !important;
  z-index: 9999 !important;
  width: 100vw !important;
  height: 100dvh !important;
  max-width: none !important;
  max-height: none !important;
  border-radius: 0 !important;
  border: none !important;
  aspect-ratio: auto !important;
  background: #000 !important;
}
.player-css-fullscreen video {
  width: 100% !important;
  height: 100% !important;
  object-fit: contain !important;
}
body.player-fs-lock {
  overflow: hidden !important;
  touch-action: none;
}
"""
css = Path('src/index.css')
c = css.read_text()
if 'player-css-fullscreen' not in c:
    css.write_text(c + css_extra)
    print('css patched')
else:
    print('css ok')
print('FULLSCREEN READY')
