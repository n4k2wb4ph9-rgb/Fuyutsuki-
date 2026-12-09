#!/usr/bin/env python3
"""Replace in-memory OAuth state with HMAC-signed state that survives multi-instance Render."""
from pathlib import Path

# --- lib/anilistOAuth.ts: add sign/verify helpers ---
oauth_path = Path('lib/anilistOAuth.ts')
oauth = oauth_path.read_text()

if 'signOAuthState' in oauth:
    print('anilistOAuth already has signed state')
else:
    if "export function newOAuthState(): string {\n  return crypto.randomBytes(16).toString('hex');\n}" not in oauth:
        raise SystemExit('newOAuthState not found')
    oauth = oauth.replace(
        "export function newOAuthState(): string {\n  return crypto.randomBytes(16).toString('hex');\n}",
        '''export function newOAuthState(): string {
  return crypto.randomBytes(16).toString('hex');
}

/** HMAC-signed state so callbacks work across Render instances (no shared memory). */
export function signOAuthState(ttlMs = 15 * 60 * 1000): string {
  const { clientSecret } = getAniListConfig();
  const nonce = crypto.randomBytes(12).toString('hex');
  const exp = Date.now() + ttlMs;
  const payload = `${nonce}.${exp}`;
  const key = clientSecret || 'fuyutsuki-oauth-fallback';
  const sig = crypto.createHmac('sha256', key).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyOAuthState(state: string): boolean {
  if (!state || typeof state !== 'string') return false;
  const parts = state.split('.');
  if (parts.length !== 3) return false;
  const [nonce, expStr, sig] = parts;
  if (!nonce || !expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const { clientSecret } = getAniListConfig();
  const key = clientSecret || 'fuyutsuki-oauth-fallback';
  const payload = `${nonce}.${expStr}`;
  const expected = crypto.createHmac('sha256', key).update(payload).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
''',
        1,
    )
    oauth_path.write_text(oauth)
    print('anilistOAuth signed state helpers added')

# --- server.ts: use signed state, drop Map ---
sp = Path('server.ts')
st = sp.read_text()

if 'verifyOAuthState' in st and 'anilistStates' not in st:
    print('server already uses signed state')
elif 'anilistStates' not in st:
    raise SystemExit('server OAuth block not found as expected')
else:
    # Update import
    if 'signOAuthState' not in st:
        st = st.replace(
            "  newOAuthState,\n} from './lib/anilistOAuth.ts';",
            "  signOAuthState,\n  verifyOAuthState,\n} from './lib/anilistOAuth.ts';",
            1,
        )
        # also remove newOAuthState if only used for state
        st = st.replace("  newOAuthState,\n  signOAuthState,", "  signOAuthState,")
        st = st.replace("  newOAuthState,\n", "")

    # Replace the whole AniList OAuth section from marker through lists route start - simpler: replace Map usage
    st = st.replace(
        '''  // --- AniList OAuth ---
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
  });''',
        '''  // --- AniList OAuth (HMAC-signed state — works across Render instances) ---
  app.get('/api/auth/anilist', (_req: Request, res: Response) => {
    const { configured } = getAniListConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error: 'AniList OAuth is not configured. Set ANILIST_CLIENT_ID and ANILIST_CLIENT_SECRET.',
      });
      return;
    }
    const state = signOAuthState();
    const url = buildAniListAuthorizeUrl(state);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build AniList authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });''',
        1,
    )

    st = st.replace(
        '''    pruneAniListStates();
    if (!state || !anilistStates.has(state)) {
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }
    anilistStates.delete(state);''',
        '''    if (!state || !verifyOAuthState(state)) {
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }''',
        1,
    )

    # Ensure imports include sign/verify
    if 'signOAuthState' not in st:
        raise SystemExit('failed to add signOAuthState import')
    if 'verifyOAuthState' not in st:
        raise SystemExit('failed to add verifyOAuthState')
    if 'anilistStates' in st:
        raise SystemExit('anilistStates still present')

    sp.write_text(st)
    print('server signed-state OAuth applied')

print('DONE')
