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

export interface AniListMediaEntry {
  mediaId: number;
  title: string;
  englishTitle?: string;
  romajiTitle?: string;
  nativeTitle?: string;
  /** Resolved from coverImage.extraLarge, falling back to large/medium. */
  coverImage?: string;
  coverColor?: string;
  bannerImage?: string;
  episodes?: number | null;
  duration?: number | null;
  studio?: string;
  format?: string;
  seasonYear?: number | null;
  genres?: string[];
  averageScore?: number | null;
  idMal?: number | null;
}

export interface AniListListEntry extends AniListMediaEntry {
  status: AniListMediaStatus;
  progress: number;
  score: number;
}

export interface AniListUserList {
  /** Stable route key derived from the AniList list name/status (lists have no GraphQL ID). */
  id: string;
  name: string;
  isCustomList: boolean;
  status?: AniListMediaStatus;
  entries: AniListListEntry[];
}

export interface AniListUserData {
  id: number;
  name: string;
  favorites: AniListMediaEntry[];
  lists: AniListUserList[];
  entries: AniListListEntry[];
}

export type AniListUserIdentifier =
  | number
  | string
  | { userId?: number; username?: string };

interface AniListMediaRecord {
  id?: number;
  idMal?: number | null;
  title?: {
    userPreferred?: string | null;
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  } | null;
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
    medium?: string | null;
    color?: string | null;
  } | null;
  bannerImage?: string | null;
  episodes?: number | null;
  duration?: number | null;
  format?: string | null;
  seasonYear?: number | null;
  genres?: string[] | null;
  averageScore?: number | null;
  studios?: { nodes?: Array<{ name?: string | null } | null> | null } | null;
}

const USER_MEDIA_QUERY = `
query ($userId: Int, $userName: String) {
  User(id: $userId, name: $userName) {
    id
    name
    favourites {
      anime(page: 1, perPage: 50) {
        nodes {
          id
          idMal
          title { userPreferred romaji english native }
          coverImage { extraLarge large medium color }
          bannerImage
          episodes
          duration
          format
          seasonYear
          genres
          averageScore
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  }
  MediaListCollection(userId: $userId, userName: $userName, type: ANIME) {
    lists {
      name
      isCustomList
      status
      entries {
        status
        progress
        score
        media {
          id
          idMal
          title { userPreferred romaji english native }
          coverImage { extraLarge large medium color }
          bannerImage
          episodes
          duration
          format
          seasonYear
          genres
          averageScore
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  }
}
`;

function normalizeAniListIdentifier(identifier: AniListUserIdentifier):
  | { userId: number; userName?: never }
  | { userId?: never; userName: string }
  | null {
  if (typeof identifier === 'number') {
    return Number.isSafeInteger(identifier) && identifier > 0
      ? { userId: identifier }
      : null;
  }
  if (typeof identifier === 'string') {
    const value = identifier.trim();
    if (!value) return null;
    if (/^\d+$/.test(value)) {
      const userId = Number(value);
      return Number.isSafeInteger(userId) && userId > 0 ? { userId } : null;
    }
    return { userName: value };
  }
  if (identifier && typeof identifier === 'object') {
    const userId = identifier.userId;
    const userName = identifier.username?.trim();
    if (typeof userId === 'number' && Number.isSafeInteger(userId) && userId > 0) {
      return { userId };
    }
    return userName ? { userName } : null;
  }
  return null;
}

function makeAniListListId(name: string, status: AniListMediaStatus | undefined, isCustomList: boolean): string {
  const slug = (name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) || 'list';
  const identity = `${isCustomList ? 'custom' : status || 'list'}:${name}`;
  let hash = 2166136261;
  for (let index = 0; index < identity.length; index += 1) {
    hash = Math.imul(hash ^ identity.charCodeAt(index), 16777619);
  }
  return `anilist-list-${slug}-${(hash >>> 0).toString(36)}`;
}

function mapAniListMedia(media: AniListMediaRecord): AniListMediaEntry | null {
  if (!media.id) return null;
  const englishTitle = media.title?.english?.trim() || undefined;
  const romajiTitle = media.title?.romaji?.trim() || undefined;
  const nativeTitle = media.title?.native?.trim() || undefined;
  return {
    mediaId: media.id,
    title: media.title?.userPreferred?.trim() || englishTitle || romajiTitle || nativeTitle || `Anime ${media.id}`,
    englishTitle,
    romajiTitle,
    nativeTitle,
    coverImage: media.coverImage?.extraLarge || media.coverImage?.large || media.coverImage?.medium || undefined,
    coverColor: media.coverImage?.color || undefined,
    bannerImage: media.bannerImage || undefined,
    episodes: media.episodes,
    duration: media.duration,
    studio: media.studios?.nodes?.find((studio) => Boolean(studio?.name))?.name || undefined,
    format: media.format || undefined,
    seasonYear: media.seasonYear,
    genres: media.genres || [],
    averageScore: media.averageScore,
    idMal: media.idMal,
  };
}

export async function fetchAniListMediaList(
  accessToken: string,
  identifier: AniListUserIdentifier
): Promise<
  | {
      ok: true;
      user: AniListUserData;
      /** Flat import aliases kept for callers that only need watch status updates. */
      entries: AniListListEntry[];
      lists: AniListUserList[];
      favorites: AniListMediaEntry[];
    }
  | { ok: false; error: string }
> {
  const userSelector = normalizeAniListIdentifier(identifier);
  if (!userSelector) return { ok: false, error: 'A valid AniList user ID or username is required.' };

  try {
    const res = await fetch(ANILIST_GRAPHQL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        query: USER_MEDIA_QUERY,
        variables: userSelector,
      }),
    });
    const data = (await res.json()) as {
      data?: {
        User?: {
          id?: number;
          name?: string;
          favourites?: { anime?: { nodes?: Array<AniListMediaRecord | null> | null } | null } | null;
        } | null;
        MediaListCollection?: {
          lists?: Array<{
            name?: string | null;
            isCustomList?: boolean | null;
            status?: AniListMediaStatus | null;
            entries?: Array<{
              status?: AniListMediaStatus | null;
              progress?: number | null;
              score?: number | null;
              media?: AniListMediaRecord | null;
            } | null> | null;
          } | null> | null;
        } | null;
      };
      errors?: Array<{ message?: string }>;
    };
    const collection = data.data?.MediaListCollection;
    const aniListUser = data.data?.User;
    if (!res.ok || !collection || !aniListUser || data.errors?.length) {
      const msg = data.errors?.[0]?.message || `List query failed (${res.status})`;
      return { ok: false, error: msg };
    }

    const lists: AniListUserList[] = (collection.lists || [])
      .filter((list): list is NonNullable<typeof list> => Boolean(list))
      .map((list, index) => {
        const name = list.name?.trim() || `AniList List ${index + 1}`;
        const status = list.status || undefined;
        const isCustomList = Boolean(list.isCustomList);
        const entries = (list.entries || [])
          .map((entry) => {
            if (!entry?.media) return null;
            const media = mapAniListMedia(entry.media);
            if (!media) return null;
            return {
              ...media,
              status: entry.status || status || 'PLANNING',
              progress: entry.progress || 0,
              score: entry.score || 0,
            } satisfies AniListListEntry;
          })
          .filter((entry): entry is AniListListEntry => Boolean(entry));
        return {
          id: makeAniListListId(name, status || undefined, isCustomList),
          name,
          isCustomList,
          status: status || undefined,
          entries,
        };
      });

    const byId = new Map<number, AniListListEntry>();
    for (const list of lists) {
      for (const entry of list.entries) byId.set(entry.mediaId, entry);
    }
    const favorites = (aniListUser?.favourites?.anime?.nodes || [])
      .map((media) => media ? mapAniListMedia(media) : null)
      .filter((media): media is AniListMediaEntry => Boolean(media));

    const user: AniListUserData = {
      id: aniListUser?.id || (typeof userSelector.userId === 'number' ? userSelector.userId : 0),
      name: aniListUser?.name || (typeof userSelector.userName === 'string' ? userSelector.userName : ''),
      favorites,
      lists,
      entries: Array.from(byId.values()),
    };
    return {
      ok: true,
      user,
      entries: user.entries,
      lists: user.lists,
      favorites: user.favorites,
    };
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

