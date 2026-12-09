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
