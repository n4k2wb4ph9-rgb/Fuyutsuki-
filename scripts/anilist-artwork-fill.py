#!/usr/bin/env python3
"""Fill null Anikura poster/banner from AniList artwork (cover + banner)."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

def patch(path, pairs):
    p = ROOT / path
    if not p.exists():
        print("missing", path)
        return
    t = p.read_text(encoding="utf-8")
    orig = t
    for a, b in pairs:
        t = t.replace(a, b)
    if t != orig:
        p.write_text(t, encoding="utf-8")
        print("patched", path)
    else:
        print("unchanged", path)

cat = ROOT / "src/services/anikuraCatalog.ts"
t = cat.read_text(encoding="utf-8")

HELPER = r'''
interface AniListArtwork {
  anilistId?: number;
  malId?: number;
  poster?: string;
  banner?: string;
}

async function fetchAniListArtwork(
  params: { anilistId?: number; malId?: number },
  signal?: AbortSignal
): Promise<AniListArtwork> {
  if (!params.anilistId && !params.malId) return {};
  const mediaQuery = `query ($id: Int, $mal: Int) {
    Media(id: $id, idMal: $mal, type: ANIME) {
      id
      idMal
      coverImage { extraLarge large }
      bannerImage
    }
  }`;
  const timeout = withRequestTimeout(signal);
  try {
    const response = await fetch(ANILIST_GRAPHQL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Client-Name': 'Fuyu',
      },
      body: JSON.stringify({
        query: mediaQuery,
        variables: { id: params.anilistId || null, mal: params.malId || null },
      }),
      signal: timeout.signal,
    });
    if (!response.ok) return {};
    const json = asRecord(await response.json());
    const media = asRecord(asRecord(json?.data)?.Media);
    if (!media) return {};
    const cover = asRecord(media.coverImage);
    const poster =
      nonEmptyString(cover?.extraLarge) ||
      nonEmptyString(cover?.large) ||
      undefined;
    const bannerImage = nonEmptyString(media.bannerImage) || undefined;
    const banner = bannerImage || poster || undefined;
    return {
      anilistId: toPositiveId(media.id),
      malId: toPositiveId(media.idMal),
      poster,
      banner,
    };
  } catch {
    return {};
  } finally {
    timeout.dispose();
  }
}

async function fillMissingArtworkFromAniList(
  metadata: AnikuraMetadata,
  signal?: AbortSignal
): Promise<AnikuraMetadata> {
  const needsPoster = !nonEmptyString(metadata.poster);
  const needsBanner = !nonEmptyString(metadata.banner);
  if (!needsPoster && !needsBanner) return metadata;

  const art = await fetchAniListArtwork(
    { anilistId: metadata.anilistId, malId: metadata.malId },
    signal
  );
  if (!art.poster && !art.banner) return metadata;

  const next: AnikuraMetadata = {
    ...metadata,
    anilistId: metadata.anilistId || art.anilistId,
    malId: metadata.malId || art.malId,
  };
  if (needsPoster && art.poster) next.poster = art.poster;
  if (needsBanner && art.banner) next.banner = art.banner;
  if (typeof console !== 'undefined') {
    console.log('[Anikura] AniList artwork fill', {
      needsPoster,
      needsBanner,
      poster: next.poster || null,
      banner: next.banner || null,
    });
  }
  return next;
}

'''

if "fillMissingArtworkFromAniList" not in t:
    end = t.find("function safeLocalStorage")
    if end < 0:
        end = t.find("function readPersistedKitsuMappings")
    if end < 0:
        raise SystemExit("insert point missing")
    t = t[:end] + HELPER + t[end:]
    print("inserted helpers")

if "await fillMissingArtworkFromAniList" not in t:
    t = t.replace(
        "const normalized = normalizeAnikuraMetadata(data)",
        "let normalized = normalizeAnikuraMetadata(data)",
        1,
    )
    t = t.replace(
        """  if (normalized) {
    rememberKitsuMapping(normalized);""",
        """  if (normalized) {
    normalized = await fillMissingArtworkFromAniList({
      ...normalized,
      malId: normalized.malId || ids.malId || input.malId,
      anilistId: normalized.anilistId || ids.anilistId || input.anilistId,
    }, options.signal);
    rememberKitsuMapping(normalized);""",
        1,
    )
    print("hooked catalog fill")

t = t.replace("aioMeta?.background || ", "")
t = t.replace(" || aioMeta?.background", "")
for v in ("v1", "v2", "v3"):
    t = t.replace(
        f"const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.{v}:';",
        "const RESPONSE_CACHE_STORAGE_PREFIX = 'anikura.response-cache.v4:';",
    )
cat.write_text(t, encoding="utf-8")
print("catalog written")

patch("src/utils/aioMetaMapper.ts", [
    ("params.primaryBanner || params.aioMeta?.background || undefined", "params.primaryBanner || undefined"),
    ("const heroImageUrl = primaryBackground || params.fallbackBackdrop || undefined;", "const heroImageUrl = primaryBackground || undefined;"),
])
patch("src/pages/DetailPage.tsx", [
    ("current.anikuraBanner || meta.background || current.bannerImage", "current.anikuraBanner || current.bannerImage || undefined"),
    ("current.anikuraBanner || meta.background || current.heroUrl || current.bannerImage", "current.anikuraBanner || current.bannerImage || current.heroUrl || undefined"),
    ("anime.anikuraBanner || aioMeta.background || anime.bannerImage || anime.heroUrl", "anime.anikuraBanner || anime.bannerImage || anime.heroUrl || undefined"),
])

sm = ROOT / "src/utils/seasonMedia.ts"
if sm.exists():
    st = sm.read_text(encoding="utf-8")
    st = st.replace(
        "[baseAnime.anikuraBanner, baseAioMeta?.background, baseAnime.bannerImage, baseAnime.heroUrl]",
        "[baseAnime.anikuraBanner, baseAnime.bannerImage, baseAnime.heroUrl]",
    )
    st = st.replace(
        "[entry.anikuraBanner, entryAioMeta?.background, sequelBackdrop, matchingAioSeason?.heroImageUrl, baseBackdrop]",
        "[entry.anikuraBanner, entry.bannerImage, entry.heroUrl, baseAnime.anikuraBanner, baseAnime.bannerImage, baseBackdrop]",
    )
    st = st.replace(
        "const primaryBanner = seasonAnime.anikuraBanner || (isBaseSeries ? baseAnime.anikuraBanner : undefined);",
        "const primaryBanner = seasonAnime.anikuraBanner || seasonAnime.bannerImage || (isBaseSeries ? (baseAnime.anikuraBanner || baseAnime.bannerImage) : undefined);",
    )
    st = re.sub(
        r"const activeAioBackdrop = isBaseSeries\s*\?\s*baseAioMeta\?\.background\s*:\s*targetAioMeta\?\.background;\s*\n\s*const displayedPrimaryBackdrop = primaryBanner \|\| activeAioBackdrop;",
        "const displayedPrimaryBackdrop = primaryBanner;",
        st,
    )
    st = st.replace("activeAioBackdrop,", "")
    st = st.replace("|| activeAioBackdrop", "")
    sm.write_text(st, encoding="utf-8")
    print("seasonMedia patched")

patch("src/utils/aioMetaMapper.test.ts", [
    ("assert.equal(full.heroImageUrl, 'https://example.com/bg.jpg');", "assert.equal(full.heroImageUrl, undefined);"),
    ("assert.equal(missingBgAndLogo.heroImageUrl, 'https://example.com/old-bg.jpg');", "assert.equal(missingBgAndLogo.heroImageUrl, undefined);"),
])
pt = ROOT / "src/services/anikuraCatalog.test.ts"
if pt.exists():
    tt = pt.read_text(encoding="utf-8")
    for v in ("v1", "v2", "v3"):
        tt = tt.replace(f"anikura.response-cache.{v}:", "anikura.response-cache.v4:")
    pt.write_text(tt, encoding="utf-8")

sm_test = ROOT / "src/utils/seasonMedia.test.ts"
if sm_test.exists():
    tt = sm_test.read_text(encoding="utf-8")
    for a, b in [
        ("assert.equal(seasons[0].heroImageUrl, 'https://aio.example/clannad-bg.jpg');", "assert.equal(seasons[0].heroImageUrl, 'https://example.com/clannad-banner.jpg');"),
        ("assert.equal(seasons[1].heroImageUrl, 'https://aio.example/after-story-bg.jpg');", "assert.equal(seasons[1].heroImageUrl, 'https://example.com/after-story-banner.jpg');"),
        ("assert.equal(s1Active.heroImageUrl, 'https://aio.example/clannad-bg.jpg');", "assert.equal(s1Active.heroImageUrl, 'https://example.com/clannad-banner.jpg');"),
        ("assert.equal(s2Active.heroImageUrl, 'https://aio.example/after-story-bg.jpg');", "assert.equal(s2Active.heroImageUrl, 'https://example.com/after-story-banner.jpg');"),
        ("assert.equal(s2Active.heroImageUrl, 'https://aio.example/parent-bg.jpg');", "assert.equal(s2Active.heroImageUrl, 'https://anilist.example/parent-banner.jpg');"),
    ]:
        tt = tt.replace(a, b)
    sm_test.write_text(tt, encoding="utf-8")

print("DONE")
