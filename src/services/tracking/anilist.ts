import { toAniListStatus } from './statusMap';
import type { TrackStatus } from './types';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const SAVE_MUTATION = `
  mutation ($mediaId: Int, $status: MediaListStatus, $progress: Int, $score: Float) {
    SaveMediaListEntry(mediaId: $mediaId, status: $status, progress: $progress, score: $score) {
      id
      status
      progress
      score
    }
  }
`;

export async function syncAniListProgress(opts: {
  token: string;
  anilistId: number;
  status: TrackStatus;
  progress: number;
  /** 0–10; converted to 0–100 for AniList */
  score?: number;
  signal?: AbortSignal;
}): Promise<'ok' | 'error' | 'needs_reauth'> {
  const variables: Record<string, unknown> = {
    mediaId: opts.anilistId,
    status: toAniListStatus(opts.status),
    progress: Math.max(0, Math.floor(opts.progress)),
  };
  if (typeof opts.score === 'number' && Number.isFinite(opts.score)) {
    // AniList score is typically 0–100 when using POINT_100; multiply 0–10 by 10
    variables.score = Math.max(0, Math.min(100, opts.score <= 10 ? opts.score * 10 : opts.score));
  }

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${opts.token}`,
        'X-Client-Name': 'Fuyu',
      },
      body: JSON.stringify({ query: SAVE_MUTATION, variables }),
      signal: opts.signal,
    });
    if (res.status === 401) return 'needs_reauth';
    if (!res.ok) return 'error';
    const json = (await res.json()) as { errors?: unknown[]; data?: unknown };
    if (json.errors) return 'error';
    return 'ok';
  } catch {
    return 'error';
  }
}
