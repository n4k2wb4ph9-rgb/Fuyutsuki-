/** Unified tracking types for AniList + MAL + Kitsu sync. */

export type TrackStatus =
  | 'WATCHING'
  | 'PLANNING'
  | 'COMPLETED'
  | 'PAUSED'
  | 'DROPPED'
  | 'REWATCHING';

export type TrackerProviderId = 'anilist' | 'mal' | 'kitsu';

export type ProviderSyncResult = 'ok' | 'error' | 'skipped' | 'needs_reauth';

export interface ExternalIds {
  kitsuId?: number;
  malId?: number;
  anilistId?: number;
}

export interface SyncProgressInput {
  kitsuId?: number;
  anilistId?: number;
  malId?: number;
  /** 1-based episode progress to write */
  episode: number;
  totalEpisodes?: number;
  status?: TrackStatus;
  /** 0–10 preferred; AniList gets *10 if user uses 100-scale */
  score?: number;
}

export interface SyncProgressResult {
  anilist: ProviderSyncResult;
  mal: ProviderSyncResult;
  kitsu: ProviderSyncResult;
  ids: ExternalIds;
  status: TrackStatus;
  episode: number;
}

export interface TrackerSyncPrefs {
  anilist: boolean;
  mal: boolean;
  kitsu: boolean;
}

export interface QueuedSyncItem extends SyncProgressInput {
  id: string;
  enqueuedAt: number;
  attempts: number;
}

export const DEFAULT_TRACKER_SYNC_PREFS: TrackerSyncPrefs = {
  anilist: true,
  mal: true,
  kitsu: true,
};
