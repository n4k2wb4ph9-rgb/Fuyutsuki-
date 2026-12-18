import { toKitsuStatus } from './statusMap';
import type { TrackStatus } from './types';

const KITSU_API = 'https://kitsu.io/api/edge';

const JSON_API_HEADERS = {
  Accept: 'application/vnd.api+json',
  'Content-Type': 'application/vnd.api+json',
};

async function resolveKitsuUserId(token: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(`${KITSU_API}/users?filter[self]=true`, {
      headers: {
        ...JSON_API_HEADERS,
        Authorization: `Bearer ${token}`,
      },
      signal,
    });
    if (res.status === 401) return null;
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    return json.data?.[0]?.id || null;
  } catch {
    return null;
  }
}

async function findLibraryEntry(
  token: string,
  userId: string,
  kitsuAnimeId: number,
  signal?: AbortSignal
): Promise<string | null> {
  const url =
    `${KITSU_API}/library-entries` +
    `?filter[userId]=${encodeURIComponent(userId)}` +
    `&filter[animeId]=${encodeURIComponent(String(kitsuAnimeId))}`;
  const res = await fetch(url, {
    headers: {
      ...JSON_API_HEADERS,
      Authorization: `Bearer ${token}`,
    },
    signal,
  });
  if (res.status === 401) throw new Error('needs_reauth');
  if (!res.ok) return null;
  const json = (await res.json()) as { data?: Array<{ id?: string }> };
  return json.data?.[0]?.id || null;
}

export async function syncKitsuProgress(opts: {
  token: string;
  kitsuId: number;
  status: TrackStatus;
  progress: number;
  score?: number;
  signal?: AbortSignal;
}): Promise<'ok' | 'error' | 'needs_reauth'> {
  try {
    const userId = await resolveKitsuUserId(opts.token, opts.signal);
    if (!userId) return 'needs_reauth';

    const mapped = toKitsuStatus(opts.status);
    const progress = Math.max(0, Math.floor(opts.progress));
    const attributes: Record<string, unknown> = {
      status: mapped.status,
      progress,
      reconsuming: mapped.reconsuming,
    };
    if (typeof opts.score === 'number' && Number.isFinite(opts.score)) {
      // Kitsu rating 2–20 in half-steps historically; simple 0–10 → ratingTwenty
      attributes.ratingTwenty = Math.max(2, Math.min(20, Math.round(opts.score * 2)));
    }

    let entryId: string | null = null;
    try {
      entryId = await findLibraryEntry(opts.token, userId, opts.kitsuId, opts.signal);
    } catch (err) {
      if (err instanceof Error && err.message === 'needs_reauth') return 'needs_reauth';
      return 'error';
    }

    if (!entryId) {
      const createRes = await fetch(`${KITSU_API}/library-entries`, {
        method: 'POST',
        headers: {
          ...JSON_API_HEADERS,
          Authorization: `Bearer ${opts.token}`,
        },
        body: JSON.stringify({
          data: {
            type: 'library-entries',
            attributes,
            relationships: {
              user: { data: { type: 'users', id: userId } },
              anime: { data: { type: 'anime', id: String(opts.kitsuId) } },
            },
          },
        }),
        signal: opts.signal,
      });
      if (createRes.status === 401) return 'needs_reauth';
      if (!createRes.ok) return 'error';
      return 'ok';
    }

    const patchRes = await fetch(`${KITSU_API}/library-entries/${entryId}`, {
      method: 'PATCH',
      headers: {
        ...JSON_API_HEADERS,
        Authorization: `Bearer ${opts.token}`,
      },
      body: JSON.stringify({
        data: {
          id: entryId,
          type: 'library-entries',
          attributes,
        },
      }),
      signal: opts.signal,
    });
    if (patchRes.status === 401) return 'needs_reauth';
    if (!patchRes.ok) return 'error';
    return 'ok';
  } catch {
    return 'error';
  }
}
