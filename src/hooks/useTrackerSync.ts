import { useCallback, useEffect, useRef, useState } from 'react';
import {
  flushSyncQueue,
  formatSyncToast,
  syncProgress,
  type ProviderSyncResult,
  type SyncProgressInput,
  type SyncProgressResult,
  type TrackStatus,
} from '../services/tracking';
import type { WatchStatus } from '../utils/catalog';

const AUTO_SYNC_THRESHOLD = 0.88; // 88%

export interface TrackerSyncState {
  anilist: ProviderSyncResult;
  mal: ProviderSyncResult;
  kitsu: ProviderSyncResult;
  lastEpisode?: number;
  lastStatus?: TrackStatus;
}

const IDLE: TrackerSyncState = {
  anilist: 'skipped',
  mal: 'skipped',
  kitsu: 'skipped',
};

export function useTrackerSync(opts: {
  anilistId?: number | string;
  malId?: number;
  kitsuId?: number;
  totalEpisodes?: number;
  previousLocalStatus?: WatchStatus | null;
  showToast?: (message: string) => void;
  /** When true, start offline queue flusher */
  enableQueueFlush?: boolean;
}) {
  const [state, setState] = useState<TrackerSyncState>(IDLE);
  const syncedEpisodeRef = useRef<number>(0);
  const autoSyncedRef = useRef(false);

  const parseAniListId = (value?: number | string): number | undefined => {
    if (typeof value === 'number' && value > 0) return value;
    if (typeof value === 'string') {
      const n = Number(value);
      return Number.isInteger(n) && n > 0 ? n : undefined;
    }
    return undefined;
  };

  const runSync = useCallback(
    async (
      episode: number,
      status?: TrackStatus,
      options?: { force?: boolean; silent?: boolean; score?: number }
    ): Promise<SyncProgressResult | null> => {
      const input: SyncProgressInput = {
        anilistId: parseAniListId(opts.anilistId),
        malId: opts.malId,
        kitsuId: opts.kitsuId,
        episode,
        totalEpisodes: opts.totalEpisodes,
        status,
        score: options?.score,
      };
      try {
        const result = await syncProgress({
          ...input,
          previousLocalStatus: opts.previousLocalStatus,
          force: options?.force,
        });
        setState({
          anilist: result.anilist,
          mal: result.mal,
          kitsu: result.kitsu,
          lastEpisode: result.episode,
          lastStatus: result.status,
        });
        syncedEpisodeRef.current = Math.max(syncedEpisodeRef.current, result.episode);
        if (!options?.silent) {
          const anyOk =
            result.anilist === 'ok' || result.mal === 'ok' || result.kitsu === 'ok';
          if (anyOk) opts.showToast?.(formatSyncToast(result));
        }
        return result;
      } catch {
        return null;
      }
    },
    [opts.anilistId, opts.malId, opts.kitsuId, opts.totalEpisodes, opts.previousLocalStatus, opts.showToast]
  );

  /** Call from player time updates. */
  const onPlaybackProgress = useCallback(
    (progressPercent: number, episodeNumber: number) => {
      if (progressPercent < AUTO_SYNC_THRESHOLD * 100) return;
      if (autoSyncedRef.current && syncedEpisodeRef.current >= episodeNumber) return;
      autoSyncedRef.current = true;
      void runSync(episodeNumber, undefined, { silent: true });
    },
    [runSync]
  );

  const onMarkWatched = useCallback(
    (episodeNumber: number) => {
      autoSyncedRef.current = true;
      return runSync(episodeNumber, undefined, { force: true });
    },
    [runSync]
  );

  const onStartPlayback = useCallback(
    (episodeNumber: number) => {
      // PLANNING → WATCHING when user hits play
      if (opts.previousLocalStatus === 'planToWatch' || !opts.previousLocalStatus) {
        void runSync(Math.max(1, episodeNumber), 'WATCHING', { silent: true });
      }
    },
    [runSync, opts.previousLocalStatus]
  );

  // Reset auto-sync flag when episode identity changes
  useEffect(() => {
    autoSyncedRef.current = false;
  }, [opts.anilistId, opts.malId, opts.kitsuId]);

  useEffect(() => {
    if (!opts.enableQueueFlush) return;
    void flushSyncQueue();
    const id = window.setInterval(() => {
      void flushSyncQueue();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [opts.enableQueueFlush]);

  return {
    syncState: state,
    runSync,
    onPlaybackProgress,
    onMarkWatched,
    onStartPlayback,
  };
}
