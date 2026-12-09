#!/usr/bin/env python3
"""Surgical AniList OAuth wiring for AuthModal + server.ts"""
from pathlib import Path
import re

# --- AuthModal: real OAuth redirect ---
p = Path('src/components/AuthModal.tsx')
t = p.read_text()
old = """  const handleProvider = async (provider: AuthProviderId) => {
    if (busy) return;
    setBusy(true);
    try {
      await signInWithProvider(provider);
      setAuthOpen(false);
    } finally {
      setBusy(false);
    }
  };"""
new = """  const handleProvider = async (provider: AuthProviderId) => {
    if (busy) return;
    if (provider === 'anilist') {
      setBusy(true);
      setError(null);
      window.location.href = '/api/auth/anilist';
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithProvider(provider);
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };"""
if old in t:
    t = t.replace(old, new, 1)
    p.write_text(t)
    print('AuthModal patched')
elif "window.location.href = '/api/auth/anilist'" in t:
    print('AuthModal already patched')
else:
    raise SystemExit('AuthModal handleProvider pattern not found')

# --- server.ts: imports + routes ---
sp = Path('server.ts')
st = sp.read_text()

old_imp = """import {
  signupUser,
  loginUser,
  getUserFromToken,
  logoutToken,
} from './lib/auth.ts';"""
new_imp = """import {
  signupUser,
  loginUser,
  getUserFromToken,
  logoutToken,
  upsertOAuthUser,
  getFullUserRecordFromToken,
} from './lib/auth.ts';
import {
  buildAniListAuthorizeUrl,
  exchangeAniListCode,
  fetchAniListViewer,
  fetchAniListMediaList,
  getAniListConfig,
  newOAuthState,
} from './lib/anilistOAuth.ts';"""
if old_imp in st:
    st = st.replace(old_imp, new_imp, 1)
    print('server imports patched')
elif 'anilistOAuth' in st:
    print('server imports already present')
else:
    raise SystemExit('server import block not found')

marker = "  app.post('/api/auth/logout', (req: Request, res: Response) => {\n    const header = req.headers.authorization || '';\n    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';\n    logoutToken(token);\n    res.json({ ok: true });\n  });"

if "/api/auth/anilist/callback" in st:
    print('server OAuth routes already present')
elif marker not in st:
    raise SystemExit('logout route marker not found')
else:
    routes = r'''
  // --- AniList OAuth ---
  const anilistStates = new Map<string, number>();
  const STATE_TTL_MS = 10 * 60 * 1000;
  function pruneAniListStates() {
    const now = Date.now();
    for (const [k, ts] of anilistStates) {
      if (now - ts > STATE_TTL_MS) anilistStates.delete(k);
    }
  }

  app.get('/api/auth/anilist', (_req: Request, res: Response) => {
    const { configured } = getAniListConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error: 'AniList OAuth is not configured. Set ANILIST_CLIENT_ID and ANILIST_CLIENT_SECRET.',
      });
      return;
    }
    pruneAniListStates();
    const state = newOAuthState();
    anilistStates.set(state, Date.now());
    const url = buildAniListAuthorizeUrl(state);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build AniList authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });

  app.get('/api/auth/anilist/callback', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';

    const frontendOrigin =
      process.env.PUBLIC_APP_URL?.trim() ||
      process.env.RENDER_EXTERNAL_URL?.trim() ||
      'https://fuyu-6anq.onrender.com';

    const fail = (msg: string) => {
      const dest = new URL('/', frontendOrigin);
      dest.searchParams.set('auth_error', msg);
      res.redirect(302, dest.toString());
    };

    if (errorParam) {
      fail('AniList authorization was denied.');
      return;
    }
    if (!code) {
      fail('Missing authorization code from AniList.');
      return;
    }
    pruneAniListStates();
    if (!state || !anilistStates.has(state)) {
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }
    anilistStates.delete(state);

    const tokenResult = await exchangeAniListCode(code);
    if (!tokenResult.ok) {
      fail(tokenResult.error);
      return;
    }

    const viewerResult = await fetchAniListViewer(tokenResult.accessToken);
    if (!viewerResult.ok) {
      fail(viewerResult.error);
      return;
    }

    const session = upsertOAuthUser({
      provider: 'anilist',
      externalId: String(viewerResult.viewer.id),
      name: viewerResult.viewer.name || `AniList ${viewerResult.viewer.id}`,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      fail(session.error);
      return;
    }

    const dest = new URL('/', frontendOrigin);
    dest.searchParams.set('auth_token', session.token);
    dest.searchParams.set('provider', 'anilist');
    dest.searchParams.set('import_lists', '1');
    res.redirect(302, dest.toString());
  });

  app.get('/api/auth/anilist/lists', async (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const full = getFullUserRecordFromToken(token);
    if (!full) {
      res.status(401).json({ ok: false, error: 'Not signed in.' });
      return;
    }
    if (!full.oauthAccessToken || full.oauthProvider !== 'anilist') {
      res.status(400).json({
        ok: false,
        error: 'This account is not linked to AniList with a stored access token.',
      });
      return;
    }
    const externalId = full.externalId ? Number(full.externalId) : NaN;
    if (!Number.isFinite(externalId)) {
      res.status(400).json({ ok: false, error: 'Missing AniList user id.' });
      return;
    }
    const listResult = await fetchAniListMediaList(full.oauthAccessToken, externalId);
    if (!listResult.ok) {
      res.status(502).json(listResult);
      return;
    }

    const statusMap: Record<string, string> = {
      CURRENT: 'watching',
      REPEATING: 'watching',
      PLANNING: 'planToWatch',
      COMPLETED: 'completed',
      DROPPED: 'dropped',
      PAUSED: 'paused',
    };

    const entries = listResult.entries.map((e) => ({
      animeId: String(e.mediaId),
      status: statusMap[e.status] || 'planToWatch',
      progress: e.progress,
      score: e.score,
      title: e.title,
      coverImage: e.coverImage,
    }));

    res.json({
      ok: true,
      count: entries.length,
      entries,
      user: {
        id: full.id,
        name: full.name,
        provider: 'anilist',
        externalId: full.externalId,
      },
    });
  });
'''
    st = st.replace(marker, marker + '\n' + routes, 1)
    print('server OAuth routes inserted')

sp.write_text(st)
print('patch complete')
