#!/usr/bin/env python3
from pathlib import Path
import re
import sys

# --- index.ts ---
idx = Path('lib/stream-providers/index.ts')
t = idx.read_text()

if "from './animee.ts'" not in t:
    t = t.replace(
        "import { AcuAnimeProvider } from './acuanime.ts';\n",
        "import { AcuAnimeProvider } from './acuanime.ts';\nimport { AnimeeProvider } from './animee.ts';\n",
    )
    print('imported AnimeeProvider')

if "export * from './animee.ts'" not in t:
    t = t.replace(
        "export * from './acuanime.ts';\n",
        "export * from './acuanime.ts';\nexport * from './animee.ts';\n",
    )
    print('exported animee')

# Fix webtor dual export / missing WebtorProvider
if 'WebtorProvider' in t and "from './webtor.ts'" in t:
    t = re.sub(
        r"export \{\n  isWebtorConfigured,\n  WebtorProvider,\n  extractInfoHashFromMagnet,\n\} from './webtor.ts';\n",
        "export {\n  isWebtorConfigured,\n  extractInfoHashFromMagnet,\n} from './webtor.ts';\n",
        t,
        count=1,
    )
if "export * from './webtor.ts'" in t:
    t = t.replace(
        "export * from './webtor.ts';\n",
        "export {\n  isWebtorConfigured,\n  extractInfoHashFromMagnet,\n} from './webtor.ts';\n",
    )

if 'new AnimeeProvider()' not in t:
    t = t.replace(
        "const defaultProviders: StreamProvider[] = [\n    new AcuAnimeProvider(),\n    new StremioProvider(),",
        "const defaultProviders: StreamProvider[] = [\n    new AnimeeProvider(),\n    new AcuAnimeProvider(),\n    new StremioProvider(),",
    )
    print('chain includes Animee')

if 'const animee = new AnimeeProvider()' not in t:
    t = t.replace(
        "export function getProviderStatuses() {\n  const acuanime = new AcuAnimeProvider();",
        "export function getProviderStatuses() {\n  const animee = new AnimeeProvider();\n  const acuanime = new AcuAnimeProvider();",
    )
    t = t.replace(
        "  return [\n    { id: acuanime.id, name: acuanime.name, configured: acuanime.isConfigured() },",
        "  return [\n    { id: animee.id, name: animee.name, configured: animee.isConfigured() },\n    { id: acuanime.id, name: acuanime.name, configured: acuanime.isConfigured() },",
    )
    print('statuses include animee')

idx.write_text(t)

# --- acuanime soft fail ---
acu = Path('lib/stream-providers/acuanime.ts')
a = acu.read_text()
a2 = a.replace(
    "canRetrySkipFirst: false,\n        });\n      }\n\n      const json = (await response.json()) as AcuAnimeStreamsResponse;",
    "canRetrySkipFirst: true,\n        });\n      }\n\n      const json = (await response.json()) as AcuAnimeStreamsResponse;",
)
if a2 != a:
    acu.write_text(a2)
    print('acuanime soft-fail')

# --- client stream provider id ---
st = Path('src/api/stream.ts')
s = st.read_text()
if "'animee'" not in s.split('StreamProviderId')[1][:200]:
    s = s.replace(
        "export type StreamProviderId = 'auto' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';",
        "export type StreamProviderId = 'auto' | 'animee' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';",
    )
    if "{ id: 'animee'" not in s:
        s = s.replace(
            "{ id: 'auto', label: 'Auto (AcuAnime → PenguPlay → Torrentio/BitPlay)' },",
            "{ id: 'auto', label: 'Auto (Animee → AcuAnime → PenguPlay → Torrentio)' },",
        )
        s = s.replace(
            "{ id: 'acuanime', label: 'AcuAnime (Primary)' },",
            "{ id: 'animee', label: 'Animee' },\n  { id: 'acuanime', label: 'AcuAnime' },",
        )
    st.write_text(s)
    print('client stream ids updated')

print('PROVIDER CHAIN APPLY DONE')
