#!/usr/bin/env python3
from pathlib import Path

p = Path('vite.config.ts')
t = p.read_text()

if 'navigateFallbackDenylist' in t:
    print('denylist already present')
else:
    old = """        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        },"""
    new = """        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          // Never serve the SPA shell for API routes (OAuth redirects, auth, etc.)
          navigateFallbackDenylist: [/^\\/api\\//],
        },"""
    if old not in t:
        raise SystemExit('workbox block not found')
    t = t.replace(old, new, 1)
    p.write_text(t)
    print('denylist added')

# Also make AniList click use absolute origin so it is less likely to be treated oddly
ap = Path('src/components/AuthModal.tsx')
at = ap.read_text()
if "window.location.href = '/api/auth/anilist'" in at:
    at = at.replace(
        "window.location.href = '/api/auth/anilist';",
        "window.location.assign(`${window.location.origin}/api/auth/anilist`);",
        1,
    )
    ap.write_text(at)
    print('AuthModal absolute URL')
else:
    print('AuthModal already absolute or different')

print('DONE')
