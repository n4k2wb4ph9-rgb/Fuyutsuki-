import type { TrackStatus } from './types';
import type { WatchStatus } from '../../utils/catalog';

/** AniList MediaListStatus enum values */
export type AniListMediaListStatus =
  | 'CURRENT'
  | 'PLANNING'
  | 'COMPLETED'
  | 'PAUSED'
  | 'DROPPED'
  | 'REPEATING';

export type MalListStatus =
  | 'watching'
  | 'completed'
  | 'on_hold'
  | 'dropped'
  | 'plan_to_watch';

export type KitsuLibraryStatus =
  | 'current'
  | 'planned'
  | 'completed'
  | 'on_hold'
  | 'dropped';

export function toAniListStatus(status: TrackStatus): AniListMediaListStatus {
  switch (status) {
    case 'WATCHING':
      return 'CURRENT';
    case 'PLANNING':
      return 'PLANNING';
    case 'COMPLETED':
      return 'COMPLETED';
    case 'PAUSED':
      return 'PAUSED';
    case 'DROPPED':
      return 'DROPPED';
    case 'REWATCHING':
      return 'REPEATING';
  }
}

export function toMalStatus(status: TrackStatus): {
  status: MalListStatus;
  is_rewatching: boolean;
} {
  switch (status) {
    case 'WATCHING':
      return { status: 'watching', is_rewatching: false };
    case 'PLANNING':
      return { status: 'plan_to_watch', is_rewatching: false };
    case 'COMPLETED':
      return { status: 'completed', is_rewatching: false };
    case 'PAUSED':
      return { status: 'on_hold', is_rewatching: false };
    case 'DROPPED':
      return { status: 'dropped', is_rewatching: false };
    case 'REWATCHING':
      return { status: 'watching', is_rewatching: true };
  }
}

export function toKitsuStatus(status: TrackStatus): {
  status: KitsuLibraryStatus;
  reconsuming: boolean;
} {
  switch (status) {
    case 'WATCHING':
      return { status: 'current', reconsuming: false };
    case 'PLANNING':
      return { status: 'planned', reconsuming: false };
    case 'COMPLETED':
      return { status: 'completed', reconsuming: false };
    case 'PAUSED':
      return { status: 'on_hold', reconsuming: false };
    case 'DROPPED':
      return { status: 'dropped', reconsuming: false };
    case 'REWATCHING':
      return { status: 'current', reconsuming: true };
  }
}

/** Map app-local WatchStatus → TrackStatus */
export function fromLocalWatchStatus(status?: WatchStatus | null): TrackStatus {
  switch (status) {
    case 'watching':
      return 'WATCHING';
    case 'planToWatch':
      return 'PLANNING';
    case 'completed':
      return 'COMPLETED';
    case 'paused':
      return 'PAUSED';
    case 'dropped':
      return 'DROPPED';
    default:
      return 'WATCHING';
  }
}

export function toLocalWatchStatus(status: TrackStatus): WatchStatus {
  switch (status) {
    case 'WATCHING':
    case 'REWATCHING':
      return 'watching';
    case 'PLANNING':
      return 'planToWatch';
    case 'COMPLETED':
      return 'completed';
    case 'PAUSED':
      return 'paused';
    case 'DROPPED':
      return 'dropped';
  }
}

export function resolveTrackStatus(input: {
  status?: TrackStatus;
  episode: number;
  totalEpisodes?: number;
  previousLocal?: WatchStatus | null;
}): TrackStatus {
  const total = input.totalEpisodes && input.totalEpisodes > 0 ? input.totalEpisodes : undefined;
  if (total && input.episode >= total) return 'COMPLETED';
  if (input.status) return input.status;
  if (input.previousLocal === 'planToWatch' && input.episode >= 1) return 'WATCHING';
  if (input.previousLocal) return fromLocalWatchStatus(input.previousLocal);
  return input.episode >= 1 ? 'WATCHING' : 'PLANNING';
}
