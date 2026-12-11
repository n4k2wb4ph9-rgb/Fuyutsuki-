export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: number;
  provider?: string;
  externalId?: string;
}

export interface AuthSessionResult {
  ok: true;
  user: AuthUser;
  token: string;
}

export interface AuthErrorResult {
  ok: false;
  error: string;
}

const TOKEN_KEY = 'fuyutsuki_auth_token_v1';

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (!token) localStorage.removeItem(TOKEN_KEY);
    else localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

async function postAuth(
  path: string,
  body: Record<string, string>
): Promise<AuthSessionResult | AuthErrorResult> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      user?: AuthUser;
      token?: string;
    };
    if (!res.ok || !data.ok || !data.user || !data.token) {
      return { ok: false, error: data.error || 'Authentication failed.' };
    }
    return { ok: true, user: data.user, token: data.token };
  } catch {
    return { ok: false, error: 'Could not reach the server. Try again.' };
  }
}

export async function signupWithEmail(input: {
  email: string;
  password: string;
  name?: string;
}): Promise<AuthSessionResult | AuthErrorResult> {
  return postAuth('/api/auth/signup', {
    email: input.email,
    password: input.password,
    name: input.name || '',
  });
}

export async function loginWithEmail(input: {
  email: string;
  password: string;
}): Promise<AuthSessionResult | AuthErrorResult> {
  return postAuth('/api/auth/login', {
    email: input.email,
    password: input.password,
  });
}

export async function loginWithKitsu(input: {
  username: string;
  password: string;
}): Promise<AuthSessionResult | AuthErrorResult> {
  return postAuth('/api/auth/kitsu', input);
}

type OAuthExchangeResult = { ok: true; token: string } | { ok: false; error: string };
const oauthExchangeRequests = new Map<string, Promise<OAuthExchangeResult>>();

export function exchangeOAuthCode(code: string): Promise<OAuthExchangeResult> {
  const existing = oauthExchangeRequests.get(code);
  if (existing) return existing;
  const request = (async (): Promise<OAuthExchangeResult> => {
    try {
      const res = await fetch('/api/auth/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.ok || !data.token) {
        return { ok: false, error: data.error || 'Sign-in code exchange failed.' };
      }
      return { ok: true, token: data.token };
    } catch {
      return { ok: false, error: 'Could not reach the server to complete sign-in.' };
    }
  })();
  oauthExchangeRequests.set(code, request);
  if (oauthExchangeRequests.size > 50) {
    const oldest = oauthExchangeRequests.keys().next().value;
    if (oldest) oauthExchangeRequests.delete(oldest);
  }
  return request;
}

export async function fetchAuthMe(token?: string | null): Promise<AuthUser | null> {
  const authToken = token ?? getStoredAuthToken();
  if (!authToken) return null;
  try {
    const res = await fetch('/api/auth/me', {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; user?: AuthUser };
    return data.ok && data.user ? data.user : null;
  } catch {
    return null;
  }
}

export async function logoutRemote(token?: string | null): Promise<void> {
  const authToken = token ?? getStoredAuthToken();
  if (!authToken) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    });
  } catch {
    // ignore
  }
}

export interface AniListImportEntry {
  animeId: string;
  status: string;
  progress: number;
  score: number;
  title: string;
  coverImage?: string;
}

export async function fetchAniListLists(
  token?: string | null
): Promise<
  | { ok: true; count: number; entries: AniListImportEntry[] }
  | { ok: false; error: string }
> {
  const authToken = token ?? getStoredAuthToken();
  if (!authToken) return { ok: false, error: 'Not signed in.' };
  try {
    const res = await fetch('/api/auth/anilist/lists', {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      count?: number;
      entries?: AniListImportEntry[];
    };
    if (!res.ok || !data.ok || !Array.isArray(data.entries)) {
      return { ok: false, error: data.error || 'Failed to import AniList lists.' };
    }
    return { ok: true, count: data.count ?? data.entries.length, entries: data.entries };
  } catch {
    return { ok: false, error: 'Could not reach the server for list import.' };
  }
}


export async function fetchProviderLists(
  provider: 'anilist' | 'mal' | 'kitsu',
  token?: string | null
): Promise<
  | { ok: true; count: number; entries: AniListImportEntry[] }
  | { ok: false; error: string }
> {
  if (provider === 'anilist') return fetchAniListLists(token);
  const authToken = token ?? getStoredAuthToken();
  if (!authToken) return { ok: false, error: 'Not signed in.' };
  const path =
    provider === 'mal' ? '/api/auth/mal/lists' : '/api/auth/kitsu/lists';
  try {
    const res = await fetch(path, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      count?: number;
      entries?: Array<{
        animeId?: string;
        mediaId?: string | number;
        status?: string;
        mappedStatus?: string;
        progress?: number;
        score?: number;
        title?: string;
        coverImage?: string;
      }>;
    };
    if (!res.ok || !data.ok || !Array.isArray(data.entries)) {
      return { ok: false, error: data.error || `Failed to import ${provider} lists.` };
    }
    const entries: AniListImportEntry[] = data.entries.map((e) => ({
      animeId: String(e.animeId ?? e.mediaId ?? ''),
      status: String(e.status || e.mappedStatus || 'planToWatch'),
      progress: e.progress || 0,
      score: e.score || 0,
      title: e.title || `Title ${e.mediaId ?? ''}`,
      coverImage: e.coverImage,
    })).filter((e) => e.animeId);
    return { ok: true, count: data.count ?? entries.length, entries };
  } catch {
    return { ok: false, error: 'Could not reach the server for list import.' };
  }
}
