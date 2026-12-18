import { readLinkedAccounts } from '../../utils/profileData';
import { syncAniListProgress } from './anilist';
import { resolveExternalIds } from './idResolver';
import { syncKitsuProgress } from './kitsu';
import { syncMalProgress } from './mal';
import { readTrackerSyncPrefs } from './prefs';
import { resolveTrackStatus } from './statusMap';
import {
  enqueueSync,
  removeFromQueue,
  setReauthFlag,
  bumpQueueAttempt,
  readSyncQueue,
} from './syncQueue';
import type {
  ProviderSyncResult,
  SyncProgressInput,
  SyncProgressResult,
  TrackStatus,
} from './types';

const DEBOUNCE_MS = 30_000;
const lastSyncAt = new Map<string, number>();

function debounceKey(ids: SyncProgressInput, episode: number): string {
  return `${ids.anilistId || 0}:${ids.malId || 0}:${ids.kitsuId || 0}:e${episode}`;
}

function getTokens() {
  const accounts = readLinkedAccounts();
  return {
    anilist: accounts.anilist?.token || '',
    mal: accounts.mal?.token || '',
    kitsu: accounts.kitsu?.token || '',
  };
}

export async function syncProgress(
  input: SyncProgressInput &
    { previousLocalStatus?: import('../../utils/catalog').WatchStatus | null; force?: boolean },
  signal?: AbortSignal
): Promise<SyncProgressResult> {
  const episode = Math.max(0, Math.floor(input.episode));
  const status: TrackStatus = resolveTrackStatus({
    status: input.status,
    episode,
    totalEpisodes: input.totalEpisodes,
    previousLocal: input.previousLocalStatus,
  });

  const ids = await resolveExternalIds(
    {
      anilistId: input.anilistId,
      malId: input.malId,
      kitsuId: input.kitsuId,
    },
    signal
  );

  const key = debounceKey({ ...input, ...ids }, episode);
  const now = Date.now();
  if (!input.force) {
    const last = lastSyncAt.get(key) || 0;
    if (now - last < DEBOUNCE_MS) {
      return {
        anilist: 'skipped',
        mal: 'skipped',
        kitsu: 'skipped',
        ids,
        status,
        episode,
      };
    }
  }
  lastSyncAt.set(key, now);

  const prefs = readTrackerSyncPrefs();
  const tokens = getTokens();

  const tasks: Array<Promise<{ provider: 'anilist' | 'mal' | 'kitsu'; result: ProviderSyncResult }>> =
    [];

  if (prefs.anilist && tokens.anilist && ids.anilistId) {
    tasks.push(
      syncAniListProgress({
        token: tokens.anilist,
        anilistId: ids.anilistId,
        status,
        progress: episode,
        score: input.score,
        signal,
      }).then((result) => ({ provider: 'anilist' as const, result }))
    );
  }
  if (prefs.mal && tokens.mal && ids.malId) {
    tasks.push(
      syncMalProgress({
        token: tokens.mal,
        malId: ids.malId,
        status,
        progress: episode,
        totalEpisodes: input.totalEpisodes,
        score: input.score,
        signal,
      }).then((result) => ({ provider: 'mal' as const, result }))
    );
  }
  if (prefs.kitsu && tokens.kitsu && ids.kitsuId) {
    tasks.push(
      syncKitsuProgress({
        token: tokens.kitsu,
        kitsuId: ids.kitsuId,
        status,
        progress: episode,
        score: input.score,
        signal,
      }).then((result) => ({ provider: 'kitsu' as const, result }))
    );
  }

  const settled = await Promise.allSettled(tasks);
  const out: SyncProgressResult = {
    anilist: prefs.anilist && tokens.anilist && ids.anilistId ? 'error' : 'skipped',
    mal: prefs.mal && tokens.mal && ids.malId ? 'error' : 'skipped',
    kitsu: prefs.kitsu && tokens.kitsu && ids.kitsuId ? 'error' : 'skipped',
    ids,
    status,
    episode,
  };

  // Default skipped when no token / no id / disabled — already set above for missing cases.
  // Reset to skipped only when provider wasn't attempted:
  if (!(prefs.anilist && tokens.anilist && ids.anilistId)) out.anilist = 'skipped';
  if (!(prefs.mal && tokens.mal && ids.malId)) out.mal = 'skipped';
  if (!(prefs.kitsu && tokens.kitsu && ids.kitsuId)) out.kitsu = 'skipped';

  for (const item of settled) {
    if (item.status !== 'fulfilled') continue;
    const { provider, result } = item.value;
    out[provider] = result;
    if (result === 'needs_reauth') setReauthFlag(provider, true);
    if (result === 'ok') setReauthFlag(provider, false);
  }

  const anyError = (['anilist', 'mal', 'kitsu'] as const).some(
    (p) => out[p] === 'error' || out[p] === 'needs_reauth'
  );
  if (anyError) {
    enqueueSync({ ...input, ...ids, episode, status });
  }

  return out;
}

/** Retry queued failed syncs (call on boot + interval). */
export async function flushSyncQueue(signal?: AbortSignal): Promise<number> {
  const queue = readSyncQueue();
  let okCount = 0;
  for (const item of queue) {
    if (item.attempts >= 8) {
      removeFromQueue(item.id);
      continue;
    }
    bumpQueueAttempt(item.id);
    const result = await syncProgress({ ...item, force: true }, signal);
    const failed = (['anilist', 'mal', 'kitsu'] as const).some(
      (p) => result[p] === 'error' || result[p] === 'needs_reauth'
    );
    if (!failed) {
      removeFromQueue(item.id);
      okCount += 1;
    }
  }
  return okCount;
}

export function formatSyncToast(result: SyncProgressResult): string {
  const parts: string[] = [];
  if (result.anilist === 'ok') parts.push('AniList');
  if (result.mal === 'ok') parts.push('MAL');
  if (result.kitsu === 'ok') parts.push('Kitsu');
  if (parts.length === 0) return 'Tracker sync skipped or failed';
  return `Synced to ${parts.join(', ')}`;
}
