import crypto from 'node:crypto';

const APPLE_AUTH = 'https://appleid.apple.com/auth/authorize';
const APPLE_TOKEN = 'https://appleid.apple.com/auth/token';

export function getAppleConfig() {
  const clientId = process.env.APPLE_CLIENT_ID?.trim() || ''; // Services ID
  const teamId = process.env.APPLE_TEAM_ID?.trim() || '';
  const keyId = process.env.APPLE_KEY_ID?.trim() || '';
  let privateKey = process.env.APPLE_PRIVATE_KEY?.trim() || '';
  // Allow \n escapes from Render env
  if (privateKey.includes('\\n')) privateKey = privateKey.replace(/\\n/g, '\n');
  const redirectUri =
    process.env.APPLE_REDIRECT_URI?.trim() ||
    'https://fuyu-6anq.onrender.com/api/auth/apple/callback';
  return {
    clientId,
    teamId,
    keyId,
    privateKey,
    redirectUri,
    configured: Boolean(clientId && teamId && keyId && privateKey),
  };
}

function base64url(input: Buffer | string): string {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/** Apple requires a short-lived ES256 JWT as client_secret. */
export function createAppleClientSecret(): string | null {
  const { clientId, teamId, keyId, privateKey, configured } = getAppleConfig();
  if (!configured) return null;
  try {
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId }));
    const payload = base64url(
      JSON.stringify({
        iss: teamId,
        iat: now,
        exp: now + 60 * 60 * 24 * 180,
        aud: 'https://appleid.apple.com',
        sub: clientId,
      })
    );
    const data = `${header}.${payload}`;
    const key = crypto.createPrivateKey(privateKey);
    const sig = crypto.sign('sha256', Buffer.from(data), {
      key,
      dsaEncoding: 'ieee-p1363',
    });
    return `${data}.${base64url(sig)}`;
  } catch {
    return null;
  }
}

export function signAppleState(ttlMs = 15 * 60 * 1000): string {
  const { clientId } = getAppleConfig();
  const nonce = crypto.randomBytes(12).toString('hex');
  const exp = Date.now() + ttlMs;
  const payload = `${nonce}.${exp}`;
  const key = clientId || 'fuyutsuki-apple-fallback';
  const sig = crypto.createHmac('sha256', key).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyAppleState(state: string): boolean {
  if (!state) return false;
  const parts = state.split('.');
  if (parts.length !== 3) return false;
  const [nonce, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const { clientId } = getAppleConfig();
  const key = clientId || 'fuyutsuki-apple-fallback';
  const expected = crypto.createHmac('sha256', key).update(`${nonce}.${expStr}`).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function buildAppleAuthorizeUrl(state: string): string | null {
  const { clientId, redirectUri, configured } = getAppleConfig();
  if (!configured) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'query',
    scope: 'name email',
    state,
  });
  return `${APPLE_AUTH}?${params.toString()}`;
}

export async function exchangeAppleCode(
  code: string
): Promise<
  | { ok: true; accessToken: string; idToken?: string }
  | { ok: false; error: string }
> {
  const { clientId, redirectUri, configured } = getAppleConfig();
  if (!configured) return { ok: false, error: 'Apple Sign In is not configured.' };
  const clientSecret = createAppleClientSecret();
  if (!clientSecret) return { ok: false, error: 'Could not build Apple client secret. Check APPLE_PRIVATE_KEY.' };
  try {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    });
    const res = await fetch(APPLE_TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(),
    });
    const data = (await res.json()) as {
      access_token?: string;
      id_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!res.ok || !data.access_token) {
      return {
        ok: false,
        error: data.error_description || data.error || `Apple token exchange failed (${res.status})`,
      };
    }
    return { ok: true, accessToken: data.access_token, idToken: data.id_token };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Apple token request failed' };
  }
}

export interface AppleUser {
  id: string;
  email?: string;
  name: string;
}

/** Decode Apple id_token payload (signature not re-verified here; token just issued by Apple). */
export function parseAppleIdToken(idToken?: string): AppleUser | null {
  if (!idToken) return null;
  try {
    const parts = idToken.split('.');
    if (parts.length < 2) return null;
    const json = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const payload = JSON.parse(json) as { sub?: string; email?: string };
    if (!payload.sub) return null;
    return {
      id: payload.sub,
      email: payload.email,
      name: payload.email?.split('@')[0] || `Apple ${payload.sub.slice(0, 8)}`,
    };
  } catch {
    return null;
  }
}
