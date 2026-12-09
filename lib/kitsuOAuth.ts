/**
 * Kitsu OAuth: public app registration is incomplete, so the documented approach
 * is resource-owner password grant with the shared public client credentials
 * (or env overrides).
 * @see https://hummingbird-me.github.io/api-docs/
 */

const KITSU_TOKEN = 'https://kitsu.io/api/oauth/token';
const KITSU_API = 'https://kitsu.io/api/edge';

/** Public demo credentials from Kitsu API docs (app registration not available). */
const DEFAULT_CLIENT_ID =
  'dd031b32d2f56c990b1425efe6c42ad847e7fe3ab46bf1299f05ecd856bdb7dd';
const DEFAULT_CLIENT_SECRET =
  '54d7307928f63414defd96399fc31ba847961ceaecef3a5fd93144e960c0e151';

export function getKitsuConfig() {
  const clientId = process.env.KITSU_CLIENT_ID?.trim() || DEFAULT_CLIENT_ID;
  const clientSecret = process.env.KITSU_CLIENT_SECRET?.trim() || DEFAULT_CLIENT_SECRET;
  return { clientId, clientSecret, configured: true };
}

export async function loginKitsuPassword(
  username: string,
  password: string
): Promise<
  | { ok: true; accessToken: string; createdAt?: number; expiresIn?: number }
  | { ok: false; error: string }
> {
  const { clientId, clientSecret } = getKitsuConfig();
  const user = username.trim();
  if (!user || !password) {
    return { ok: false, error: 'Enter your Kitsu email/username and password.' };
  }
  try {
    const body = new URLSearchParams({
      grant_type: 'password',
      username: user,
      password,
      client_id: clientId,
      client_secret: clientSecret,
    });
    const res = await fetch(KITSU_TOKEN, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });
    const data = (await res.json()) as {
      access_token?: string;
      created_at?: number;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };
    if (!res.ok || !data.access_token) {
      return {
        ok: false,
        error:
          data.error_description ||
          data.error ||
          (res.status === 400 ? 'Invalid Kitsu username or password.' : `Kitsu login failed (${res.status})`),
      };
    }
    return {
      ok: true,
      accessToken: data.access_token,
      createdAt: data.created_at,
      expiresIn: data.expires_in,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Kitsu login request failed' };
  }
}

export interface KitsuUser {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
}

export async function fetchKitsuUser(
  accessToken: string
): Promise<{ ok: true; user: KitsuUser } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${KITSU_API}/users?filter[self]=true`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
      },
    });
    const data = (await res.json()) as {
      data?: Array<{
        id?: string;
        attributes?: {
          name?: string;
          email?: string;
          avatar?: { original?: string; medium?: string };
        };
      }>;
      errors?: Array<{ detail?: string; title?: string }>;
    };
    const row = data.data?.[0];
    if (!res.ok || !row?.id) {
      const msg = data.errors?.[0]?.detail || data.errors?.[0]?.title || `Kitsu user fetch failed (${res.status})`;
      return { ok: false, error: msg };
    }
    const attrs = row.attributes || {};
    return {
      ok: true,
      user: {
        id: row.id,
        name: attrs.name || `Kitsu ${row.id}`,
        email: attrs.email,
        avatar: attrs.avatar?.original || attrs.avatar?.medium,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Kitsu user request failed' };
  }
}

export interface KitsuListEntry {
  mediaId: string;
  status: string;
  progress: number;
  score: number;
  title: string;
  coverImage?: string;
}

const KITSU_STATUS_MAP: Record<string, string> = {
  current: 'watching',
  planned: 'planToWatch',
  completed: 'completed',
  on_hold: 'paused',
  dropped: 'dropped',
};

export function mapKitsuStatus(status: string): string {
  return KITSU_STATUS_MAP[status] || status;
}

export async function fetchKitsuLibrary(
  accessToken: string,
  userId: string
): Promise<{ ok: true; entries: KitsuListEntry[] } | { ok: false; error: string }> {
  try {
    const entries: KitsuListEntry[] = [];
    let url: string | null =
      `${KITSU_API}/library-entries?filter[user_id]=${encodeURIComponent(userId)}` +
      `&filter[kind]=anime&include=anime&page[limit]=20&fields[anime]=canonicalTitle,posterImage`;

    while (url) {
      const res: Response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.api+json',
        },
      });
      const data = (await res.json()) as {
        data?: Array<{
          attributes?: {
            status?: string;
            progress?: number;
            ratingTwenty?: number | null;
          };
          relationships?: { anime?: { data?: { id?: string } } };
        }>;
        included?: Array<{
          id?: string;
          type?: string;
          attributes?: {
            canonicalTitle?: string;
            posterImage?: { large?: string; medium?: string; original?: string };
          };
        }>;
        links?: { next?: string };
        errors?: Array<{ detail?: string }>;
      };
      if (!res.ok) {
        return {
          ok: false,
          error: data.errors?.[0]?.detail || `Kitsu library failed (${res.status})`,
        };
      }
      const animeById = new Map<string, { title: string; cover?: string }>();
      for (const inc of data.included || []) {
        if (inc.type === 'anime' && inc.id) {
          animeById.set(inc.id, {
            title: inc.attributes?.canonicalTitle || `Anime ${inc.id}`,
            cover:
              inc.attributes?.posterImage?.large ||
              inc.attributes?.posterImage?.medium ||
              inc.attributes?.posterImage?.original,
          });
        }
      }
      for (const row of data.data || []) {
        const animeId = row.relationships?.anime?.data?.id;
        if (!animeId || !row.attributes?.status) continue;
        const meta = animeById.get(animeId);
        const rating = row.attributes.ratingTwenty;
        entries.push({
          mediaId: animeId,
          status: row.attributes.status,
          progress: row.attributes.progress || 0,
          score: typeof rating === 'number' ? rating / 2 : 0,
          title: meta?.title || `Anime ${animeId}`,
          coverImage: meta?.cover,
        });
      }
      url = data.links?.next || null;
    }
    return { ok: true, entries };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Kitsu library request failed' };
  }
}
