import crypto from 'node:crypto';

const ANILIST_AUTHORIZE = 'https://anilist.co/api/v2/oauth/authorize';
const ANILIST_TOKEN = 'https://anilist.co/api/v2/oauth/token';
const ANILIST_GRAPHQL = 'https://graphql.anilist.co';

export function getAniListConfig() {
  const clientId = process.env.ANILIST_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.ANILIST_CLIENT_SECRET?.trim() || '';
  const redirectUri =
    process.env.ANILIST_REDIRECT_URI?.trim() ||
    'https://fuyu-6anq.onrender.com/api/auth/anilist/callback';
  return { clientId, clientSecret, redirectUri, configured: Boolean(clientId && clientSecret) };
}

export function buildAniListAuthorizeUrl(state: string): string | null {
  const { clientId, redirectUri, configured } = getAniListConfig();
  if (!configured) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    state,
  });
  return `${ANILIST_AUTHORIZE}?${params.toString()}`;
}

export async function exchangeAniListCode(code: string): Promise<
  | { ok: true; accessToken: string; tokenType: string; expiresIn: number }
  | { ok: false; error: string }
> {
  const { clientId, clientSecret, redirectUri, configured } = getAniListConfig();
  if (!configured) return { ok: false, error: 'AniList OAuth is not configured on the server.' };

  try {
    const res = await fetch(ANILIST_TOKEN, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code,
      }),
    });
    const data = (await res.json()) as {
      access_token?: string;
      token_type?: string;
      expires_in?: number;
      error?: string;
      message?: string;
    };
    if (!res.ok || !data.access_token) {
      return {
        ok: false,
        error: data.message || data.error || `Token exchange failed (${res.status})`,
      };
    }
    return {
      ok: true,
      accessToken: data.access_token,
      tokenType: data.token_type || 'Bearer',
      expiresIn: data.expires_in || 0,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Token exchange request failed',
    };
  }
}

export interface AniListViewer {
  id: number;
  name: string;
  avatar?: { large?: string; medium?: string };
}

export async function fetchAniListViewer(
  accessToken: string
): Promise<{ ok: true; viewer: AniListViewer } | { ok: false; error: string }> {
  try {
    const res = await fetch(ANILIST_GRAPHQL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        query: `query { Viewer { id name avatar { large medium } } }`,
      }),
    });
    const data = (await res.json()) as {
      data?: { Viewer?: AniListViewer };
      errors?: Array<{ message?: string }>;
    };
    if (!res.ok || !data.data?.Viewer) {
      const msg = data.errors?.[0]?.message || `Viewer query failed (${res.status})`;
      return { ok: false, error: msg };
    }
    return { ok: true, viewer: data.data.Viewer };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Viewer request failed',
    };
  }
}

export type AniListMediaStatus =
  | 'CURRENT'
  | 'PLANNING'
  | 'COMPLETED'
  | 'DROPPED'
  | 'PAUSED'
  | 'REPEATING';

export interface AniListListEntry {
  mediaId: number;
  status: AniListMediaStatus;
  progress: number;
  score: number;
  title: string;
  coverImage?: string;
}

const STATUS_QUERY = `
query ($userId: Int) {
  MediaListCollection(userId: $userId, type: ANIME) {
    lists {
      name
      isCustomList
      entries {
        status
        progress
        score
        media {
          id
          title { userPreferred romaji english }
          coverImage { large medium }
        }
      }
    }
  }
}
`;

export async function fetchAniListMediaList(
  accessToken: string,
  userId: number
): Promise<{ ok: true; entries: AniListListEntry[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(ANILIST_GRAPHQL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        query: STATUS_QUERY,
        variables: { userId },
      }),
    });
    const data = (await res.json()) as {
      data?: {
        MediaListCollection?: {
          lists?: Array<{
            isCustomList?: boolean;
            entries?: Array<{
              status?: AniListMediaStatus;
              progress?: number;
              score?: number;
              media?: {
                id?: number;
                title?: { userPreferred?: string; romaji?: string; english?: string };
                coverImage?: { large?: string; medium?: string };
              };
            }>;
          }>;
        };
      };
      errors?: Array<{ message?: string }>;
    };
    if (!res.ok || !data.data?.MediaListCollection) {
      const msg = data.errors?.[0]?.message || `List query failed (${res.status})`;
      return { ok: false, error: msg };
    }

    const byId = new Map<number, AniListListEntry>();
    for (const list of data.data.MediaListCollection.lists || []) {
      if (list.isCustomList) continue;
      for (const entry of list.entries || []) {
        const media = entry.media;
        if (!media?.id || !entry.status) continue;
        const title =
          media.title?.userPreferred ||
          media.title?.english ||
          media.title?.romaji ||
          `Anime ${media.id}`;
        byId.set(media.id, {
          mediaId: media.id,
          status: entry.status,
          progress: entry.progress || 0,
          score: entry.score || 0,
          title,
          coverImage: media.coverImage?.large || media.coverImage?.medium,
        });
      }
    }
    return { ok: true, entries: Array.from(byId.values()) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'List request failed',
    };
  }
}

export function newOAuthState(): string {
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

