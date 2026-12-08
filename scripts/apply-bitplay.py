#!/usr/bin/env python3
"""Install Torrentio + BitPlay bridge."""
from pathlib import Path
import sys

ROOT = Path('.')
parts = [ROOT / f'scripts/torrentio.part{i}' for i in range(3)]
if not all(p.exists() for p in parts):
    sys.exit('missing scripts/torrentio.part0-2')
tor = ''.join(p.read_text() for p in parts)
dest = ROOT / 'lib/stream-providers/torrentio.ts'
dest.write_text(tor)
print('wrote torrentio.ts', len(tor))

t = (ROOT / 'lib/stream-providers/types.ts').read_text()
t = t.replace(
    "export type StreamProviderId = 'auto' | 'acuanime' | 'stremio' | 'fallback';",
    "export type StreamProviderId = 'auto' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';",
)
if 'isP2P?: boolean' not in t:
    t = t.replace(
        "  alreadyProxied?: boolean;\n  isHls?: boolean;\n  intro?: { start: number; end: number };\n}",
        "  alreadyProxied?: boolean;\n  isHls?: boolean;\n  intro?: { start: number; end: number };\n  isP2P?: boolean;\n  magnetUrl?: string;\n  infoHash?: string;\n  fileIdx?: number;\n}",
    )
(ROOT / 'lib/stream-providers/types.ts').write_text(t)
print('types')

idx = (ROOT / 'lib/stream-providers/index.ts').read_text()
if 'TorrentioProvider' not in idx:
    idx = idx.replace(
        "from './stremio.ts';\n",
        "from './stremio.ts';\nimport { TorrentioProvider, isTorrentioEnabled } from './torrentio.ts';\n",
        1,
    )
if 'isTorrentioEnabled()' not in idx:
    idx = idx.replace(
        "  const defaultProviders: StreamProvider[] = [\n    new AcuAnimeProvider(),\n    new StremioProvider(),\n  ];",
        "  const defaultProviders: StreamProvider[] = [\n    new AcuAnimeProvider(),\n    new StremioProvider(),\n    ...(isTorrentioEnabled() ? [new TorrentioProvider()] : []),\n  ];",
    )
if 'torrentio.id' not in idx:
    idx = idx.replace(
        "  const stremio = new StremioProvider();\n  return [\n    { id: acuanime.id, name: acuanime.name, configured: acuanime.isConfigured() },\n    { id: stremio.id, name: stremio.name, configured: stremio.isConfigured() },\n    { id: 'fallback' as const, name: 'Fallback HLS', configured: true },\n  ];",
        "  const stremio = new StremioProvider();\n  const torrentio = new TorrentioProvider();\n  return [\n    { id: acuanime.id, name: acuanime.name, configured: acuanime.isConfigured() },\n    { id: stremio.id, name: stremio.name, configured: stremio.isConfigured() },\n    { id: torrentio.id, name: torrentio.name, configured: torrentio.isConfigured() },\n    { id: 'fallback' as const, name: 'Fallback HLS', configured: true },\n  ];",
    )
if 'torrentio.warmup()' not in idx:
    idx = idx.replace(
        "  await Promise.allSettled([acuanime.warmup(), stremio.warmup()]);",
        "  const torrentio = new TorrentioProvider();\n  await Promise.allSettled([acuanime.warmup(), stremio.warmup(), torrentio.warmup()]);",
    )
if "export * from './torrentio.ts'" not in idx:
    idx = idx.replace("export * from './stremio.ts';\n", "export * from './stremio.ts';\nexport * from './torrentio.ts';\n")
(ROOT / 'lib/stream-providers/index.ts').write_text(idx)
print('index')

cs = (ROOT / 'src/api/stream.ts').read_text()
cs = cs.replace(
    "export type StreamProviderId = 'auto' | 'acuanime' | 'stremio' | 'fallback';",
    "export type StreamProviderId = 'auto' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';",
)
if 'isP2P?: boolean' not in cs:
    cs = cs.replace(
        "  isHls?: boolean;\n  intro?: { start: number; end: number };\n  providers?: ProviderStatusItem[];\n}",
        "  isHls?: boolean;\n  intro?: { start: number; end: number };\n  isP2P?: boolean;\n  magnetUrl?: string;\n  infoHash?: string;\n  fileIdx?: number;\n  providers?: ProviderStatusItem[];\n}",
    )
cs = cs.replace(
    "{ id: 'auto', label: 'Auto (AcuAnime → PenguPlay)' },",
    "{ id: 'auto', label: 'Auto (AcuAnime → PenguPlay → Torrentio/BitPlay)' },",
)
if "{ id: 'torrentio'" not in cs:
    cs = cs.replace(
        "  { id: 'stremio', label: 'PenguPlay (Fallback)' },\n  { id: 'fallback', label: 'Fallback HLS' },",
        "  { id: 'stremio', label: 'PenguPlay (Fallback)' },\n  { id: 'torrentio', label: 'Torrentio + BitPlay' },\n  { id: 'fallback', label: 'Fallback HLS' },",
    )
if "startsWith('magnet:?')" not in cs:
    cs = cs.replace(
        "  if (!trimmed || /no-streams/i.test(trimmed)) return false;\n  if (trimmed.startsWith('/api/proxy')",
        "  if (!trimmed || /no-streams/i.test(trimmed)) return false;\n  if (trimmed.startsWith('magnet:?')) return true;\n  if (trimmed.startsWith('/api/proxy')",
    )
(ROOT / 'src/api/stream.ts').write_text(cs)
print('stream')

srv = (ROOT / 'server.ts').read_text()
if "rawProvider === 'torrentio'" not in srv:
    srv = srv.replace(
        "      rawProvider === 'stremio' ||\n      rawProvider === 'fallback'",
        "      rawProvider === 'stremio' ||\n      rawProvider === 'torrentio' ||\n      rawProvider === 'fallback'",
    )
srv = srv.replace('parseBoundedText(req.query.pinned, 60)', 'parseBoundedText(req.query.pinned, 2000)')
(ROOT / 'server.ts').write_text(srv)
print('server')

envp = ROOT / '.env.example'
env = envp.read_text() if envp.exists() else ''
if 'TORRENTIO_ENABLED' not in env:
    env += '\nTORRENTIO_ENABLED=false\n'
if 'BITPLAY_URL' not in env:
    env += 'BITPLAY_URL=\n'
envp.write_text(env)
print('env')

player = ROOT / 'src/components/AppleTVPlayer.tsx'
pt = player.read_text()
if 'bitplayRefreshRef' not in pt:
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
    old = """        onError={(e) => {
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
    new = (ROOT / 'scripts' / 'player-onerror-bitplay.txt').read_text()
    if old not in pt:
        sys.exit('onError not found')
    pt = pt.replace(old, new, 1)
player.write_text(pt)
print('player')

cpath = ROOT / 'src/utils/catalog.ts'
if cpath.exists():
    c = cpath.read_text()
    if 'export export function formatSeasonYear' in c:
        cpath.write_text(c.replace('export export function formatSeasonYear', 'export function formatSeasonYear'))
        print('catalog fixed')

print('ALL DONE')
