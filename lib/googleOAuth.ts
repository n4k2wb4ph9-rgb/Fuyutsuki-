import crypto from 'node:crypto';

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO = 'https://www.googleapis.com/oauth2/v3/userinfo';

export function getGoogleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    'https://fuyu-6anq.onrender.com/api/auth/google/callback';
  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId && clientSecret),
  };
}

export function signGoogleState(ttlMs = 15 * 60 * 1000): string {
  const { clientSecret } = getGoogleConfig();
  const nonce = crypto.randomBytes(12).toString('hex');
  const exp = Date.now() + ttlMs;
  const payload = `${nonce}.${exp}`;
  const key = clientSecret || 'fuyutsuki-google-fallback';
  const sig = crypto.createHmac('sha256', key).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyGoogleState(state: string): boolean {
  if (!state) return false;
  const parts = state.split('.');
  if (parts.length !== 3) return false;
  const [nonce, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const { clientSecret } = getGoogleConfig();
  const key = clientSecret || 'fuyutsuki-google-fallback';
  const expected = crypto
    .createHmac('sha256', key)
    .update(`${nonce}.${expStr}`)
    .digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function buildGoogleAuthorizeUrl(state: string): string | null {
  const { clientId, redirectUri, configured } = getGoogleConfig();
  if (!configured) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    include_granted_scopes: 'true',
    state,
    prompt: 'select_account',
  });
  return `${GOOGLE_AUTH}?${params.toString()}`;
}

export async function exchangeGoogleCode(
  code: string
): Promise<{ ok: true; accessToken: string } | { ok: false; error: string }> {
  const { clientId, clientSecret, redirectUri, configured } = getGoogleConfig();
  if (!configured) return { ok: false, error: 'Google OAuth is not configured.' };
  try {
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });
    const res = await fetch(GOOGLE_TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(),
    });
    const data = (await res.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!res.ok || !data.access_token) {
      return {
        ok: false,
        error: data.error_description || data.error || `Google token exchange failed (${res.status})`,
      };
    }
    return { ok: true, accessToken: data.access_token };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Google token request failed' };
  }
}

export interface GoogleUser {
  id: string;
  email?: string;
  name: string;
  picture?: string;
}

export async function fetchGoogleUser(
  accessToken: string
): Promise<{ ok: true; user: GoogleUser } | { ok: false; error: string }> {
  try {
    const res = await fetch(GOOGLE_USERINFO, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    });
    const data = (await res.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
      error?: string;
    };
    if (!res.ok || !data.sub) {
      return { ok: false, error: data.error || `Google userinfo failed (${res.status})` };
    }
    return {
      ok: true,
      user: {
        id: data.sub,
        email: data.email,
        name: data.name || data.email?.split('@')[0] || `Google ${data.sub.slice(0, 8)}`,
        picture: data.picture,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Google userinfo request failed' };
  }
}
