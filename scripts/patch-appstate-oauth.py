#!/usr/bin/env python3
from pathlib import Path

p = Path('src/context/AppStateContext.tsx')
t = p.read_text()

if "auth_token" in t and "fetchAniListLists" in t:
    print('AppState already has OAuth callback handling')
    raise SystemExit(0)

old_imp = """import {
  signupWithEmail as apiSignup,
  loginWithEmail as apiLogin,
  fetchAuthMe,
  logoutRemote,
  getStoredAuthToken,
  setStoredAuthToken,
} from '../api/authClient';"""

new_imp = """import {
  signupWithEmail as apiSignup,
  loginWithEmail as apiLogin,
  fetchAuthMe,
  logoutRemote,
  getStoredAuthToken,
  setStoredAuthToken,
  fetchAniListLists,
  type AuthUser,
} from '../api/authClient';"""

if old_imp not in t:
    raise SystemExit('import block not found')
t = t.replace(old_imp, new_imp, 1)

old_restore = """  useEffect(() => {
    let cancelled = false;
    async function restoreSession() {
      const token = getStoredAuthToken();
      if (!token) return;
      const user = await fetchAuthMe(token);
      if (cancelled) return;
      if (!user) {
        setStoredAuthToken(null);
        return;
      }
      const next: UserProfileState = {
        name: user.name || user.email.split('@')[0] || 'User',
        email: user.email,
        provider: 'email',
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile(next);
      writeStorage(STORAGE_KEYS.profile, next);
    }
    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);"""

new_restore = r'''  useEffect(() => {
    let cancelled = false;

    function providerFromUser(user: AuthUser): AuthProviderId {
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
    }

    async function applyUserSession(
      user: AuthUser,
      token: string,
      opts?: { importLists?: boolean }
    ) {
      setStoredAuthToken(token);
      const next: UserProfileState = {
        name: user.name || user.email.split('@')[0] || 'User',
        email: user.email.includes('@oauth.local') ? undefined : user.email,
        provider: providerFromUser(user),
        signedIn: true,
        signedInAt: Date.now(),
      };
      setUserProfile(next);
      writeStorage(STORAGE_KEYS.profile, next);

      if (opts?.importLists && next.provider === 'anilist') {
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
      }
    }

    async function restoreSession() {
      try {
        const params = new URLSearchParams(window.location.search);
        const oauthToken = params.get('auth_token');
        const authError = params.get('auth_error');
        if (authError) {
          showToast(authError);
          const clean = new URL(window.location.href);
          clean.searchParams.delete('auth_error');
          window.history.replaceState({}, '', clean.pathname + clean.search + clean.hash);
        }
        if (oauthToken) {
          const importLists = params.get('import_lists') === '1';
          const user = await fetchAuthMe(oauthToken);
          if (cancelled) return;
          const clean = new URL(window.location.href);
          clean.searchParams.delete('auth_token');
          clean.searchParams.delete('provider');
          clean.searchParams.delete('import_lists');
          window.history.replaceState({}, '', clean.pathname + clean.search + clean.hash);
          if (user) {
            await applyUserSession(user, oauthToken, { importLists });
            return;
          }
          showToast('AniList sign-in failed. Try again.');
        }
      } catch {
        // ignore
      }

      const token = getStoredAuthToken();
      if (!token) return;
      const user = await fetchAuthMe(token);
      if (cancelled) return;
      if (!user) {
        setStoredAuthToken(null);
        return;
      }
      await applyUserSession(user, token);
    }
    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [showToast]);'''

if old_restore not in t:
    raise SystemExit('restore session block not found')
t = t.replace(old_restore, new_restore, 1)
p.write_text(t)
print('AppState OAuth callback + list import applied')
