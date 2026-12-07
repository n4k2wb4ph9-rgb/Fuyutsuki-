#!/usr/bin/env python3
"""Install Torrentio P2P fallback."""
from pathlib import Path
import shutil
import sys

ROOT = Path('.')
FILES = Path(__file__).resolve().parent / 'torrentio-files'

def need(name):
    p = FILES / name
    if not p.exists():
        print('missing', p, file=sys.stderr)
        sys.exit(1)
    return p

shutil.copyfile(need('torrentio.ts'), ROOT / 'lib/stream-providers/torrentio.ts')
print('torrentio.ts')

tpath = ROOT / 'lib/stream-providers/types.ts'
t = tpath.read_text()
t = t.replace(
    "export type StreamProviderId = 'auto' | 'acuanime' | 'stremio' | 'fallback';",
    "export type StreamProviderId = 'auto' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';",
)
if 'isP2P?: boolean' not in t:
    old = "  alreadyProxied?: boolean;\n  isHls?: boolean;\n  intro?: { start: number; end: number };\n}"
    new = "  alreadyProxied?: boolean;\n  isHls?: boolean;\n  intro?: { start: number; end: number };\n  isP2P?: boolean;\n  magnetUrl?: string;\n  infoHash?: string;\n  fileIdx?: number;\n}"
    if old not in t:
        sys.exit('types StreamResult block missing')
    t = t.replace(old, new, 1)
tpath.write_text(t)
print('types')

ipath = ROOT / 'lib/stream-providers/index.ts'
idx = ipath.read_text()
if 'TorrentioProvider' not in idx:
    idx = idx.replace(
        "from './stremio.ts';\n",
        "from './stremio.ts';\nimport { TorrentioProvider, isTorrentioEnabled } from './torrentio.ts';\n",
        1,
    )
if 'isTorrentioEnabled()' not in idx:
    idx = idx.replace(
        "  const defaultProviders: StreamProvider[] = [\n    new AcuAnimeProvider(),\n    new StremioProvider(),\n  ];",
        "  const defaultProviders: StreamProvider[] = [\n    new AcuAnimeProvider(),\n    new StremioProvider(),\n    ...(isTorrentioEnabled() ? [new TorrentioProvider()] : []),
  ];",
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
ipath.write_text(idx)
print('index')

spath = ROOT / 'src/api/stream.ts'
cs = spath.read_text()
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
    "{ id: 'auto', label: 'Auto (AcuAnime → PenguPlay → Torrentio)' },",
)
if "{ id: 'torrentio'" not in cs:
    cs = cs.replace(
        "  { id: 'stremio', label: 'PenguPlay (Fallback)' },\n  { id: 'fallback', label: 'Fallback HLS' },",
        "  { id: 'stremio', label: 'PenguPlay (Fallback)' },\n  { id: 'torrentio', label: 'Torrentio (P2P)' },\n  { id: 'fallback', label: 'Fallback HLS' },",
    )
if "startsWith('magnet:?')" not in cs:
    cs = cs.replace(
        "  if (!trimmed || /no-streams/i.test(trimmed)) return false;\n  if (trimmed.startsWith('/api/proxy')",
        "  if (!trimmed || /no-streams/i.test(trimmed)) return false;\n  if (trimmed.startsWith('magnet:?')) return true;\n  if (trimmed.startsWith('/api/proxy')",
    )
if 'stream.isP2P' not in cs:
    cs = cs.replace(
        "export function isHlsStream(\n  stream: Pick<ClientStreamResult, 'm3u8Url' | 'videoUrl' | 'isHls'>\n): boolean {\n  if (typeof stream.isHls === 'boolean') return stream.isHls;\n  const raw = stream.m3u8Url || stream.videoUrl || '';\n",
        "export function isHlsStream(\n  stream: Pick<ClientStreamResult, 'm3u8Url' | 'videoUrl' | 'isHls' | 'isP2P' | 'magnetUrl'>\n): boolean {\n  if (stream.isP2P) return false;\n  const magnet = stream.magnetUrl || stream.m3u8Url || stream.videoUrl || '';\n  if (typeof magnet === 'string' && magnet.trim().toLowerCase().startsWith('magnet:')) return false;\n  if (typeof stream.isHls === 'boolean') return stream.isHls;\n  const raw = stream.m3u8Url || stream.videoUrl || '';\n",
    )
spath.write_text(cs)
print('stream')

envp = ROOT / '.env.example'
env = envp.read_text() if envp.exists() else ''
if 'TORRENTIO_ENABLED' not in env:
    envp.write_text(env.rstrip() + '\n\n# P2P fallback via Torrentio (magnet / infoHash streams)\nTORRENTIO_ENABLED=false\n')
print('env')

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
    new = need('player-p2p-insert.txt').read_text()
    if old not in pt:
        sys.exit('player header not found')
    pt = pt.replace(old, new, 1)
if 'P2P stream' not in pt:
    old_b = """            <p className=\"truncate text-[11px] font-semibold uppercase tracking-widest text-white/65\">
              {title}
              {stream?.providerName ? ` · ${stream.providerName}` : ''}
            </p>"""
    new_b = """            <p className=\"truncate text-[11px] font-semibold uppercase tracking-widest text-white/65\">
              {title}
              {stream?.providerName ? ` · ${stream.providerName}` : ''}
              {stream?.isP2P ? ' · P2P' : ''}
            </p>
            {stream?.isP2P && (
              <p className=\"mt-0.5 truncate text-[10px] font-medium text-amber-300/90\">
                P2P stream — may buffer
              </p>
            )}"""
    if old_b not in pt:
        sys.exit('banner not found')
    pt = pt.replace(old_b, new_b, 1)
player.write_text(pt)
print('player')
print('ALL DONE')
