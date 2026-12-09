#!/usr/bin/env python3
"""Wire MAL OAuth routes + AuthModal + AppState; block fake social sign-in."""
from pathlib import Path
import re

# --- server.ts ---
sp = Path('server.ts')
st = sp.read_text()

if "from './lib/malOAuth.ts'" not in st:
    st = st.replace(
        "} from './lib/anilistOAuth.ts';",
        "} from './lib/anilistOAuth.ts';\nimport {\n  getMalConfig,\n  createMalPkce,\n  signMalState,\n  verifyMalState,\n  buildMalAuthorizeUrl,\n  exchangeMalCode,\n  fetchMalUser,\n  fetchMalAnimeList,\n  mapMalStatus,\n} from './lib/malOAuth.ts';",
        1,
    )

if "app.get('/api/auth/mal'" not in st:
    marker = "  app.get('/api/auth/anilist/lists'"
    if marker not in st:
        raise SystemExit('anilist lists route marker missing')
    mal_block = r'''
  // --- MyAnimeList OAuth (PKCE, plain) ---
  app.get('/api/auth/mal', (_req: Request, res: Response) => {
    const { configured } = getMalConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error: 'MAL OAuth is not configured. Set MAL_CLIENT_ID on the server.',
      });
      return;
    }
    const { verifier, challenge } = createMalPkce();
    const state = signMalState(verifier);
    const url = buildMalAuthorizeUrl(state, challenge);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build MAL authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });

  app.get('/api/auth/mal/callback', async (req: Request, res: Response) => {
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
      fail('MyAnimeList authorization was denied.');
      return;
    }
    if (!code) {
      fail('Missing authorization code from MyAnimeList.');
      return;
    }
    const verified = verifyMalState(state);
    if (!verified.ok) {
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }

    const tokenResult = await exchangeMalCode(code, verified.verifier);
    if (!tokenResult.ok) {
      fail(tokenResult.error);
      return;
    }

    const userResult = await fetchMalUser(tokenResult.accessToken);
    if (!userResult.ok) {
      fail(userResult.error);
      return;
    }

    const session = upsertOAuthUser({
      provider: 'mal',
      externalId: String(userResult.user.id),
      name: userResult.user.name || `MAL ${userResult.user.id}`,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      fail(session.error);
      return;
    }

    const dest = new URL('/', frontendOrigin);
    dest.searchParams.set('auth_token', session.token);
    dest.searchParams.set('provider', 'mal');
    dest.searchParams.set('import_lists', '1');
    res.redirect(302, dest.toString());
  });

  app.get('/api/auth/mal/lists', async (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const full = getFullUserRecordFromToken(token);
    if (!full) {
      res.status(401).json({ ok: false, error: 'Not signed in.' });
      return;
    }
    if (!full.oauthAccessToken || full.oauthProvider !== 'mal') {
      res.status(400).json({
        ok: false,
        error: 'This account is not linked to MyAnimeList with a stored access token.',
      });
      return;
    }
    const listResult = await fetchMalAnimeList(full.oauthAccessToken);
    if (!listResult.ok) {
      res.status(502).json({ ok: false, error: listResult.error });
      return;
    }
    res.json({
      ok: true,
      count: listResult.entries.length,
      entries: listResult.entries.map((e) => ({
        ...e,
        mappedStatus: mapMalStatus(e.status),
      })),
    });
  });

'''
    st = st.replace(marker, mal_block + marker, 1)

sp.write_text(st)
print('server MAL routes ok')

# --- AuthModal ---
ap = Path('src/components/AuthModal.tsx')
at = ap.read_text()
if "provider === 'mal'" not in at:
    at = at.replace(
        """    if (provider === 'anilist') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/anilist`);
      return;
    }""",
        """    if (provider === 'anilist') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/anilist`);
      return;
    }
    if (provider === 'mal') {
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
        1,
    )
    ap.write_text(at)
    print('AuthModal MAL + honest errors')
else:
    print('AuthModal already has mal')

# --- AppState: treat provider=mal like anilist for import ---
asp = Path('src/context/AppStateContext.tsx')
ast = asp.read_text()

if "provider === 'mal'" not in ast or "/api/auth/mal/lists" not in ast:
    # Expand the OAuth callback effect to handle mal list import
    if "params.get('import_lists')" in ast and "/api/auth/anilist/lists" in ast:
        # Replace anilist-only import block with provider-aware
        old = None
        # Find a distinctive chunk
        if "fetch('/api/auth/anilist/lists'" in ast or 'fetch("/api/auth/anilist/lists"' in ast or "/api/auth/anilist/lists" in ast:
            # Broader: after provider detection, branch
            ast2 = ast.replace(
                "const provider = params.get('provider') || 'anilist';",
                "const provider = params.get('provider') || 'anilist';",
            )
            # Inject mal list fetch path near anilist lists
            if "api/auth/mal/lists" not in ast2:
                # Replace the anilist lists URL selection with a variable
                pattern = r"(const listResult = await fetch\()(['\"])(/api/auth/anilist/lists)\2"
                def repl(m):
                    return (
                        "const listsPath = provider === 'mal' ? '/api/auth/mal/lists' : '/api/auth/anilist/lists';\n"
                        f"        const listResult = await fetch(listsPath"
                    )
                # simpler string replace
                if "fetch('/api/auth/anilist/lists'" in ast2:
                    ast2 = ast2.replace(
                        "fetch('/api/auth/anilist/lists'",
                        "fetch(provider === 'mal' ? '/api/auth/mal/lists' : '/api/auth/anilist/lists'",
                        1,
                    )
                elif 'fetch("/api/auth/anilist/lists"' in ast2:
                    ast2 = ast2.replace(
                        'fetch("/api/auth/anilist/lists"',
                        'fetch(provider === \'mal\' ? \'/api/auth/mal/lists\' : \'/api/auth/anilist/lists\'',
                        1,
                    )
                else:
                    # try template
                    ast2 = ast2.replace(
                        '`/api/auth/anilist/lists`',
                        "provider === 'mal' ? '/api/auth/mal/lists' : '/api/auth/anilist/lists'",
                        1,
                    )
            # toast text
            ast2 = ast2.replace(
                'Imported ${listResult.count} titles from AniList',
                "Imported ${listResult.count} titles from ${provider === 'mal' ? 'MyAnimeList' : 'AniList'}",
            )
            ast2 = ast2.replace(
                "Signed in with AniList (list import skipped)",
                "Signed in (list import skipped)",
            )
            ast2 = ast2.replace(
                "Signed in with AniList",
                "Signed in",
            )
            ast2 = ast2.replace(
                "AniList sign-in failed. Try again.",
                "Sign-in failed. Try again.",
            )
            asp.write_text(ast2)
            print('AppState mal-aware import')
        else:
            print('AppState OAuth import block not found for patch')
    else:
        print('AppState missing expected oauth callback pieces')
else:
    print('AppState already mal-aware')

# --- .env.example ---
env = Path('.env.example')
et = env.read_text()
if 'MAL_CLIENT_ID' not in et:
    et += '''
# MyAnimeList OAuth (https://myanimelist.net/apiconfig)
MAL_CLIENT_ID=
MAL_CLIENT_SECRET=
MAL_REDIRECT_URI=https://fuyu-6anq.onrender.com/api/auth/mal/callback

# Telegram Login Widget (optional)
TELEGRAM_BOT_TOKEN=
TELEGRAM_BOT_USERNAME=

# X / Twitter OAuth 2.0 (optional)
X_CLIENT_ID=
X_CLIENT_SECRET=

# Apple Sign In (optional)
APPLE_CLIENT_ID=
APPLE_TEAM_ID=
APPLE_KEY_ID=
'''
    env.write_text(et)
    print('env.example updated')

print('DONE')
