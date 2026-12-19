#!/usr/bin/env python3
"""Force Anikura data.banner as the exclusive detail-page hero background."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

def write(path: str, text: str) -> None:
    p = ROOT / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding='utf-8')
    print('wrote', path)

def patch(path: str, pairs: list[tuple[str, str]]) -> None:
    p = ROOT / path
    if not p.exists():
        print('missing', path)
        return
    t = p.read_text(encoding='utf-8')
    orig = t
    for a, b in pairs:
        t = t.replace(a, b)
    if t != orig:
        p.write_text(t, encoding='utf-8')
        print('patched', path)
    else:
        print('unchanged', path)

# 1) Detail hero media resolver — Anikura primaryBanner only
patch('src/utils/aioMetaMapper.ts', [
    ('params.primaryBanner || params.aioMeta?.background || undefined', 'params.primaryBanner || undefined'),
    ('const heroImageUrl = primaryBackground || params.fallbackBackdrop || undefined;', 'const heroImageUrl = primaryBackground || undefined;'),
])

# 2) Season media — strip AIO/AniList backgrounds from hero chains
sm = ROOT / 'src/utils/seasonMedia.ts'
if sm.exists():
    t = sm.read_text(encoding='utf-8')
    t = t.replace(
        '[baseAnime.anikuraBanner, baseAioMeta?.background, baseAnime.bannerImage, baseAnime.heroUrl]',
        '[baseAnime.anikuraBanner]',
    )
    t = re.sub(
        r"const activeAioBackdrop = isBaseSeries\s*\?\s*baseAioMeta\?\.background\s*:\s*targetAioMeta\?\.background;\s*const displayedPrimaryBackdrop = primaryBanner \|\| activeAioBackdrop;",
        'const displayedPrimaryBackdrop = primaryBanner;',
        t,
        flags=re.S,
    )
    t = t.replace(
        '[entry.anikuraBanner, entryAioMeta?.background, sequelBackdrop, matchingAioSeason?.heroImageUrl, baseBackdrop]',
        '[entry.anikuraBanner, baseAnime.anikuraBanner, baseBackdrop]',
    )
    t = t.replace('entryAioMeta?.background, ', '')
    t = t.replace(
        'entry.anikuraBanner ||\n            entryAioMeta.background ||\n            entry.bannerImage ||\n            entry.heroUrl',
        'entry.anikuraBanner || undefined',
    )
    # Prefer empty poster fallback list for hero firstWideArtwork second arg when present
    t = t.replace(
        '[baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]\n  );\n  const parentLogo',
        '[]\n  );\n  const parentLogo',
    )
    sm.write_text(t, encoding='utf-8')
    print('patched seasonMedia')

# 3) Catalog merge — never assign aioMeta.background to banner/hero
patch('src/services/anikuraCatalog.ts', [
    ('aioMeta?.background || ', ''),
    (' || aioMeta?.background', ''),
    ("const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v1:'", "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v3:'"),
    ("const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v2:'", "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v3:'"),
])
cat = ROOT / 'src/services/anikuraCatalog.ts'
if cat.exists():
    t = cat.read_text(encoding='utf-8')
    if "console.log('[Anikura] banner =" not in t:
        t = t.replace(
            'writeCache(catalogCache, cacheKey, normalized, CATALOG_TTL_MS);\n  return normalized;',
            "writeCache(catalogCache, cacheKey, normalized, CATALOG_TTL_MS);\n  if (typeof console !== 'undefined') {\n    console.log('[Anikura] banner =', normalized?.banner || null, 'poster =', normalized?.poster || null);\n  }\n  return normalized;",
            1,
        )
        cat.write_text(t, encoding='utf-8')
        print('added Anikura banner log')

# 4) DetailPage — strip meta.background / aio background from hero assignments
patch('src/pages/DetailPage.tsx', [
    ('current.anikuraBanner || meta.background || current.bannerImage', 'current.anikuraBanner || undefined'),
    ('current.anikuraBanner || meta.background || current.heroUrl || current.bannerImage', 'current.anikuraBanner || undefined'),
    ('anime.anikuraBanner || aioMeta.background || anime.bannerImage || anime.heroUrl', 'anime.anikuraBanner || undefined'),
    ('base.anikuraBanner || detailed.bannerImage', 'base.anikuraBanner || detailed.anikuraBanner || undefined'),
    ('base.anikuraBanner || detailed.heroUrl || detailed.bannerImage', 'base.anikuraBanner || detailed.anikuraBanner || undefined'),
    ('detailed.anikuraBanner || detailed.bannerImage || detailed.heroUrl', 'detailed.anikuraBanner || undefined'),
    ('current.anikuraBanner || current.bannerImage || current.heroUrl', 'current.anikuraBanner || undefined'),
])

# 5) ArtworkDisplay hero — Anikura banner only
patch('src/components/ArtworkDisplay.tsx', [
    ('[imageUrl, anime?.anikuraBanner, anime?.bannerImage, anime?.heroUrl]', '[imageUrl, anime?.anikuraBanner]'),
])

# 6) Tests
patch('src/utils/aioMetaMapper.test.ts', [
    ("assert.equal(full.heroImageUrl, 'https://example.com/bg.jpg');", "assert.equal(full.heroImageUrl, undefined);"),
    ("assert.equal(missingBgAndLogo.heroImageUrl, 'https://example.com/old-bg.jpg');", "assert.equal(missingBgAndLogo.heroImageUrl, undefined);"),
])
patch('src/services/anikuraCatalog.test.ts', [
    ('anikura.response-cache.v1:', 'anikura.response-cache.v3:'),
    ('anikura.response-cache.v2:', 'anikura.response-cache.v3:'),
])

sm_test = ROOT / 'src/utils/seasonMedia.test.ts'
if sm_test.exists():
    t = sm_test.read_text(encoding='utf-8')
    # inject anikuraBanner next to bannerImage when absent
    t = re.sub(
        r"(bannerImage: '(https://[^']+)',)(?!\s*anikuraBanner)",
        r"\1\n    anikuraBanner: 'https://anikura.example/\2'.split('/').pop() && 'https://anikura.example/' + '\2'.split('/').pop(),",
        t,
    )
    # simpler deterministic inject for known fixtures
    for banner, anik in [
        ("bannerImage: 'https://example.com/clannad-banner.jpg',", "bannerImage: 'https://example.com/clannad-banner.jpg',\n    anikuraBanner: 'https://anikura.example/clannad-banner.jpg',"),
        ("bannerImage: 'https://example.com/after-story-banner.jpg',", "bannerImage: 'https://example.com/after-story-banner.jpg',\n    anikuraBanner: 'https://anikura.example/after-story-banner.jpg',"),
        ("bannerImage: 'https://anilist.example/clannad-banner.jpg',", "bannerImage: 'https://anilist.example/clannad-banner.jpg',\n    anikuraBanner: 'https://anikura.example/clannad-banner.jpg',"),
        ("bannerImage: 'https://anilist.example/after-story-banner.jpg',", "bannerImage: 'https://anilist.example/after-story-banner.jpg',\n    anikuraBanner: 'https://anikura.example/after-story-banner.jpg',"),
        ("bannerImage: 'https://anilist.example/bc1-banner.jpg',", "bannerImage: 'https://anilist.example/bc1-banner.jpg',\n    anikuraBanner: 'https://anikura.example/bc1-banner.jpg',"),
        ("bannerImage: 'https://anilist.example/bc2-spade-banner.jpg',", "bannerImage: 'https://anilist.example/bc2-spade-banner.jpg',\n    anikuraBanner: 'https://anikura.example/bc2-banner.jpg',"),
        ("bannerImage: 'https://anilist.example/parent-banner.jpg',", "bannerImage: 'https://anilist.example/parent-banner.jpg',\n    anikuraBanner: 'https://anikura.example/parent-banner.jpg',\n    anikuraPoster: 'https://anikura.example/parent-poster.jpg',"),
    ]:
        if anik.split('anikuraBanner')[0] in t and 'anikuraBanner: \'https://anikura.example' not in t[t.find(banner):t.find(banner)+120] if banner in t else True:
            t = t.replace(banner, anik, 1)

    t = t.replace("assert.equal(seasons[0].heroImageUrl, 'https://aio.example/clannad-bg.jpg');", "assert.equal(seasons[0].heroImageUrl, 'https://anikura.example/clannad-banner.jpg');")
    t = t.replace("assert.equal(seasons[1].heroImageUrl, 'https://aio.example/after-story-bg.jpg');", "assert.equal(seasons[1].heroImageUrl, 'https://anikura.example/after-story-banner.jpg');")
    t = t.replace("assert.equal(s1Active.heroImageUrl, 'https://aio.example/clannad-bg.jpg');", "assert.equal(s1Active.heroImageUrl, 'https://anikura.example/clannad-banner.jpg');")
    t = t.replace("assert.equal(s2Active.heroImageUrl, 'https://aio.example/after-story-bg.jpg');", "assert.equal(s2Active.heroImageUrl, 'https://anikura.example/after-story-banner.jpg');")
    t = t.replace("assert.equal(seasons[1].heroImageUrl, 'https://anilist.example/after-story-banner.jpg');", "assert.equal(seasons[1].heroImageUrl, 'https://anikura.example/after-story-banner.jpg');")
    t = t.replace("assert.equal(s2Active.heroImageUrl, 'https://anilist.example/after-story-banner.jpg');", "assert.equal(s2Active.heroImageUrl, 'https://anikura.example/after-story-banner.jpg');")
    t = t.replace("assert.equal(seasons[1].heroImageUrl, 'https://anilist.example/bc2-spade-banner.jpg');", "assert.equal(seasons[1].heroImageUrl, 'https://anikura.example/bc2-banner.jpg');")
    t = t.replace("assert.equal(s2Active.heroImageUrl, 'https://anilist.example/bc2-spade-banner.jpg');", "assert.equal(s2Active.heroImageUrl, 'https://anikura.example/bc2-banner.jpg');")
    t = t.replace("assert.equal(s2Active.heroImageUrl, 'https://aio.example/parent-bg.jpg');", "assert.equal(s2Active.heroImageUrl, 'https://anikura.example/parent-banner.jpg');")
    t = t.replace("assert.equal(s2Active.posterUrl, 'https://aio.example/parent-poster.jpg');", "assert.equal(s2Active.posterUrl, 'https://anikura.example/parent-poster.jpg');")
    sm_test.write_text(t, encoding='utf-8')
    print('patched seasonMedia tests')

print('DONE')
