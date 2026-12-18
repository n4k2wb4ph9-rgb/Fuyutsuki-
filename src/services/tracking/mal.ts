import { toMalStatus } from './statusMap';
import type { TrackStatus } from './types';

export async function syncMalProgress(opts: {
  token: string;
  malId: number;
  status: TrackStatus;
  progress: number;
  totalEpisodes?: number;
  /** 0–10 */
  score?: number;
  signal?: AbortSignal;
}): Promise<'ok' | 'error' | 'needs_reauth'> {
  const mapped = toMalStatus(opts.status);
  let progress = Math.max(0, Math.floor(opts.progress));
  if (opts.status === 'COMPLETED' && opts.totalEpisodes && opts.totalEpisodes > 0) {
    progress = opts.totalEpisodes;
  }

  const body = new URLSearchParams({
    status: mapped.status,
    num_watched_episodes: String(progress),
    is_rewatching: mapped.is_rewatching ? 'true' : 'false',
  });
  if (typeof opts.score === 'number' && Number.isFinite(opts.score)) {
    body.set('score', String(Math.max(0, Math.min(10, Math.round(opts.score)))));
  }

  try {
    const res = await fetch(
      `https://api.myanimelist.net/v2/anime/${opts.malId}/my_list_status`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${opts.token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
        signal: opts.signal,
      }
    );
    if (res.status === 401) return 'needs_reauth';
    if (!res.ok) return 'error';
    return 'ok';
  } catch {
    return 'error';
  }
}
