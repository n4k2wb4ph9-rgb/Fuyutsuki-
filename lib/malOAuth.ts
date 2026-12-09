import crypto from 'node:crypto';

const MAL_AUTHORIZE = 'https://myanimelist.net/v1/oauth2/authorize';
const MAL_TOKEN = 'https://myanimelist.net/v1/oauth2/token';
const MAL_API = 'https://api.myanimelist.net/v2';

export function getMalConfig() {
  const clientId = process.env.MAL_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.MAL_CLIENT_SECRET?.trim() || '';
  const redirectUri =
    process.env.MAL_REDIRECT_URI?.trim() ||
    'https://fuyu-6anq.onrender.com/api/auth/mal/callback';
  // Secret is optional for app type "other", but web apps often have one.
  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId),
  };
}

/** MAL only supports code_challenge_method=plain (challenge === verifier). */
export function createMalPkce(): { verifier: string; challenge: string } {
  // 43–128 chars, URL-safe.
  const verifier = crypto.randomBytes(48).toString('base64url');
  return { verifier, challenge: verifier };
}

export function signMalState(verifier: string, ttlMs = 15 * 60 * 1000): string {
  const { clientId, clientSecret } = getMalConfig();
  const exp = Date.now() + ttlMs;
  const payload = `${verifier}.${exp}`;
  const key = clientSecret || clientId || 'fuyutsuki-mal-fallback';
  const sig = crypto.createHmac('sha256', key).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyMalState(state: string): { ok: true; verifier: string } | { ok: false } {
  if (!state || typeof state !== 'string') return { ok: false };
  const parts = state.split('.');
  if (parts.length !== 3) return { ok: false };
  const [verifier, expStr, sig] = parts;
  if (!verifier || !expStr || !sig) return { ok: false };
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return { ok: false };
  const { clientId, clientSecret } = getMalConfig();
  const key = clientSecret || clientId || 'fuyutsuki-mal-fallback';
  const payload = `${verifier}.${expStr}`;
  const expected = crypto.createHmac('sha256', key).update(payload).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length) return { ok: false };
    if (!crypto.timingSafeEqual(a, b)) return { ok: false };
    return { ok: true, verifier };
  } catch {
    return { ok: false };
  }
}

export function buildMalAuthorizeUrl(state: string, challenge: string): string | null {
  const { clientId, redirectUri, configured } = getMalConfig();
  if (!configured) return null;
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    code_challenge: challenge,
    code_challenge_method: 'plain',
    state,
    redirect_uri: redirectUri,
  });
  return `${MAL_AUTHORIZE}?${params.toString()}`;
}

export async function exchangeMalCode(
  code: string,
  verifier: string
): Promise<{ ok: true; accessToken: string; refreshToken?: string } | { ok: false; error: string }> {
  const { clientId, clientSecret, redirectUri, configured } = getMalConfig();
  if (!configured) return { ok: false, error: 'MAL OAuth is not configured on the server.' };

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    });
    if (clientSecret) body.set('client_secret', clientSecret);

    const res = await fetch(MAL_TOKEN, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });
    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      error?: string;
      message?: string;
    };
    if (!res.ok || !data.access_token) {
      return {
        ok: false,
        error: data.message || data.error || `MAL token exchange failed (${res.status})`,
      };
    }
    return {
      ok: true,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'MAL token exchange request failed',
    };
  }
}

export interface MalUser {
  id: number;
  name: string;
  picture?: string;
}

export async function fetchMalUser(
  accessToken: string
): Promise<{ ok: true; user: MalUser } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${MAL_API}/users/@me?fields=id,name,picture`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    const data = (await res.json()) as {
      id?: number;
      name?: string;
      picture?: string;
      error?: string;
      message?: string;
    };
    if (!res.ok || !data.id) {
      return {
        ok: false,
        error: data.message || data.error || `MAL user fetch failed (${res.status})`,
      };
    }
    return {
      ok: true,
      user: {
        id: data.id,
        name: data.name || `MAL ${data.id}`,
        picture: data.picture,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'MAL user request failed',
    };
  }
}

export interface MalListEntry {
  mediaId: number;
  status: string;
  progress: number;
  score: number;
  title: string;
  coverImage?: string;
}

const MAL_STATUS_MAP: Record<string, string> = {
  watching: 'watching',
  completed: 'completed',
  on_hold: 'paused',
  dropped: 'dropped',
  plan_to_watch: 'planToWatch',
};

export function mapMalStatus(status: string): string {
  return MAL_STATUS_MAP[status] || status;
}

export async function fetchMalAnimeList(
  accessToken: string
): Promise<{ ok: true; entries: MalListEntry[] } | { ok: false; error: string }> {
  try {
    const entries: MalListEntry[] = [];
    let url: string | null =
      `${MAL_API}/users/@me/animelist?fields=list_status,node.title,node.main_picture&limit=100&nsfw=true`;

    while (url) {
      const res: Response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });
      const data = (await res.json()) as {
        data?: Array<{
          node?: {
            id?: number;
            title?: string;
            main_picture?: { medium?: string; large?: string };
          };
          list_status?: {
            status?: string;
            score?: number;
            num_episodes_watched?: number;
          };
        }>;
        paging?: { next?: string };
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        return {
          ok: false,
          error: data.message || data.error || `MAL list fetch failed (${res.status})`,
        };
      }
      for (const item of data.data || []) {
        const node = item.node;
        const ls = item.list_status;
        if (!node?.id || !ls?.status) continue;
        entries.push({
          mediaId: node.id,
          status: ls.status,
          progress: ls.num_episodes_watched || 0,
          score: ls.score || 0,
          title: node.title || `Anime ${node.id}`,
          coverImage: node.main_picture?.large || node.main_picture?.medium,
        });
      }
      url = data.paging?.next || null;
    }

    return { ok: true, entries };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'MAL list request failed',
    };
  }
}
