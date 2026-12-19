#!/usr/bin/env python3
"""Apply Anikura-banner-only policy if patch missing; otherwise apply patch."""
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PATCH = Path(__file__).with_name('anikura-banner-only.patch')

def already_applied() -> bool:
    mapper = (ROOT / 'src/utils/aioMetaMapper.ts').read_text(encoding='utf-8', errors='ignore')
    return 'comes EXCLUSIVELY from Anikura catalog' in mapper

def main() -> int:
    if already_applied():
        print('already applied')
        return 0
    if PATCH.exists() and PATCH.stat().st_size > 0:
        r = subprocess.run(
            ['git', 'apply', '--whitespace=nowarn', str(PATCH)],
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        if r.returncode == 0:
            print('patch applied')
            return 0
        print(r.stdout)
        print(r.stderr)
        print('patch failed, applying surgical fixes')

    # Surgical fallback mirroring the policy
    aio = ROOT / 'src/utils/aioMetaMapper.ts'
    t = aio.read_text()
    t = t.replace(
        'params.primaryBanner || params.aioMeta?.background || undefined',
        'params.primaryBanner || undefined',
    )
    t = t.replace(
        'const heroImageUrl = primaryBackground || params.fallbackBackdrop || undefined;',
        'const heroImageUrl = primaryBackground || undefined;',
    )
    aio.write_text(t)

    sm = ROOT / 'src/utils/seasonMedia.ts'
    t = sm.read_text()
    t = t.replace(
        '[baseAnime.anikuraBanner, baseAioMeta?.background, baseAnime.bannerImage, baseAnime.heroUrl]',
        '[baseAnime.anikuraBanner]',
    )
    t = t.replace(
        'params.primaryBanner || params.aioMeta?.background',
        'params.primaryBanner',
    )
    sm.write_text(t)

    cat = ROOT / 'src/services/anikuraCatalog.ts'
    t = cat.read_text()
    t = t.replace("aioMeta?.background || ", '')
    t = t.replace("|| aioMeta?.background", '')
    t = t.replace(
        "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v1:'",
        "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v3:'",
    )
    t = t.replace(
        "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v2:'",
        "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v3:'",
    )
    if "console.log('[Anikura] banner =" not in t:
        t = t.replace(
            'writeCache(catalogCache, cacheKey, normalized, CATALOG_TTL_MS);\n  return normalized;',
            "writeCache(catalogCache, cacheKey, normalized, CATALOG_TTL_MS);\n  if (typeof console !== 'undefined') {\n    console.log('[Anikura] banner =', normalized?.banner || null, 'poster =', normalized?.poster || null);\n  }\n  return normalized;",
            1,
        )
    cat.write_text(t)

    dp = ROOT / 'src/pages/DetailPage.tsx'
    t = dp.read_text()
    for a, b in [
        ('current.anikuraBanner || meta.background || current.bannerImage', 'current.anikuraBanner || undefined'),
        ('current.anikuraBanner || meta.background || current.heroUrl || current.bannerImage', 'current.anikuraBanner || undefined'),
        ('anime.anikuraBanner || aioMeta.background || anime.bannerImage || anime.heroUrl', 'anime.anikuraBanner || undefined'),
        ('base.anikuraBanner || detailed.bannerImage', 'base.anikuraBanner || detailed.anikuraBanner || undefined'),
        ('base.anikuraBanner || detailed.heroUrl || detailed.bannerImage', 'base.anikuraBanner || detailed.anikuraBanner || undefined'),
        ('detailed.anikuraBanner || detailed.bannerImage || detailed.heroUrl', 'detailed.anikuraBanner || undefined'),
        ('current.anikuraBanner || current.bannerImage || current.heroUrl', 'current.anikuraBanner || undefined'),
    ]:
        t = t.replace(a, b)
    dp.write_text(t)

    art = ROOT / 'src/components/ArtworkDisplay.tsx'
    t = art.read_text()
    t = t.replace(
        '[imageUrl, anime?.anikuraBanner, anime?.bannerImage, anime?.heroUrl]',
        '[imageUrl, anime?.anikuraBanner]',
    )
    art.write_text(t)

    print('surgical fixes applied')
    return 0

if __name__ == '__main__':
    sys.exit(main())
