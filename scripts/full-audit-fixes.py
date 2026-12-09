#!/usr/bin/env python3
"""Comprehensive app fixes from audit."""
from pathlib import Path
import re

# ---------- 1. src/api/stream.ts: add anikoto ----------
sp = Path('src/api/stream.ts')
st = sp.read_text()
if "'anikoto'" not in st:
    st = st.replace(
        "export type StreamProviderId = 'auto' | 'animee' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';",
        "export type StreamProviderId = 'auto' | 'anikoto' | 'animee' | 'acuanime' | 'stremio' | 'torrentio' | 'fallback';",
        1,
    )
    st = st.replace(
        "  { id: 'auto', label: 'Auto (Animee → AcuAnime → PenguPlay → Torrentio)' },\n  { id: 'animee', label: 'Animee' },",
        "  { id: 'auto', label: 'Auto (Anikoto → Animee → AcuAnime → PenguPlay → Torrentio)' },\n  { id: 'anikoto', label: 'Anikoto' },\n  { id: 'animee', label: 'Animee' },",
        1,
    )
    sp.write_text(st)
    print('stream.ts: anikoto added')
else:
    print('stream.ts: already has anikoto')

# ---------- 2. authClient: MAL + Kitsu list fetch ----------
acp = Path('src/api/authClient.ts')
ac = acp.read_text()
if 'fetchMalLists' not in ac:
    ac += '''

export async function fetchProviderLists(
  provider: 'anilist' | 'mal' | 'kitsu',
  token?: string | null
): Promise<
  | { ok: true; count: number; entries: AniListImportEntry[] }
  | { ok: false; error: string }
> {
  if (provider === 'anilist') return fetchAniListLists(token);
  const authToken = token ?? getStoredAuthToken();
  if (!authToken) return { ok: false, error: 'Not signed in.' };
  const path =
    provider === 'mal' ? '/api/auth/mal/lists' : '/api/auth/kitsu/lists';
  try {
    const res = await fetch(path, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      count?: number;
      entries?: Array<{
        animeId?: string;
        mediaId?: string | number;
        status?: string;
        mappedStatus?: string;
        progress?: number;
        score?: number;
        title?: string;
        coverImage?: string;
      }>;
    };
    if (!res.ok || !data.ok || !Array.isArray(data.entries)) {
      return { ok: false, error: data.error || `Failed to import ${provider} lists.` };
    }
    const entries: AniListImportEntry[] = data.entries.map((e) => ({
      animeId: String(e.animeId ?? e.mediaId ?? ''),
      status: String(e.status || e.mappedStatus || 'planToWatch'),
      progress: e.progress || 0,
      score: e.score || 0,
      title: e.title || `Title ${e.mediaId ?? ''}`,
      coverImage: e.coverImage,
    })).filter((e) => e.animeId);
    return { ok: true, count: data.count ?? entries.length, entries };
  } catch {
    return { ok: false, error: 'Could not reach the server for list import.' };
  }
}
'''
    acp.write_text(ac)
    print('authClient: fetchProviderLists added')
else:
    print('authClient: already has mal lists')

# ---------- 3. AppState: providerFromUser + list import ----------
asp = Path('src/context/AppStateContext.tsx')
ast = asp.read_text()

# import fetchProviderLists
if 'fetchProviderLists' not in ast:
    if 'fetchAniListLists,' in ast:
        ast = ast.replace(
            'fetchAniListLists,',
            'fetchAniListLists,\n  fetchProviderLists,',
            1,
        )
    elif 'fetchAniListLists' in ast:
        ast = ast.replace(
            'fetchAniListLists',
            'fetchAniListLists,\n  fetchProviderLists',
            1,
        )

old_pfu = '''    function providerFromUser(user: AuthUser): AuthProviderId {
      const pr = (user.provider || '').toLowerCase();
      if (
        pr === 'anilist' ||
        pr === 'mal' ||
        pr === 'email' ||
        pr === 'telegram' ||
        pr === 'x' ||
        pr === 'apple' ||
        pr === 'guest'
      ) {
        return pr;
      }
      return 'email';
    }'''

new_pfu = '''    function providerFromUser(user: AuthUser): AuthProviderId {
      const pr = (user.provider || '').toLowerCase();
      if (
        pr === 'anilist' ||
        pr === 'mal' ||
        pr === 'google' ||
        pr === 'kitsu' ||
        pr === 'email' ||
        pr === 'telegram' ||
        pr === 'x' ||
        pr === 'apple' ||
        pr === 'guest'
      ) {
        return pr as AuthProviderId;
      }
      return 'email';
    }'''

if old_pfu in ast:
    ast = ast.replace(old_pfu, new_pfu, 1)
    print('AppState: providerFromUser fixed')
elif "pr === 'google'" not in ast:
    # softer replace
    ast = ast.replace(
        "pr === 'mal' ||\n        pr === 'email' ||",
        "pr === 'mal' ||\n        pr === 'google' ||\n        pr === 'kitsu' ||\n        pr === 'email' ||",
        1,
    )
    print('AppState: providerFromUser soft fix')
else:
    print('AppState: providerFromUser already ok')

# Expand list import block
old_import = '''      if (opts?.importLists && next.provider === 'anilist') {
        const listResult = await fetchAniListLists(token);
        if (cancelled) return;
        if (listResult.ok && listResult.entries.length) {
          setWatchStatusMap((prev) => {
            const merged = { ...prev };
            for (const entry of listResult.entries) {
              const status = entry.status as WatchStatus;
              if (
                status === 'watching' ||
                status === 'planToWatch' ||
                status === 'completed' ||
                status === 'dropped' ||
                status === 'paused'
              ) {
                merged[entry.animeId] = status;
              }
            }
            return merged;
          });
          setLibraryIds((prev) => {
            const set = new Set(prev);
            for (const entry of listResult.entries) set.add(entry.animeId);
            return Array.from(set);
          });
          showToast(`Imported ${listResult.count} titles from AniList`);
        } else if (!listResult.ok) {
          showToast('Signed in with AniList (list import skipped)');
        } else {
          showToast('Signed in with AniList');
        }
      }'''

new_import = '''      if (
        opts?.importLists &&
        (next.provider === 'anilist' || next.provider === 'mal' || next.provider === 'kitsu')
      ) {
        const listProvider = next.provider as 'anilist' | 'mal' | 'kitsu';
        const label =
          listProvider === 'anilist'
            ? 'AniList'
            : listProvider === 'mal'
              ? 'MyAnimeList'
              : 'Kitsu';
        const listResult =
          listProvider === 'anilist'
            ? await fetchAniListLists(token)
            : await fetchProviderLists(listProvider, token);
        if (cancelled) return;
        if (listResult.ok && listResult.entries.length) {
          setWatchStatusMap((prev) => {
            const merged = { ...prev };
            for (const entry of listResult.entries) {
              const status = entry.status as WatchStatus;
              if (
                status === 'watching' ||
                status === 'planToWatch' ||
                status === 'completed' ||
                status === 'dropped' ||
                status === 'paused'
              ) {
                merged[entry.animeId] = status;
              }
            }
            return merged;
          });
          setLibraryIds((prev) => {
            const set = new Set(prev);
            for (const entry of listResult.entries) set.add(entry.animeId);
            return Array.from(set);
          });
          showToast(`Imported ${listResult.count} titles from ${label}`);
        } else if (!listResult.ok) {
          showToast(`Signed in with ${label} (list import skipped)`);
        } else {
          showToast(`Signed in with ${label}`);
        }
      } else if (opts?.importLists) {
        showToast('Signed in');
      }'''

if old_import in ast:
    ast = ast.replace(old_import, new_import, 1)
    print('AppState: multi-provider list import')
elif 'fetchProviderLists' in ast and "next.provider === 'mal'" in ast:
    print('AppState: list import already multi')
else:
    print('WARN: list import block not matched exactly')

# Soften oauth failure toast
ast = ast.replace(
    "showToast('AniList sign-in failed. Try again.');",
    "showToast('Sign-in failed. Try again.');",
    1,
)

asp.write_text(ast)
print('AppState written')

# ---------- 4. Normalize MAL/Kitsu list JSON on server ----------
ser = Path('server.ts')
sts = ser.read_text()

old_mal = '''    res.json({
      ok: true,
      count: listResult.entries.length,
      entries: listResult.entries.map((e) => ({
        ...e,
        mappedStatus: mapMalStatus(e.status),
      })),
    });'''

new_mal = '''    res.json({
      ok: true,
      count: listResult.entries.length,
      entries: listResult.entries.map((e) => ({
        animeId: String(e.mediaId),
        status: mapMalStatus(e.status),
        progress: e.progress,
        score: e.score,
        title: e.title,
        coverImage: e.coverImage,
      })),
    });'''

if old_mal in sts:
    sts = sts.replace(old_mal, new_mal, 1)
    print('server: MAL lists normalized')
else:
    print('WARN: MAL lists block not matched')

old_kitsu = '''    res.json({
      ok: true,
      count: listResult.entries.length,
      entries: listResult.entries.map((e) => ({ ...e, mappedStatus: mapKitsuStatus(e.status) })),
    });'''

new_kitsu = '''    res.json({
      ok: true,
      count: listResult.entries.length,
      entries: listResult.entries.map((e) => ({
        animeId: String(e.mediaId),
        status: mapKitsuStatus(e.status),
        progress: e.progress,
        score: e.score,
        title: e.title,
        coverImage: e.coverImage,
      })),
    });'''

if old_kitsu in sts:
    sts = sts.replace(old_kitsu, new_kitsu, 1)
    print('server: Kitsu lists normalized')
else:
    print('WARN: Kitsu lists block not matched')

ser.write_text(sts)

# ---------- 5. AuthModal: ensure no dead telegram/x if still present ----------
am = Path('src/components/AuthModal.tsx')
at = am.read_text()
if "handleProvider('telegram')" in at or 'Continue with Telegram' in at:
    print('WARN: Telegram still in AuthModal - leaving (polish may have been overwritten)')
else:
    print('AuthModal: clean of Telegram/X')

print('DONE')
