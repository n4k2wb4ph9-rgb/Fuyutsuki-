#!/usr/bin/env python3
from pathlib import Path

# --- server.ts imports + routes ---
sp = Path('server.ts')
st = sp.read_text()

if "from './lib/googleOAuth.ts'" not in st:
    insert_after = "} from './lib/malOAuth.ts';"
    if insert_after not in st:
        # mal may use different formatting
        if "malOAuth" in st:
            st = st.replace(
                "mapMalStatus,\n} from './lib/malOAuth.ts';",
                "mapMalStatus,\n} from './lib/malOAuth.ts';\nimport {\n  getGoogleConfig,\n  signGoogleState,\n  verifyGoogleState,\n  buildGoogleAuthorizeUrl,\n  exchangeGoogleCode,\n  fetchGoogleUser,\n} from './lib/googleOAuth.ts';\nimport {\n  loginKitsuPassword,\n  fetchKitsuUser,\n  fetchKitsuLibrary,\n  mapKitsuStatus,\n} from './lib/kitsuOAuth.ts';\nimport {\n  getAppleConfig,\n  signAppleState,\n  verifyAppleState,\n  buildAppleAuthorizeUrl,\n  exchangeAppleCode,\n  parseAppleIdToken,\n} from './lib/appleOAuth.ts';",
                1,
            )
        else:
            raise SystemExit('malOAuth import not found')
    else:
        st = st.replace(
            insert_after,
            insert_after
            + "\nimport {\n  getGoogleConfig,\n  signGoogleState,\n  verifyGoogleState,\n  buildGoogleAuthorizeUrl,\n  exchangeGoogleCode,\n  fetchGoogleUser,\n} from './lib/googleOAuth.ts';\nimport {\n  loginKitsuPassword,\n  fetchKitsuUser,\n  fetchKitsuLibrary,\n  mapKitsuStatus,\n} from './lib/kitsuOAuth.ts';\nimport {\n  getAppleConfig,\n  signAppleState,\n  verifyAppleState,\n  buildAppleAuthorizeUrl,\n  exchangeAppleCode,\n  parseAppleIdToken,\n} from './lib/appleOAuth.ts';",
            1,
        )

if "app.get('/api/auth/google'" not in st:
    marker = "  app.get('/api/auth/mal/lists'"
    if marker not in st:
        # try after mal callback area - find anilist lists as fallback end
        marker = "  app.get('/api/auth/anilist/lists'"
    block = r'''
  // --- Google OAuth ---
  app.get('/api/auth/google', (_req: Request, res: Response) => {
    const { configured } = getGoogleConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error: 'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
      });
      return;
    }
    const state = signGoogleState();
    const url = buildGoogleAuthorizeUrl(state);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build Google authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });

  app.get('/api/auth/google/callback', async (req: Request, res: Response) => {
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
      fail('Google authorization was denied.');
      return;
    }
    if (!code) {
      fail('Missing authorization code from Google.');
      return;
    }
    if (!verifyGoogleState(state)) {
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }
    const tokenResult = await exchangeGoogleCode(code);
    if (!tokenResult.ok) {
      fail(tokenResult.error);
      return;
    }
    const userResult = await fetchGoogleUser(tokenResult.accessToken);
    if (!userResult.ok) {
      fail(userResult.error);
      return;
    }
    const session = upsertOAuthUser({
      provider: 'google',
      externalId: userResult.user.id,
      name: userResult.user.name,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      fail(session.error);
      return;
    }
    const dest = new URL('/', frontendOrigin);
    dest.searchParams.set('auth_token', session.token);
    dest.searchParams.set('provider', 'google');
    res.redirect(302, dest.toString());
  });

  // --- Kitsu (password grant) ---
  app.post('/api/auth/kitsu', async (req: Request, res: Response) => {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const tokenResult = await loginKitsuPassword(username, password);
    if (!tokenResult.ok) {
      res.status(401).json({ ok: false, error: tokenResult.error });
      return;
    }
    const userResult = await fetchKitsuUser(tokenResult.accessToken);
    if (!userResult.ok) {
      res.status(502).json({ ok: false, error: userResult.error });
      return;
    }
    const session = upsertOAuthUser({
      provider: 'kitsu',
      externalId: userResult.user.id,
      name: userResult.user.name,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      res.status(500).json({ ok: false, error: session.error });
      return;
    }
    res.json({ ok: true, token: session.token, user: session.user, importLists: true });
  });

  app.get('/api/auth/kitsu/lists', async (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const full = getFullUserRecordFromToken(token);
    if (!full) {
      res.status(401).json({ ok: false, error: 'Not signed in.' });
      return;
    }
    if (!full.oauthAccessToken || full.oauthProvider !== 'kitsu' || !full.externalId) {
      res.status(400).json({ ok: false, error: 'Not linked to Kitsu.' });
      return;
    }
    const listResult = await fetchKitsuLibrary(full.oauthAccessToken, full.externalId);
    if (!listResult.ok) {
      res.status(502).json({ ok: false, error: listResult.error });
      return;
    }
    res.json({
      ok: true,
      count: listResult.entries.length,
      entries: listResult.entries.map((e) => ({ ...e, mappedStatus: mapKitsuStatus(e.status) })),
    });
  });

  // --- Apple Sign In ---
  app.get('/api/auth/apple', (_req: Request, res: Response) => {
    const { configured } = getAppleConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error:
          'Apple Sign In is not configured. Set APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY.',
      });
      return;
    }
    const state = signAppleState();
    const url = buildAppleAuthorizeUrl(state);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build Apple authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });

  app.get('/api/auth/apple/callback', async (req: Request, res: Response) => {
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
      fail('Apple authorization was denied.');
      return;
    }
    if (!code) {
      fail('Missing authorization code from Apple.');
      return;
    }
    if (!verifyAppleState(state)) {
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }
    const tokenResult = await exchangeAppleCode(code);
    if (!tokenResult.ok) {
      fail(tokenResult.error);
      return;
    }
    const appleUser = parseAppleIdToken(tokenResult.idToken);
    if (!appleUser) {
      fail('Could not read Apple user identity.');
      return;
    }
    const session = upsertOAuthUser({
      provider: 'apple',
      externalId: appleUser.id,
      name: appleUser.name,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      fail(session.error);
      return;
    }
    const dest = new URL('/', frontendOrigin);
    dest.searchParams.set('auth_token', session.token);
    dest.searchParams.set('provider', 'apple');
    res.redirect(302, dest.toString());
  });

'''
    st = st.replace(marker, block + marker, 1)

sp.write_text(st)
print('server routes ok')

# --- AuthModal ---
ap = Path('src/components/AuthModal.tsx')
at = ap.read_text()

# Expand AuthProviderId is in context - modal just uses strings

if "provider === 'google'" not in at:
    at = at.replace(
        """    if (provider === 'mal') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/mal`);
      return;
    }
    if (provider === 'telegram' || provider === 'x' || provider === 'apple') {
      setError(
        provider === 'telegram'
          ? 'Telegram login needs a bot token (BotFather) + domain setup. Not configured yet.'
          : provider === 'x'
            ? 'X login needs a Twitter Developer app (OAuth 2.0). Not configured yet.'
            : 'Apple Sign In needs an Apple Developer account + Service ID. Not configured yet.'
      );
      return;
    }""",
        """    if (provider === 'mal') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/mal`);
      return;
    }
    if (provider === 'google') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/google`);
      return;
    }
    if (provider === 'apple') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/apple`);
      return;
    }
    if (provider === 'kitsu') {
      setMode('kitsu');
      setError(null);
      return;
    }
    if (provider === 'telegram' || provider === 'x') {
      setError(
        provider === 'telegram'
          ? 'Telegram login needs a bot token (BotFather) + domain setup. Not configured yet.'
          : 'X login needs a Twitter Developer app (OAuth 2.0). Not configured yet.'
      );
      return;
    }""",
        1,
    )

# extend mode type
if "'kitsu'" not in at.split('useState')[1][:200]:
    at = at.replace(
        "useState<'signin' | 'signup' | 'email-signin' | 'email-signup'>('signin')",
        "useState<'signin' | 'signup' | 'email-signin' | 'email-signup' | 'kitsu'>('signin')",
        1,
    )

# kitsu form + google button - insert before email button if not present
if "Continue with Google" not in at:
    at = at.replace(
        """                <button type="button" disabled={busy} onClick={() => { setMode(isSignup ? 'email-signup' : 'email-signin'); setError(null); }} className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-white/10 text-[15px] font-semibold text-white transition-transform hover:bg-white/14 active:scale-[0.98] disabled:opacity-60">
                  <Mail className="h-4 w-4" />
                  {isSignup ? 'Sign up with email' : 'Continue with email'}
                </button>""",
        """                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" disabled={busy} onClick={() => handleProvider('google')} className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-semibold text-black transition-transform active:scale-[0.98] disabled:opacity-60">
                    Google
                  </button>
                  <button type="button" disabled={busy} onClick={() => handleProvider('kitsu')} className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#FD755C] text-[14px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60">
                    Kitsu
                  </button>
                </div>
                <button type="button" disabled={busy} onClick={() => { setMode(isSignup ? 'email-signup' : 'email-signin'); setError(null); }} className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-white/10 text-[15px] font-semibold text-white transition-transform hover:bg-white/14 active:scale-[0.98] disabled:opacity-60">
                  <Mail className="h-4 w-4" />
                  {isSignup ? 'Sign up with email' : 'Continue with email'}
                </button>""",
        1,
    )

# kitsu form mode - inject before isEmailMode form or after modes
if "mode === 'kitsu'" not in at:
    # After email form branch condition - add kitsu branch
    # Look for isEmailMode pattern
    needle = "{isEmailMode ? ("
    if needle not in at:
        print('WARN: isEmailMode branch not found')
    else:
        kitsu_form = """{mode === 'kitsu' ? (
              <form
                className="mt-6 space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (busy) return;
                  setBusy(true);
                  setError(null);
                  try {
                    const res = await fetch('/api/auth/kitsu', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ username: email.trim(), password }),
                    });
                    const data = await res.json();
                    if (!res.ok || !data.ok) throw new Error(data.error || 'Kitsu sign-in failed');
                    // Reuse email session path via token in URL-style handler
                    const url = new URL(window.location.href);
                    url.searchParams.set('auth_token', data.token);
                    url.searchParams.set('provider', 'kitsu');
                    url.searchParams.set('import_lists', '1');
                    window.location.replace(url.toString());
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Kitsu sign-in failed');
                    setBusy(false);
                  }
                }}
              >
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/55">Kitsu email or username</span>
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#FD755C] placeholder:text-white/35 focus:ring-2"
                    placeholder="you@example.com"
                    autoComplete="username"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/55">Password</span>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#FD755C] placeholder:text-white/35 focus:ring-2"
                    placeholder="Kitsu password"
                    autoComplete="current-password"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#FD755C] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                >
                  {busy ? 'Signing in…' : 'Sign in with Kitsu'}
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('signin'); setError(null); }}
                  className="w-full py-2 text-center text-sm font-medium text-white/55 transition-colors hover:text-white"
                >
                  Back to all options
                </button>
              </form>
            ) : isEmailMode ? ("""
        at = at.replace(needle, kitsu_form, 1)

ap.write_text(at)
print('AuthModal ok')

# --- AppState provider type ---
asp = Path('src/context/AppStateContext.tsx')
ast = asp.read_text()
if "| 'google'" not in ast:
    ast = ast.replace(
        """export type AuthProviderId =
  | 'telegram'
  | 'x'
  | 'apple'
  | 'anilist'
  | 'mal'
  | 'email'
  | 'guest';""",
        """export type AuthProviderId =
  | 'telegram'
  | 'x'
  | 'apple'
  | 'google'
  | 'anilist'
  | 'mal'
  | 'kitsu'
  | 'email'
  | 'guest';""",
        1,
    )
# provider names map
if "google: 'Google'" not in ast:
    ast = ast.replace(
        "apple: 'Apple',",
        "apple: 'Apple',\n        google: 'Google',",
        1,
    )
    if "kitsu: 'Kitsu'" not in ast:
        ast = ast.replace(
            "mal: 'MyAnimeList',",
            "mal: 'MyAnimeList',\n        kitsu: 'Kitsu',",
            1,
        )

# list import path for kitsu
if "kitsu" in ast and "/api/auth/kitsu/lists" not in ast:
    if "provider === 'mal' ? '/api/auth/mal/lists'" in ast:
        ast = ast.replace(
            "provider === 'mal' ? '/api/auth/mal/lists' : '/api/auth/anilist/lists'",
            "provider === 'mal'\n              ? '/api/auth/mal/lists'\n              : provider === 'kitsu'\n                ? '/api/auth/kitsu/lists'\n                : '/api/auth/anilist/lists'",
            1,
        )
    elif "fetch('/api/auth/anilist/lists'" in ast:
        ast = ast.replace(
            "fetch('/api/auth/anilist/lists'",
            "fetch(\n          provider === 'mal'\n            ? '/api/auth/mal/lists'\n            : provider === 'kitsu'\n              ? '/api/auth/kitsu/lists'\n              : '/api/auth/anilist/lists'",
            1,
        )

asp.write_text(ast)
print('AppState ok')

# env example
env = Path('.env.example')
et = env.read_text()
if 'GOOGLE_CLIENT_ID' not in et:
    et += '''
# Google OAuth (https://console.cloud.google.com/apis/credentials)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=https://fuyu-6anq.onrender.com/api/auth/google/callback

# Kitsu (optional overrides; defaults use public docs client)
KITSU_CLIENT_ID=
KITSU_CLIENT_SECRET=

# Apple Sign In (https://developer.apple.com)
APPLE_CLIENT_ID=
APPLE_TEAM_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY=
APPLE_REDIRECT_URI=https://fuyu-6anq.onrender.com/api/auth/apple/callback
'''
    env.write_text(et)
print('env ok')
print('DONE')
