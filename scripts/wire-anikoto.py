#!/usr/bin/env python3
from pathlib import Path

p = Path('lib/stream-providers/index.ts')
t = p.read_text()

if "from './anikoto.ts'" not in t:
    t = t.replace(
        "import { AcuAnimeProvider } from './acuanime.ts';",
        "import { AnikotoProvider } from './anikoto.ts';\nimport { AcuAnimeProvider } from './acuanime.ts';",
        1,
    )

if "export * from './anikoto.ts'" not in t:
    t = t.replace(
        "export * from './acuanime.ts';",
        "export * from './anikoto.ts';\nexport * from './acuanime.ts';",
        1,
    )

# status list
if "new AnikotoProvider()" not in t.split('getProviderStatuses')[1][:400]:
    t = t.replace(
        "export function getProviderStatuses() {\n  const animee = new AnimeeProvider();\n  const acuanime = new AcuAnimeProvider();",
        "export function getProviderStatuses() {\n  const anikoto = new AnikotoProvider();\n  const animee = new AnimeeProvider();\n  const acuanime = new AcuAnimeProvider();",
        1,
    )
    t = t.replace(
        "  return [\n    { id: animee.id, name: animee.name, configured: animee.isConfigured() },",
        "  return [\n    { id: anikoto.id, name: anikoto.name, configured: anikoto.isConfigured() },\n    { id: animee.id, name: animee.name, configured: animee.isConfigured() },",
        1,
    )

# warmup
if 'anikoto.warmup' not in t:
    t = t.replace(
        "export async function warmupProviders(): Promise<void> {\n  const acuanime = new AcuAnimeProvider();",
        "export async function warmupProviders(): Promise<void> {\n  const anikoto = new AnikotoProvider();\n  const acuanime = new AcuAnimeProvider();",
        1,
    )
    t = t.replace(
        "await Promise.allSettled([acuanime.warmup(), stremio.warmup(), torrentio.warmup()]);",
        "await Promise.allSettled([anikoto.warmup(), acuanime.warmup(), stremio.warmup(), torrentio.warmup()]);",
        1,
    )

# default chain — Anikoto first, then existing (AcuAnime / Animee / Stremio = PenguPlay path)
old = """  // 1. Primary Source: AcuAnime -> 2. Fallback Source: PenguPlay (Stremio)
  const defaultProviders: StreamProvider[] = [
    new AnimeeProvider(),
    new AcuAnimeProvider(),
    new StremioProvider(),
    ...(isTorrentioEnabled() ? [new TorrentioProvider()] : []),
  ];"""
new = """  // 1. Anikoto -> 2. Animee -> 3. AcuAnime -> 4. PenguPlay/Stremio (fallback chain)
  const defaultProviders: StreamProvider[] = [
    new AnikotoProvider(),
    new AnimeeProvider(),
    new AcuAnimeProvider(),
    new StremioProvider(),
    ...(isTorrentioEnabled() ? [new TorrentioProvider()] : []),
  ];"""
if old in t:
    t = t.replace(old, new, 1)
elif 'new AnikotoProvider()' not in t:
    t = t.replace(
        "const defaultProviders: StreamProvider[] = [\n    new AnimeeProvider(),",
        "const defaultProviders: StreamProvider[] = [\n    new AnikotoProvider(),\n    new AnimeeProvider(),",
        1,
    )

p.write_text(t)
print('index wired')

env = Path('.env.example')
if env.exists():
    et = env.read_text()
    if 'ANIKOTO_API_BASE' not in et:
        et += '\n# Anikoto API (Arisu-Yamabuki) — optional override of default Render URL\nANIKOTO_API_BASE=https://anikoto-api-glng.onrender.com\n'
        env.write_text(et)
        print('env.example updated')
print('DONE')
